begin;
alter table public.sticker_packs add column if not exists campaign_id text;
alter table public.room_decor_catalog add column if not exists campaign_id text;

create table public.user_seasonal_claims (
  user_id uuid not null references auth.users(id) on delete cascade,
  campaign_id text not null check (campaign_id = 'natal-2026'),
  claimed_at timestamptz not null default now(),
  primary key (user_id, campaign_id)
);
alter table public.user_seasonal_claims enable row level security;
create policy "Read own seasonal gifts" on public.user_seasonal_claims
  for select to authenticated using ((select auth.uid()) = user_id);
grant select on public.user_seasonal_claims to authenticated;
revoke insert, update, delete on public.user_seasonal_claims from anon, authenticated;

create function public.claim_christmas_gift()
returns setof public.user_seasonal_claims
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception using errcode = '42501', message = 'Entre na sua conta para resgatar.'; end if;
  insert into public.user_seasonal_claims(user_id, campaign_id)
    values (auth.uid(), 'natal-2026') on conflict do nothing;
  return query select * from public.user_seasonal_claims
    where user_id = auth.uid() and campaign_id = 'natal-2026';
end;
$$;
revoke all on function public.claim_christmas_gift() from public, anon;
grant execute on function public.claim_christmas_gift() to authenticated;

-- Keep the existing sync/revision RPC. Clients that would erase the gift must update first.
create function public.protect_seasonal_gifts()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  owned boolean;
  included boolean;
begin
  if auth.uid() is not null and new.user_id is distinct from auth.uid() then
    raise exception using errcode = '42501', message = 'Esta biblioteca pertence a outra conta.';
  end if;
  select exists(select 1 from public.user_seasonal_claims
    where user_id = new.user_id and campaign_id = 'natal-2026') into owned;
  select exists(select 1 from jsonb_array_elements(
    case when jsonb_typeof(new.snapshot->'stickerRedemptions') = 'array'
      then new.snapshot->'stickerRedemptions' else '[]'::jsonb end
  ) as item where item->>'targetType' = 'seasonal' and item->>'packId' = 'natal-2026') into included;
  if owned and not included then
    raise exception using errcode = 'PT426', message = 'Atualize o Nookly para sincronizar o presente de Natal.';
  end if;
  if included and not owned then
    raise exception using errcode = '42501', message = 'Resgate o presente na sua conta antes de sincronizá-lo.';
  end if;
  return new;
end;
$$;
create trigger protect_seasonal_gifts before insert or update on public.user_library_backups
  for each row execute function public.protect_seasonal_gifts();

insert into public.sticker_packs(id, name, genres, campaign_id)
  values ('natal-2026', 'Natal no seu cantinho', '{}', 'natal-2026');

insert into public.sticker_symbols(id, pack_id, label, asset_key) values
('natal-2026/book', 'natal-2026', 'Livro com laço', 'natal-2026/book'),
('natal-2026/star', 'natal-2026', 'Estrela de Natal', 'natal-2026/star'),
('natal-2026/bell', 'natal-2026', 'Sino com laço', 'natal-2026/bell'),
('natal-2026/holly', 'natal-2026', 'Ramo natalino', 'natal-2026/holly'),
('natal-2026/cocoa', 'natal-2026', 'Chocolate quente', 'natal-2026/cocoa'),
('natal-2026/candy-cane', 'natal-2026', 'Bengala doce', 'natal-2026/candy-cane'),
('natal-2026/santa-hat', 'natal-2026', 'Gorro de Natal', 'natal-2026/santa-hat'),
('natal-2026/stocking', 'natal-2026', 'Meia de Natal', 'natal-2026/stocking');

insert into public.room_decor_catalog(model_id, name, collection_name, genres, credit_cost, placement, asset_key, bounds, campaign_id) values
('christmas-reading-tree', 'Pinheiro de leitura', 'Natal no seu cantinho', '{}', 0, 'support', 'christmas-reading-tree', '{"min": [-0.14674080908298492, 0.0, -0.14674080908298492], "max": [0.14674080908298492, 0.5450000166893005, 0.14674080908298492]}'::jsonb, 'natal-2026'),
('christmas-wrapped-gift', 'Presente com laço', 'Natal no seu cantinho', '{}', 0, 'support', 'christmas-wrapped-gift', '{"min": [-0.1513645052909851, 0.0, -0.13686448335647583], "max": [0.1513645052909851, 0.2664218544960022, 0.13686448335647583]}'::jsonb, 'natal-2026'),
('christmas-snow-globe', 'Globo de neve', 'Natal no seu cantinho', '{}', 0, 'support', 'christmas-snow-globe', '{"min": [-0.1479320377111435, 0.0, -0.1479320228099823], "max": [0.1479320377111435, 0.32999998331069946, 0.1479320228099823]}'::jsonb, 'natal-2026');
commit;
