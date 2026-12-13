begin;
-- Existing public collections were visible even when per-book progress was off.
alter table nookly.profiles
  add column library_visible boolean not null default true,
  add column pages_read bigint check (pages_read >= 0);

update nookly.profiles p set pages_read = (
  select coalesce(sum((book->>'currentPage')::bigint),0) from nookly.books where owner=p.id
) where p.progress and p.visible;

-- Apply the same rules to legacy clients and to the Hub, in the publishing transaction.
alter function public.community(text,jsonb) set schema nookly;
revoke execute on function nookly.community(text,jsonb) from public, anon, authenticated;

create function public.community(action text, args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=nookly,pg_catalog as $$
declare
  me uuid := auth.uid();
  result jsonb;
  show_books boolean;
begin
  if action in ('sync','settings') and me=(args->>'account')::uuid then
    update profiles set
      library_visible=case when action='settings' and args ? 'libraryVisible'
        then (args->>'libraryVisible')::boolean else library_visible end,
      pages_read=coalesce((args->>'pagesRead')::bigint,pages_read)
    where id=me returning library_visible into show_books;
    if not show_books then
      args := args || jsonb_build_object('books','[]'::jsonb,'room',
        (args->'room') || jsonb_build_object('libraryName','','bookCount',0,'readingCount',0,
          'completedCount',0,'featuredCovers','[]'::jsonb,'snapshot',
          ((args#>'{room,snapshot}') - 'libraryAppearance') || jsonb_build_object(
            'libraryVisible',false,'displayedBooks','[]'::jsonb,'deskBookIds','[]'::jsonb)));
    end if;
  end if;
  result := nookly.community(action,args);
  if action='books' and exists(select from profiles where id=(args->>'target')::uuid and not library_visible) then
    raise exception 'unavailable';
  end if;
  if action='profile' then
    select result || jsonb_build_object('libraryVisible',library_visible,'pages',pages_read)
      into result from profiles where id=(args->>'target')::uuid;
  end if;
  return result;
end $$;
revoke all on function public.community(text,jsonb) from public,anon;
grant execute on function public.community(text,jsonb) to authenticated;

create or replace function public.community_profile(action text, args jsonb) returns jsonb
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
    'completed',case when reader.progress and reader.library_visible then (select count(*) from books where owner=reader.id and book->>'status'='completed') end,
    'appearance',(select snapshot->'libraryAppearance' from public.shared_rooms where user_id=reader.id),
    'ambience',(select snapshot#>>'{roomAppearance,ambienceMode}' from public.shared_rooms where user_id=reader.id)
  );
end $$;
commit;
