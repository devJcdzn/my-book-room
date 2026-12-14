begin;
-- Restore only catalog art for already shared editions. Never read backups or infer scans.
create function nookly.restore_room_covers(reader uuid) returns void
language plpgsql set search_path=nookly,pg_catalog as $$
declare patched jsonb;
begin
  if not exists(select from profiles where id=reader and visible and library_visible and not suspended)
    then return; end if;
  with missing as (
    select b.id, (select substring(c.cover_url from '[?&]id=([A-Za-z0-9_-]{1,64})')
      from public.catalog_book_locales c
      where c.isbn=regexp_replace(b.book->>'isbn','[-[:space:]]','','g')
        and c.cover_url like 'https://books.google.com/books/content?%'
      order by c.quality_score desc,c.updated_at desc limit 1) volume
    from books b where b.owner=reader and (b.book->>'coverUrl' is null
      or b.book->>'coverUrl' like 'https://covers.openlibrary.org/b/isbn/%')
      and octet_length(b.book::text)<7900
  )
  update books b set book=b.book||jsonb_build_object('coverUrl',
    'https://books.google.com/books/content?id='||m.volume||'&printsec=frontcover&img=1&zoom=1')
  from missing m where b.owner=reader and b.id=m.id and m.volume is not null;

  -- Legacy snapshots have synthetic ids. Skip ambiguous editions.
  with covers as (
    select book->>'title' title,book->>'author' author,book->>'totalPages' pages,
      min(book->>'coverUrl') url from books where owner=reader
    group by 1,2,3 having count(*)=1
  ), entries as (
    select jsonb_agg(case when (item->>'coverUrl' is null or item->>'coverUrl' like 'https://covers.openlibrary.org/b/isbn/%')
      and c.url ~ '^https://books[.]google[.]com/books/content[?]id=[A-Za-z0-9_-]+&printsec=frontcover&img=1&zoom=1$'
      then item||jsonb_build_object('coverUrl',c.url) else item end order by n) items
    from public.shared_rooms r cross join lateral jsonb_array_elements(
      case when jsonb_typeof(snapshot->'displayedBooks')='array' then snapshot->'displayedBooks' else '[]' end
    ) with ordinality as d(item,n)
    left join covers c on c.title=item->>'title' and c.author=item->>'author'
      and c.pages=item->>'totalPages'
    where r.user_id=reader
  )
  select jsonb_set(snapshot,'{displayedBooks}',items) into patched
    from public.shared_rooms,entries where user_id=reader and items is not null;
  if octet_length(patched::text)<=262144 then
    update public.shared_rooms set snapshot=patched where user_id=reader and snapshot<>patched;
  end if;
end $$;
revoke all on function nookly.restore_room_covers from public,anon,authenticated;

-- community_profile updates frames_period after replacing both books and snapshot.
create function nookly.refresh_room_covers() returns trigger language plpgsql
set search_path=nookly,pg_catalog as $$
begin
  perform restore_room_covers(new.id);
  return new;
end $$;
create trigger refresh_room_covers after update of frames_period on nookly.profiles
for each row when (new.visible and new.library_visible) execute function nookly.refresh_room_covers();
do $$ declare reader uuid;
begin
  for reader in select id from nookly.profiles where visible and library_visible loop
    perform nookly.restore_room_covers(reader);
  end loop;
end $$;
commit;
