-- Run in a disposable database with the Nookly migrations.
begin;
do $$
declare
  edition text;
  a uuid:=gen_random_uuid();
  b uuid:=gen_random_uuid();
  pa jsonb;
  pb jsonb;
  args jsonb;
  event jsonb;
  item uuid;
begin
  insert into auth.users(id,email) values(a,a||'@example.org'),(b,b||'@example.org');
  insert into public.profile_usernames(user_id,username) values(a,'a'||left(a::text,8)),(b,'b'||left(b::text,8));
  perform set_config('request.jwt.claim.sub',a::text,true);
  args:=jsonb_build_object('account',a,'name','Ana','bio','');
  pa:=public.community('init',args);
  assert not (pa->>'visible')::boolean;
  args:=args||jsonb_build_object('period',pa->>'period','enabled',true,'bio','','listed',false,'progress',false,
    'books',(select jsonb_agg(jsonb_build_object('id',i,'title','Livro '||i,'author','Autor','status','reading','currentPage',50)) from generate_series(1,150)i),
    'room','{"includeProgress":false,"bookCount":0,"snapshot":{},"featuredCovers":[]}'::jsonb);
  args:=jsonb_set(args,'{books,0}',(args#>'{books,0}')||'{"roomId":"book-1","scan":{"cover":"scan1"}}'::jsonb)
    ||'{"frames":{"piece-1":"photo1"}}'::jsonb;
  pa:=public.community_profile('settings',args||jsonb_build_object('banner',a||'/cover.jpg','featured',jsonb_build_array('3','1')));
  assert (select is_listed from public.shared_rooms where user_id=a);
  args:=args||jsonb_build_object('period',pa->>'period');
  event:=args||'{"source":"session:s","kind":"session","body":{"book":{"id":"1","title":"Duna","author":"Frank"},"sessionId":"s","pages":12}}'::jsonb;
  perform public.community('publish',event);
  perform public.community('publish',event);
  event:=args||'{"source":"completion:1","kind":"completion","sessionId":"s","reviewKey":"/works/OL123W","body":{"book":{"id":"1","title":"Duna","author":"Frank"},"rating":4.5,"review":"Bom"}}'::jsonb;
  perform public.community('publish',event);
  perform public.community('publish',event);
  assert (public.community('feed',args||jsonb_build_object('target',a))#>>'{0,body,pages}')='12';
  assert (select author_name from public.recent_community_book_reviews('/works/OL123W'))='Ana';
  perform set_config('request.jwt.claim.sub',b::text,true);
  pb:=jsonb_build_object('account',b,'name','Bia','target',a,'enabled',true);
  pa:=public.community('init',pb);
  perform public.community('settings',pb||jsonb_build_object('period',pa->>'period','enabled',false,'bio','','listed',false,'progress',false));
  assert public.community_media('room-photos',a||'/photo1.jpg');
  assert public.community_media('book-textures',a||'/scan1.jpg');
  assert not public.community_media('room-photos',a||'/private.jpg');
  assert public.community_profile('room',pb)#>>'{scans,book-1,cover}'='scan1';
  assert public.community_profile('profile',pb)->>'isPlus'='false';
  insert into public.purchase_entitlements(user_id,checked_at,production,sandbox)
    values(a,now(),'{"nookly.collection.observatory":{"product_identifier":"room","expires_date":null}}',
      '{"Nookly Pro":{"product_identifier":"test","expires_date":null}}');
  assert public.community_profile('profile',pb)->>'isPlus'='false';
  update public.purchase_entitlements set production=jsonb_build_object('Nookly Pro',
    jsonb_build_object('product_identifier','monthly','expires_date',now()+interval '1 day')) where user_id=a;
  assert public.community_profile('profile',pb)->>'isPlus'='true';
  assert public.community('feed',pb)#>>'{0,person,isPlus}'='true';
  assert not (public.community('profile',pb) ? 'production');
  assert not nookly.active_plus('{"product_identifier":"monthly","expires_date":"2020-01-01"}');
  assert nookly.active_plus('{"product_identifier":"monthly","expires_date":"2020-01-01","grace_period_expires_date":"2099-01-01"}');
  assert nookly.active_plus('{"product_identifier":"lifetime","expires_date":null}');
  assert not nookly.active_plus('{"product_identifier":"monthly","expires_date":"invalid"}');
  update public.purchase_entitlements set production='{}' where user_id=a;
  assert public.community_profile('profile',pb)->>'isPlus'='false';
  perform public.community('follow',pb);
  assert (public.community('profile',pb)->>'following')::boolean;
  assert (public.community('profile',pb)->>'count')::int=150;
  assert public.community_banner(a||'/cover.jpg');
  assert public.community_profile('profile',pb)#>>'{featured,0,id}'='3';
  assert public.community_profile('profile',pb)->>'profileTheme'='default';
  foreach edition in array array['night','bound','notebook','gold','goldDark','default'] loop
    perform set_config('request.jwt.claim.sub',a::text,true);
    perform public.community_profile('sync',args||jsonb_build_object('profileTheme',edition));
    perform public.community_profile('sync',args);
    perform set_config('request.jwt.claim.sub',b::text,true);
    assert public.community_profile('profile',pb)->>'profileTheme'=edition;
  end loop;
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform public.community_profile('settings', args||'{"libraryVisible":false,"pagesRead":7500}'::jsonb);
  perform public.community('sync',args);
  perform set_config('request.jwt.claim.sub',b::text,true);
  assert public.community_profile('profile',pb)->>'pages'='7500';
  assert public.community_profile('profile',pb)->>'libraryVisible'='false';
  assert public.community('room',pb)->'displayedBooks'='[]'::jsonb;
  assert not public.community_media('book-textures',a||'/scan1.jpg');
  assert not exists(select from nookly.books where owner=a);
  begin
    perform public.community('books',pb);
    raise exception 'hidden library exposed';
  exception when others then if sqlerrm<>'unavailable' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',a::text,true);
  pa:=public.community_profile('settings',args||'{"libraryVisible":true,"librarySelection":"favorites","publishedLibrary":"favorites","books":[]}'::jsonb);
  assert pa->>'library_selection'='favorites';
  begin
    perform public.community('sync',args);
    raise exception 'accepted stale full library';
  exception when others then if sqlerrm<>'stale_library_selection' then raise; end if; end;
  assert not exists(select from nookly.books where owner=a);
  perform public.community_profile('settings',args||'{"libraryVisible":false}'::jsonb);
  assert public.community('init',args)->>'library_selection'='favorites';
  perform public.community_profile('settings',args||'{"libraryVisible":true,"librarySelection":"main"}'::jsonb);
  perform set_config('request.jwt.claim.sub',b::text,true);
  assert public.community_profile('profile',pb)->>'pages'='7500';
  assert (public.community('profile',pb)->>'progress')::boolean is false;
  assert not ((public.community('books',pb)->0) ?| array['status','currentPage']);
  assert public.community('room',pb)->>'code'='a'||left(a::text,8);
  assert jsonb_array_length(public.community('feed',pb||'{"following":true}'))=1;
  assert jsonb_array_length(public.community('books',pb||'{"query":"Livro 150"}'))=1;
  assert jsonb_array_length(public.community('feed',pb))=1;
  item:=(public.community('feed',pb)->0->>'id')::uuid;
  perform public.community('like',pb||jsonb_build_object('post',item));
  perform public.community('room_like',pb);
  perform public.community('report',pb||jsonb_build_object('post',item,'reason','Spam'));
  assert jsonb_array_length(public.community('feed',pb))=0;
  perform set_config('request.jwt.claim.sub',a::text,true);
  assert jsonb_array_length(public.community('notifications',args))=3;
  assert (public.community('visitors',args||jsonb_build_object('target',a))#>>'{0,name}')='Bia';
  assert (public.community('visitors',args||jsonb_build_object('target',a))#>>'{0,handle}') is null;
  perform public.community('withdraw_session',args||'{"sessionId":"s"}');
  assert (public.community('feed',args||jsonb_build_object('target',a))#>>'{0,body,pages}') is null;
  assert not has_function_privilege('anon','public.community(text,jsonb)','execute');
  assert not has_schema_privilege('authenticated','nookly','usage');
  perform public.community('settings',args||'{"enabled":false}');
  assert not public.community_media('room-photos',a||'/photo1.jpg');
  assert not exists(select from public.recent_community_book_reviews('/works/OL123W'));
  assert not exists(select from public.shared_rooms where user_id=a);
  assert exists(select from nookly.follows where actor=b and target=a);
  pa:=public.community('init',args);
  perform public.community('settings',args||jsonb_build_object('period',pa->>'period'));
  assert jsonb_array_length(public.community('feed',args||jsonb_build_object('target',a)))=0;
  begin
    perform public.community('publish',event);
    raise exception 'accepted stale event';
  exception when others then if sqlerrm<>'stale_period' then raise; end if; end;
  perform public.community('block',args||jsonb_build_object('target',b));
  assert not nookly.allowed(b);
  perform set_config('request.jwt.claim.sub',b::text,true);
  assert not public.community_banner(a||'/cover.jpg');
  assert not public.community_media('book-textures',a||'/scan1.jpg');
  assert not public.community_media('room-photos',a||'/photo1.jpg');
  perform set_config('request.jwt.claim.sub',a::text,true);
  update nookly.profiles set suspended=true where id=a;
  assert not exists(select from public.shared_rooms where user_id=a);
end $$;
rollback;
