-- Multilingual canonical book catalog (pt, en, es) supporting Open Library, Google Books, and future Wikidata links.
-- Keeps open_library_books and open_library_catalog_editions intact for backward compatibility with older app builds.

create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;

create or replace function public.catalog_normalize_text(p_input text)
returns text
language sql
immutable
set search_path = public, extensions, pg_temp
as $$
  select btrim(
    regexp_replace(
      lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(p_input, ''))),
      '[^a-z0-9]+',
      ' ',
      'g'
    )
  );
$$;

create table if not exists public.catalog_books (
  book_key text primary key,
  open_library_work_key text unique,
  wikidata_qid text unique,
  canonical_title text not null,
  primary_author text not null default 'Autor desconhecido',
  first_publish_year integer,
  default_locale text not null default 'pt',
  default_cover_id integer,
  default_cover_url text,
  default_total_pages integer,
  pages_source text not null default 'open_library',
  collection_id text,
  series_title text,
  series_position numeric(6, 2),
  search_text text not null default '',
  search_vector tsvector generated always as (
    to_tsvector('simple'::regconfig, search_text)
  ) stored,
  popularity_score integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  constraint catalog_books_book_key_check
    check (
      char_length(book_key) <= 200
      and book_key ~ '^(/works/[A-Za-z0-9_-]+|isbn:[0-9X]{10,13}|gb:[A-Za-z0-9_-]{4,64})$'
    ),
  constraint catalog_books_ol_work_key_check
    check (
      open_library_work_key is null
      or (open_library_work_key ~ '^/works/[A-Za-z0-9_-]+$' and char_length(open_library_work_key) <= 200)
    ),
  constraint catalog_books_wikidata_qid_check
    check (wikidata_qid is null or wikidata_qid ~ '^Q[0-9]{1,16}$'),
  constraint catalog_books_title_check
    check (char_length(btrim(canonical_title)) between 1 and 300),
  constraint catalog_books_author_check
    check (char_length(btrim(primary_author)) between 1 and 300),
  constraint catalog_books_year_check
    check (first_publish_year is null or first_publish_year between 0 and 3000),
  constraint catalog_books_default_locale_check
    check (default_locale in ('pt', 'en', 'es')),
  constraint catalog_books_cover_id_check
    check (default_cover_id is null or default_cover_id > 0),
  constraint catalog_books_cover_url_check
    check (default_cover_url is null or (default_cover_url ~ '^https://' and char_length(default_cover_url) <= 1000)),
  constraint catalog_books_pages_check
    check (default_total_pages is null or default_total_pages between 1 and 99999),
  constraint catalog_books_pages_source_check
    check (pages_source in ('open_library', 'google_books', 'user'))
);

create index if not exists catalog_books_search_vector_idx
  on public.catalog_books using gin (search_vector);

create index if not exists catalog_books_search_text_trgm_idx
  on public.catalog_books using gin (search_text extensions.gin_trgm_ops);

create index if not exists catalog_books_popularity_idx
  on public.catalog_books (popularity_score desc, last_seen_at desc);

create index if not exists catalog_books_collection_id_idx
  on public.catalog_books (collection_id)
  where collection_id is not null;

create table if not exists public.catalog_book_locales (
  book_key text not null references public.catalog_books(book_key) on delete cascade,
  locale text not null,
  title text not null,
  subtitle text,
  author text,
  cover_id integer,
  cover_url text,
  cover_source text,
  isbn text,
  open_library_edition_key text,
  google_volume_id text,
  total_pages integer,
  pages_source text,
  publisher text,
  publish_date text,
  description text,
  subjects text[] not null default '{}',
  metadata_source text not null default 'open_library',
  quality_score smallint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (book_key, locale),
  constraint catalog_book_locales_locale_check
    check (locale in ('pt', 'en', 'es')),
  constraint catalog_book_locales_title_check
    check (char_length(btrim(title)) between 1 and 300),
  constraint catalog_book_locales_subtitle_check
    check (subtitle is null or char_length(btrim(subtitle)) <= 400),
  constraint catalog_book_locales_author_check
    check (author is null or char_length(btrim(author)) between 1 and 300),
  constraint catalog_book_locales_cover_id_check
    check (cover_id is null or cover_id > 0),
  constraint catalog_book_locales_cover_url_check
    check (cover_url is null or (cover_url ~ '^https://' and char_length(cover_url) <= 1000)),
  constraint catalog_book_locales_cover_source_check
    check (cover_source is null or cover_source in ('open_library', 'google_books')),
  constraint catalog_book_locales_isbn_check
    check (isbn is null or isbn ~ '^([0-9]{13}|[0-9]{9}[0-9X])$'),
  constraint catalog_book_locales_ol_edition_check
    check (
      open_library_edition_key is null
      or (open_library_edition_key ~ '^/books/[A-Za-z0-9_-]+$' and char_length(open_library_edition_key) <= 200)
    ),
  constraint catalog_book_locales_google_volume_check
    check (google_volume_id is null or google_volume_id ~ '^[A-Za-z0-9_-]{4,64}$'),
  constraint catalog_book_locales_pages_check
    check (total_pages is null or total_pages between 1 and 99999),
  constraint catalog_book_locales_pages_source_check
    check (pages_source is null or pages_source in ('open_library', 'google_books', 'user')),
  constraint catalog_book_locales_publisher_check
    check (publisher is null or char_length(publisher) <= 300),
  constraint catalog_book_locales_publish_date_check
    check (publish_date is null or char_length(publish_date) <= 80),
  constraint catalog_book_locales_description_check
    check (description is null or char_length(description) <= 8000),
  constraint catalog_book_locales_metadata_source_check
    check (metadata_source in ('open_library', 'google_books', 'wikidata', 'merged', 'user'))
);

create index if not exists catalog_book_locales_locale_quality_idx
  on public.catalog_book_locales (locale, quality_score desc, updated_at desc);

create index if not exists catalog_book_locales_isbn_idx
  on public.catalog_book_locales (isbn)
  where isbn is not null;

create index if not exists catalog_book_locales_google_volume_idx
  on public.catalog_book_locales (google_volume_id)
  where google_volume_id is not null;

create table if not exists public.catalog_book_identifiers (
  identifier_type text not null,
  identifier_value text not null,
  book_key text not null references public.catalog_books(book_key) on delete cascade,
  locale text,
  updated_at timestamptz not null default now(),
  primary key (identifier_type, identifier_value),
  constraint catalog_book_identifiers_type_check
    check (identifier_type in ('isbn', 'ol_edition', 'google_volume', 'wikidata')),
  constraint catalog_book_identifiers_value_check
    check (char_length(btrim(identifier_value)) between 2 and 200),
  constraint catalog_book_identifiers_locale_check
    check (locale is null or locale in ('pt', 'en', 'es'))
);

create index if not exists catalog_book_identifiers_book_key_idx
  on public.catalog_book_identifiers (book_key);

-- Allow community reviews for Google Books-only books (gb:<volumeId>) alongside /works/OL...W and isbn:...
do $$
declare
  v_constraint_name text;
begin
  select c.conname into v_constraint_name
  from pg_constraint c
  join pg_class t on t.oid = c.conrelid
  join pg_namespace n on n.oid = t.relnamespace
  where n.nspname = 'public'
    and t.relname = 'community_book_reviews'
    and c.contype = 'c'
    and pg_get_constraintdef(c.oid) like '%book_key%';

  if v_constraint_name is not null then
    execute format('alter table public.community_book_reviews drop constraint %I', v_constraint_name);
  end if;

  alter table public.community_book_reviews
    add constraint community_book_reviews_book_key_check
    check (book_key ~ '^(/works/OL[0-9]+W|isbn:[0-9X]{10,13}|gb:[A-Za-z0-9_-]{4,64})$');
end;
$$;

alter table public.catalog_books enable row level security;
alter table public.catalog_book_locales enable row level security;
alter table public.catalog_book_identifiers enable row level security;

revoke all on table public.catalog_books from public, anon, authenticated;
revoke all on table public.catalog_book_locales from public, anon, authenticated;
revoke all on table public.catalog_book_identifiers from public, anon, authenticated;

grant select on table public.catalog_books to anon, authenticated;
grant select on table public.catalog_book_locales to anon, authenticated;
grant select on table public.catalog_book_identifiers to anon, authenticated;

drop policy if exists "Catalog books are readable" on public.catalog_books;
create policy "Catalog books are readable"
  on public.catalog_books for select to anon, authenticated using (true);

drop policy if exists "Catalog book locales are readable" on public.catalog_book_locales;
create policy "Catalog book locales are readable"
  on public.catalog_book_locales for select to anon, authenticated using (true);

drop policy if exists "Catalog book identifiers are readable" on public.catalog_book_identifiers;
create policy "Catalog book identifiers are readable"
  on public.catalog_book_identifiers for select to anon, authenticated using (true);

create or replace function public.refresh_catalog_book_search(p_book_key text)
returns void
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_search_text text;
begin
  select public.catalog_normalize_text(
    concat_ws(
      ' ',
      b.canonical_title,
      b.primary_author,
      b.series_title,
      (
        select string_agg(
          concat_ws(' ', l.title, l.subtitle, l.author, l.isbn, l.publisher),
          ' '
        )
        from public.catalog_book_locales l
        where l.book_key = b.book_key
      ),
      (
        select string_agg(i.identifier_value, ' ')
        from public.catalog_book_identifiers i
        where i.book_key = b.book_key
          and i.identifier_type = 'isbn'
      )
    )
  )
  into v_search_text
  from public.catalog_books b
  where b.book_key = p_book_key;

  if v_search_text is not null then
    update public.catalog_books
    set search_text = v_search_text
    where book_key = p_book_key;
  end if;
end;
$$;

revoke all on function public.refresh_catalog_book_search(text) from public, anon, authenticated;
grant execute on function public.refresh_catalog_book_search(text) to service_role;

create or replace function public.upsert_catalog_book(
  p_book_key text,
  p_locale text default 'pt',
  p_title text default null,
  p_author text default null,
  p_subtitle text default null,
  p_open_library_work_key text default null,
  p_open_library_edition_key text default null,
  p_google_volume_id text default null,
  p_wikidata_qid text default null,
  p_isbn text default null,
  p_isbns text[] default '{}',
  p_first_publish_year integer default null,
  p_total_pages integer default null,
  p_pages_source text default 'open_library',
  p_cover_id integer default null,
  p_cover_url text default null,
  p_cover_source text default null,
  p_publisher text default null,
  p_publish_date text default null,
  p_description text default null,
  p_subjects text[] default '{}',
  p_metadata_source text default 'open_library',
  p_quality_score smallint default 0,
  p_extra_locales jsonb default '[]'::jsonb
)
returns text
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_book_key text := btrim(coalesce(p_book_key, ''));
  v_locale text := lower(btrim(coalesce(p_locale, 'pt')));
  v_title text := left(btrim(coalesce(p_title, '')), 300);
  v_author text := left(coalesce(nullif(btrim(coalesce(p_author, '')), ''), 'Autor desconhecido'), 300);
  v_subtitle text := nullif(left(btrim(coalesce(p_subtitle, '')), 400), '');
  v_ol_work text := nullif(btrim(coalesce(p_open_library_work_key, '')), '');
  v_ol_edition text := nullif(btrim(coalesce(p_open_library_edition_key, '')), '');
  v_gb_id text := nullif(btrim(coalesce(p_google_volume_id, '')), '');
  v_wd_qid text := nullif(upper(btrim(coalesce(p_wikidata_qid, ''))), '');
  v_isbn text := nullif(upper(regexp_replace(coalesce(p_isbn, ''), '[\s-]', '', 'g')), '');
  v_pages_source text := coalesce(nullif(btrim(coalesce(p_pages_source, '')), ''), 'open_library');
  v_cover_url text := nullif(left(btrim(coalesce(p_cover_url, '')), 1000), '');
  v_cover_source text := nullif(btrim(coalesce(p_cover_source, '')), '');
  v_publisher text := nullif(left(btrim(coalesce(p_publisher, '')), 300), '');
  v_publish_date text := nullif(left(btrim(coalesce(p_publish_date, '')), 80), '');
  v_description text := nullif(left(btrim(coalesce(p_description, '')), 8000), '');
  v_metadata_source text := coalesce(nullif(btrim(coalesce(p_metadata_source, '')), ''), 'open_library');
  v_existing_key text;
  v_raw_isbn text;
  v_clean_isbn text;
  v_loc jsonb;
  v_loc_code text;
  v_loc_title text;
  v_loc_subtitle text;
  v_loc_author text;
  v_loc_cover_id integer;
  v_loc_cover_url text;
  v_loc_cover_source text;
  v_loc_isbn text;
  v_loc_edition text;
  v_loc_gb_id text;
  v_loc_pages integer;
  v_loc_pages_source text;
  v_loc_publisher text;
  v_loc_publish_date text;
  v_loc_description text;
  v_loc_subjects text[];
  v_loc_meta_source text;
  v_loc_quality smallint;
begin
  if v_book_key !~ '^(/works/[A-Za-z0-9_-]+|isbn:[0-9X]{10,13}|gb:[A-Za-z0-9_-]{4,64})$'
    or char_length(v_book_key) > 200 then
    raise exception using errcode = '22023', message = 'book_key inválido';
  end if;

  if v_locale not in ('pt', 'en', 'es') then
    raise exception using errcode = '22023', message = 'locale inválido';
  end if;

  if char_length(v_title) not between 1 and 300 then
    raise exception using errcode = '22023', message = 'title inválido';
  end if;

  if v_ol_work is null and v_book_key ~ '^/works/[A-Za-z0-9_-]+$' then
    v_ol_work := v_book_key;
  end if;

  if v_ol_work is not null and (v_ol_work !~ '^/works/[A-Za-z0-9_-]+$' or char_length(v_ol_work) > 200) then
    v_ol_work := null;
  end if;

  if v_ol_edition is not null and (v_ol_edition !~ '^/books/[A-Za-z0-9_-]+$' or char_length(v_ol_edition) > 200) then
    v_ol_edition := null;
  end if;

  if v_gb_id is not null and v_gb_id !~ '^[A-Za-z0-9_-]{4,64}$' then
    v_gb_id := null;
  end if;

  if v_wd_qid is not null and v_wd_qid !~ '^Q[0-9]{1,16}$' then
    v_wd_qid := null;
  end if;

  if v_isbn is not null and v_isbn !~ '^([0-9]{13}|[0-9]{9}[0-9X])$' then
    v_isbn := null;
  end if;

  if v_cover_url is not null and v_cover_url !~ '^https://' then
    v_cover_url := null;
  end if;

  if v_cover_source is not null and v_cover_source not in ('open_library', 'google_books') then
    v_cover_source := null;
  end if;

  if v_pages_source not in ('open_library', 'google_books', 'user') then
    raise exception using errcode = '22023', message = 'pages_source inválido';
  end if;

  if p_total_pages is not null and p_total_pages not between 1 and 99999 then
    raise exception using errcode = '22023', message = 'total_pages inválido';
  end if;

  if v_pages_source = 'user' and p_total_pages is null then
    raise exception using errcode = '22023', message = 'correção do usuário exige total_pages';
  end if;

  if v_metadata_source not in ('open_library', 'google_books', 'wikidata', 'merged', 'user') then
    v_metadata_source := 'merged';
  end if;

  -- Resolve existing canonical book_key by exact key, OL work key, Wikidata QID, ISBN, or Google Volume ID
  select book_key into v_existing_key
  from public.catalog_books
  where book_key = v_book_key
  limit 1;

  if v_existing_key is null and v_ol_work is not null then
    select book_key into v_existing_key
    from public.catalog_books
    where open_library_work_key = v_ol_work
    limit 1;
  end if;

  if v_existing_key is null and v_wd_qid is not null then
    select book_key into v_existing_key
    from public.catalog_books
    where wikidata_qid = v_wd_qid
    limit 1;
  end if;

  if v_existing_key is null and v_isbn is not null then
    select book_key into v_existing_key
    from public.catalog_book_identifiers
    where identifier_type = 'isbn' and identifier_value = v_isbn
    limit 1;
  end if;

  if v_existing_key is null and v_gb_id is not null then
    select book_key into v_existing_key
    from public.catalog_book_identifiers
    where identifier_type = 'google_volume' and identifier_value = v_gb_id
    limit 1;
  end if;

  if v_existing_key is not null then
    v_book_key := v_existing_key;
  end if;

  -- Guard unique constraints if another row already owns open_library_work_key or wikidata_qid
  if v_ol_work is not null and exists (
    select 1 from public.catalog_books
    where open_library_work_key = v_ol_work and book_key <> v_book_key
  ) then
    v_ol_work := null;
  end if;

  if v_wd_qid is not null and exists (
    select 1 from public.catalog_books
    where wikidata_qid = v_wd_qid and book_key <> v_book_key
  ) then
    v_wd_qid := null;
  end if;

  insert into public.catalog_books (
    book_key,
    open_library_work_key,
    wikidata_qid,
    canonical_title,
    primary_author,
    first_publish_year,
    default_locale,
    default_cover_id,
    default_cover_url,
    default_total_pages,
    pages_source,
    popularity_score,
    updated_at,
    last_seen_at
  ) values (
    v_book_key,
    v_ol_work,
    v_wd_qid,
    v_title,
    v_author,
    case when p_first_publish_year between 0 and 3000 then p_first_publish_year else null end,
    v_locale,
    case when p_cover_id is not null and p_cover_id > 0 then p_cover_id else null end,
    v_cover_url,
    p_total_pages,
    v_pages_source,
    1,
    now(),
    now()
  )
  on conflict (book_key) do update set
    open_library_work_key = coalesce(catalog_books.open_library_work_key, excluded.open_library_work_key),
    wikidata_qid = coalesce(catalog_books.wikidata_qid, excluded.wikidata_qid),
    canonical_title = case
      when catalog_books.default_locale = excluded.default_locale
        and char_length(excluded.canonical_title) > 0
        then excluded.canonical_title
      else catalog_books.canonical_title
    end,
    primary_author = case
      when catalog_books.primary_author = 'Autor desconhecido' and excluded.primary_author <> 'Autor desconhecido'
        then excluded.primary_author
      else catalog_books.primary_author
    end,
    first_publish_year = case
      when catalog_books.first_publish_year is not null and excluded.first_publish_year is not null
        then least(catalog_books.first_publish_year, excluded.first_publish_year)
      else coalesce(catalog_books.first_publish_year, excluded.first_publish_year)
    end,
    default_cover_id = coalesce(catalog_books.default_cover_id, excluded.default_cover_id),
    default_cover_url = coalesce(catalog_books.default_cover_url, excluded.default_cover_url),
    default_total_pages = case
      when excluded.pages_source = 'user' then excluded.default_total_pages
      when catalog_books.pages_source = 'user' then catalog_books.default_total_pages
      else coalesce(excluded.default_total_pages, catalog_books.default_total_pages)
    end,
    pages_source = case
      when excluded.pages_source = 'user' then 'user'
      when catalog_books.pages_source = 'user' then 'user'
      when excluded.default_total_pages is not null then excluded.pages_source
      else catalog_books.pages_source
    end,
    popularity_score = least(catalog_books.popularity_score + 1, 1000000),
    updated_at = now(),
    last_seen_at = now();

  -- Upsert primary locale entry non-destructively
  insert into public.catalog_book_locales (
    book_key,
    locale,
    title,
    subtitle,
    author,
    cover_id,
    cover_url,
    cover_source,
    isbn,
    open_library_edition_key,
    google_volume_id,
    total_pages,
    pages_source,
    publisher,
    publish_date,
    description,
    subjects,
    metadata_source,
    quality_score,
    updated_at
  ) values (
    v_book_key,
    v_locale,
    v_title,
    v_subtitle,
    v_author,
    case when p_cover_id is not null and p_cover_id > 0 then p_cover_id else null end,
    v_cover_url,
    v_cover_source,
    v_isbn,
    v_ol_edition,
    v_gb_id,
    p_total_pages,
    case when p_total_pages is not null then v_pages_source else null end,
    v_publisher,
    v_publish_date,
    v_description,
    coalesce(p_subjects, '{}'),
    v_metadata_source,
    greatest(0, least(coalesce(p_quality_score, 0), 100)),
    now()
  )
  on conflict (book_key, locale) do update set
    title = case
      when excluded.quality_score >= catalog_book_locales.quality_score then excluded.title
      else catalog_book_locales.title
    end,
    subtitle = coalesce(
      case when excluded.quality_score >= catalog_book_locales.quality_score then excluded.subtitle else null end,
      catalog_book_locales.subtitle,
      excluded.subtitle
    ),
    author = case
      when catalog_book_locales.author is null or catalog_book_locales.author = 'Autor desconhecido'
        then excluded.author
      else catalog_book_locales.author
    end,
    cover_id = coalesce(
      case when excluded.quality_score >= catalog_book_locales.quality_score then excluded.cover_id else null end,
      catalog_book_locales.cover_id,
      excluded.cover_id
    ),
    cover_url = coalesce(
      case when excluded.quality_score >= catalog_book_locales.quality_score then excluded.cover_url else null end,
      catalog_book_locales.cover_url,
      excluded.cover_url
    ),
    cover_source = coalesce(
      case when excluded.cover_url is not null and excluded.quality_score >= catalog_book_locales.quality_score then excluded.cover_source else null end,
      catalog_book_locales.cover_source,
      excluded.cover_source
    ),
    isbn = coalesce(catalog_book_locales.isbn, excluded.isbn),
    open_library_edition_key = coalesce(catalog_book_locales.open_library_edition_key, excluded.open_library_edition_key),
    google_volume_id = coalesce(catalog_book_locales.google_volume_id, excluded.google_volume_id),
    total_pages = case
      when excluded.pages_source = 'user' then excluded.total_pages
      when catalog_book_locales.pages_source = 'user' then catalog_book_locales.total_pages
      else coalesce(excluded.total_pages, catalog_book_locales.total_pages)
    end,
    pages_source = case
      when excluded.pages_source = 'user' then 'user'
      when catalog_book_locales.pages_source = 'user' then 'user'
      when excluded.total_pages is not null then excluded.pages_source
      else catalog_book_locales.pages_source
    end,
    publisher = coalesce(catalog_book_locales.publisher, excluded.publisher),
    publish_date = coalesce(catalog_book_locales.publish_date, excluded.publish_date),
    description = case
      when catalog_book_locales.description is null or char_length(catalog_book_locales.description) < 40
        then coalesce(excluded.description, catalog_book_locales.description)
      else catalog_book_locales.description
    end,
    subjects = case
      when cardinality(catalog_book_locales.subjects) = 0 then excluded.subjects
      else catalog_book_locales.subjects
    end,
    metadata_source = case
      when catalog_book_locales.metadata_source <> excluded.metadata_source then 'merged'
      else excluded.metadata_source
    end,
    quality_score = greatest(catalog_book_locales.quality_score, excluded.quality_score),
    updated_at = now();

  -- Upsert optional secondary locales gathered during cross-source merge (e.g. OL 'en' + GB 'pt')
  if p_extra_locales is not null and jsonb_typeof(p_extra_locales) = 'array' then
    for v_loc in select * from jsonb_array_elements(p_extra_locales) loop
      v_loc_code := lower(btrim(coalesce(v_loc->>'locale', '')));
      v_loc_title := left(btrim(coalesce(v_loc->>'title', '')), 300);
      if v_loc_code in ('pt', 'en', 'es') and v_loc_code <> v_locale and char_length(v_loc_title) between 1 and 300 then
        v_loc_subtitle := nullif(left(btrim(coalesce(v_loc->>'subtitle', '')), 400), '');
        v_loc_author := nullif(left(btrim(coalesce(v_loc->>'author', '')), 300), '');
        v_loc_cover_id := case when (v_loc->>'coverId') ~ '^[0-9]{1,12}$' and (v_loc->>'coverId')::integer > 0 then (v_loc->>'coverId')::integer else null end;
        v_loc_cover_url := nullif(left(btrim(coalesce(v_loc->>'coverUrl', '')), 1000), '');
        if v_loc_cover_url is not null and v_loc_cover_url !~ '^https://' then v_loc_cover_url := null; end if;
        v_loc_cover_source := nullif(btrim(coalesce(v_loc->>'coverSource', '')), '');
        if v_loc_cover_source not in ('open_library', 'google_books') then v_loc_cover_source := null; end if;
        v_loc_isbn := nullif(upper(regexp_replace(coalesce(v_loc->>'isbn', ''), '[\s-]', '', 'g')), '');
        if v_loc_isbn is not null and v_loc_isbn !~ '^([0-9]{13}|[0-9]{9}[0-9X])$' then v_loc_isbn := null; end if;
        v_loc_edition := nullif(btrim(coalesce(v_loc->>'editionKey', '')), '');
        if v_loc_edition is not null and v_loc_edition !~ '^/books/[A-Za-z0-9_-]{1,193}$' then v_loc_edition := null; end if;
        v_loc_gb_id := nullif(btrim(coalesce(v_loc->>'googleVolumeId', '')), '');
        if v_loc_gb_id is not null and v_loc_gb_id !~ '^[A-Za-z0-9_-]{4,64}$' then v_loc_gb_id := null; end if;
        v_loc_pages := case when (v_loc->>'totalPages') ~ '^[0-9]{1,5}$' and (v_loc->>'totalPages')::integer between 1 and 99999 then (v_loc->>'totalPages')::integer else null end;
        v_loc_pages_source := nullif(btrim(coalesce(v_loc->>'pagesSource', '')), '');
        if v_loc_pages_source not in ('open_library', 'google_books', 'user') then v_loc_pages_source := null; end if;
        v_loc_publisher := nullif(left(btrim(coalesce(v_loc->>'publisher', '')), 300), '');
        v_loc_publish_date := nullif(left(btrim(coalesce(v_loc->>'publishDate', '')), 80), '');
        v_loc_description := nullif(left(btrim(coalesce(v_loc->>'description', '')), 8000), '');
        v_loc_subjects := case
          when jsonb_typeof(v_loc->'subjects') = 'array' then
            coalesce((select array_agg(elem) from jsonb_array_elements_text(v_loc->'subjects') as elem where btrim(elem) <> ''), '{}')
          else '{}'
        end;
        v_loc_meta_source := coalesce(nullif(btrim(coalesce(v_loc->>'metadataSource', '')), ''), 'open_library');
        if v_loc_meta_source not in ('open_library', 'google_books', 'wikidata', 'merged', 'user') then v_loc_meta_source := 'merged'; end if;
        v_loc_quality := case when (v_loc->>'qualityScore') ~ '^[0-9]{1,3}$' then least((v_loc->>'qualityScore')::integer, 100)::smallint else 0 end;

        insert into public.catalog_book_locales (
          book_key, locale, title, subtitle, author, cover_id, cover_url, cover_source,
          isbn, open_library_edition_key, google_volume_id, total_pages, pages_source,
          publisher, publish_date, description, subjects, metadata_source, quality_score, updated_at
        ) values (
          v_book_key, v_loc_code, v_loc_title, v_loc_subtitle, coalesce(v_loc_author, v_author),
          v_loc_cover_id, v_loc_cover_url, v_loc_cover_source,
          v_loc_isbn, v_loc_edition, v_loc_gb_id, v_loc_pages,
          case when v_loc_pages is not null then coalesce(v_loc_pages_source, 'open_library') else null end,
          v_loc_publisher, v_loc_publish_date, v_loc_description, v_loc_subjects,
          v_loc_meta_source, v_loc_quality, now()
        )
        on conflict (book_key, locale) do update set
          title = case when excluded.quality_score > catalog_book_locales.quality_score then excluded.title else catalog_book_locales.title end,
          cover_id = coalesce(catalog_book_locales.cover_id, excluded.cover_id),
          cover_url = coalesce(catalog_book_locales.cover_url, excluded.cover_url),
          cover_source = coalesce(catalog_book_locales.cover_source, excluded.cover_source),
          isbn = coalesce(catalog_book_locales.isbn, excluded.isbn),
          open_library_edition_key = coalesce(catalog_book_locales.open_library_edition_key, excluded.open_library_edition_key),
          google_volume_id = coalesce(catalog_book_locales.google_volume_id, excluded.google_volume_id),
          total_pages = case
            when catalog_book_locales.pages_source = 'user' then catalog_book_locales.total_pages
            else coalesce(catalog_book_locales.total_pages, excluded.total_pages)
          end,
          publisher = coalesce(catalog_book_locales.publisher, excluded.publisher),
          publish_date = coalesce(catalog_book_locales.publish_date, excluded.publish_date),
          description = coalesce(catalog_book_locales.description, excluded.description),
          subjects = case when cardinality(catalog_book_locales.subjects) = 0 then excluded.subjects else catalog_book_locales.subjects end,
          quality_score = greatest(catalog_book_locales.quality_score, excluded.quality_score),
          updated_at = now();

        if v_loc_isbn is not null then
          insert into public.catalog_book_identifiers (identifier_type, identifier_value, book_key, locale)
          values ('isbn', v_loc_isbn, v_book_key, v_loc_code)
          on conflict (identifier_type, identifier_value) do nothing;
        end if;
        if v_loc_edition is not null then
          insert into public.catalog_book_identifiers (identifier_type, identifier_value, book_key, locale)
          values ('ol_edition', v_loc_edition, v_book_key, v_loc_code)
          on conflict (identifier_type, identifier_value) do nothing;
        end if;
        if v_loc_gb_id is not null then
          insert into public.catalog_book_identifiers (identifier_type, identifier_value, book_key, locale)
          values ('google_volume', v_loc_gb_id, v_book_key, v_loc_code)
          on conflict (identifier_type, identifier_value) do nothing;
        end if;
      end if;
    end loop;
  end if;

  -- Register all identifiers for fast cross-source deduplication and ISBN scanner lookups
  if v_isbn is not null then
    insert into public.catalog_book_identifiers (identifier_type, identifier_value, book_key, locale)
    values ('isbn', v_isbn, v_book_key, v_locale)
    on conflict (identifier_type, identifier_value) do nothing;
  end if;

  if p_isbns is not null then
    foreach v_raw_isbn in array p_isbns loop
      v_clean_isbn := upper(regexp_replace(coalesce(v_raw_isbn, ''), '[\s-]', '', 'g'));
      if v_clean_isbn ~ '^([0-9]{13}|[0-9]{9}[0-9X])$' then
        insert into public.catalog_book_identifiers (identifier_type, identifier_value, book_key, locale)
        values ('isbn', v_clean_isbn, v_book_key, null)
        on conflict (identifier_type, identifier_value) do nothing;
      end if;
    end loop;
  end if;

  if v_ol_edition is not null then
    insert into public.catalog_book_identifiers (identifier_type, identifier_value, book_key, locale)
    values ('ol_edition', v_ol_edition, v_book_key, v_locale)
    on conflict (identifier_type, identifier_value) do nothing;
  end if;

  if v_gb_id is not null then
    insert into public.catalog_book_identifiers (identifier_type, identifier_value, book_key, locale)
    values ('google_volume', v_gb_id, v_book_key, v_locale)
    on conflict (identifier_type, identifier_value) do nothing;
  end if;

  if v_wd_qid is not null then
    insert into public.catalog_book_identifiers (identifier_type, identifier_value, book_key, locale)
    values ('wikidata', v_wd_qid, v_book_key, null)
    on conflict (identifier_type, identifier_value) do nothing;
  end if;

  perform public.refresh_catalog_book_search(v_book_key);
  return v_book_key;
end;
$$;

revoke all on function public.upsert_catalog_book(
  text, text, text, text, text, text, text, text, text, text, text[], integer, integer, text, integer, text, text, text, text, text, text[], text, smallint, jsonb
) from public, anon, authenticated;
grant execute on function public.upsert_catalog_book(
  text, text, text, text, text, text, text, text, text, text, text[], integer, integer, text, integer, text, text, text, text, text, text[], text, smallint, jsonb
) to service_role;

-- Safe client-callable RPC for user page corrections and manual catalog registration
create or replace function public.upsert_catalog_book_user_pages(
  p_book_key text,
  p_title text,
  p_author text default null,
  p_total_pages integer default null,
  p_pages_source text default 'open_library',
  p_locale text default 'pt',
  p_edition_key text default null,
  p_google_volume_id text default null,
  p_isbn text default null,
  p_first_publish_year integer default null,
  p_cover_id integer default null,
  p_cover_url text default null
)
returns void
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_cover_source text := case
    when p_cover_url like 'https://books.google%' or p_cover_url like 'https://books.googleusercontent%' then 'google_books'
    when p_cover_id is not null or p_cover_url like 'https://covers.openlibrary.org%' then 'open_library'
    else null
  end;
  v_metadata_source text := case
    when p_pages_source = 'user' then 'user'
    when p_pages_source = 'google_books' then 'google_books'
    else 'open_library'
  end;
  v_quality smallint := case
    when p_pages_source = 'user' then 40
    else 20
  end;
begin
  perform public.upsert_catalog_book(
    p_book_key := p_book_key,
    p_locale := coalesce(nullif(lower(btrim(coalesce(p_locale, ''))), ''), 'pt'),
    p_title := p_title,
    p_author := p_author,
    p_open_library_work_key := case when p_book_key ~ '^/works/[A-Za-z0-9_-]+$' then p_book_key else null end,
    p_open_library_edition_key := p_edition_key,
    p_google_volume_id := p_google_volume_id,
    p_isbn := p_isbn,
    p_first_publish_year := p_first_publish_year,
    p_total_pages := p_total_pages,
    p_pages_source := p_pages_source,
    p_cover_id := p_cover_id,
    p_cover_url := p_cover_url,
    p_cover_source := v_cover_source,
    p_metadata_source := v_metadata_source,
    p_quality_score := v_quality
  );
end;
$$;

revoke all on function public.upsert_catalog_book_user_pages(
  text, text, text, integer, text, text, text, text, text, integer, integer, text
) from public;
grant execute on function public.upsert_catalog_book_user_pages(
  text, text, text, integer, text, text, text, text, text, integer, integer, text
) to anon, authenticated;

-- Multilingual search RPC supporting ISBN lookup, accent-insensitive FTS, and trigram fallback
create or replace function public.search_catalog_books(
  p_query text default '',
  p_locale text default 'pt',
  p_page integer default 1,
  p_limit integer default 10
)
returns table (
  book_key text,
  open_library_work_key text,
  edition_key text,
  google_volume_id text,
  wikidata_qid text,
  title text,
  author text,
  isbn text,
  first_publish_year integer,
  total_pages integer,
  pages_source text,
  cover_id integer,
  cover_url text,
  publisher text,
  publish_date text,
  description text,
  subjects text[],
  matched_locale text,
  quality_score smallint,
  collection_id text,
  series_title text,
  series_position numeric(6, 2),
  last_seen_at timestamptz
)
language plpgsql
stable
security invoker
set search_path = public, extensions, pg_temp
as $$
declare
  v_locale text := case when lower(btrim(coalesce(p_locale, ''))) in ('pt', 'en', 'es') then lower(btrim(p_locale)) else 'pt' end;
  v_page integer := greatest(1, least(coalesce(p_page, 1), 50));
  v_limit integer := greatest(1, least(coalesce(p_limit, 10), 25));
  v_offset integer := (v_page - 1) * v_limit;
  v_raw_query text := btrim(coalesce(p_query, ''));
  v_clean_isbn text := upper(regexp_replace(v_raw_query, '[\s-]', '', 'g'));
  v_is_isbn boolean := v_clean_isbn ~ '^([0-9]{13}|[0-9]{9}[0-9X])$';
  v_norm_query text := public.catalog_normalize_text(v_raw_query);
  v_tsquery tsquery;
begin
  if v_is_isbn then
    return query
    select
      b.book_key,
      b.open_library_work_key,
      loc.open_library_edition_key as edition_key,
      loc.google_volume_id,
      b.wikidata_qid,
      coalesce(loc.title, b.canonical_title) as title,
      coalesce(loc.author, b.primary_author) as author,
      coalesce(loc.isbn, v_clean_isbn) as isbn,
      b.first_publish_year,
      coalesce(loc.total_pages, b.default_total_pages) as total_pages,
      coalesce(loc.pages_source, b.pages_source) as pages_source,
      coalesce(loc.cover_id, b.default_cover_id) as cover_id,
      coalesce(loc.cover_url, b.default_cover_url) as cover_url,
      loc.publisher,
      loc.publish_date,
      loc.description,
      coalesce(loc.subjects, '{}'::text[]) as subjects,
      coalesce(loc.locale, b.default_locale) as matched_locale,
      coalesce(loc.quality_score, 0::smallint) as quality_score,
      b.collection_id,
      b.series_title,
      b.series_position,
      b.last_seen_at
    from public.catalog_books b
    left join lateral (
      select l.*
      from public.catalog_book_locales l
      where l.book_key = b.book_key
      order by
        case when l.locale = v_locale then 0 when l.locale = 'en' then 1 else 2 end,
        l.quality_score desc,
        l.updated_at desc
      limit 1
    ) loc on true
    where b.book_key in (
      select i.book_key
      from public.catalog_book_identifiers i
      where i.identifier_type = 'isbn' and i.identifier_value = v_clean_isbn
      union
      select l2.book_key
      from public.catalog_book_locales l2
      where l2.isbn = v_clean_isbn
    )
    order by
      case when loc.locale = v_locale then 0 else 1 end,
      coalesce(loc.quality_score, 0) desc,
      b.last_seen_at desc
    limit v_limit offset v_offset;
    return;
  end if;

  if v_norm_query = '' then
    return query
    select
      b.book_key,
      b.open_library_work_key,
      loc.open_library_edition_key as edition_key,
      loc.google_volume_id,
      b.wikidata_qid,
      coalesce(loc.title, b.canonical_title) as title,
      coalesce(loc.author, b.primary_author) as author,
      loc.isbn,
      b.first_publish_year,
      coalesce(loc.total_pages, b.default_total_pages) as total_pages,
      coalesce(loc.pages_source, b.pages_source) as pages_source,
      coalesce(loc.cover_id, b.default_cover_id) as cover_id,
      coalesce(loc.cover_url, b.default_cover_url) as cover_url,
      loc.publisher,
      loc.publish_date,
      loc.description,
      coalesce(loc.subjects, '{}'::text[]) as subjects,
      coalesce(loc.locale, b.default_locale) as matched_locale,
      coalesce(loc.quality_score, 0::smallint) as quality_score,
      b.collection_id,
      b.series_title,
      b.series_position,
      b.last_seen_at
    from public.catalog_books b
    left join lateral (
      select l.*
      from public.catalog_book_locales l
      where l.book_key = b.book_key
      order by
        case when l.locale = v_locale then 0 when l.locale = 'en' then 1 else 2 end,
        l.quality_score desc,
        l.updated_at desc
      limit 1
    ) loc on true
    where coalesce(loc.cover_url, b.default_cover_url) is not null
       or coalesce(loc.cover_id, b.default_cover_id) is not null
    order by
      case when loc.locale = v_locale then 0 else 1 end,
      b.popularity_score desc,
      coalesce(loc.quality_score, 0) desc,
      b.last_seen_at desc
    limit v_limit offset v_offset;
    return;
  end if;

  v_tsquery := websearch_to_tsquery('simple', v_norm_query);

  return query
  select
    b.book_key,
    b.open_library_work_key,
    loc.open_library_edition_key as edition_key,
    loc.google_volume_id,
    b.wikidata_qid,
    coalesce(loc.title, b.canonical_title) as title,
    coalesce(loc.author, b.primary_author) as author,
    loc.isbn,
    b.first_publish_year,
    coalesce(loc.total_pages, b.default_total_pages) as total_pages,
    coalesce(loc.pages_source, b.pages_source) as pages_source,
    coalesce(loc.cover_id, b.default_cover_id) as cover_id,
    coalesce(loc.cover_url, b.default_cover_url) as cover_url,
    loc.publisher,
    loc.publish_date,
    loc.description,
    coalesce(loc.subjects, '{}'::text[]) as subjects,
    coalesce(loc.locale, b.default_locale) as matched_locale,
    coalesce(loc.quality_score, 0::smallint) as quality_score,
    b.collection_id,
    b.series_title,
    b.series_position,
    b.last_seen_at
  from public.catalog_books b
  left join lateral (
    select l.*
    from public.catalog_book_locales l
    where l.book_key = b.book_key
    order by
      case when l.locale = v_locale then 0 when l.locale = 'en' then 1 else 2 end,
      l.quality_score desc,
      l.updated_at desc
    limit 1
  ) loc on true
  where b.search_vector @@ v_tsquery
     or (char_length(v_norm_query) >= 3 and extensions.similarity(b.search_text, v_norm_query) >= 0.25)
     or (char_length(v_norm_query) between 2 and 12 and b.search_text like '%' || v_norm_query || '%')
  order by
    (
      case when public.catalog_normalize_text(coalesce(loc.title, b.canonical_title)) = v_norm_query then 100 else 0 end
      + case when public.catalog_normalize_text(coalesce(loc.title, b.canonical_title)) like v_norm_query || '%' then 40 else 0 end
      + case when loc.locale = v_locale then 25 else 0 end
      + case when coalesce(loc.cover_url, b.default_cover_url) is not null or coalesce(loc.cover_id, b.default_cover_id) is not null then 12 else 0 end
      + least(coalesce(loc.quality_score, 0), 100) * 0.2
      + ts_rank_cd(b.search_vector, v_tsquery) * 30
      + extensions.similarity(b.search_text, v_norm_query) * 20
    ) desc,
    b.last_seen_at desc
  limit v_limit offset v_offset;
end;
$$;

revoke all on function public.search_catalog_books(text, text, integer, integer) from public;
grant execute on function public.search_catalog_books(text, text, integer, integer) to anon, authenticated, service_role;

-- Backfill existing open_library_books into the multilingual catalog
insert into public.catalog_books (
  book_key,
  open_library_work_key,
  canonical_title,
  primary_author,
  first_publish_year,
  default_locale,
  default_cover_id,
  default_cover_url,
  default_total_pages,
  pages_source,
  collection_id,
  series_title,
  series_position,
  search_text,
  created_at,
  updated_at,
  last_seen_at
)
select
  ol.work_key,
  ol.work_key,
  ol.title,
  ol.author,
  ol.first_publish_year,
  'pt',
  ol.cover_id,
  case when ol.cover_id is not null then 'https://covers.openlibrary.org/b/id/' || ol.cover_id || '-M.jpg?default=false' else null end,
  ol.total_pages,
  ol.pages_source,
  ol.collection_id,
  ol.series_title,
  ol.series_position,
  public.catalog_normalize_text(concat_ws(' ', ol.title, ol.author, ol.series_title, ol.isbn)),
  ol.created_at,
  ol.updated_at,
  ol.last_seen_at
from public.open_library_books ol
on conflict (book_key) do nothing;

insert into public.catalog_book_locales (
  book_key,
  locale,
  title,
  author,
  cover_id,
  cover_url,
  cover_source,
  isbn,
  open_library_edition_key,
  total_pages,
  pages_source,
  metadata_source,
  quality_score,
  updated_at
)
select
  ol.work_key,
  'pt',
  ol.title,
  ol.author,
  ol.cover_id,
  case when ol.cover_id is not null then 'https://covers.openlibrary.org/b/id/' || ol.cover_id || '-M.jpg?default=false' else null end,
  case when ol.cover_id is not null then 'open_library' else null end,
  case
    when upper(regexp_replace(coalesce(ol.isbn, ''), '[\s-]', '', 'g')) ~ '^([0-9]{13}|[0-9]{9}[0-9X])$'
      then upper(regexp_replace(ol.isbn, '[\s-]', '', 'g'))
    else null
  end,
  ol.edition_key,
  ol.total_pages,
  case when ol.total_pages is not null then ol.pages_source else null end,
  'open_library',
  (
    10
    + case when ol.cover_id is not null then 15 else 0 end
    + case when ol.total_pages is not null then 10 else 0 end
    + case when ol.isbn is not null then 10 else 0 end
  )::smallint,
  ol.updated_at
from public.open_library_books ol
on conflict (book_key, locale) do nothing;

insert into public.catalog_book_identifiers (identifier_type, identifier_value, book_key, locale)
select
  'isbn',
  upper(regexp_replace(ol.isbn, '[\s-]', '', 'g')),
  ol.work_key,
  'pt'
from public.open_library_books ol
where ol.isbn is not null
  and upper(regexp_replace(ol.isbn, '[\s-]', '', 'g')) ~ '^([0-9]{13}|[0-9]{9}[0-9X])$'
on conflict (identifier_type, identifier_value) do nothing;

insert into public.catalog_book_identifiers (identifier_type, identifier_value, book_key, locale)
select
  'ol_edition',
  ol.edition_key,
  ol.work_key,
  'pt'
from public.open_library_books ol
where ol.edition_key is not null
on conflict (identifier_type, identifier_value) do nothing;

insert into public.catalog_book_identifiers (identifier_type, identifier_value, book_key, locale)
select
  'isbn',
  ed.isbn,
  ed.work_key,
  null
from public.open_library_catalog_editions ed
where exists (select 1 from public.catalog_books cb where cb.book_key = ed.work_key)
on conflict (identifier_type, identifier_value) do nothing;

-- Keep catalog_books in sync whenever legacy open_library_books receives writes from older app builds or user page edits
create or replace function public.sync_open_library_book_to_catalog()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_cover_url text := case
    when new.cover_id is not null and new.cover_id > 0
      then 'https://covers.openlibrary.org/b/id/' || new.cover_id || '-M.jpg?default=false'
    else null
  end;
begin
  perform public.upsert_catalog_book(
    p_book_key := new.work_key,
    p_locale := 'pt',
    p_title := new.title,
    p_author := new.author,
    p_open_library_work_key := new.work_key,
    p_open_library_edition_key := new.edition_key,
    p_isbn := new.isbn,
    p_first_publish_year := new.first_publish_year,
    p_total_pages := new.total_pages,
    p_pages_source := new.pages_source,
    p_cover_id := new.cover_id,
    p_cover_url := v_cover_url,
    p_cover_source := case when v_cover_url is not null then 'open_library' else null end,
    p_metadata_source := case when new.pages_source = 'user' then 'user' else 'open_library' end,
    p_quality_score := case when new.pages_source = 'user' then 40 else 15 end
  );
  return new;
end;
$$;

drop trigger if exists open_library_books_sync_catalog_trigger on public.open_library_books;
create trigger open_library_books_sync_catalog_trigger
  after insert or update on public.open_library_books
  for each row
  execute function public.sync_open_library_book_to_catalog();
