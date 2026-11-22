-- No sends are enabled by this migration. Production activation follows device validation.
create table public.push_installations (
  installation_id uuid primary key,
  secret_hash text not null,
  user_id uuid references auth.users(id) on delete cascade,
  expo_token text unique,
  platform text not null check (platform in ('ios', 'android')),
  timezone text not null,
  monthly_enabled boolean not null default false,
  last_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index push_installations_monthly on public.push_installations(user_id, last_seen_at desc) where monthly_enabled;
alter table public.push_installations enable row level security;
create policy "Own push installation metadata" on public.push_installations for select to authenticated using (user_id = auth.uid());
revoke all on public.push_installations from anon, authenticated;
grant select (installation_id, user_id, platform, timezone, monthly_enabled, last_seen_at, updated_at) on public.push_installations to authenticated;
grant all on public.push_installations to service_role;

create table public.notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null default 'monthly-retrospective' check (kind = 'monthly-retrospective'),
  period text not null check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  installation_id uuid not null references public.push_installations(installation_id) on delete cascade,
  token text not null,
  status text not null check (status in ('sending', 'accepted', 'delivered', 'retry', 'failed', 'unknown', 'skipped')),
  ticket_id text,
  attempts integer not null default 1,
  error_code text,
  next_attempt_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, kind, period)
);
alter table public.notification_deliveries enable row level security;
revoke all on public.notification_deliveries from anon, authenticated;
grant all on public.notification_deliveries to service_role;
create index notification_deliveries_receipts on public.notification_deliveries(updated_at) where status in ('accepted', 'sending', 'retry');

create table public.notification_dispatch_config (
  id boolean primary key default true check (id),
  enabled boolean not null default false
);
insert into public.notification_dispatch_config(id, enabled) values(true, false);
alter table public.notification_dispatch_config enable row level security;
revoke all on public.notification_dispatch_config from anon, authenticated;
grant all on public.notification_dispatch_config to service_role;

-- Serialize ownership/token changes; clients cannot mutate ownership directly.
create function public.register_push_installation(p_id uuid, p_hash text, p_user uuid, p_token text, p_platform text, p_timezone text, p_touch boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare existing public.push_installations;
begin
  perform pg_advisory_xact_lock(hashtextextended('push-installations', 0));
  select * into existing from public.push_installations where installation_id = p_id for update;
  if found and existing.secret_hash <> p_hash then raise exception 'Invalid installation proof' using errcode = '42501'; end if;
  if exists(select 1 from public.push_installations where expo_token = p_token and installation_id <> p_id and user_id is distinct from p_user) then
    raise exception 'Token belongs to another installation' using errcode = '42501';
  end if;
  update public.push_installations set expo_token = null, monthly_enabled = false where expo_token = p_token and installation_id <> p_id;
  insert into public.push_installations(installation_id, secret_hash, user_id, expo_token, platform, timezone, monthly_enabled)
    values(p_id, p_hash, p_user, p_token, p_platform, p_timezone, true)
    on conflict(installation_id) do update set user_id = p_user, expo_token = p_token, platform = p_platform, timezone = p_timezone,
      monthly_enabled = true, updated_at = now(), last_seen_at = case when p_touch or push_installations.user_id is distinct from p_user then now() else push_installations.last_seen_at end;
end $$;
revoke all on function public.register_push_installation(uuid, text, uuid, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.register_push_installation(uuid, text, uuid, text, text, text, boolean) to service_role;

-- Prepared, inactive cron. Vault secrets are configured at activation, never in source.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
do $$
declare job bigint;
begin
  select cron.schedule('nookly-monthly-retrospective', '*/15 * * * *', $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'nookly_notifications_url'),
      headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'nookly_notifications_cron_secret')),
      body := '{"action":"dispatch"}'::jsonb
    ) where (select enabled from public.notification_dispatch_config where id);
  $job$) into job;
  perform cron.alter_job(job, active := false);
end $$;
