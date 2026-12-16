-- Privacy can change even while a device is resolving its library backup.
create function public.community_visibility(account uuid, expected_period uuid, enabled boolean)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  result jsonb;
begin
  if enabled is null or account is distinct from auth.uid() then
    raise exception 'unavailable';
  end if;
  -- Existing profile triggers rotate the period, revoke old posts/links and handle welcomes.
  update nookly.profiles as p set chosen = true, visible = enabled
    where p.id = account and not p.suspended and p.period = expected_period
    returning to_jsonb(p) into result;
  if not found then raise exception 'unavailable'; end if;
  return result;
end $$;
revoke all on function public.community_visibility(uuid,uuid,boolean) from public, anon;
grant execute on function public.community_visibility(uuid,uuid,boolean) to authenticated;
