import assert from 'node:assert/strict';
import test from 'node:test';

import {
  mergeBookCandidates,
  normalizeGoogleCoverUrl,
  rankMergedBooks,
  type NormalizedBookCandidate,
} from '../supabase/functions/search-books/merge';
import {
  extractGoogleVolumeId,
  extractIsbnFromBookKey,
  isCanonicalBookKey,
  isOpenLibraryWorkKey,
  resolveCommunityReviewKey,
} from '../src/utils/book-key';

test('normaliza URLs de capa do Google Books para HTTPS sem dobra edge=curl', () => {
  const cleaned = normalizeGoogleCoverUrl(
    'http://books.google.com/books/content?id=abc123&printsec=frontcover&img=1&zoom=5&edge=curl&source=gbs_api',
  );
  assert.ok(cleaned);
  assert.ok(cleaned.startsWith('https://books.google.com/'));
  assert.ok(!cleaned.includes('edge=curl'));
  assert.ok(cleaned.includes('zoom=1'));

  assert.equal(normalizeGoogleCoverUrl('https://evil.example.com/cover.jpg'), undefined);
});

test('mescla Open Library em inglês com Google Books em PT-BR mantendo texto PT-BR, capa original em inglês e ambos os locales', () => {
  const openLibraryCandidate: NormalizedBookCandidate = {
    source: 'open_library',
    workKey: '/works/OL17352669W',
    editionKey: '/books/OL26000001M',
    language: 'en',
    title: 'The Three-Body Problem',
    author: 'Cixin Liu',
    isbn: '9780765377067',
    isbns: ['9780765377067', '9788556510204'],
    firstPublishYear: 2008,
    totalPages: 400,
    totalPagesSource: 'open_library',
    coverId: 1111,
    coverUrl: 'https://covers.openlibrary.org/b/id/1111-M.jpg?default=false',
    coverSource: 'open_library',
    coverLanguage: 'en',
  };

  const googlePtCandidate: NormalizedBookCandidate = {
    source: 'google_books',
    googleVolumeId: 'brVol1234',
    language: 'pt',
    title: 'O problema dos 3 corpos',
    author: 'Cixin Liu',
    isbn: '9788556510204',
    isbns: ['9788556510204'],
    firstPublishYear: 2016,
    totalPages: 320,
    totalPagesSource: 'google_books',
    coverUrl: 'http://books.google.com/books/content?id=brVol1234&printsec=frontcover&img=1&zoom=1&edge=curl',
    coverSource: 'google_books',
    coverLanguage: 'pt',
    publisher: 'Suma',
    description: 'Na China dos anos 1960, um projeto secreto militar envia sinais ao espaço.',
  };

  const merged = mergeBookCandidates([openLibraryCandidate, googlePtCandidate], 'pt');
  assert.equal(merged.length, 1);

  const book = merged[0];
  assert.equal(book.workKey, '/works/OL17352669W');
  assert.equal(book.openLibraryWorkKey, '/works/OL17352669W');
  assert.equal(book.googleVolumeId, 'brVol1234');
  assert.equal(book.title, 'O problema dos 3 corpos');
  assert.equal(book.isbn, '9788556510204');
  assert.equal(book.firstPublishYear, 2008);
  assert.equal(book.totalPages, 320);
  assert.equal(book.publisher, 'Suma');
  assert.equal(book.coverUrl, 'https://covers.openlibrary.org/b/id/1111-M.jpg?default=false');
  assert.equal(book.coverSource, 'open_library');
  assert.equal(book.metadataSource, 'merged');
  assert.equal(book.extraLocales.length, 1);
  assert.equal(book.extraLocales[0]?.locale, 'en');
  assert.equal(book.extraLocales[0]?.title, 'The Three-Body Problem');
});

test('deduplica por título normalizado e sobrenome do autor quando não há ISBN compartilhado', () => {
  const candidates: NormalizedBookCandidate[] = [
    {
      source: 'open_library',
      workKey: '/works/OL99W',
      language: 'pt',
      title: 'Dom Casmurro (Edição Especial)',
      author: 'Joaquim Maria Machado de Assis',
      isbns: [],
      firstPublishYear: 1899,
    },
    {
      source: 'google_books',
      googleVolumeId: 'domCasmurroBR',
      language: 'pt',
      title: 'Dom Casmurro: Obra completa',
      author: 'Machado de Assis',
      isbn: '9788535914849',
      isbns: ['9788535914849'],
      totalPages: 256,
      totalPagesSource: 'google_books',
      coverUrl: 'https://books.google.com/books/content?id=domCasmurroBR&img=1&zoom=1',
      coverSource: 'google_books',
    },
  ];

  const merged = mergeBookCandidates(candidates, 'pt');
  assert.equal(merged.length, 1);
  assert.equal(merged[0]?.workKey, '/works/OL99W');
  assert.equal(merged[0]?.isbn, '9788535914849');
  assert.equal(merged[0]?.totalPages, 256);
  assert.ok(merged[0]?.coverUrl?.includes('domCasmurroBR'));
});

test('atribui chave canônica isbn: ou gb: para livros exclusivos do Google Books', () => {
  const withIsbn: NormalizedBookCandidate = {
    source: 'google_books',
    googleVolumeId: 'tudoRio1',
    language: 'pt',
    title: 'Tudo é rio',
    author: 'Carla Madeira',
    isbn: '9786555871784',
    isbns: ['9786555871784'],
    totalPages: 210,
    totalPagesSource: 'google_books',
  };
  const withoutIsbn: NormalizedBookCandidate = {
    source: 'google_books',
    googleVolumeId: 'indieVol99',
    language: 'pt',
    title: 'Crônicas Independentes',
    author: 'Autora Indie',
    isbns: [],
  };

  const merged = mergeBookCandidates([withIsbn, withoutIsbn], 'pt');
  assert.equal(merged.length, 2);
  assert.equal(merged[0]?.workKey, 'isbn:9786555871784');
  assert.equal(merged[1]?.workKey, 'gb:indieVol99');
});

test('preserva totalPagesSource=user vindo do catálogo sobre páginas externas', () => {
  const fromCatalog: NormalizedBookCandidate = {
    source: 'catalog',
    workKey: '/works/OL50W',
    language: 'pt',
    title: 'Torto Arado',
    author: 'Itamar Vieira Junior',
    isbn: '9786580309313',
    isbns: ['9786580309313'],
    totalPages: 264,
    totalPagesSource: 'user',
  };
  const fromGoogle: NormalizedBookCandidate = {
    source: 'google_books',
    googleVolumeId: 'tortoArado1',
    language: 'pt',
    title: 'Torto Arado',
    author: 'Itamar Vieira Junior',
    isbn: '9786580309313',
    isbns: ['9786580309313'],
    totalPages: 240,
    totalPagesSource: 'google_books',
    coverUrl: 'https://books.google.com/books/content?id=tortoArado1&img=1&zoom=1',
  };

  const merged = mergeBookCandidates([fromCatalog, fromGoogle], 'pt');
  assert.equal(merged.length, 1);
  assert.equal(merged[0]?.totalPages, 264);
  assert.equal(merged[0]?.totalPagesSource, 'user');
  assert.ok(merged[0]?.coverUrl?.includes('tortoArado1'));
});

test('ranking prioriza edição PT-BR com capa e penaliza resumos não-oficiais', () => {
  const candidates: NormalizedBookCandidate[] = [
    {
      source: 'google_books',
      googleVolumeId: 'resumo1234',
      language: 'pt',
      title: 'Resumo de Torto Arado',
      author: 'Autor desconhecedor',
      isbns: [],
    },
    {
      source: 'open_library',
      workKey: '/works/OL100W',
      language: 'en',
      title: 'Crooked Plow',
      author: 'Itamar Vieira Junior',
      isbns: ['9781839766404'],
      coverId: 900,
    },
    {
      source: 'google_books',
      googleVolumeId: 'brOfficial1',
      language: 'pt',
      title: 'Torto Arado',
      author: 'Itamar Vieira Junior',
      isbn: '9786580309313',
      isbns: ['9786580309313'],
      totalPages: 264,
      totalPagesSource: 'google_books',
      coverUrl: 'https://books.google.com/books/content?id=brOfficial1&img=1&zoom=1',
    },
  ];

  const ranked = rankMergedBooks(mergeBookCandidates(candidates, 'pt'), 'torto arado', 'pt');
  assert.equal(ranked[0]?.title, 'Torto Arado');
  assert.equal(ranked.at(-1)?.title, 'Resumo de Torto Arado');
});

test('helpers de chave canônica e reviewKey protegem contra chaves /works/gb: inválidas', () => {
  assert.equal(isCanonicalBookKey('/works/OL123W'), true);
  assert.equal(isCanonicalBookKey('isbn:9788535914849'), true);
  assert.equal(isCanonicalBookKey('gb:abc12345'), true);
  assert.equal(isCanonicalBookKey('/invalid'), false);

  assert.equal(isOpenLibraryWorkKey('/works/OL123W'), true);
  assert.equal(isOpenLibraryWorkKey('gb:abc12345'), false);
  assert.equal(extractGoogleVolumeId('gb:abc12345'), 'abc12345');
  assert.equal(extractIsbnFromBookKey('isbn:9788535914849'), '9788535914849');

  assert.equal(resolveCommunityReviewKey({ workKey: '/works/OL123W' }), '/works/OL123W');
  assert.equal(resolveCommunityReviewKey({ workKey: 'isbn:9788535914849' }), 'isbn:9788535914849');
  assert.equal(resolveCommunityReviewKey({ workKey: 'gb:abc12345', isbn: '978-85-359-1484-9' }), 'isbn:9788535914849');
  assert.equal(resolveCommunityReviewKey({ workKey: 'gb:abc12345' }), 'gb:abc12345');
});


test('ISBN search preserves the requested edition identifier without changing normal title results', () => {
  const books = mergeBookCandidates([{
    source: 'open_library', workKey: '/works/OL262758W', title: 'The Hobbit', author: 'J.R.R. Tolkien',
    language: 'en', isbn: '9780547928227', isbns: ['9780547928227', '9786555110913'],
  }], 'pt');
  const preferred = books[0].isbn;
  assert.equal(rankMergedBooks(books, '9780547928227', 'pt')[0].isbn, '9780547928227');
  assert.equal(rankMergedBooks(books, 'The Hobbit', 'pt')[0].isbn, preferred);
  assert.equal(books[0].isbn, preferred);
});
