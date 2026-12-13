begin;
alter table nookly.profiles add column frames jsonb not null default '{}', add column frames_period uuid;

-- Keep private backup files private unless the current publication references them.
create function public.community_media(bucket text, path text) returns boolean
language sql stable security definer set search_path=nookly,pg_catalog as $$
  select exists (
    select from profiles p
    where p.id::text=split_part(path,'/',1) and p.visible and allowed(p.id)
      and path ~ '^[a-f0-9-]+/[a-zA-Z0-9-]+[.]jpg$'
      and exists(select from profiles where id=auth.uid() and chosen and not suspended)
      and case bucket
        when 'room-photos' then p.frames_period=p.period and exists (
          select from jsonb_each_text(p.frames) f where path=p.id::text||'/'||f.value||'.jpg')
        when 'book-textures' then p.library_visible and exists (
          select from books b where b.owner=p.id and
            split_part(split_part(path,'/',2),'.',1) in
            (b.book#>>'{scan,cover}',b.book#>>'{scan,back}',b.book#>>'{scan,spine}',b.book#>>'{scan,edge}'))
        else false end
  )
$$;
revoke all on function public.community_media(text,text) from public,anon;
grant execute on function public.community_media(text,text) to authenticated;
create policy community_media_read on storage.objects for select to authenticated
  using (bucket_id in ('room-photos','book-textures') and public.community_media(bucket_id,name));

create or replace function public.community_profile(action text, args jsonb) returns jsonb
language plpgsql security definer set search_path=nookly,pg_catalog as $$
declare
  result jsonb;
  reader profiles;
begin
  if action not in ('profile','sync','settings','room') then raise exception 'invalid action'; end if;
  result := public.community(action,args);
  if action='room' then
    select * into strict reader from profiles where id=(args->>'target')::uuid and visible;
    return result || jsonb_build_object('frames',case when reader.frames_period=reader.period then reader.frames end,'scans',
      (select jsonb_object_agg(book->>'roomId',book->'scan') from books
       where owner=reader.id and reader.library_visible and book->>'roomId' is not null and book ? 'scan'));
  end if;
  if action <> 'profile' then
    update profiles set
      frames_period=period,
      frames=case when visible and jsonb_typeof(args->'frames')='object' then args->'frames' else '{}' end,
      banner=case when visible and args->>'banner' like id::text||'/%' then args->>'banner' end,
      attribution=case when visible then left(args->>'attribution',160) end,
      featured=array(select value from jsonb_array_elements_text(args->'featured') where visible limit 3)
    where id=auth.uid();
    return result - 'frames' - 'banner' - 'attribution' - 'featured';
  end if;

  select * into strict reader from profiles where id=(args->>'target')::uuid and visible;
  return result || jsonb_build_object(
    'banner',reader.banner,'attribution',reader.attribution,
    'featured',coalesce((select jsonb_agg(book order by array_position(reader.featured,id))
      from books where owner=reader.id and id=any(reader.featured)),'[]'),
    'completed',case when reader.progress and reader.library_visible then (select count(*) from books where owner=reader.id and book->>'status'='completed') end,
    'appearance',(select snapshot->'libraryAppearance' from public.shared_rooms where user_id=reader.id),
    'ambience',(select snapshot#>>'{roomAppearance,ambienceMode}' from public.shared_rooms where user_id=reader.id)
  );
end $$;
commit;
