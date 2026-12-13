create table if not exists public.shared_rooms (
  user_id uuid primary key references auth.users(id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 50),
  library_name text not null default '' check (char_length(library_name) <= 32),
  theme_id text not null default 'isometric' check (
    theme_id in ('isometric', 'botanic', 'atelier', 'library', 'observatory', 'teahouse')
  ),
  wall_palette_id text not null default 'warm-cream' check (char_length(wall_palette_id) between 1 and 40),
  floor_palette_id text not null default 'golden-oak' check (char_length(floor_palette_id) between 1 and 40),
  book_count integer not null default 0 check (book_count between 0 and 100),
  reading_count integer not null default 0 check (reading_count between 0 and 100),
  completed_count integer not null default 0 check (completed_count between 0 and 100),
  is_listed boolean not null default false,
  include_progress boolean not null default true,
  featured_covers jsonb not null default '[]'::jsonb check (
    jsonb_typeof(featured_covers) = 'array'
    and jsonb_array_length(featured_covers) <= 4
    and octet_length(featured_covers::text) <= 4096
  ),
  snapshot jsonb not null check (
    jsonb_typeof(snapshot) = 'object'
    and octet_length(snapshot::text) <= 262144
  ),
  published_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists shared_rooms_listed_updated_idx
  on public.shared_rooms (updated_at desc, handle)
  where is_listed = true;

create index if not exists shared_rooms_listed_theme_idx
  on public.shared_rooms (theme_id, updated_at desc, handle)
  where is_listed = true;

alter table public.shared_rooms enable row level security;
revoke all on table public.shared_rooms from public, anon, authenticated;

create or replace function public.sync_shared_room_handle()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.username is distinct from old.username then
    update public.shared_rooms
       set handle = new.username,
           snapshot = pg_catalog.jsonb_set(
             pg_catalog.jsonb_set(snapshot, '{code}', pg_catalog.to_jsonb(new.username), true),
             '{publicProfile,handle}',
             pg_catalog.to_jsonb(new.username),
             true
           ),
           updated_at = now()
     where user_id = new.user_id;
  end if;
  return new;
end;
$$;

drop trigger if exists profile_usernames_sync_shared_room on public.profile_usernames;
create trigger profile_usernames_sync_shared_room
  after update of username on public.profile_usernames
  for each row
  execute function public.sync_shared_room_handle();

create or replace function public.publish_shared_room(
  p_display_name text,
  p_library_name text,
  p_theme_id text,
  p_wall_palette_id text,
  p_floor_palette_id text,
  p_book_count integer,
  p_reading_count integer,
  p_completed_count integer,
  p_is_listed boolean,
  p_include_progress boolean,
  p_featured_covers jsonb,
  p_snapshot jsonb
)
returns table (
  handle text,
  is_listed boolean,
  include_progress boolean,
  published_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  owner_handle text;
  clean_display_name text := left(btrim(coalesce(p_display_name, '')), 50);
  clean_library_name text := left(btrim(coalesce(p_library_name, '')), 32);
  clean_theme text := coalesce(nullif(btrim(p_theme_id), ''), 'isometric');
  clean_wall text := left(coalesce(nullif(btrim(p_wall_palette_id), ''), 'warm-cream'), 40);
  clean_floor text := left(coalesce(nullif(btrim(p_floor_palette_id), ''), 'golden-oak'), 40);
  stamped_snapshot jsonb;
  now_ts timestamptz := now();
begin
  if owner_id is null then
    raise exception using errcode = '42501', message = 'Autenticação necessária para publicar seu cantinho.';
  end if;

  if char_length(clean_display_name) < 1 then
    clean_display_name := 'Leitor(a)';
  end if;

  if jsonb_typeof(p_snapshot) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'Snapshot da sala inválido.';
  end if;

  if octet_length(p_snapshot::text) > 262144 then
    raise exception using errcode = '22023', message = 'Snapshot da sala excede o limite de 256 KiB.';
  end if;

  if p_featured_covers is not null and jsonb_typeof(p_featured_covers) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'Capas em destaque inválidas.';
  end if;

  select u.username into owner_handle
    from public.profile_usernames u
   where u.user_id = owner_id;

  if owner_handle is null then
    owner_handle := public.claim_profile_username(null);
  end if;

  stamped_snapshot := pg_catalog.jsonb_set(
    pg_catalog.jsonb_set(
      pg_catalog.jsonb_set(
        p_snapshot,
        '{code}',
        pg_catalog.to_jsonb(owner_handle),
        true
      ),
      '{publishedAt}',
      pg_catalog.to_jsonb(to_char(now_ts at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
      true
    ),
    '{publicProfile}',
    pg_catalog.jsonb_build_object('displayName', clean_display_name, 'handle', owner_handle),
    true
  );

  insert into public.shared_rooms (
    user_id,
    handle,
    display_name,
    library_name,
    theme_id,
    wall_palette_id,
    floor_palette_id,
    book_count,
    reading_count,
    completed_count,
    is_listed,
    include_progress,
    featured_covers,
    snapshot,
    published_at,
    updated_at
  )
  values (
    owner_id,
    owner_handle,
    clean_display_name,
    clean_library_name,
    clean_theme,
    clean_wall,
    clean_floor,
    greatest(0, least(100, coalesce(p_book_count, 0))),
    greatest(0, least(100, coalesce(p_reading_count, 0))),
    greatest(0, least(100, coalesce(p_completed_count, 0))),
    coalesce(p_is_listed, false),
    coalesce(p_include_progress, true),
    coalesce(p_featured_covers, '[]'::jsonb),
    stamped_snapshot,
    now_ts,
    now_ts
  )
  on conflict (user_id) do update
    set handle = excluded.handle,
        display_name = excluded.display_name,
        library_name = excluded.library_name,
        theme_id = excluded.theme_id,
        wall_palette_id = excluded.wall_palette_id,
        floor_palette_id = excluded.floor_palette_id,
        book_count = excluded.book_count,
        reading_count = excluded.reading_count,
        completed_count = excluded.completed_count,
        is_listed = excluded.is_listed,
        include_progress = excluded.include_progress,
        featured_covers = excluded.featured_covers,
        snapshot = excluded.snapshot,
        updated_at = now_ts;

  return query
    select r.handle, r.is_listed, r.include_progress, r.published_at, r.updated_at
      from public.shared_rooms r
     where r.user_id = owner_id;
end;
$$;

revoke all on function public.publish_shared_room(
  text, text, text, text, text, integer, integer, integer, boolean, boolean, jsonb, jsonb
) from public, anon;
grant execute on function public.publish_shared_room(
  text, text, text, text, text, integer, integer, integer, boolean, boolean, jsonb, jsonb
) to authenticated;

create or replace function public.get_my_shared_room()
returns table (
  handle text,
  is_listed boolean,
  include_progress boolean,
  published_at timestamptz,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.handle, r.is_listed, r.include_progress, r.published_at, r.updated_at
    from public.shared_rooms r
   where r.user_id = auth.uid()
   limit 1;
$$;

revoke all on function public.get_my_shared_room() from public, anon;
grant execute on function public.get_my_shared_room() to authenticated;

create or replace function public.unpublish_shared_room()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null then
    raise exception using errcode = '42501', message = 'Autenticação necessária.';
  end if;

  delete from public.shared_rooms where user_id = owner_id;
  return found;
end;
$$;

revoke all on function public.unpublish_shared_room() from public, anon;
grant execute on function public.unpublish_shared_room() to authenticated;

create or replace function public.get_public_shared_room(p_handle text)
returns table (
  handle text,
  display_name text,
  library_name text,
  theme_id text,
  is_listed boolean,
  include_progress boolean,
  snapshot jsonb,
  published_at timestamptz,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  normalized text := lower(btrim(regexp_replace(coalesce(p_handle, ''), '^@+', '')));
begin
  if normalized !~ '^[a-z0-9_]{3,20}$' then
    return;
  end if;

  return query
    select
      r.handle,
      r.display_name,
      r.library_name,
      r.theme_id,
      r.is_listed,
      r.include_progress,
      r.snapshot,
      r.published_at,
      r.updated_at
    from public.shared_rooms r
    where r.handle = normalized
    limit 1;
end;
$$;

revoke all on function public.get_public_shared_room(text) from public;
grant execute on function public.get_public_shared_room(text) to anon, authenticated;

create or replace function public.list_public_shared_rooms(
  p_query text default null,
  p_theme_id text default null,
  p_limit integer default 12,
  p_offset integer default 0
)
returns table (
  handle text,
  display_name text,
  library_name text,
  theme_id text,
  wall_palette_id text,
  floor_palette_id text,
  book_count integer,
  reading_count integer,
  completed_count integer,
  featured_covers jsonb,
  published_at timestamptz,
  updated_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  clean_query text := nullif(lower(btrim(regexp_replace(coalesce(p_query, ''), '^@+', ''))), '');
  clean_theme text := nullif(lower(btrim(coalesce(p_theme_id, ''))), '');
  safe_limit integer := greatest(1, least(24, coalesce(p_limit, 12)));
  safe_offset integer := greatest(0, coalesce(p_offset, 0));
begin
  if clean_theme is not null
     and clean_theme not in ('isometric', 'botanic', 'atelier', 'library', 'observatory', 'teahouse')
  then
    clean_theme := null;
  end if;

  return query
    with filtered as (
      select r.*
        from public.shared_rooms r
       where r.is_listed = true
         and (clean_theme is null or r.theme_id = clean_theme)
         and (
           clean_query is null
           or r.handle like '%' || replace(replace(replace(clean_query, '\', '\\'), '%', '\%'), '_', '\_') || '%' escape '\'
           or lower(r.display_name) like '%' || replace(replace(replace(clean_query, '\', '\\'), '%', '\%'), '_', '\_') || '%' escape '\'
           or lower(r.library_name) like '%' || replace(replace(replace(clean_query, '\', '\\'), '%', '\%'), '_', '\_') || '%' escape '\'
         )
    ),
    counted as (
      select count(*) as total from filtered
    )
    select
      f.handle,
      f.display_name,
      f.library_name,
      f.theme_id,
      f.wall_palette_id,
      f.floor_palette_id,
      f.book_count,
      f.reading_count,
      f.completed_count,
      f.featured_covers,
      f.published_at,
      f.updated_at,
      c.total as total_count
    from filtered f
    cross join counted c
    order by f.updated_at desc, f.handle asc
    limit safe_limit
    offset safe_offset;
end;
$$;

revoke all on function public.list_public_shared_rooms(text, text, integer, integer) from public;
grant execute on function public.list_public_shared_rooms(text, text, integer, integer) to anon, authenticated;
