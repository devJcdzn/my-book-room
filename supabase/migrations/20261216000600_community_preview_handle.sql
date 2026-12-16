-- shared_rooms.handle shadows the RPC argument on installations with the Hub.
create or replace function public.community_preview(handle text, room boolean)
returns jsonb language sql stable security definer set search_path = pg_catalog as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'name', p.name, 'theme', p.profile_theme,
    'finish', case when room then r.snapshot #>> '{roomAppearance,wallFinish}' end,
    'ambience', coalesce(o.user_metadata->>'ambience',r.snapshot #>> '{roomAppearance,ambienceMode}'),
    'snapshot', o.name,
    'book', case when b.book is not null then jsonb_build_object(
      'title',left(b.book->>'title',300),'author',left(b.book->>'author',200),
      'cover',b.book->>'coverUrl',
      'scan',case when b.book#>>'{scan,cover}' ~ '^[a-zA-Z0-9-]{1,128}$'
        then p.id::text||'/'||(b.book#>>'{scan,cover}')||'.jpg' end) end
  ))
  from public.profile_usernames u
  join nookly.profiles p on p.id=u.user_id
  left join public.shared_rooms r on room and r.user_id=p.id
  left join storage.objects o on room and o.bucket_id='room-previews'
    and o.name=p.id::text||'/'||p.period::text||'.jpg'
    and o.user_metadata->>'library'=case when p.library_visible then p.library_selection else 'hidden' end
  left join nookly.books b on not room and p.library_visible and b.owner=p.id
    and b.book->>'activeReading'='true' and b.book#>>'{reading,status}'='reading'
  where u.username=$1 and p.chosen and p.visible and not p.suspended
    and (not room or r.user_id is not null)
  limit 1
$$;
