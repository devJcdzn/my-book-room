begin;

alter table nookly.profiles add column welcomed boolean not null default false;
alter table nookly.posts drop constraint posts_kind_check,
  add constraint posts_kind_check check (kind in ('start','session','completion','room','welcome'));

-- Preserve the existing RPC and its authorization checks. Filter before pagination.
do $$
declare
  original text := pg_get_functiondef('nookly.community(text,jsonb)'::regprocedure);
  revised text;
begin
  revised := replace(original, $old$if action='publish' then$old$, $new$if action='publish' then
    if args->>'kind'='welcome' or args->>'source'='system:welcome' then
      raise exception 'reserved event';
    end if;$new$);
  if revised = original then raise exception 'unexpected publish function'; end if;
  original := revised;
  revised := replace(original, 'select * from timeline t
      where (other is null or t.owner=other)', $new$select t.*,
        case when t.kind='welcome' then (select profile_theme from profiles where id=t.owner) end as "profileTheme"
      from timeline t
      where (other is null or t.owner=other)
      and (t.kind <> 'welcome' or args->>'welcomes'='true')$new$);
  if revised = original then raise exception 'unexpected timeline function'; end if;
  execute revised;
end $$;

-- The flag survives deletion of posts on privatization or moderation.
create function nookly.welcome_reader() returns trigger
language plpgsql set search_path=nookly,pg_catalog as $$
begin
  if new.chosen and new.visible and not new.suspended and not new.welcomed then
    new.welcomed := true;
    insert into posts(owner,source,kind,body)
    values(new.id,'system:welcome','welcome','{}');
  end if;
  return new;
end $$;
create trigger welcome_reader before update of visible,chosen on nookly.profiles
for each row execute function nookly.welcome_reader();

-- Existing public readers receive a greeting, without claiming a signup date.
with eligible as (
  update nookly.profiles set welcomed=true
  where chosen and visible and not suspended and not welcomed returning id
)
insert into nookly.posts(owner,source,kind,body,created)
select e.id,'system:welcome','welcome','{"legacy":true}',coalesce(r.published_at,now())
from eligible e left join public.shared_rooms r on r.user_id=e.id;
commit;
