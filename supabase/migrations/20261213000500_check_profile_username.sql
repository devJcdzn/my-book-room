create or replace function public.check_profile_username(requested text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  owner_email text;
  candidate text;
begin
  if owner_id is null then
    raise exception 'Authentication required';
  end if;
  candidate := lower(btrim(coalesce(requested, '')));
  if candidate !~ '^[a-z0-9_]{3,20}$' then
    return false;
  end if;
  select email into owner_email from auth.users where id = owner_id;
  return not exists (
    select 1 from public.profile_usernames where username = candidate and user_id <> owner_id
  ) and not exists (
    select 1 from public.username_reservations where username = candidate and email is distinct from lower(owner_email)
  );
end;
$$;

revoke all on function public.check_profile_username(text) from public, anon;
grant execute on function public.check_profile_username(text) to authenticated;
