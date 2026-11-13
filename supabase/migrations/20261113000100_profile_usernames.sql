create table public.profile_usernames (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$')
);
alter table public.profile_usernames enable row level security;
revoke all on public.profile_usernames from public, anon, authenticated;

create function public.claim_profile_username(requested text default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  owner_email text;
  base text;
  candidate text;
  suffix integer := 0;
begin
  if owner_id is null then raise exception 'Authentication required'; end if;
  perform pg_catalog.pg_advisory_xact_lock(724311);
  select email into owner_email from auth.users where id = owner_id;
  if requested is null then
    select username into candidate from public.profile_usernames where user_id = owner_id;
    if found then return candidate; end if;
    select username into base from public.username_reservations where email = lower(owner_email);
    base := coalesce(base, left(regexp_replace(lower(split_part(coalesce(owner_email, ''), '@', 1)), '[^a-z0-9_]', '', 'g'), 20));
    if length(base) < 3 then base := 'leitor'; end if;
  else
    base := lower(btrim(requested));
    if base !~ '^[a-z0-9_]{3,20}$' then raise exception 'Invalid username' using errcode = '22023'; end if;
  end if;
  candidate := base;
  while exists (select 1 from public.profile_usernames where username = candidate and user_id <> owner_id)
     or exists (select 1 from public.username_reservations where username = candidate and email is distinct from lower(owner_email))
  loop
    if requested is not null then raise exception 'Username unavailable' using errcode = '23505'; end if;
    suffix := suffix + 1;
    candidate := left(base, 19 - length(suffix::text)) || '_' || suffix;
  end loop;
  insert into public.profile_usernames values (owner_id, candidate)
    on conflict (user_id) do update set username = excluded.username;
  return candidate;
end;
$$;
revoke all on function public.claim_profile_username(text) from public, anon;
grant execute on function public.claim_profile_username(text) to authenticated;
