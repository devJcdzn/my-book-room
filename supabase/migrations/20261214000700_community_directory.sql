-- Keep discovery separate from the public room, feed and full profile.
create or replace function public.community_directory(action text, args jsonb) returns jsonb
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
    select u.username, case when r.chosen and r.visible then to_jsonb(p) else
      jsonb_build_object('id',u.user_id,'visible',false,'name',coalesce(r.name,u.username),
                         'avatar',r.avatar,'handle',u.username,'bio',coalesce(r.bio,'')) end entry
    from public.profile_usernames u
    left join profiles r on r.id=u.user_id
    left join people p on p.id=r.id
    -- A reserved handle may predate Community. Never read auth metadata for it.
    where (r.id is null or p.id is not null)
      and case when action='profile' then u.user_id=(args->>'target')::uuid
      else u.user_id<>me and ((r.chosen and r.visible) or term<>'')
        and strpos(lower(u.username||' '||coalesce(r.name,'')),term)>0 end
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
    and exists(select from profiles p where p.avatar=path
      and path like p.id::text||'/%' and allowed(p.id))
$$;
