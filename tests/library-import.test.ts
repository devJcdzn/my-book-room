import assert from 'node:assert/strict';
import test from 'node:test';
import { importChanges, parseLibrary, previewImports } from '../src/services/library-import';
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

test('unknown pagination blocks the timer until manually supplied', () => {
  const before = useLibraryStore.getState();
  try {
    const [book] = importChanges(parse(kindle), 'Mesclar', 'reading', deriveBookColor);
    commitImportedBooks(before.books, [book]);
    const store = useLibraryStore.getState();
    store.selectActiveBook(book.id);
    assert.equal(store.startReadingTimer(book.id), false);
    store.updateTotalPages(book.id, 280);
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
