import assert from 'node:assert/strict';
import test from 'node:test';
import { importChanges, parseLibrary, previewImports, readLibraryFile } from '../src/services/library-import';
import {
  commitImportedBooks,
  deriveBookColor,
  normalizePersistedState,
  useLibraryStore,
} from '../src/store/library-store';
import { createCloudLibrarySnapshot, normalizeCloudLibrarySnapshot } from '../src/services/library-sync';
import type { Book } from '../src/types/book';

const kindle =
  'O Hobbit (J. R. R. Tolkien)\r\n- Seu destaque na posição 12-14 | Adicionado em ontem\r\n\r\nUma linha\r\nOutra linha\r\n==========';
const parse = (source: string, books: Book[] = []) => previewImports(parseLibrary(source).rows, books);

test('Kindle preserves edited entries, repeated excerpts at distinct locations and undated completions', () => {
  const txt = [kindle, kindle, kindle.replace('12-14', '35-37')].join('\n');
  const [book] = importChanges(parse(txt), 'Mesclar', 'completed', deriveBookColor);
  assert.equal(book.readingEntries?.length, 2);
  book.readingEntries![0].text = 'Minha versão';
  const saved = normalizePersistedState({ books: [book] });
  const restored = normalizeCloudLibrarySnapshot(createCloudLibrarySnapshot(saved), null).books;
  assert.equal(restored[0].totalPages, 0);
  assert.equal(restored[0].completedOn, undefined);
  const [again] = importChanges(parse(txt, restored), 'Substituir', 'reading', deriveBookColor);
  assert.equal(again.readingEntries?.length, 2);
  assert.equal(again.readingEntries?.[0].text, 'Minha versão');
  assert.equal(again.status, 'completed');
  assert.equal(importChanges(parse(txt, restored), 'Ignorar', 'reading', deriveBookColor).length, 0);
});

test('Kindle HTML reads text and character references without executing markup', () => {
  const source =
    '<html><div class="bookTitle">A &amp; B</div><div class="authors">Ana</div><div class="noteHeading">Note - Location 120</div><div class="noteText">A<br/>B &amp; C</div></html>';
  const [row] = parseLibrary(source).rows;
  assert.equal(row.title, 'A & B');
  assert.equal(row.readingEntries?.[0].text, 'A\nB & C');
  assert.equal(row.readingEntries?.[0].title, 'Nota · Posição 120');
});

test('CSV maps editions, multiline reviews, dates, ratings and ambiguous titles', () => {
  const data =
    'Title,Author,ISBN13,My Rating,Date Read,Exclusive Shelf,My Review,Additional Authors\n"O Hobbit",J.R.R. Tolkien,="9780261102217",4,2020/01/03,read,"Bom,\nmuito bom",Ana';
  const [book] = importChanges(parse(data), 'Mesclar', 'reading', deriveBookColor);
  assert.equal(book.completedOn, '2020-01-03');
  assert.equal(book.notes, 'Bom,\nmuito bom');
  assert.equal(book.authors?.length, 2);
  assert.equal(book.isbn, '9780261102217');
  const next = 'Título;Autor;Avaliação\nO Hobbit;J. R. R. Tolkien;5';
  const choices = parse(next, [book]);
  assert.equal(choices[0].selected, book.id);
  assert.equal(importChanges(choices, 'Mesclar', 'reading', deriveBookColor)[0].rating, 4);
  const replaced = importChanges(choices, 'Substituir', 'reading', deriveBookColor)[0];
  assert.equal(replaced.rating, 5);
  assert.equal(replaced.notes, book.notes);
  assert.equal(parse('Title,Author\nO Hobbit,', [book])[0].selected, undefined);
  assert.equal(parse('Title,Author\nO Hobbit,Outro Tolkien', [book])[0].selected, 'new');
});

test('StoryGraph and custom columns', () => {
  const [row] = parseLibrary(
    'Title,Authors,ISBN/UID,Read Status,Last Date Read,Star Rating\nA,"Ana, Bia",9780261102217,read,2021/02/28,4',
  ).rows;
  assert.equal(row.status, 'completed');
  assert.equal(row.authors?.length, 2);
  assert.equal(parseLibrary('Nome;Escritor\nLua;Maria', { title: 0, author: 1 }).rows[0].author, 'Maria');
});

test('800 records in one store change, stale preview rejected, no duplicates', () => {
  const before = useLibraryStore.getState();
  const csv = 'Title,Author\n' + Array.from({ length: 800 }, (_, i) => 'Livro ' + i + ',Ana').join('\n');
  const start = performance.now();
  const preview = parse(csv, before.books);
  const time = performance.now();
  const changes = importChanges(preview, 'Mesclar', 'reading', deriveBookColor);
  let calls = 0;
  const unsubscribe = useLibraryStore.subscribe(() => calls++);
  try {
    commitImportedBooks(before.books, changes);
    console.log(
      '800 livros, ms até prévia e gravação local',
      Math.round(time - start),
      Math.round(performance.now() - time),
    );
    const after = useLibraryStore.getState();
    assert.equal(calls, 1);
    const restored = normalizeCloudLibrarySnapshot(createCloudLibrarySnapshot(normalizePersistedState(after)), null);
    assert.equal(restored.books.length, after.books.length);
    assert.equal(restored.books.filter(b => b.pendingCatalog).length, 800);
    assert.ok(restored.books.every(b => b.shelfId && restored.readingShelves?.includes(b.shelfId)));
    assert.equal(after.books.length, before.books.length + 800);
    assert.ok(after.books.every((b) => b.shelfId));
    assert.equal(parse(csv, after.books).filter((c) => c.selected === 'new').length, 0);
    assert.throws(() => commitImportedBooks(before.books, changes), /mudou/);
  } finally {
    unsubscribe();
    useLibraryStore.setState(before);
  }
});

test('Kindle aceita sessões sem páginas e converte o progresso ao informar o total', () => {
  const before = useLibraryStore.getState();
  try {
    const [book] = importChanges(parse(kindle), 'Mesclar', 'reading', deriveBookColor);
    commitImportedBooks(before.books, [book]);
    const store = useLibraryStore.getState();
    store.selectActiveBook(book.id);
    assert.equal(store.startReadingTimer(book.id), true);
    const active = normalizePersistedState(useLibraryStore.getState()).activeReadingTimer;
    assert.equal(active?.startingPercent, 0);
    store.finishReadingTimer();
    const input = { name: 'Kindle', startingPercent: 0, endingPage: 0 };
    assert.equal(store.saveReadingSession({ ...input, endingPercent: 101 }), undefined);
    const session = store.saveReadingSession({ ...input, endingPercent: 25 });
    assert.equal(session?.pagesRead, 0);
    const restored = normalizeCloudLibrarySnapshot(createCloudLibrarySnapshot(normalizePersistedState(useLibraryStore.getState())), null);
    assert.equal(restored.books.find(b => b.id === book.id)?.currentPercent, 25);
    assert.equal(restored.readingSessions.find(s => s.id === session?.id)?.endingPercent, 25);
    store.updateTotalPages(book.id, 280);
    assert.equal(useLibraryStore.getState().books.find(b => b.id === book.id)?.currentPage, 70);
    store.updateProgress(book.id, 35);
    assert.equal(useLibraryStore.getState().books.find(b => b.id === book.id)?.currentPage, 35);
    assert.equal(store.startReadingTimer(book.id), true);
    assert.throws(() => commitImportedBooks(useLibraryStore.getState().books, [book]), /Finalize/);
  } finally {
    useLibraryStore.setState(before);
  }
});

test('conversion CSV preserves supplied status and ignores invalid records', () => {
  const data = parseLibrary('Título;Autor;Status;Páginas\nLua;Ana;Lido;250\n;Bia;Lendo;80');
  assert.equal(data.invalid, 1);
  const [book] = importChanges(previewImports(data.rows, []), 'Mesclar', 'reading', deriveBookColor);
  assert.equal(book.status, 'completed');
  assert.equal(book.currentPage, 250);
  assert.equal(book.completedOn, undefined);
  assert.throws(() => parseLibrary('Title,Author\n"Livro,Ana'), /aspas/);
});

test('Android aceita IDs sem extensão para CSV e destaques Kindle', async () => {
  const file = { uri: 'content://com.android.providers.downloads.documents/document/123', name: '123' };
  const csv = await readLibraryFile({ ...file, text: async () => 'Título;Autor\nDuna;Frank Herbert' });
  assert.equal(csv.data.rows[0].title, 'Duna');
  const notes = await readLibraryFile({ ...file, text: async () => kindle });
  assert.equal(notes.data.rows[0].title, 'O Hobbit');
  const custom = await readLibraryFile({ ...file, text: async () => 'Obra;Escritor\nDuna;Herbert' });
  assert.equal(parseLibrary(custom.source, { title: 0 }).rows[0].title, 'Duna');
});

test('importação rejeita binários e extensões locais incompatíveis', async () => {
  const file = { uri: 'content://downloads/123', name: '123' };
  for (const source of ['%PDF-1.7', 'PK\x03\x04', 'a\0b']) {
    await assert.rejects(readLibraryFile({ ...file, text: async () => source }), /CSV, TXT ou HTML/);
  }
  await assert.rejects(
    readLibraryFile({ uri: 'file:///a.zip', name: 'a.zip', text: async () => 'Title\nDuna' }),
    /CSV, TXT ou HTML/,
  );
});

test('Android e iOS geram a mesma prévia de CSV e Kindle', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 16) });
  const cases = [
    ['CSV', '\uFEFFsep=;\r\nTítulo;Autor;Nota\r\nDuna;Herbert;4,5', 'Duna'],
    ['csv', 'Title,Author\nDune,Herbert', 'Dune'],
    ['txt', kindle, 'O Hobbit'],
    ['html', '<html><div class="bookTitle">Duna</div><div class="noteHeading">Note - Location 3</div><div class="noteText">Teste</div></html>', 'Duna'],
  ];
  for (const [extension, source, title] of cases) {
    const text = async () => source;
    const name = `Minha biblioteca.${extension}`;
    const ios = await readLibraryFile({ uri: `file:///tmp/Minha%20biblioteca.${extension}`, name, text });
    const android = await readLibraryFile({ uri: 'content://drive/document/42', name: '42', text });
    assert.deepEqual(android, ios);
    assert.equal(android.data.rows[0].title, title);
  }
});

test('uma coluna desconhecida exige associação manual antes de importar', async () => {
  const { source, data } = await readLibraryFile({
    uri: 'content://downloads/123', name: '123', text: async () => 'Obra\nDuna',
  });
  assert.equal(data.mapped.title, -1);
  assert.equal(data.rows.length, 0);
  assert.equal(parseLibrary(source, { title: 0 }).rows[0].title, 'Duna');
});

test('falha de leitura orienta cópia local apenas para provedores Android', async () => {
  const text = async () => { throw Error('Acesso negado'); };
  await assert.rejects(readLibraryFile({ uri: 'content://drive/1', name: '1', text }), /Downloads/);
  await assert.rejects(readLibraryFile({ uri: 'file:///tmp/a.csv', name: 'a.csv', text }), /Acesso negado/);
});
