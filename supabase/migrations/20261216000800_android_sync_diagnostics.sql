-- One latest state per account and flow. No payloads or device identifiers.
create table nookly.android_sync_diagnostics (
  user_id uuid not null references auth.users(id) on delete cascade,
  flow text not null,
  stage text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, flow)
);
alter table nookly.android_sync_diagnostics enable row level security;
revoke all on nookly.android_sync_diagnostics from public, anon, authenticated;

create function public.report_android_sync(account uuid, flow_name text, stage_name text)
returns void language plpgsql security definer set search_path=pg_catalog as $$
begin
  if auth.uid() is null or auth.uid() is distinct from account then raise exception 'unavailable'; end if;
  if flow_name not in ('backup','push','reminders','community') or stage_name not in (
    'ok','conflict','offline','module','identity','permission','denied','undetermined','unavailable',
    'disabled','detach','token','session','register','persist','schedule','publish',
    'abrir os dados deste aparelho','validar a conta','ler o backup da conta','comparar as versões da biblioteca',
    'preparar fotos locais','enviar fotos da sala','enviar foto de perfil','enviar texturas dos livros',
    'salvar biblioteca','registrar confirmação local','remover fotos substituídas'
  ) then raise exception 'invalid diagnostic'; end if;
  insert into nookly.android_sync_diagnostics(user_id,flow,stage) values(account,flow_name,stage_name)
  on conflict (user_id,flow) do update set stage=excluded.stage,updated_at=now();
end $$;
revoke all on function public.report_android_sync(uuid,text,text) from public,anon;
grant execute on function public.report_android_sync(uuid,text,text) to authenticated;
