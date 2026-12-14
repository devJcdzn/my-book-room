begin;

create index reports_actor_post_idx on nookly.reports(actor, post) where post is not null;
create index posts_owner_recent_idx on nookly.posts(owner, created desc, id desc) where not removed;

-- Reuse timeline visibility and moderation rules. No book, avatar or post payloads.
create function public.community_feed_check(action text, args jsonb) returns jsonb
language plpgsql stable security definer set search_path=nookly,pg_catalog as $$
declare
  me uuid := auth.uid();
  following boolean := coalesce((args->>'following')::boolean,false);
begin
  if me is null or me is distinct from (args->>'account')::uuid or not exists (
    select from profiles where id=me and chosen and not suspended
  ) then raise exception 'unavailable'; end if;

  return (
    with eligible as not materialized (
      select t.id,t.created from timeline t
      where not following or exists(select from follows where actor=me and target=t.owner)
    )
    select jsonb_build_object(
      'latest', (select id from eligible order by created desc,id desc limit 1),
      'hidden', array(select value::uuid from jsonb_array_elements_text(args->'ids')
                      where not exists(select from eligible where id=value::uuid))
    )
  );
end $$;
revoke all on function public.community_feed_check(text,jsonb) from public,anon;
grant execute on function public.community_feed_check(text,jsonb) to authenticated;
commit;
