-- A completion can retain the original session's body after the events merge.
create function nookly.clear_withdrawn_session_text() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.body := new.body - 'sessionName' - 'sessionNote' - 'sessionColor' - 'sessionAccent';
  return new;
end;
$$;

create trigger clear_withdrawn_session_text
before update of body on nookly.posts
for each row when (old.body ? 'sessionId' and not (new.body ? 'sessionId'))
execute function nookly.clear_withdrawn_session_text();
