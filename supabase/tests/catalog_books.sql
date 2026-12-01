begin;

select plan(18);

select has_table('public', 'catalog_books', 'cria a tabela canônica catalog_books');
select has_table('public', 'catalog_book_locales', 'cria a tabela de localizações catalog_book_locales');
select has_table('public', 'catalog_book_identifiers', 'cria a tabela de identificadores catalog_book_identifiers');

-- Popula obra multilíngue como service_role (como a Edge Function search-books faz)
set local role service_role;

select lives_ok(
  $$select public.upsert_catalog_book(
    p_book_key := '/works/OL9001W',
    p_locale := 'pt',
    p_title := 'O Problema dos 3 Corpos',
    p_author := 'Cixin Liu',
    p_open_library_work_key := '/works/OL9001W',
    p_google_volume_id := 'gb3corposBR',
    p_isbn := '9788556510204',
    p_isbns := array['9788556510204', '9780765377067'],
    p_first_publish_year := 2008,
    p_total_pages := 320,
    p_pages_source := 'google_books',
    p_cover_url := 'https://books.google.com/books/content?id=gb3corposBR&img=1&zoom=1',
    p_cover_source := 'google_books',
    p_publisher := 'Suma',
    p_description := 'Ficção científica chinesa premiada.',
    p_metadata_source := 'merged',
    p_quality_score := 85::smallint,
    p_extra_locales := '[{"locale":"en","title":"The Three-Body Problem","author":"Cixin Liu","isbn":"9780765377067","totalPages":400,"pagesSource":"open_library","metadataSource":"open_library","qualityScore":70}]'::jsonb
  )$$,
  'service_role consegue indexar obra multilíngue com pt e en'
);

select lives_ok(
  $$select public.upsert_catalog_book(
    p_book_key := '/works/OL9001W',
    p_locale := 'es',
    p_title := 'El problema de los tres cuerpos',
    p_author := 'Cixin Liu',
    p_isbn := '9788466659734',
    p_total_pages := 416,
    p_pages_source := 'google_books',
    p_metadata_source := 'google_books',
    p_quality_score := 80::smallint
  )$$,
  'adicionar localização es não sobrescreve pt ou en'
);

select is(
  (select count(*)::integer from public.catalog_book_locales where book_key = '/works/OL9001W'),
  3,
  'a obra possui as 3 localizações (pt, en, es)'
);

select lives_ok(
  $$select public.upsert_catalog_book(
    p_book_key := 'isbn:9786555871784',
    p_locale := 'pt',
    p_title := 'Tudo é rio',
    p_author := 'Carla Madeira',
    p_google_volume_id := 'tudoRioBR',
    p_isbn := '9786555871784',
    p_total_pages := 210,
    p_pages_source := 'google_books',
    p_cover_url := 'https://books.google.com/books/content?id=tudoRioBR&img=1&zoom=1',
    p_cover_source := 'google_books',
    p_metadata_source := 'google_books',
    p_quality_score := 82::smallint
  )$$,
  'indexa livro exclusivo do Google Books via chave isbn:'
);

-- Valida leitura pública, busca tolerante a acentos, busca cross-idioma e proteção RLS como anon
set local role anon;

select is(
  (select title from public.search_catalog_books('tudo e rio', 'pt', 1, 5) limit 1),
  'Tudo é rio',
  'busca sem acento encontra livro com acento no catálogo'
);

select is(
  (select title from public.search_catalog_books('Three-Body Problem', 'pt', 1, 5) limit 1),
  'O Problema dos 3 Corpos',
  'busca pelo título em inglês retorna o livro projetado em pt'
);

select is(
  (select title from public.search_catalog_books('O Problema dos 3 Corpos', 'es', 1, 5) limit 1),
  'El problema de los tres cuerpos',
  'busca pelo título em português retorna o livro projetado em es quando locale=es'
);

select is(
  (select book_key from public.search_catalog_books('978-65-5587-178-4', 'pt', 1, 5) limit 1),
  'isbn:9786555871784',
  'busca por ISBN formatado resolve pelo índice de identificadores'
);

select throws_ok(
  $$insert into public.catalog_books (book_key, canonical_title, primary_author)
    values ('gb:direct1234', 'Escrita direta', 'Teste')$$,
  '42501',
  null,
  'anon não escreve diretamente em catalog_books'
);

select throws_ok(
  $$select public.upsert_catalog_book('/works/OL1W', 'pt', 'Invasão', 'Teste')$$,
  '42501',
  null,
  'anon não pode executar upsert_catalog_book diretamente'
);

select lives_ok(
  $$select public.upsert_catalog_book_user_pages(
    p_book_key := 'isbn:9786555871784',
    p_title := 'Tudo é rio',
    p_author := 'Carla Madeira',
    p_total_pages := 214,
    p_pages_source := 'user',
    p_locale := 'pt'
  )$$,
  'anon pode registrar correção local de páginas via RPC dedicada'
);

select is(
  (select total_pages from public.catalog_book_locales where book_key = 'isbn:9786555871784' and locale = 'pt'),
  214,
  'correção local de páginas atualiza o catálogo'
);

set local role service_role;

select lives_ok(
  $$select public.upsert_catalog_book(
    p_book_key := 'isbn:9786555871784',
    p_locale := 'pt',
    p_title := 'Tudo é rio',
    p_author := 'Carla Madeira',
    p_total_pages := 199,
    p_pages_source := 'google_books',
    p_quality_score := 90::smallint
  )$$,
  'atualização posterior externa roda sem erro'
);

select is(
  (select total_pages from public.catalog_book_locales where book_key = 'isbn:9786555871784' and locale = 'pt'),
  214,
  'atualização externa não sobrescreve páginas confirmadas pelo usuário'
);

select lives_ok(
  $$select public.upsert_catalog_book(
    p_book_key := 'gb:indieBook99',
    p_locale := 'pt',
    p_title := 'Livro Independente',
    p_author := 'Autora',
    p_google_volume_id := 'indieBook99',
    p_pages_source := 'google_books',
    p_metadata_source := 'google_books',
    p_quality_score := 50::smallint
  )$$,
  'aceita chave gb:<volumeId> quando não há ISBN nem Open Library'
);

select * from finish();
rollback;
