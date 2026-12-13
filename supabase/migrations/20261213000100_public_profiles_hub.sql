begin;

-- Older clients may still send an independent listing preference.
create function nookly.match_profile_listing() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  new.listed := new.visible;
  return new;
end $$;

create trigger match_profile_listing before insert or update on nookly.profiles
for each row execute function nookly.match_profile_listing();

update nookly.profiles set listed = visible where listed <> visible;
update public.shared_rooms r set is_listed = true
from nookly.profiles p where p.id = r.user_id and p.visible and not r.is_listed;

commit;
