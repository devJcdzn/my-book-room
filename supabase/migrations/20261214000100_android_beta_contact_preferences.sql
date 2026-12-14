alter table public.android_beta_waitlist
  add column invite_channel text,
  add column social_handle text,
  add column invite_preference_at timestamptz,
  add column preference_token_hash text,
  add column preference_discord_notified_at timestamptz,
  add column email_confirmation_sent_at timestamptz,
  add column email_confirmation_id text,
  add constraint android_beta_waitlist_invite_channel_check
    check (invite_channel is null or invite_channel in ('whatsapp', 'x', 'instagram')),
  add constraint android_beta_waitlist_social_handle_check
    check (
      (invite_channel is null and social_handle is null)
      or (invite_channel = 'whatsapp' and social_handle is null)
      or (
        invite_channel = 'x'
        and social_handle is not null
        and social_handle ~ '^[A-Za-z0-9_]{1,15}$'
      )
      or (
        invite_channel = 'instagram'
        and social_handle is not null
        and social_handle ~ '^[A-Za-z0-9_]([A-Za-z0-9._]{0,28}[A-Za-z0-9_])?$'
        and social_handle !~ '\.\.'
      )
    ),
  add constraint android_beta_waitlist_preference_token_hash_unique
    unique (preference_token_hash);

create index android_beta_waitlist_email_followup_idx
  on public.android_beta_waitlist (created_at asc, id asc)
  where invite_channel is null and email_confirmation_sent_at is null;
