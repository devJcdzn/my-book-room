import assert from 'node:assert/strict';
import test from 'node:test';
import {
  visibilityRequest,
  cardStyle,
  sharedSessionFields,
  sessionProgress,
  commonBooks,
  feedTimestamp,
  reconcileFeed,
  hasCommonBook,
  visitorPhoto,
  visitorArtwork,
  publishedVersion,
  type PublicBook,
} from '@/src/utils/community';

const book: PublicBook = {
  id: '1',
  title: 'O Hobbit',
  author: 'J. R. R. Tolkien',
  totalPages: 310,
  coverColor: '#FFFFFF',
};
test('conta uma obra uma vez, incluindo outra tradução com a mesma chave', () => {
  const work = { ...book, openLibraryWorkKey: '/works/OL262758W' };
  assert.equal(commonBooks([work], [{ ...work, title: 'The Hobbit' }, work]).length, 1);
});
test('identifica uma edição com ISBN mesmo quando o título foi editado', () => {
  const first = { ...book, isbn: '978-0-306-40615-7' };
  assert.equal(commonBooks([first], [{ ...book, title: 'Outra capa', isbn: '9780306406157' }]).length, 1);
});
test('compara cadastros manuais sem misturar autores ou volumes', () => {
  const local = { ...book, title: '  Dúna — Livro 1 ', author: 'FRANK HERBERT' };
  const match = { ...book, title: 'Duna livro 1', author: 'Frank Herbert' };
  assert.deepEqual(
    commonBooks([local], [match, { ...match, title: 'Duna Livro 2' }, { ...match, author: 'Outro' }]),
    [match],
  );
});

test('atualiza a correspondência quando o acervo é substituído', () => {
  const local = [book];
  assert.equal(hasCommonBook(local, book), true);
  assert.equal(hasCommonBook(local, { ...book, author: 'Outro' }), false);
  assert.equal(hasCommonBook([], book), false);
});

test('publica apenas versões sincronizadas do dono e reconstrói capas sem caminhos locais', () => {
  const owner = '11111111-1111-4111-8111-111111111111';
  const photo = { source: 'custom' as const, version: 'scan-1', storagePath: owner + '/scan-1.jpg' };
  assert.equal(publishedVersion(owner, photo), 'scan-1');
  assert.equal(publishedVersion(owner, { ...photo, pending: true }), undefined);
  assert.equal(publishedVersion('outro', photo), undefined);
  assert.equal(visitorPhoto(owner, '../private'), undefined);
  const scan = visitorArtwork(owner, { cover: 'scan-1', spine: 'file:///private', aspect: 0.7 });
  assert.equal(scan?.faces.cover?.storagePath, photo.storagePath);
  assert.equal(scan?.faces.cover?.localUri, undefined);
  assert.equal(scan?.faces.spine, undefined);
});

test('novidades preservam as páginas carregadas e as curtidas até atualizar', () => {
  const posts = Array.from({ length: 40 }, (_, i) => ({ id: String(i), liked: i === 1 }));
  const next = reconcileFeed(posts, 'novo', []);
  assert.equal(next.posts, posts);
  assert.equal(next.news, true);
  assert.equal(reconcileFeed(posts, '0', []).news, false);
  const moderated = reconcileFeed(posts, '1', ['0', '35']);
  assert.equal(moderated.news, false);
  assert.equal(moderated.posts.length, 38);
  assert.equal(moderated.posts[0].liked, true);
  assert.equal(moderated.posts.at(-1)?.id, '39');
  assert.deepEqual(reconcileFeed(posts, null, posts.map(p => p.id)), { posts: [], news: false });
});

test('feed shows local time and handles yesterday across year boundaries', () => {
  const now = new Date(2026, 0, 1, 11);
  assert.equal(feedTimestamp('2026-01-01T08:04:00', now), 'Hoje às 08:04');
  assert.equal(feedTimestamp('2025-12-31T23:59:00', now), 'Ontem às 23:59');
  assert.equal(feedTimestamp('2025-12-30T12:14:00', now), '30/12/2025 às 12:14');
  assert.equal(feedTimestamp('2026-01-01T09:30:00', new Date(2026, 1, 5)), '01/01 às 09:30');
  assert.equal(feedTimestamp('invalid', now), undefined);
});

test('sessão privada por padrão e publicação vinculada ao período público', () => {
  const session = { name: ' Tarde ', description: ' Diário ' };
  const period = 'atual';
  const publish = { period, publish: true };
  assert.equal(sharedSessionFields(session, undefined, period), undefined);
  assert.equal(sharedSessionFields(session, { period, publish: false, name: true }, period), undefined);
  assert.equal(sharedSessionFields(session, publish, 'outro'), undefined);
  assert.deepEqual(sharedSessionFields(session, publish, period), { sessionNote: 'Diário' });
  assert.deepEqual(sharedSessionFields(session, { ...publish, name: true }, period),
    { sessionName: 'Tarde', sessionNote: 'Diário' });
  assert.deepEqual(sharedSessionFields({ name: '', description: ' ' }, publish, period), {});
});

test('o tema de capa compartilha apenas uma cor válida', () => {
  const draft = { period: 'a', publish: true, color: '#0123ab' };
  const session = { name: 'Leitura' };
  for (const tone of ['bound', 'paper', 'dark'] as const) {
    assert.deepEqual(sharedSessionFields(session, { ...draft, tone }, 'a'), { sessionTone: tone });
  }
  assert.deepEqual(sharedSessionFields(session, draft, 'a'), {});
  assert.deepEqual(sharedSessionFields(session, { ...draft, tone: 'cover' }, 'a'), { sessionColor: draft.color });
  assert.deepEqual(sharedSessionFields(session, { ...draft, tone: 'cover', accent: '#aabbcc' }, 'a'),
    { sessionColor: draft.color, sessionAccent: '#aabbcc' });
  assert.deepEqual(sharedSessionFields(session, { ...draft, tone: 'cover', color: 'file:///private' }, 'a'), {});
});

test('sessão preserva a unidade escolhida, inclusive em 0%', () => {
  assert.equal(sessionProgress(2), 2);
  assert.equal(sessionProgress(2, 35), '35%');
  assert.equal(sessionProgress(0, 0), '0%');
});

test('card styles retain only palette fields', () => {
  const post = { sessionColor: '#803fca', sessionAccent: 'bad', sessionNote: 'private' };
  assert.deepEqual(cardStyle(post), { sessionColor: '#803fca' });
  assert.equal(cardStyle({ sessionColor: 'bad' }), undefined);
  assert.deepEqual(cardStyle({ sessionTone: 'paper' }), { sessionTone: 'paper' });
});

test('privacy requires only the current profile and sends no local library data', () => {
  const profile = { id: 'reader', period: 'current', chosen: false, visible: false, books: ['private'] };
  for (const enabled of [false, true]) {
    assert.deepEqual(visibilityRequest('reader', profile, enabled), {
      account: 'reader', expected_period: 'current', enabled,
    });
  }
  assert.throws(() => visibilityRequest('other', profile, true));
  assert.throws(() => visibilityRequest('reader', undefined, false));
});
