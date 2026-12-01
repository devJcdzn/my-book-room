import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildAllJournalTimelineItems,
  computeBookJournalSummary,
  deriveCoverAccentHex,
  formatBookJournalShareMessage,
  formatJournalDurationCompact,
  JOURNAL_SHARE_ACCENTS,
  JOURNAL_SHARE_TEXTURES,
  resolveJournalSharePalette,
  selectJournalShareTimeline,
} from '../src/services/share-book-journal';
import type { Book, ReadingSession } from '../src/types/book';

const sampleBook = (overrides: Partial<Book> = {}): Book => ({
  id: 'book-1',
  title: 'O Ladrão de Raios',
  author: 'Rick Riordan',
  source: 'manual',
  totalPages: 400,
  currentPage: 200,
  status: 'reading',
  coverColor: '#2B5B6C',
  readingEntries: [
    {
      id: 'note-1',
      text: 'Início marcante demais!',
      createdAt: '2026-11-10T18:00:00.000Z',
      page: 24,
      isFavorite: false,
      stickerIds: ['mare-mitologica/wave-spiral'],
    },
    {
      id: 'note-2',
      text: 'A cena do Acampamento Meio-Sangue é inesquecível.',
      createdAt: '2026-11-14T20:00:00.000Z',
      page: 112,
      isFavorite: true,
    },
    {
      id: 'note-3',
      text: 'Ritmo incrível na viagem para o oeste.',
      createdAt: '2026-11-18T21:00:00.000Z',
      page: 190,
      isFavorite: false,
    },
    {
      id: 'note-4',
      text: 'Quase na metade do livro.',
      createdAt: '2026-11-20T22:00:00.000Z',
      page: 200,
      isFavorite: false,
      stickerIds: ['estudo-encantado/book-with-clasp'],
    },
  ],
  ...overrides,
});

const sampleSessions: ReadingSession[] = [
  {
    id: 's-1',
    bookId: 'book-1',
    bookTitle: 'O Ladrão de Raios',
    bookAuthor: 'Rick Riordan',
    coverColor: '#2B5B6C',
    totalPages: 400,
    source: 'manual',
    name: 'Leitura da noite',
    readingDate: '2026-11-10',
    createdAt: '2026-11-10T17:30:00.000Z',
    startingPage: 0,
    endingPage: 50,
    pagesRead: 50,
    durationSeconds: 1800,
  },
  {
    id: 's-2',
    bookId: 'book-1',
    bookTitle: 'O Ladrão de Raios',
    bookAuthor: 'Rick Riordan',
    coverColor: '#2B5B6C',
    totalPages: 400,
    source: 'manual',
    name: 'Tarde tranquila',
    readingDate: '2026-11-18',
    createdAt: '2026-11-18T15:00:00.000Z',
    startingPage: 50,
    endingPage: 190,
    pagesRead: 140,
    durationSeconds: 4500,
  },
  {
    id: 's-other',
    bookId: 'book-other',
    bookTitle: 'Outro Livro',
    bookAuthor: 'Autor',
    coverColor: '#444444',
    totalPages: 200,
    source: 'manual',
    name: 'Outro livro',
    readingDate: '2026-11-19',
    createdAt: '2026-11-19T12:00:00.000Z',
    startingPage: 0,
    endingPage: 20,
    pagesRead: 20,
    durationSeconds: 900,
  },
];

test('computeBookJournalSummary aggregates only this book sessions, memories, stickers and dates', () => {
  const book = sampleBook();
  const summary = computeBookJournalSummary(book, sampleSessions);

  assert.equal(summary.totalSessions, 2);
  assert.equal(summary.totalDurationSeconds, 6300);
  assert.equal(summary.totalMemories, 4);
  assert.equal(summary.totalEntries, 6);
  assert.equal(summary.readingDaysCount, 4);
  assert.equal(summary.pagesRead, 200);
  assert.equal(summary.progressPercent, 50);
  assert.equal(summary.statusLabel, 'Lendo agora');
  assert.equal(summary.hasSessions, true);
  assert.equal(summary.hasStickers, true);
  assert.ok(summary.dateRangeLabel);
});

test('selectJournalShareTimeline supports chronological and recent ordering and format capacity', () => {
  const book = sampleBook({
    status: 'completed',
    currentPage: 400,
    completions: [
      {
        id: 'comp-1',
        date: '2026-11-22',
        createdAt: '2026-11-22T10:00:00.000Z',
        rating: 5,
        notes: 'Final excelente!',
      },
    ],
  });

  const chronological = selectJournalShareTimeline(book, sampleSessions, 'story', {
    sortOrder: 'chronological',
    showStats: true,
  });
  assert.equal(chronological.items.length, 4);
  assert.equal(chronological.items[0].id, 'session-s-1');
  assert.equal(chronological.extraCount, 3);

  const recent = selectJournalShareTimeline(book, sampleSessions, 'story', {
    sortOrder: 'recent',
    showStats: false,
  });
  assert.equal(recent.items.length, 5);
  assert.equal(recent.items[0].kind, 'completion');
  assert.equal(recent.extraCount, 2);

  const feedWithStats = selectJournalShareTimeline(book, sampleSessions, 'feed', {
    sortOrder: 'recent',
    showStats: true,
  });
  assert.equal(feedWithStats.items.length, 2);
  assert.equal(feedWithStats.extraCount, 5);
});

test('selectJournalShareTimeline respects manual entry curation (selectedIds)', () => {
  const book = sampleBook({
    status: 'completed',
    currentPage: 400,
    completions: [
      {
        id: 'comp-1',
        date: '2026-11-22',
        createdAt: '2026-11-22T10:00:00.000Z',
        rating: 5,
      },
    ],
  });

  const all = buildAllJournalTimelineItems(book, sampleSessions, { sortOrder: 'chronological' });
  assert.equal(all.length, 7);

  const curated = selectJournalShareTimeline(book, sampleSessions, 'story', {
    sortOrder: 'chronological',
    showStats: true,
    selectedIds: ['note-note-1', 'completion-comp-1'],
  });
  assert.deepEqual(
    curated.items.map((item) => item.id),
    ['note-note-1', 'completion-comp-1'],
  );
  assert.equal(curated.extraCount, 5);
});

test('deriveCoverAccentHex and resolveJournalSharePalette produce safe legible colors for any cover', () => {
  assert.equal(JOURNAL_SHARE_ACCENTS.length, 6);
  assert.equal(JOURNAL_SHARE_TEXTURES.length, 4);

  // Pure white cover should still produce a dark legible ink on light paper
  const whiteOnLight = deriveCoverAccentHex('#FFFFFF', false);
  const blackOnDark = deriveCoverAccentHex('#000000', true);
  assert.match(whiteOnLight, /^#[0-9a-f]{6}$/);
  assert.match(blackOnDark, /^#[0-9a-f]{6}$/);
  assert.notEqual(whiteOnLight, '#ffffff');
  assert.notEqual(blackOnDark, '#000000');

  // Distinct color choices transform the dyed paper background, not just accents
  const coverLight = resolveJournalSharePalette('light', 'cover', '#E65300');
  const coverDark = resolveJournalSharePalette('dark', 'cover', '#E65300');
  const sageLight = resolveJournalSharePalette('light', 'sage');
  const blueLight = resolveJournalSharePalette('light', 'blue');
  assert.equal(coverLight.isDark, false);
  assert.equal(coverDark.isDark, true);
  assert.notEqual(coverLight.accent, coverDark.accent);
  assert.notEqual(coverLight.background, sageLight.background);
  assert.notEqual(sageLight.background, blueLight.background);

  const fallback = resolveJournalSharePalette('light', 'cover', 'not-a-hex');
  assert.equal(fallback.accent, '#536149');
});

test('compact duration and empty journal edge cases work cleanly', () => {
  assert.equal(formatJournalDurationCompact(900), '15min');
  assert.equal(formatJournalDurationCompact(3600), '1h');
  assert.equal(formatJournalDurationCompact(5400), '1h 30m');

  const emptyBook = sampleBook({ readingEntries: [], currentPage: 0, status: 'want-to-read' });
  const emptySummary = computeBookJournalSummary(emptyBook, []);
  assert.equal(emptySummary.totalEntries, 0);
  assert.equal(emptySummary.hasSessions, false);
  assert.equal(emptySummary.hasStickers, false);

  const message = formatBookJournalShareMessage(emptyBook, emptySummary, 'Jean');
  assert.ok(message.includes('Jean'));
  assert.ok(message.includes('O Ladrão de Raios'));
  assert.ok(message.includes('Nookly'));
});
