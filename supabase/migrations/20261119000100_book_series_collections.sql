-- Support for Book Series & Collections correlated via Open Library, Google Books, and Wikidata
-- Populates the Supabase catalog (book_collections, book_collection_items, open_library_books)
-- automatically from user searches and lookups so the app becomes progressively independent of external APIs.

create table if not exists public.book_collections (
  id text primary key,
  title text not null,
  author text,
  wikidata_qid text,
  open_library_series text,
  total_books integer,
  search_document tsvector generated always as (
    to_tsvector('simple'::regconfig, coalesce(title, '') || ' ' || coalesce(author, '') || ' ' || coalesce(open_library_series, ''))
  ) stored,
  updated_at timestamptz not null default now(),
  constraint book_collections_id_check
    check (char_length(btrim(id)) between 2 and 160 and id ~ '^[a-z0-9:_-]+$'),
  constraint book_collections_title_check
    check (char_length(btrim(title)) between 1 and 300),
  constraint book_collections_total_books_check
    check (total_books is null or total_books between 1 and 500)
);

alter table public.book_collections
  add column if not exists search_document tsvector generated always as (
    to_tsvector('simple'::regconfig, coalesce(title, '') || ' ' || coalesce(author, '') || ' ' || coalesce(open_library_series, ''))
  ) stored;

create index if not exists book_collections_search_document_idx
  on public.book_collections using gin (search_document);

create index if not exists book_collections_author_idx
  on public.book_collections (lower(author))
  where author is not null;

create index if not exists book_collections_wikidata_idx
  on public.book_collections (wikidata_qid)
  where wikidata_qid is not null;

create table if not exists public.book_collection_items (
  collection_id text not null references public.book_collections(id) on delete cascade,
  item_key text not null,
  work_key text,
  edition_key text,
  isbn text,
  wikidata_qid text,
  title text not null,
  author text not null default 'Autor desconhecido',
  position numeric(6, 2),
  position_label text,
  first_publish_year integer,
  total_pages integer,
  cover_id integer,
  cover_url text,
  source text not null default 'open_library',
  updated_at timestamptz not null default now(),
  primary key (collection_id, item_key),
  constraint book_collection_items_key_check
    check (char_length(btrim(item_key)) between 2 and 200),
  constraint book_collection_items_title_check
    check (char_length(btrim(title)) between 1 and 300),
  constraint book_collection_items_source_check
    check (source in ('open_library', 'google_books', 'wikidata', 'combined'))
);

create index if not exists book_collection_items_work_key_idx
  on public.book_collection_items (work_key)
  where work_key is not null;

create index if not exists book_collection_items_isbn_idx
  on public.book_collection_items (isbn)
  where isbn is not null;

create index if not exists book_collection_items_collection_pos_idx
  on public.book_collection_items (collection_id, position nulls last, first_publish_year nulls last);

-- Extend open_library_books with series metadata so catalog search returns series correlation directly
alter table public.open_library_books
  add column if not exists collection_id text,
  add column if not exists series_title text,
  add column if not exists series_position numeric(6, 2);

create index if not exists open_library_books_collection_id_idx
  on public.open_library_books (collection_id)
  where collection_id is not null;

create index if not exists open_library_books_author_lower_idx
  on public.open_library_books (lower(author));

alter table public.book_collections enable row level security;
alter table public.book_collection_items enable row level security;

revoke all on table public.book_collections from public, anon, authenticated;
revoke all on table public.book_collection_items from public, anon, authenticated;

grant select on table public.book_collections to anon, authenticated;
grant select on table public.book_collection_items to anon, authenticated;

drop policy if exists "Book collections are readable" on public.book_collections;
create policy "Book collections are readable"
  on public.book_collections for select to anon, authenticated using (true);

drop policy if exists "Book collection items are readable" on public.book_collection_items;
create policy "Book collection items are readable"
  on public.book_collection_items for select to anon, authenticated using (true);

create or replace function public.upsert_book_collection(
  p_id text,
  p_title text,
  p_author text default null,
  p_wikidata_qid text default null,
  p_open_library_series text default null,
  p_items jsonb default '[]'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  normalized_id text := lower(btrim(coalesce(p_id, '')));
  normalized_title text := btrim(coalesce(p_title, ''));
  normalized_author text := nullif(btrim(coalesce(p_author, '')), '');
  item jsonb;
  v_item_key text;
  v_title text;
  v_author text;
  v_work_key text;
  v_edition_key text;
  v_isbn text;
  v_wikidata_qid text;
  v_position numeric(6, 2);
  v_position_label text;
  v_year integer;
  v_pages integer;
  v_cover_id integer;
  v_cover_url text;
  v_source text;
begin
  if normalized_id !~ '^[a-z0-9:_-]{2,160}$' then
    raise exception using errcode = '22023', message = 'collection id inválido';
  end if;

  if char_length(normalized_title) not between 1 and 300 then
    raise exception using errcode = '22023', message = 'collection title inválido';
  end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 120 then
    raise exception using errcode = '22023', message = 'items inválidos';
  end if;

  insert into public.book_collections (
    id, title, author, wikidata_qid, open_library_series, total_books, updated_at
  ) values (
    normalized_id,
    normalized_title,
    normalized_author,
    nullif(btrim(coalesce(p_wikidata_qid, '')), ''),
    nullif(btrim(coalesce(p_open_library_series, '')), ''),
    nullif(jsonb_array_length(p_items), 0),
    now()
  )
  on conflict (id) do update set
    title = excluded.title,
    author = coalesce(excluded.author, book_collections.author),
    wikidata_qid = coalesce(excluded.wikidata_qid, book_collections.wikidata_qid),
    open_library_series = coalesce(excluded.open_library_series, book_collections.open_library_series),
    total_books = greatest(coalesce(excluded.total_books, 0), coalesce(book_collections.total_books, 0)),
    updated_at = now();

  for item in select * from jsonb_array_elements(p_items) loop
    v_item_key := btrim(coalesce(item->>'itemKey', ''));
    v_title := btrim(coalesce(item->>'title', ''));
    if char_length(v_item_key) between 2 and 200 and char_length(v_title) between 1 and 300 then
      v_author := coalesce(nullif(btrim(coalesce(item->>'author', '')), ''), normalized_author, 'Autor desconhecido');
      v_work_key := nullif(btrim(coalesce(item->>'workKey', '')), '');
      v_edition_key := nullif(btrim(coalesce(item->>'editionKey', '')), '');
      v_isbn := nullif(btrim(coalesce(item->>'isbn', '')), '');
      v_wikidata_qid := nullif(btrim(coalesce(item->>'wikidataQid', '')), '');
      v_position := case when (item->>'position') ~ '^[0-9]+(\.[0-9]+)?$' then (item->>'position')::numeric(6, 2) else null end;
      v_position_label := nullif(btrim(coalesce(item->>'positionLabel', '')), '');
      v_year := case when (item->>'firstPublishYear') ~ '^[0-9]{1,4}$' and (item->>'firstPublishYear')::integer between 0 and 3000 then (item->>'firstPublishYear')::integer else null end;
      v_pages := case when (item->>'totalPages') ~ '^[0-9]{1,5}$' and (item->>'totalPages')::integer between 1 and 99999 then (item->>'totalPages')::integer else null end;
      v_cover_id := case when (item->>'coverId') ~ '^[0-9]{1,12}$' and (item->>'coverId')::integer > 0 then (item->>'coverId')::integer else null end;
      v_cover_url := nullif(btrim(coalesce(item->>'coverUrl', '')), '');
      v_source := coalesce(nullif(btrim(coalesce(item->>'source', '')), ''), 'open_library');
      if v_source not in ('open_library', 'google_books', 'wikidata', 'combined') then
        v_source := 'combined';
      end if;

      insert into public.book_collection_items (
        collection_id, item_key, work_key, edition_key, isbn, wikidata_qid,
        title, author, position, position_label, first_publish_year,
        total_pages, cover_id, cover_url, source, updated_at
      ) values (
        normalized_id, v_item_key, v_work_key, v_edition_key, v_isbn, v_wikidata_qid,
        v_title, v_author, v_position, v_position_label, v_year,
        v_pages, v_cover_id, v_cover_url, v_source, now()
      )
      on conflict (collection_id, item_key) do update set
        work_key = coalesce(excluded.work_key, book_collection_items.work_key),
        edition_key = coalesce(excluded.edition_key, book_collection_items.edition_key),
        isbn = coalesce(excluded.isbn, book_collection_items.isbn),
        wikidata_qid = coalesce(excluded.wikidata_qid, book_collection_items.wikidata_qid),
        title = excluded.title,
        author = coalesce(excluded.author, book_collection_items.author),
        position = coalesce(excluded.position, book_collection_items.position),
        position_label = coalesce(excluded.position_label, book_collection_items.position_label),
        first_publish_year = coalesce(excluded.first_publish_year, book_collection_items.first_publish_year),
        total_pages = coalesce(excluded.total_pages, book_collection_items.total_pages),
        cover_id = coalesce(excluded.cover_id, book_collection_items.cover_id),
        cover_url = coalesce(excluded.cover_url, book_collection_items.cover_url),
        source = excluded.source,
        updated_at = now();

      -- Automatically populate / enrich open_library_books with every valid work in the collection
      if v_work_key is not null
        and v_work_key ~ '^/works/[A-Za-z0-9_-]+$'
        and char_length(v_work_key) <= 200
        and (v_edition_key is null or (v_edition_key ~ '^/books/[A-Za-z0-9_-]+$' and char_length(v_edition_key) <= 200))
        and (v_isbn is null or (char_length(v_isbn) <= 32 and v_isbn ~ '^[0-9Xx-]+$'))
      then
        insert into public.open_library_books (
          work_key,
          edition_key,
          title,
          author,
          isbn,
          first_publish_year,
          total_pages,
          pages_source,
          cover_id,
          collection_id,
          series_title,
          series_position,
          updated_at,
          last_seen_at
        ) values (
          v_work_key,
          v_edition_key,
          v_title,
          v_author,
          v_isbn,
          v_year,
          v_pages,
          'open_library',
          v_cover_id,
          normalized_id,
          normalized_title,
          v_position,
          now(),
          now()
        )
        on conflict (work_key) do update set
          edition_key = coalesce(open_library_books.edition_key, excluded.edition_key),
          isbn = coalesce(open_library_books.isbn, excluded.isbn),
          first_publish_year = coalesce(open_library_books.first_publish_year, excluded.first_publish_year),
          total_pages = coalesce(open_library_books.total_pages, excluded.total_pages),
          cover_id = coalesce(open_library_books.cover_id, excluded.cover_id),
          collection_id = coalesce(excluded.collection_id, open_library_books.collection_id),
          series_title = coalesce(excluded.series_title, open_library_books.series_title),
          series_position = coalesce(excluded.series_position, open_library_books.series_position),
          updated_at = now(),
          last_seen_at = now();
      end if;
    end if;
  end loop;
end;
$$;

revoke all on function public.upsert_book_collection(text, text, text, text, text, jsonb) from public;
grant execute on function public.upsert_book_collection(text, text, text, text, text, jsonb) to anon, authenticated;
