alter table public.push_installations
  add column likes_enabled boolean not null default false,
  add column follows_enabled boolean not null default false,
  add column social_since timestamptz;
create index push_social_owner on public.push_installations(user_id,last_seen_at desc) where expo_token is not null;

create function public.register_community_installation(p_id uuid,p_hash text,p_user uuid,p_token text,
  p_platform text,p_timezone text,p_touch boolean,p_monthly boolean,p_likes boolean,p_follows boolean)
returns void language plpgsql set search_path=pg_catalog as $$
begin
  perform public.register_push_installation(p_id,p_hash,p_user,p_token,p_platform,p_timezone,p_touch);
  update public.push_installations set monthly_enabled=p_monthly,
    social_since=case when likes_enabled<>p_likes or follows_enabled<>p_follows
      then now() else coalesce(social_since,now()) end,
    likes_enabled=p_likes, follows_enabled=p_follows where installation_id=p_id;
end $$;
revoke all on function public.register_community_installation from public,anon,authenticated;
grant execute on function public.register_community_installation to service_role;

alter table public.notification_deliveries
  drop constraint notification_deliveries_kind_check,
  drop constraint notification_deliveries_period_check,
  add constraint notification_period check (
    (kind='monthly-retrospective' and period ~ '^\d{4}-(0[1-9]|1[0-2])$')
    or (kind in ('follow','room','like') and period ~ '^[a-f0-9-]{36}(:[a-f0-9-]{36})?$'));
create index follows_recent on nookly.follows(created);
create index likes_recent on nookly.likes(created);
create index room_likes_recent on nookly.room_likes(created);

-- Only the scheduled worker may consume a single-use dispatch id.
alter table public.notification_dispatch_config add column community_job uuid;
create function public.claim_community_push(job uuid) returns setof public.notification_deliveries
language plpgsql security definer set search_path=nookly,pg_catalog as $$
declare cutoff timestamptz := now()-interval '10 minutes';
begin
  update public.notification_dispatch_config set community_job=null where community_job=job;
  if not found then raise exception 'invalid job'; end if;
  return query
  with events as (
    select 'follow' kind, actor,target,created,actor::text period from follows where created>cutoff
    union all select 'room',actor,target,created,actor::text from room_likes where created>cutoff
    union all select 'like',l.actor,p.owner,l.created,l.actor||':'||p.id
      from likes l join posts p on p.id=l.post where l.created>cutoff and not p.removed
  )
  insert into public.notification_deliveries(user_id,kind,period,installation_id,token,status)
  select e.target,e.kind,e.period,d.installation_id,d.expo_token,'sending'
  from events e
  join profiles recipient on recipient.id=e.target and recipient.visible and not recipient.suspended
  join profiles sender on sender.id=e.actor and sender.chosen and not sender.suspended
  join lateral (select * from public.push_installations where user_id=e.target and expo_token is not null
    order by last_seen_at desc,installation_id limit 1) d on true
  where e.actor<>e.target and e.created>=d.social_since
    and case when e.kind='follow' then d.follows_enabled else d.likes_enabled end
    and not exists(select from blocks where (actor=e.actor and target=e.target) or (actor=e.target and target=e.actor))
    and not exists(select from public.notification_deliveries n where n.user_id=e.target and n.kind=e.kind and n.period=e.period)
  order by e.created limit 100 on conflict do nothing returning *;
end $$;
revoke all on function public.claim_community_push from public,anon,authenticated;
grant execute on function public.claim_community_push to service_role;

-- Independent of monthly Wrapped. Only send a job id, never device tokens or profile data.
select cron.schedule('nookly-community-push','* * * * *',$job$
  with tick as (
    update public.notification_dispatch_config set community_job=gen_random_uuid()
    where exists(select from nookly.follows where created>now()-interval '10 minutes')
       or exists(select from nookly.room_likes where created>now()-interval '10 minutes')
       or exists(select from nookly.likes where created>now()-interval '10 minutes')
       or exists(select from public.notification_deliveries where status='accepted' and updated_at<now()-interval '15 minutes')
    returning community_job
  )
  select net.http_post(url:='https://hsvkqzpkmxntfejzoyka.supabase.co/functions/v1/push-notifications',
    body:=jsonb_build_object('action','community','job',community_job),timeout_milliseconds:=40000) from tick;
$job$);
