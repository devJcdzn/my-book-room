import assert from 'node:assert/strict';
import test from 'node:test';

import {
  cleanBookDisplayTitle,
  computeCollectionProgress,
  createBookSeriesService,
  deduplicateAndOrderCollectionItems,
  extractSeriesSignal,
  parseSeriesOrderNumber,
} from '../src/services/book-series';
import type { Book, BookCollection } from '../src/types/book';

const jsonResponse = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status });

test('parseSeriesOrderNumber converte números inteiros, decimais e algarismos romanos', () => {
  assert.equal(parseSeriesOrderNumber('1'), 1);
  assert.equal(parseSeriesOrderNumber('2.5'), 2.5);
  assert.equal(parseSeriesOrderNumber('III'), 3);
  assert.equal(parseSeriesOrderNumber('iv'), 4);
  assert.equal(parseSeriesOrderNumber('0'), undefined);
});

test('extractSeriesSignal detecta metadados de série da Open Library, subjects e padrões de título', () => {
  const fromEdition = extractSeriesSignal({
    title: 'A Sociedade do Anel',
    openLibrarySeries: ['O Senhor dos Anéis #1'],
  });
  assert.deepEqual(fromEdition, {
    collectionId: 'ol:o-senhor-dos-aneis',
    title: 'O Senhor dos Anéis',
    position: 1,
    positionLabel: 'Livro 1',
    source: 'open_library',
  });

  const fromSubject = extractSeriesSignal({
    title: 'Harry Potter e a Câmara Secreta',
    subjects: ['Fantasy', 'series:harry_potter'],
  });
  assert.equal(fromSubject?.collectionId, 'ol:harry-potter');
  assert.equal(fromSubject?.title, 'Harry Potter');

  const fromParenthetical = extractSeriesSignal({
    title: 'Duna (Crônicas de Duna, #1)',
  });
  assert.equal(fromParenthetical?.title, 'Crônicas de Duna');
  assert.equal(fromParenthetical?.position, 1);
  assert.equal(fromParenthetical?.positionLabel, 'Livro 1');

  const fromSubtitle = extractSeriesSignal({
    title: 'Trono de Vidro: Livro 2',
  });
  assert.equal(fromSubtitle?.title, 'Trono de Vidro');
  assert.equal(fromSubtitle?.position, 2);
});

test('cleanBookDisplayTitle remove sufixos redundantes da série mantendo o título limpo', () => {
  assert.equal(
    cleanBookDisplayTitle('A Sociedade do Anel (O Senhor dos Anéis, #1)', 'O Senhor dos Anéis'),
    'A Sociedade do Anel',
  );
  assert.equal(
    cleanBookDisplayTitle('O Senhor dos Anéis: As Duas Torres', 'O Senhor dos Anéis'),
    'As Duas Torres',
  );
});

test('deduplicateAndOrderCollectionItems mescla fontes, remove box/omnibus e ordena por volume', () => {
  const ordered = deduplicateAndOrderCollectionItems(
    [
      {
        itemKey: '/works/OL2W',
        title: 'As Duas Torres (O Senhor dos Anéis, #2)',
        author: 'J.R.R. Tolkien',
        workKey: '/works/OL2W',
        position: 2,
        firstPublishYear: 1954,
        source: 'open_library',
      },
      {
        itemKey: '/works/OL1W',
        title: 'A Sociedade do Anel',
        author: 'J.R.R. Tolkien',
        workKey: '/works/OL1W',
        wikidataQid: 'Q1',
        position: 1,
        firstPublishYear: 1954,
        source: 'wikidata',
      },
      {
        itemKey: 'isbn:9788595084759',
        title: 'A Sociedade do Anel',
        author: 'J.R.R. Tolkien',
        isbn: '9788595084759',
        coverUrl: 'https://example.com/cover1.jpg',
        totalPages: 576,
        position: 1,
        source: 'google_books',
      },
      {
        itemKey: 'gb:box',
        title: 'O Senhor dos Anéis - Box Trilogia Completa (3 livros)',
        author: 'J.R.R. Tolkien',
        source: 'google_books',
      },
    ],
    'O Senhor dos Anéis',
  );

  assert.equal(ordered.length, 2);
  assert.equal(ordered[0].position, 1);
  assert.equal(ordered[0].title, 'A Sociedade do Anel');
  assert.equal(ordered[0].workKey, '/works/OL1W');
  assert.equal(ordered[0].coverUrl, 'https://example.com/cover1.jpg');
  assert.equal(ordered[0].totalPages, 576);
  assert.equal(ordered[0].source, 'combined');
  assert.equal(ordered[1].position, 2);
  assert.equal(ordered[1].title, 'As Duas Torres');
});

test('computeCollectionProgress correlaciona acervo do usuário e identifica próxima leitura', () => {
  const collection: BookCollection = {
    id: 'wd:q123',
    title: 'O Senhor dos Anéis',
    author: 'J.R.R. Tolkien',
    totalBooks: 3,
    sources: ['wikidata', 'open_library', 'google_books'],
    items: [
      {
        itemKey: '/works/OL1W',
        title: 'A Sociedade do Anel',
        author: 'J.R.R. Tolkien',
        workKey: '/works/OL1W',
        position: 1,
        positionLabel: 'Livro 1',
        source: 'wikidata',
      },
      {
        itemKey: '/works/OL2W',
        title: 'As Duas Torres',
        author: 'J.R.R. Tolkien',
        workKey: '/works/OL2W',
        position: 2,
        positionLabel: 'Livro 2',
        source: 'wikidata',
      },
      {
        itemKey: '/works/OL3W',
        title: 'O Retorno do Rei',
        author: 'J.R.R. Tolkien',
        workKey: '/works/OL3W',
        position: 3,
        positionLabel: 'Livro 3',
        source: 'wikidata',
      },
    ],
  };

  const userBooks: Book[] = [
    {
      id: '/works/OL1W',
      source: 'open-library',
      openLibraryWorkKey: '/works/OL1W',
      title: 'A Sociedade do Anel',
      author: 'J.R.R. Tolkien',
      coverColor: '#6D7657',
      totalPages: 576,
      currentPage: 576,
      status: 'completed',
    },
    {
      id: '/works/OL2W',
      source: 'open-library',
      openLibraryWorkKey: '/works/OL2W',
      title: 'As Duas Torres',
      author: 'J.R.R. Tolkien',
      coverColor: '#4F7480',
      totalPages: 464,
      currentPage: 120,
      status: 'reading',
    },
  ];

  const progress = computeCollectionProgress(collection, userBooks);
  assert.equal(progress.completedCount, 1);
  assert.equal(progress.inLibraryCount, 2);
  assert.equal(progress.readingCount, 1);
  assert.equal(progress.totalBooks, 3);
  assert.equal(progress.nextItem?.title, 'As Duas Torres');
  assert.equal(progress.items[0].matchedBook?.status, 'completed');
  assert.equal(progress.items[2].matchedBook, undefined);
});

test('createBookSeriesService correlaciona Wikidata + Open Library + Google Books e sincroniza no Supabase', async () => {
  const persistedPayloads: Record<string, unknown>[] = [];
  const fakeSupabase = {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: null }),
          order: async () => ({ data: [] }),
        }),
      }),
    }),
    rpc: async (_fn: string, args: Record<string, unknown>) => {
      persistedPayloads.push(args);
      return { data: null, error: null };
    },
  } as unknown as Parameters<typeof createBookSeriesService>[0] extends { client?: infer C } ? C : never;

  const service = createBookSeriesService({
    client: fakeSupabase,
    fetcher: async (url) => {
      if (url.includes('query.wikidata.org/sparql')) {
        return jsonResponse({
          results: {
            bindings: [
              {
                series: { value: 'http://www.wikidata.org/entity/Q15228' },
                seriesLabel: { value: 'O Senhor dos Anéis' },
                item: { value: 'http://www.wikidata.org/entity/Q208002' },
                itemLabel: { value: 'A Sociedade do Anel' },
                ordinal: { value: '1' },
                olWork: { value: 'OL1W' },
              },
              {
                series: { value: 'http://www.wikidata.org/entity/Q15228' },
                seriesLabel: { value: 'O Senhor dos Anéis' },
                item: { value: 'http://www.wikidata.org/entity/Q208004' },
                itemLabel: { value: 'As Duas Torres' },
                ordinal: { value: '2' },
                olWork: { value: 'OL2W' },
              },
            ],
          },
        });
      }
      if (url.includes('openlibrary.org/search.json')) {
        return jsonResponse({
          docs: [
            {
              key: '/works/OL1W',
              title: 'A Sociedade do Anel',
              author_name: ['J. R. R. Tolkien'],
              cover_i: 101,
              number_of_pages_median: 576,
              first_publish_year: 1954,
            },
            {
              key: '/works/OL2W',
              title: 'As Duas Torres',
              author_name: ['J. R. R. Tolkien'],
              cover_i: 102,
              number_of_pages_median: 464,
              first_publish_year: 1954,
            },
          ],
        });
      }
      if (url.includes('googleapis.com/books/v1/volumes')) {
        return jsonResponse({
          items: [
            {
              id: 'gb-3',
              volumeInfo: {
                title: 'O Retorno do Rei (O Senhor dos Anéis, #3)',
                authors: ['J. R. R. Tolkien'],
                pageCount: 528,
                publishedDate: '1955-10-20',
                seriesInfo: { bookDisplayNumber: '3' },
              },
            },
          ],
        });
      }
      return jsonResponse({});
    },
  });

  const resolved = await service.resolveBookCollection({
    workKey: '/works/OL1W',
    title: 'A Sociedade do Anel (O Senhor dos Anéis, #1)',
    author: 'J. R. R. Tolkien',
  });

  assert.ok(resolved);
  const { collection, membership } = resolved;
  assert.equal(collection.id, 'wd:q15228');
  assert.equal(collection.title, 'O Senhor dos Anéis');
  assert.equal(collection.items.length, 3);
  assert.equal(membership.position, 1);
  assert.deepEqual(
    collection.items.map((item) => item.position),
    [1, 2, 3],
  );
  assert.ok(collection.sources.includes('wikidata'));
  assert.ok(collection.sources.includes('open_library'));
  assert.ok(collection.sources.includes('google_books'));
  assert.equal(persistedPayloads.length, 1);
  assert.equal(persistedPayloads[0].p_id, 'wd:q15228');
});

test('resolveBookCollection usa o catálogo do Supabase sem chamar APIs externas quando já populado', async () => {
  let externalFetchCalls = 0;
  const fakeSupabase = {
    from: (table: string) => ({
      select: () => ({
        eq: (column: string, value: string) => ({
          maybeSingle: async () => {
            if (table === 'book_collection_items' && column === 'work_key' && value === '/works/OL1W') {
              return { data: { collection_id: 'wd:q15228', position: 1 } };
            }
            if (table === 'book_collections' && column === 'id' && value === 'wd:q15228') {
              return {
                data: {
                  id: 'wd:q15228',
                  title: 'O Senhor dos Anéis',
                  author: 'J. R. R. Tolkien',
                  wikidata_qid: 'Q15228',
                  open_library_series: 'O Senhor dos Anéis',
                  total_books: 2,
                },
              };
            }
            return { data: null };
          },
          order: async () => ({
            data: [
              {
                item_key: '/works/OL1W',
                work_key: '/works/OL1W',
                title: 'A Sociedade do Anel',
                author: 'J. R. R. Tolkien',
                position: 1,
                position_label: 'Livro 1',
                source: 'combined',
              },
              {
                item_key: '/works/OL2W',
                work_key: '/works/OL2W',
                title: 'As Duas Torres',
                author: 'J. R. R. Tolkien',
                position: 2,
                position_label: 'Livro 2',
                source: 'combined',
              },
            ],
          }),
        }),
      }),
    }),
    rpc: async () => ({ data: null, error: null }),
  } as unknown as Parameters<typeof createBookSeriesService>[0] extends { client?: infer C } ? C : never;

  const service = createBookSeriesService({
    client: fakeSupabase,
    fetcher: async () => {
      externalFetchCalls += 1;
      return jsonResponse({});
    },
  });

  const resolved = await service.resolveBookCollection({
    workKey: '/works/OL1W',
    title: 'A Sociedade do Anel',
    author: 'J. R. R. Tolkien',
  });

  assert.ok(resolved);
  assert.equal(externalFetchCalls, 0);
  assert.equal(resolved.collection.id, 'wd:q15228');
  assert.equal(resolved.membership.position, 1);
  assert.equal(resolved.collection.items.length, 2);
});

test('getAuthorMoreWorks retorna outras coleções e livros do mesmo autor e popula o Supabase', async () => {
  const upsertedWorks: string[] = [];
  const fakeSupabase = {
    from: (table: string) => ({
      select: () => ({
        ilike: () => ({
          limit: async () => {
            if (table === 'book_collections') {
              return {
                data: [
                  { id: 'wd:q1', title: 'Percy Jackson e os Olimpianos', author: 'Rick Riordan', total_books: 5 },
                  { id: 'wd:q2', title: 'Os Heróis do Olimpo', author: 'Rick Riordan', total_books: 5 },
                ],
              };
            }
            return { data: [] };
          },
        }),
      }),
    }),
    rpc: async (name: string, args: Record<string, unknown>) => {
      if (name === 'upsert_open_library_book' && typeof args.p_work_key === 'string') {
        upsertedWorks.push(args.p_work_key);
      }
      return { data: null, error: null };
    },
  } as unknown as Parameters<typeof createBookSeriesService>[0] extends { client?: infer C } ? C : never;

  const service = createBookSeriesService({
    client: fakeSupabase,
    fetcher: async () =>
      jsonResponse({
        docs: [
          {
            key: '/works/OL99W',
            title: 'O Herói Perdido (Os Heróis do Olimpo, #1)',
            author_name: ['Rick Riordan'],
            cover_i: 555,
            first_publish_year: 2010,
            number_of_pages_median: 440,
          },
        ],
      }),
  });

  const more = await service.getAuthorMoreWorks({
    author: 'Rick Riordan',
    excludeCollectionId: 'wd:q1',
    excludeWorkKeys: ['/works/OL1W'],
  });

  assert.equal(more.collections.length, 2);
  assert.equal(more.collections[0].title, 'Os Heróis do Olimpo');
  assert.equal(more.books.length, 1);
  assert.equal(more.books[0].title, 'O Herói Perdido');
  assert.deepEqual(upsertedWorks, ['/works/OL99W']);
});
