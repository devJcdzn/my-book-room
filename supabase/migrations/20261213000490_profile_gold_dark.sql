alter table nookly.profiles
  drop constraint profiles_profile_theme_check,
  add constraint profiles_profile_theme_check
    check (profile_theme in ('default','gold','goldDark','night','bound','notebook'));
