import assert from 'node:assert/strict';
import test from 'node:test';
import { activateHomeWidgets, beginHomeWidgetScope, finishHomeWidgetScope, canPublishHomeWidgets, homeWidgetScope } from '../src/services/home-widgets';
import { readFileSync } from 'node:fs';
import { widgetFileUri, widgetReadingData, WIDGET_SIZES } from '../src/utils/home-widgets';
import { layoutRealLibraryShareShelves } from '../src/services/share-library';
import type { Book, ReadingSession } from '../src/types/book';

const book: Book = { id: 'one', title: 'Minha leitura', author: 'Autora', source: 'manual', status: 'reading', totalPages: 200, currentPage: 50, coverColor: '#657457', shelfId: 'reading-1' };
const session = (day: string, pages: number, seconds?: number): ReadingSession => ({ id: day, bookId: book.id, bookTitle: book.title, bookAuthor: book.author, coverColor: book.coverColor, totalPages: 200,
  readingDate: day, createdAt: `${day}T12:00:00Z`, name: 'Leitura', startingPage: 0, endingPage: pages, pagesRead: pages, source: 'manual', durationSeconds: seconds });

test('widgets usam apenas leituras salvas da semana local, sem incorporar dias futuros', () => {
  const result = widgetReadingData([book], [session('2026-11-22', 30, 600), session('2026-11-23', 5, 65), session('2026-11-26', 7, 115), session('2026-11-27', 40, 1200)], book.id,
    { year: 2026, target: 12 }, new Date(2026, 10, 26, 20));
  assert.equal(result.weeklyPages, 12);
  assert.equal(result.weeklyMinutes, 3);
  assert.equal(result.book?.progress, 0.25);
  assert.equal(new Date(result.weekEnds * 1000).getDay(), 1);
  assert.equal(new Date(result.weekEnds * 1000).getHours(), 0);
  assert.equal(result.annualTarget, 12);
  assert.equal(widgetReadingData([book], [], book.id, { year: 2025, target: 10 }, new Date(2026, 10, 26)).annualTarget, 0);
});

test('biblioteca vazia e livro removido não inventam leitura ativa', () => {
  assert.equal(widgetReadingData([], [], book.id).book, null);
  assert.equal(widgetReadingData([{ ...book, status: 'completed' }], [], book.id).book, null);
  assert.equal(widgetReadingData([book], [], undefined).book, null);
  assert.equal(widgetReadingData([{ ...book, currentPage: 300 }], [], book.id).book?.progress, 1);
});

test('composições por tamanho mantêm a ordem das primeiras prateleiras', () => {
  const books = Array.from({ length: 20 }, (_, index) => ({ ...book, id: `book-${index}`, shelfId: `reading-${index + 1}` }));
  const shelves = books.map(book => book.shelfId!);
  for (const size of Object.values(WIDGET_SIZES)) {
    const result = layoutRealLibraryShareShelves({ books, readingShelves: shelves, completedShelves: [], wantToReadShelves: [], shelfProps: [], propPlacements: {},
      format: 'story', rowWidth: size.width - 54, rowLimit: size.rows });
    assert.equal(result.rows.length, size.rows);
    assert.deepEqual(result.rows.flatMap(row => row.items.map(slot => slot.book.id)), books.slice(0, size.rows).map(book => book.id));
  }
});

test('os três widgets Android estão registrados com redimensionamento nas duas direções', () => {
  const manifest = readFileSync('modules/reading-session/android/src/main/AndroidManifest.xml', 'utf8');
  for (const [name, kind] of [['Reading', 'reading'], ['Library', 'library'], ['Room', 'room']]) {
    assert.match(manifest, new RegExp(`${name}HomeWidget`));
    const xml = readFileSync(`modules/reading-session/android/src/main/res/xml/nookly_widget_${kind}.xml`, 'utf8');
    assert.match(xml, /resizeMode="horizontal\|vertical"/);
  }
});


test('troca de conta bloqueia exportações antigas até a próxima biblioteca estar pronta', () => {
  activateHomeWidgets('guest');
  assert.equal(canPublishHomeWidgets('guest'), true);
  beginHomeWidgetScope('user:one');
  assert.equal(canPublishHomeWidgets('guest'), false);
  assert.equal(canPublishHomeWidgets('user:one'), false);
  activateHomeWidgets('guest'); // A stale React effect must not reactivate the previous scope.
  assert.equal(homeWidgetScope(), 'user:one');
  finishHomeWidgetScope();
  assert.equal(canPublishHomeWidgets('user:one'), true);
  beginHomeWidgetScope('guest');
  assert.equal(canPublishHomeWidgets('user:one'), false);
  finishHomeWidgetScope();
  assert.equal(canPublishHomeWidgets('guest'), true);
});


test('capturas iOS com caminho absoluto viram URLs locais aceitas pela ponte', () => {
  assert.equal(widgetFileUri('/var/mobile/tmp/library.png'), 'file:///var/mobile/tmp/library.png');
  assert.equal(widgetFileUri('file:///var/mobile/tmp/room.png'), 'file:///var/mobile/tmp/room.png');
  assert.equal(widgetFileUri('https://example.com/cover.jpg'), undefined);
  assert.equal(widgetFileUri('data:image/png;base64,abc'), undefined);
});
