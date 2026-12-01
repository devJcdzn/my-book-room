-- Literary objects and free supports. Assets stay bundled with the app.
create table public.room_decor_catalog (
  model_id text primary key,
  name text not null,
  collection_name text not null,
  genres text[] not null default '{}',
  credit_cost integer not null check (credit_cost between 0 and 1),
  placement text not null check (placement in ('floor', 'wall', 'support')),
  asset_key text not null,
  bounds jsonb not null
);
alter table public.room_decor_catalog enable row level security;
create policy "Read room decoration catalog" on public.room_decor_catalog for select to anon, authenticated using (true);
grant select on public.room_decor_catalog to anon, authenticated;

insert into public.room_decor_catalog(model_id, name, collection_name, genres, credit_cost, placement, asset_key, bounds) values
('study-clasp-book', 'Livro com fecho', 'Estudo encantado', array['fantasy']::text[], 1, 'support', 'study-clasp-book', '{"min": [-0.17746610939502716, 0, -0.22196611762046814], "max": [0.19696611166000366, 0.10846612602472305, 0.22196611762046814]}'::jsonb),
('study-ink-quill', 'Tinteiro com pena', 'Estudo encantado', array['fantasy']::text[], 1, 'support', 'study-ink-quill', '{"min": [-0.09181836992502213, 0, -0.09181836992502213], "max": [0.1561160832643509, 0.4829844534397125, 0.09181836992502213]}'::jsonb),
('study-reading-candle', 'Vela de estudo', 'Estudo encantado', array['fantasy']::text[], 1, 'support', 'study-reading-candle', '{"min": [-0.12380073219537735, 0, -0.12380073219537735], "max": [0.12380073219537735, 0.36399948596954346, 0.12380073219537735]}'::jsonb),
('mare-amphora', 'Ânfora com faixa geométrica', 'Maré mitológica', array['fantasy']::text[], 1, 'support', 'mare-amphora', '{"min": [-0.15751725435256958, 0, -0.12118718773126602], "max": [0.15751725435256958, 0.33576977252960205, 0.12118718773126602]}'::jsonb),
('mare-spiral-shell', 'Concha espiral sobre apoio', 'Maré mitológica', array['fantasy']::text[], 1, 'support', 'mare-spiral-shell', '{"min": [-0.15696612000465393, 0, -0.10196612775325775], "max": [0.15696612000465393, 0.24998128414154053, 0.10196612775325775]}'::jsonb),
('mare-stone-pedestal', 'Pedestal de pedra canelado', 'Maré mitológica', array['fantasy']::text[], 1, 'floor', 'mare-stone-pedestal', '{"min": [-0.26196610927581787, 0, -0.26196610927581787], "max": [0.26196610927581787, 0.7219660878181458, 0.26196610927581787]}'::jsonb),
('archive-magnifier', 'Lupa sobre envelopes', 'Arquivo de mistérios', array['mystery']::text[], 1, 'support', 'archive-magnifier', '{"min": [-0.1819661259651184, 0, -0.12696611881256104], "max": [0.1819661259651184, 0.07494097948074341, 0.17751947045326233]}'::jsonb),
('archive-pocket-watch', 'Relógio de bolso em suporte', 'Arquivo de mistérios', array['mystery']::text[], 1, 'support', 'archive-pocket-watch', '{"min": [-0.16998299956321716, 0, -0.08196613937616348], "max": [0.1519661247730255, 0.2407081574201584, 0.08196612447500229]}'::jsonb),
('archive-city-map', 'Quadro com mapa abstrato', 'Arquivo de mistérios', array['mystery']::text[], 1, 'wall', 'archive-city-map', '{"min": [-0.3269661068916321, -0.3489771783351898, -0.001966124167665839], "max": [0.3269661068916321, 0.3489771783351898, 0.08099999278783798]}'::jsonb),
('horror-web-book', 'Livro com teia em relevo', 'Terror de papel', array['horror']::text[], 1, 'support', 'horror-web-book', '{"min": [-0.1519661247730255, 0, -0.20196612179279327], "max": [0.1519661247730255, 0.09749999642372131, 0.20196612179279327]}'::jsonb),
('horror-ceramic-pumpkin', 'Abóbora cerâmica', 'Terror de papel', array['horror']::text[], 1, 'support', 'horror-ceramic-pumpkin', '{"min": [-0.1138249933719635, 0, -0.1138249933719635], "max": [0.1138249933719635, 0.20926597714424133, 0.11397106945514679]}'::jsonb),
('horror-dry-tree', 'Árvore seca em vaso', 'Terror de papel', array['horror']::text[], 1, 'floor', 'horror-dry-tree', '{"min": [-0.282380074262619, 0, -0.17182736098766327], "max": [0.2920447289943695, 0.9633549451828003, 0.17182736098766327]}'::jsonb),
('side-table-support', 'Mesa lateral', 'Apoios', array[]::text[], 0, 'floor', 'side-table-support', '{"min": [-0.3269661068916321, 0, -0.2769661247730255], "max": [0.3269661068916321, 0.5735137462615967, 0.2769661247730255]}'::jsonb),
('low-shelf-support', 'Estante baixa', 'Apoios', array[]::text[], 0, 'floor', 'low-shelf-support', '{"min": [-0.601966142654419, 0, -0.22696612775325775], "max": [0.6019660830497742, 0.9001123905181885, 0.22696611285209656]}'::jsonb);

-- The existing revision RPC remains authoritative; reject older snapshot writers.
create or replace function public.protect_sticker_credit_version()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare
  previous_version numeric := case when jsonb_typeof(old.snapshot->'stickerCreditVersion') = 'number' then (old.snapshot->>'stickerCreditVersion')::numeric else 0 end;
  incoming_version numeric := case when jsonb_typeof(new.snapshot->'stickerCreditVersion') = 'number' then (new.snapshot->>'stickerCreditVersion')::numeric else 0 end;
  previous_room numeric := case when jsonb_typeof(old.snapshot#>'{roomLayout,version}') = 'number' then (old.snapshot#>>'{roomLayout,version}')::numeric else 0 end;
  incoming_room numeric := case when jsonb_typeof(new.snapshot#>'{roomLayout,version}') = 'number' then (new.snapshot#>>'{roomLayout,version}')::numeric else 0 end;
begin
  if (previous_version >= 1 and incoming_version < previous_version) or (previous_room >= 3 and incoming_room < previous_room) then
    raise exception using errcode = 'PT426', message = 'Atualize o Nookly para sincronizar créditos e objetos da sala.';
  end if;
  return new;
end;
$$;
