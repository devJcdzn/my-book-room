create table public.purchase_entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  production jsonb not null default '{}'::jsonb,
  sandbox jsonb not null default '{}'::jsonb,
  checked_at timestamptz not null
);

alter table public.purchase_entitlements enable row level security;
revoke all on public.purchase_entitlements from anon, authenticated;
grant select (user_id, production, checked_at) on public.purchase_entitlements to authenticated;
grant select, insert, update on public.purchase_entitlements to service_role;
create policy "Read own purchase entitlements" on public.purchase_entitlements
  for select to authenticated using (auth.uid() = user_id);

create function public.reconcile_purchase_entitlements(
  account_id uuid, production_data jsonb, sandbox_data jsonb, observed_at timestamptz
) returns void language sql set search_path = '' as $$
  insert into public.purchase_entitlements (user_id, production, sandbox, checked_at)
  values (account_id, production_data, sandbox_data, observed_at)
  on conflict (user_id) do update set
    production = excluded.production,
    sandbox = excluded.sandbox,
    checked_at = excluded.checked_at
  where purchase_entitlements.checked_at < excluded.checked_at;
$$;
revoke all on function public.reconcile_purchase_entitlements(uuid, jsonb, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.reconcile_purchase_entitlements(uuid, jsonb, jsonb, timestamptz) to service_role;
