-- Protect credit and redemption history from clients that still write the legacy format.
-- This runs for RPC and direct table updates, under the existing backup revision rules.
create or replace function public.protect_sticker_credit_version()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  previous_version numeric := case when jsonb_typeof(old.snapshot->'stickerCreditVersion') = 'number'
    then (old.snapshot->>'stickerCreditVersion')::numeric else 0 end;
  incoming_version numeric := case when jsonb_typeof(new.snapshot->'stickerCreditVersion') = 'number'
    then (new.snapshot->>'stickerCreditVersion')::numeric else 0 end;
begin
  if previous_version >= 1 and incoming_version < previous_version then
    raise exception using errcode = 'PT426', message = 'Atualize o Nookly para sincronizar os créditos de stickers.';
  end if;
  return new;
end;
$$;

create trigger protect_sticker_credit_version
before update of snapshot on public.user_library_backups
for each row execute function public.protect_sticker_credit_version();
