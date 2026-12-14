-- Keep discovery separate from the public room, feed and full profile.
create function public.community_directory(action text, args jsonb) returns jsonb
language plpgsql security definer set search_path=nookly,pg_catalog as $$
declare
  me uuid := auth.uid();
  term text := lower(left(trim(coalesce(args->>'query','')),80));
  result jsonb;
begin
  if me is null or args->>'account' is distinct from me::text
    or not exists(select from profiles where id=me and chosen and not suspended)
    or action not in ('search','profile') then raise exception 'unavailable'; end if;

  select jsonb_agg(entry order by username) into result from (
    select u.username, case when p.visible then to_jsonb(p) else
      jsonb_build_object('id',p.id,'visible',false,'name',p.name,'avatar',p.avatar,
                         'handle',u.username,'bio',r.bio) end entry
    from people p join profiles r on r.id=p.id
    join public.profile_usernames u on u.user_id=p.id
    where r.chosen and case when action='profile' then p.id=(args->>'target')::uuid
      else p.id<>me and (p.visible or term<>'') and strpos(lower(u.username||' '||p.name),term)>0 end
    order by u.username limit 30 offset greatest(0,(args->>'offset')::int)
  ) matches;
  if action='search' then return coalesce(result,'[]'); end if;
  if result is null then raise exception 'unavailable'; end if;
  if (result#>>'{0,visible}')::boolean then return public.community_profile('profile',args); end if;
  return result->0;
end $$;
revoke all on function public.community_directory(text,jsonb) from public,anon;
grant execute on function public.community_directory(text,jsonb) to authenticated;

create or replace function public.community_avatar(path text) returns boolean language sql stable
security definer set search_path=nookly,pg_catalog as $$
  select exists(select from profiles where id=auth.uid() and chosen and not suspended)
    and exists(select from profiles p where p.chosen and p.avatar=path
      and path like p.id::text||'/%' and allowed(p.id))
$$;
