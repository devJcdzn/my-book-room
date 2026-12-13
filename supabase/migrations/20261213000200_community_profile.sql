begin;
alter table nookly.profiles add column banner text, add column attribution text,
  add column featured text[] not null default '{}';

-- The existing community RPC checks identity, visibility, blocks and the public period.
create function public.community_profile(action text, args jsonb) returns jsonb
language plpgsql security definer set search_path=nookly,pg_catalog as $$
declare
  result jsonb;
  reader profiles;
begin
  if action not in ('profile','sync','settings') then raise exception 'invalid action'; end if;
  result := public.community(action,args);
  if action <> 'profile' then
    update profiles set
      banner=case when visible and args->>'banner' like id::text||'/%' then args->>'banner' end,
      attribution=case when visible then left(args->>'attribution',160) end,
      featured=array(select value from jsonb_array_elements_text(args->'featured') where visible limit 3)
    where id=auth.uid();
    return result - 'banner' - 'attribution' - 'featured';
  end if;

  select * into strict reader from profiles where id=(args->>'target')::uuid and visible;
  return result || jsonb_build_object(
    'banner',reader.banner,'attribution',reader.attribution,
    'featured',coalesce((select jsonb_agg(book order by array_position(reader.featured,id))
      from books where owner=reader.id and id=any(reader.featured)),'[]'),
    'pages',case when reader.progress then (select coalesce(sum((book->>'currentPage')::int),0) from books where owner=reader.id) end,
    'completed',case when reader.progress then (select count(*) from books where owner=reader.id and book->>'status'='completed') end,
    'appearance',(select snapshot->'libraryAppearance' from public.shared_rooms where user_id=reader.id),
    'ambience',(select snapshot#>>'{roomAppearance,ambienceMode}' from public.shared_rooms where user_id=reader.id)
  );
end $$;
revoke all on function public.community_profile(text,jsonb) from public,anon;
grant execute on function public.community_profile(text,jsonb) to authenticated;

create function public.community_banner(path text) returns boolean language sql stable
security definer set search_path=nookly,pg_catalog as $$
  select exists(select from profiles where visible and banner=path and allowed(id) and path like id::text||'/%')
$$;
revoke all on function public.community_banner(text) from public,anon;
grant execute on function public.community_banner(text) to authenticated;
create policy community_banner_read on storage.objects for select to authenticated
using(bucket_id='profile-avatars' and public.community_banner(name));
commit;
