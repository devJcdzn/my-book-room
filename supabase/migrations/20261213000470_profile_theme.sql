begin;
alter table nookly.profiles add column profile_theme text not null default 'default'
  check (profile_theme in ('default','gold'));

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
      profile_theme=coalesce(args->>'profileTheme',profile_theme),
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
    'profileTheme',reader.profile_theme,
    'banner',reader.banner,'attribution',reader.attribution,
    'featured',coalesce((select jsonb_agg(book order by array_position(reader.featured,id))
      from books where owner=reader.id and id=any(reader.featured)),'[]'),
    'completed',case when reader.progress and reader.library_visible then (select count(*) from books where owner=reader.id and book->>'status'='completed') end,
    'appearance',(select snapshot->'libraryAppearance' from public.shared_rooms where user_id=reader.id),
    'ambience',(select snapshot#>>'{roomAppearance,ambienceMode}' from public.shared_rooms where user_id=reader.id)
  );
end $$;
commit;
