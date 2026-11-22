-- Run in a transaction with the notification migration installed; all fixtures roll back.
begin;
select set_config('test.push_user_a', gen_random_uuid()::text, true);
select set_config('test.push_user_b', gen_random_uuid()::text, true);
select set_config('test.push_installation', gen_random_uuid()::text, true);
insert into auth.users(id) values(current_setting('test.push_user_a')::uuid), (current_setting('test.push_user_b')::uuid);
select public.register_push_installation(current_setting('test.push_installation')::uuid, 'proof', current_setting('test.push_user_a')::uuid, 'ExpoPushToken[test]', 'ios', 'America/Sao_Paulo', true);
do $$ begin
  begin
    perform public.register_push_installation(current_setting('test.push_installation')::uuid, 'wrong', current_setting('test.push_user_b')::uuid, 'ExpoPushToken[test]', 'ios', 'UTC', true);
    raise exception 'Wrong proof was accepted';
  exception when insufficient_privilege then null; end;
  begin
    perform public.register_push_installation(gen_random_uuid(), 'other', current_setting('test.push_user_b')::uuid, 'ExpoPushToken[test]', 'ios', 'UTC', true);
    raise exception 'Token was stolen by another account';
  exception when insufficient_privilege then null; end;
end $$;
select public.register_push_installation(current_setting('test.push_installation')::uuid, 'proof', current_setting('test.push_user_b')::uuid, 'ExpoPushToken[test]', 'ios', 'UTC', true);
-- A delayed logout from A must not detach B's registration.
update public.push_installations set user_id = null, monthly_enabled = false where installation_id = current_setting('test.push_installation')::uuid and user_id = current_setting('test.push_user_a')::uuid;
do $$ begin
  assert (select user_id = current_setting('test.push_user_b')::uuid from public.push_installations where installation_id = current_setting('test.push_installation')::uuid), 'Transfer lost its owner';
  assert not (select enabled from public.notification_dispatch_config where id), 'Dispatcher was enabled';
  assert not (select active from cron.job where jobname = 'nookly-monthly-retrospective'), 'Cron was enabled';
end $$;
insert into public.notification_deliveries(user_id,period,installation_id,token,status)
values(current_setting('test.push_user_b')::uuid, '2026-10', current_setting('test.push_installation')::uuid, 'ExpoPushToken[test]', 'sending');
do $$ begin
  begin
    insert into public.notification_deliveries(user_id,period,installation_id,token,status)
    values(current_setting('test.push_user_b')::uuid, '2026-10', current_setting('test.push_installation')::uuid, 'ExpoPushToken[test]', 'sending');
    raise exception 'Duplicate monthly delivery accepted';
  exception when unique_violation then null; end;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('test.push_user_a'), true);
do $$ begin
  assert (select count(installation_id) = 0 from public.push_installations), 'RLS exposed another owner';
  begin
    perform secret_hash from public.push_installations;
    raise exception 'Client read an installation secret';
  exception when insufficient_privilege then null; end;
  begin
    perform expo_token from public.push_installations;
    raise exception 'Client read a push token';
  exception when insufficient_privilege then null; end;
  begin
    update public.push_installations set user_id = current_setting('test.push_user_a')::uuid;
    raise exception 'Client changed ownership';
  exception when insufficient_privilege then null; end;
  begin
    perform public.register_push_installation(gen_random_uuid(), 'proof', current_setting('test.push_user_a')::uuid, 'ExpoPushToken[stolen]', 'ios', 'UTC', true);
    raise exception 'Client called the privileged registration function';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', current_setting('test.push_user_b'), true);
do $$ begin
  assert (select count(installation_id) = 1 from public.push_installations), 'Owner could not read metadata';
end $$;
reset role;
rollback;
