begin;
set local role postgres;

select '1..1';

do $$
declare
  test_user uuid := gen_random_uuid();
  other_user uuid := gen_random_uuid();
  texture_path text := test_user::text || '/test.jpg';
  saved record;
  snapshot_v3 jsonb := '{"readingHistoryVersion":3,"legacyReadingDays":["2026-09-01"],"books":[{"id":"book","completions":[{"id":"first"},{"id":"reread"}],"artwork":{"faces":{"edge":{"storagePath":"book-edge.jpg"}}}}],"readingFolders":[{"id":"folder"}]}';
begin
  insert into auth.users(id) values (test_user);
  perform set_config('request.jwt.claim.sub', test_user::text, true);
  set local role authenticated;

  select * into saved from public.save_user_library_backup('{"readingHistoryVersion":2}', null);
  if saved.revision is distinct from 1 then raise exception 'legacy insert failed'; end if;
  select * into saved from public.save_user_library_backup(snapshot_v3, 1);
  if saved.revision is distinct from 2 then raise exception 'upgrade failed'; end if;

  begin
    perform public.save_user_library_backup('{"readingHistoryVersion":2,"books":[]}', 2);
    raise exception 'v2 client was allowed with the current revision';
  exception when sqlstate 'PT426' then null;
  end;
  begin
    perform public.save_user_library_backup('{"books":[]}', 2);
    raise exception 'unversioned client was allowed';
  exception when sqlstate 'PT426' then null;
  end;
  begin
    perform public.save_user_library_backup(snapshot_v3, 1);
    raise exception 'stale revision was allowed';
  exception when sqlstate 'PT409' then null;
  end;

  select * into saved from public.user_library_backups where user_id = auth.uid();
  if saved.revision is distinct from 2 or saved.snapshot is distinct from snapshot_v3 then
    raise exception 'rejected writes changed the v3 snapshot or revision';
  end if;
  select * into saved from public.save_user_library_backup(snapshot_v3, 2);
  if saved.revision is distinct from 3 then raise exception 'compatible client could not write'; end if;

  insert into storage.objects (bucket_id, name) values ('book-textures', texture_path);
  if not exists (select from storage.objects where bucket_id = 'book-textures' and name = texture_path) then
    raise exception 'owner cannot read their texture';
  end if;
  perform set_config('request.jwt.claim.sub', other_user::text, true);
  if exists (select from storage.objects where bucket_id = 'book-textures' and name = texture_path) then
    raise exception 'another account can read the texture';
  end if;
  begin
    insert into storage.objects (bucket_id, name) values ('book-textures', test_user::text || '/unauthorized.jpg');
    raise exception 'another account can write the texture';
  exception when insufficient_privilege then null;
  end;
end;
$$;

rollback;
select 'ok 1 - v3 backup protection and book texture isolation verified';
