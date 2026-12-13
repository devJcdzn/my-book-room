begin;
alter table nookly.profiles add column library_selection text not null default 'main'
  check (library_selection in ('main','favorites'));

create or replace function public.community(action text, args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=nookly,pg_catalog as $$
declare
  me uuid := auth.uid();
  result jsonb;
  show_books boolean;
  selected text;
  is_public boolean;
begin
  if action in ('sync','settings') and me=(args->>'account')::uuid then
    update profiles set
      library_selection=case when action='settings' and args ? 'librarySelection'
        then args->>'librarySelection' else library_selection end,
      library_visible=case when action='settings' and args ? 'libraryVisible'
        then (args->>'libraryVisible')::boolean else library_visible end,
      pages_read=coalesce((args->>'pagesRead')::bigint,pages_read)
    where id=me returning library_visible,library_selection,visible into show_books,selected,is_public;
    -- Old or stale clients must never replace Favorites with their entire library.
    if show_books and (case when action='settings' then (args->>'enabled')::boolean else is_public end)
      and selected is distinct from coalesce(args->>'publishedLibrary','main') then
      raise exception 'stale_library_selection';
    end if;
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
commit;
