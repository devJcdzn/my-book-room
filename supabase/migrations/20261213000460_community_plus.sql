-- Match sync-entitlements, including grace periods and lifetime purchases.
create function nookly.active_plus(entitlement jsonb)
returns boolean language plpgsql stable set search_path = pg_catalog as $$
begin
  if nullif(entitlement->>'product_identifier', '') is null or not (entitlement ? 'expires_date') then
    return false;
  end if;
  return coalesce(
    coalesce(entitlement->>'grace_period_expires_date', entitlement->>'expires_date')::timestamptz > now(),
    entitlement->'expires_date' = 'null'::jsonb
  );
exception when invalid_datetime_format or datetime_field_overflow then
  return false;
end;
$$;

create or replace view nookly.people as
select p.id, p.name, p.avatar, p.visible,
  case when p.visible then u.username end as handle,
  case when p.visible then p.bio end as bio,
  nookly.active_plus(e.production->'Nookly Pro') as "isPlus"
from nookly.profiles p
join public.profile_usernames u on u.user_id = p.id
left join public.purchase_entitlements e on e.user_id = p.id
where nookly.allowed(p.id);
