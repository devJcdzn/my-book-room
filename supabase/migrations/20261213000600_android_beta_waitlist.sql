create table if not exists public.android_beta_waitlist (
  id bigint generated always as identity primary key,
  email text not null,
  email_normalized text generated always as (lower(btrim(email))) stored,
  source text not null default 'landing_android',
  created_at timestamptz not null default now(),
  discord_notified_at timestamptz,
  constraint android_beta_waitlist_email_format
    check (
      char_length(btrim(email)) between 3 and 254
      and email = lower(btrim(email))
      and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    ),
  constraint android_beta_waitlist_source_check
    check (char_length(btrim(source)) between 1 and 64),
  constraint android_beta_waitlist_email_normalized_unique
    unique (email_normalized)
);

create index if not exists android_beta_waitlist_created_at_idx
  on public.android_beta_waitlist (created_at asc, id asc);

alter table public.android_beta_waitlist enable row level security;

revoke all on table public.android_beta_waitlist from public, anon, authenticated;
grant select, insert, update on table public.android_beta_waitlist to service_role;
