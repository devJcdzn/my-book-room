begin;
-- Only the authenticated RPCs below expose social data.
create schema nookly;
revoke all on schema nookly from public, anon, authenticated;
create table nookly.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (length(name) between 1 and 50),
  bio text not null default '' check (length(bio)<=280),
  avatar text,
  chosen boolean not null default false,
  visible boolean not null default false,
  suspended boolean not null default false,
  period uuid not null default gen_random_uuid(),
  listed boolean not null default false,
  progress boolean not null default false
);
create table nookly.books (
  owner uuid references nookly.profiles on delete cascade,
  id text,
  book jsonb not null check (octet_length(book::text)<8192),
  primary key(owner,id)
);
create table nookly.follows (
  actor uuid references nookly.profiles on delete cascade,
  target uuid references nookly.profiles on delete cascade,
  created timestamptz default now(), primary key(actor,target), check(actor<>target)
);
create index on nookly.follows(target,created desc);
create table nookly.blocks (
  actor uuid references nookly.profiles on delete cascade,
  target uuid references nookly.profiles on delete cascade,
  primary key(actor,target), check(actor<>target)
);
create table nookly.posts (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references nookly.profiles on delete cascade,
  source text not null,
  kind text not null check(kind in ('start','session','completion','room')),
  body jsonb not null check(octet_length(body::text)<16384),
  created timestamptz not null default now(),
  removed boolean not null default false,
  unique(owner,source)
);
create index on nookly.posts(created desc,id desc);
create table nookly.likes (
  actor uuid references nookly.profiles on delete cascade,
  post uuid references nookly.posts on delete cascade,
  created timestamptz default now(), primary key(actor,post)
);
create index on nookly.likes(post);
create table nookly.room_likes (
  actor uuid references nookly.profiles on delete cascade,
  target uuid references nookly.profiles on delete cascade,
  created timestamptz default now(), primary key(actor,target)
);
create table nookly.reports (
  id uuid primary key default gen_random_uuid(),
  actor uuid references nookly.profiles on delete set null,
  target uuid references nookly.profiles on delete cascade,
  post uuid references nookly.posts on delete set null,
  reason text not null check(length(trim(reason)) between 1 and 500),
  created timestamptz default now(),
  reviewed boolean default false
);
create function nookly.allowed(other uuid) returns boolean language sql stable
set search_path = nookly,pg_catalog as $$
  select exists(select from profiles where id=other and not suspended)
    and not exists(select from blocks where (actor=auth.uid() and target=other)
      or (actor=other and target=auth.uid()))
$$;

-- Closing a profile revokes old links and queued posts, preserving follows.
create function nookly.close_profile() returns trigger language plpgsql
set search_path = nookly,pg_catalog as $$
begin
  if new.suspended then new.visible:=false; end if;
  if new.visible is distinct from old.visible or new.suspended is distinct from old.suspended
     or (new.chosen and not old.chosen) then
    new.period:=gen_random_uuid();
    if not new.visible then
      delete from public.shared_rooms where user_id=new.id;
      delete from books where owner=new.id;
      delete from posts where owner=new.id;
    end if;
  end if;
  return new;
end $$;
create trigger close_profile before update on nookly.profiles
for each row execute function nookly.close_profile();

-- Old clients must not bypass profile visibility.
revoke execute on function public.publish_shared_room(text,text,text,text,text,integer,integer,integer,boolean,boolean,jsonb,jsonb) from authenticated;
revoke execute on function public.unpublish_shared_room() from authenticated;

create function public.community_avatar(path text) returns boolean language sql stable
security definer set search_path=nookly,pg_catalog as $$
  select exists(select from profiles p where p.avatar=path and path like p.id::text||'/%'
    and allowed(p.id) and (p.visible or exists(select from follows where actor=p.id)
    or exists(select from likes where actor=p.id) or exists(select from room_likes where actor=p.id)))
$$;
revoke all on function public.community_avatar(text) from public,anon;
grant execute on function public.community_avatar(text) to authenticated;
create policy community_avatar_read on storage.objects for select to authenticated
using(bucket_id='profile-avatars' and public.community_avatar(name));

create view nookly.people as
select p.id,p.name,p.avatar,p.visible,
  case when p.visible then u.username end as handle,
  case when p.visible then p.bio end as bio
from nookly.profiles p join public.profile_usernames u on u.user_id=p.id
where nookly.allowed(p.id);

create view nookly.timeline as
select a.*,to_jsonb(p) as person,
  (select count(*) from nookly.likes l where l.post=a.id and nookly.allowed(l.actor)) as likes,
  exists(select from nookly.likes l where l.post=a.id and l.actor=auth.uid()) as liked
from nookly.posts a join nookly.people p on p.id=a.owner
where p.visible and not a.removed and not exists(
  select from nookly.reports r where r.actor=auth.uid() and r.post=a.id
);

-- Legacy reviews have no social source. Never infer their authors from a matching title.
alter table public.community_book_reviews add column social_source text;
revoke insert,update on public.community_book_reviews from authenticated;
grant insert(user_id,book_key,rating,review,published_at),update(user_id,book_key,rating,review,published_at)
  on public.community_book_reviews to authenticated;

create view nookly.readable_reviews as
select r.book_key,r.rating,r.review,r.published_at,
  case when auth.uid() is not null and r.social_source is not null then p.name end as author_name
from public.community_book_reviews r
left join nookly.posts a on a.owner=r.user_id and a.source=r.social_source
left join nookly.people p on p.id=r.user_id
where (r.social_source is null and not exists(select from nookly.profiles where id=r.user_id and suspended))
  or (p.visible and not a.removed and not exists(
    select from nookly.reports where actor=auth.uid() and post=a.id));

drop function public.recent_community_book_reviews(text);
create function public.recent_community_book_reviews(p_book_key text)
returns table(rating numeric,review text,published_at timestamptz,author_name text)
language sql stable security definer set search_path='' as $$
  select r.rating,r.review,r.published_at,r.author_name from nookly.readable_reviews r
    where book_key=p_book_key order by published_at desc limit 3
$$;
revoke all on function public.recent_community_book_reviews(text) from public;
grant execute on function public.recent_community_book_reviews(text) to anon,authenticated;
create or replace function public.community_book_review_summary(p_book_key text)
returns table(average_rating numeric, review_count bigint)
language sql stable security definer set search_path='' as $$
  select round(avg(r.rating),1),count(*) from nookly.readable_reviews r where book_key=p_book_key
$$;

-- Existing clients can still edit their own reviews. Reflect edits and withdrawals in the feed.
create function nookly.review_change() returns trigger language plpgsql security definer
set search_path=nookly,pg_catalog as $$
begin
  if old.social_source is not null then
    if tg_op='DELETE' then
      update posts set removed=true where owner=old.user_id and source=old.social_source;
    elsif new.social_source=old.social_source then
      update posts set body=body||jsonb_build_object('rating',new.rating,'review',new.review)
        where owner=old.user_id and source=old.social_source;
    end if;
  end if;
  return null;
end $$;
create trigger review_change after update or delete on public.community_book_reviews
for each row execute function nookly.review_change();

create function public.community(action text, args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=nookly,pg_catalog as $$
declare
  me uuid:=auth.uid();
  self profiles;
  other uuid:=(args->>'target')::uuid;
  item uuid:=(args->>'post')::uuid;
  page_start int:=greatest(0,(args->>'offset')::int);
  enabled boolean:=(args->>'enabled')::boolean;
  room jsonb:=args->'room';
  result jsonb;
  prior posts;
begin
  if me is null or me is distinct from (args->>'account')::uuid then raise exception 'account'; end if;
  if action='init' and not exists(select from profiles where id=me) then
    perform public.claim_profile_username(null);
    insert into profiles(id,name) values(me,coalesce(nullif(trim(args->>'name'),''),'Leitor(a)'))
      on conflict do nothing;
  end if;
  if action in ('settings','sync','publish','remove','withdraw_session','edit_session') then
    select * into self from profiles where id=me for update;
  else
    select * into self from profiles where id=me;
  end if;
  if self.id is null or self.suspended then raise exception 'unavailable'; end if;
  if action='init' then return to_jsonb(self); end if;
  if action in ('search','feed','profile','books','visitors','room','notifications','follow','like','room_like')
    and not self.chosen then raise exception 'choose_visibility'; end if;
  if action='publish' then
    if jsonb_typeof(args->'body') is distinct from 'object'
      or length(args->>'source') not between 1 and 512 then raise exception 'invalid event'; end if;
    if args->>'kind' in ('session','start','completion') and
      (jsonb_typeof(args#>'{body,book,title}') is distinct from 'string'
        or jsonb_typeof(args#>'{body,book,author}') is distinct from 'string') then
      raise exception 'invalid book';
    end if;
    if args->>'kind'='completion' and (
      jsonb_typeof(args#>'{body,rating}') is distinct from 'number'
      or coalesce(jsonb_typeof(args#>'{body,review}'),'null') not in ('string','null')) then
      raise exception 'invalid review';
    end if;
  end if;

  if action in ('settings','sync') then
    if self.period is distinct from (args->>'period')::uuid then raise exception 'stale_period'; end if;
    if action='settings' then
      update profiles set chosen=true,visible=enabled,bio=args->>'bio',
        progress=(args->>'progress')::boolean,listed=(args->>'listed')::boolean
        where id=me returning * into self;
    end if;
    update profiles set name=args->>'name',bio=args->>'bio',avatar=args->>'avatar' where id=me returning * into self;
    if self.visible then
      if room is null or jsonb_typeof(args->'books') is distinct from 'array'
        or (room->>'includeProgress')::boolean is distinct from self.progress then raise exception 'room'; end if;
      perform public.publish_shared_room(self.name,room->>'libraryName',room->>'themeId',
        room->>'wallPaletteId',room->>'floorPaletteId',(room->>'bookCount')::int,
        case when self.progress then (room->>'readingCount')::int else 0 end,
        case when self.progress then (room->>'completedCount')::int else 0 end,
        self.listed,self.progress,room->'featuredCovers',room->'snapshot');
      insert into books as b(owner,id,book)
        select me,v->>'id',case when self.progress then v else v-'status'-'currentPage' end
        from jsonb_array_elements(args->'books') v
        on conflict(owner,id) do update set book=excluded.book where b.book<>excluded.book;
      delete from books where owner=me and id not in
        (select v->>'id' from jsonb_array_elements(args->'books') v);
    end if;
    return to_jsonb(self);
  end if;

  if action='block' then
    if enabled then
      insert into blocks values(me,other) on conflict do nothing;
      delete from follows where (actor=me and target=other) or (actor=other and target=me);
    else delete from blocks where actor=me and target=other; end if;
  elsif action='blocked' then
    select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name)) into result
      from blocks b join profiles p on p.id=b.target where b.actor=me;
  elsif action='report' then
    if item is not null then select owner into other from timeline where id=item; end if;
    if other is null or other=me or not allowed(other) then raise exception 'unavailable'; end if;
    insert into reports(actor,target,post,reason) values(me,other,item,args->>'reason');
  elsif action='room_like' then
    if not exists(select from people where id=other and visible) then raise exception 'unavailable'; end if;
    if enabled then insert into room_likes(actor,target) values(me,other) on conflict do nothing;
    else delete from room_likes where actor=me and target=other; end if;
  elsif action='search' then
    select jsonb_agg(q) into result from (select * from people where visible and id<>me
      and strpos(lower(handle||' '||name),lower(left(coalesce(args->>'query',''),80)))>0
      order by handle limit 30 offset page_start) q;
  elsif action in ('profile','books','follow','visitors','room') then
    if not exists(select from people where id=other and visible) then raise exception 'unavailable'; end if;
    if action='room' then
      select snapshot into result from public.shared_rooms where user_id=other;
      if result is null then raise exception 'unavailable'; end if;
    elsif action='follow' then
      if enabled then insert into follows(actor,target) values(me,other) on conflict do nothing;
      else delete from follows where actor=me and target=other; end if;
    elsif action='profile' then
      select to_jsonb(p)||jsonb_build_object(
        'progress',(select progress from profiles where id=other),
        'following',exists(select from follows where actor=me and target=other),
        'liked',exists(select from room_likes where actor=me and target=other),
        'likes',(select count(*) from room_likes where target=other and allowed(actor)),
        'followers',(select count(*) from follows where target=other and allowed(actor)),
        'count',(select count(*) from books where owner=other))
        into result from people p where p.id=other;
    elsif action='visitors' then
      select jsonb_agg(q) into result from (select p.* from follows f join people p on p.id=f.actor
        where f.target=other order by f.created desc limit 30 offset page_start) q;
    else
      select jsonb_agg(q.book) into result from (select book from books where owner=other
        and strpos(lower((book->>'title')||' '||(book->>'author')),lower(coalesce(args->>'query','')))>0
        and (args->>'status' is null or book->>'status'=args->>'status')
        order by book->>'title',id limit 40 offset page_start) q;
    end if;
  elsif action='edit_session' then
    update posts set body=body||jsonb_build_object('pages',args->'pages','seconds',args->'seconds')
      where owner=me and not removed and body->>'sessionId'=args->>'sessionId';
  elsif action='withdraw_session' then
    update posts set body=body-'pages'-'seconds'-'sessionId',removed=removed or kind='session'
      where owner=me and body->>'sessionId'=args->>'sessionId';
  elsif action='publish' then
    if not self.visible or self.period is distinct from (args->>'period')::uuid then raise exception 'stale_period'; end if;
    -- Only a previously shared session may contribute pages or duration.
    if args->>'kind'='completion' and args->>'sessionId' is not null
      and not exists(select from posts where owner=me and source=args->>'source') then
      select * into prior from posts where owner=me and kind='session' and not removed
        and source='session:'||(args->>'sessionId') and body#>>'{book,id}'=args#>>'{body,book,id}';
      if found then
        update posts set source=args->>'source',kind='completion',body=prior.body||(args->'body')
          where id=prior.id;
      end if;
    end if;
    if args->>'kind'='session' then
      update posts set body=body||(args->'body') where owner=me and kind='completion'
        and body->>'sessionId'=args#>>'{body,sessionId}';
      if found then return '[]'::jsonb; end if;
    end if;
    if args->>'kind'='completion' and args->>'reviewKey' is not null then
      insert into public.community_book_reviews(user_id,book_key,rating,review,published_at,social_source)
        values(me,args->>'reviewKey',(args#>>'{body,rating}')::numeric,left(args#>>'{body,review}',2000),now(),args->>'source')
        on conflict(user_id,book_key) do update set social_source=excluded.social_source,rating=excluded.rating,review=excluded.review,published_at=excluded.published_at;
    end if;
    insert into posts(owner,source,kind,body) values(me,args->>'source',args->>'kind',args->'body')
      on conflict(owner,source) do update set body=posts.body||excluded.body,kind=excluded.kind;
  elsif action='remove' then
    update posts set removed=true where owner=me and (id=item or source=args->>'source');
  elsif action='feed' then
    select jsonb_agg(q) into result from (select * from timeline t
      where (other is null or t.owner=other)
      and (not coalesce((args->>'following')::boolean,false) or exists(
        select from follows where actor=me and target=t.owner))
      and (args->>'before' is null or (t.created,t.id)<((args->>'before')::timestamptz,(args->>'cursor')::uuid))
      order by created desc,id desc limit 20) q;
  elsif action='like' then
    if enabled then insert into likes(actor,post) select me,id from timeline where id=item on conflict do nothing;
    else delete from likes where actor=me and post=item; end if;
  elsif action='notifications' then
    select jsonb_agg(q) into result from (
      select n.*,to_jsonb(p) as person from (
        select actor,created,'follow' as kind,null::uuid as post from follows where target=me
        union all
        select actor,created,'room',null::uuid from room_likes where target=me and actor<>me
        union all
        select l.actor,l.created,'like',l.post from likes l join timeline t on t.id=l.post
          where t.owner=me and l.actor<>me
      ) n join people p on n.actor=p.id order by n.created desc limit 30 offset page_start
    ) q;
  else raise exception 'invalid action';
  end if;
  return coalesce(result,'[]'::jsonb);
end $$;
revoke all on function public.community(text,jsonb) from public,anon;
grant execute on function public.community(text,jsonb) to authenticated;
commit;
