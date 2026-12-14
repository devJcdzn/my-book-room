alter table public.android_beta_waitlist
  add column preference_access_token_hash text,
  add column preference_access_token_expires_at timestamptz,
  add column preference_access_link_sent_at timestamptz,
  add column preference_access_link_attempted_at timestamptz,
  add constraint android_beta_waitlist_preference_access_token_hash_unique
    unique (preference_access_token_hash);
