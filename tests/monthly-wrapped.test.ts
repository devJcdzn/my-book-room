import assert from 'node:assert/strict';
import test from 'node:test';

import {
  computeMonthlyWrapped,
  formatWrappedMonthLabel,
  formatWrappedShareMessage,
  getAvailableWrappedMonths,
  getPreviousMonthKey,
  groupWrappedMonthsByYear,
  isValidWrappedMonth,
  shiftMonthKey,
  shouldShowWrappedLaunchDialog,
  type MonthlyWrappedProfile,
  type WrappedLaunchDialogInput,
} from '../src/services/monthly-wrapped';
import type { Book, ReadingSession } from '../src/types/book';

function makeBook(overrides: Partial<Book> & { id: string; title: string }): Book {
  return {
    source: 'manual',
    author: 'Autor Teste',
    coverColor: '#6E8570',
    totalPages: 300,
    currentPage: 150,
    status: 'reading',
    ...overrides,
  };
}

function makeSession(
  overrides: {
    id: string;
    bookId: string;
    readingDate: string;
    startingPage?: number;
    endingPage?: number;
    durationSeconds?: number;
    totalPages?: number;
    startedAt?: string;
    source?: 'timer' | 'manual';
  },
): ReadingSession {
  const startingPage = overrides.startingPage ?? 0;
  const endingPage = overrides.endingPage ?? 40;
  const base = {
    id: overrides.id,
    bookId: overrides.bookId,
    bookTitle: 'Livro',
    bookAuthor: 'Autor Teste',
    coverColor: '#6E8570',
    name: 'Sessão de leitura',
    readingDate: overrides.readingDate,
    createdAt: `${overrides.readingDate}T21:45:00.000Z`,
    startingPage,
    endingPage,
    pagesRead: endingPage - startingPage,
    totalPages: overrides.totalPages ?? 300,
  };
  if (overrides.source === 'manual') {
    return {
      ...base,
      source: 'manual',
      durationSeconds: overrides.durationSeconds ?? 2700,
    };
  }
  return {
    ...base,
    source: 'timer',
    startedAt: overrides.startedAt ?? `${overrides.readingDate}T21:00:00.000Z`,
    endedAt: `${overrides.readingDate}T21:45:00.000Z`,
    durationSeconds: overrides.durationSeconds ?? 2700,
  };
}

test('previous month calculation handles standard months and January year rollover', () => {
  assert.equal(getPreviousMonthKey(new Date('2026-11-01T10:00:00')), '2026-10');
  assert.equal(getPreviousMonthKey(new Date('2027-01-01T10:00:00')), '2026-12');
  assert.equal(shiftMonthKey('2027-01', -1), '2026-12');
  assert.equal(shiftMonthKey('2026-12', 1), '2027-01');

  const nov = new Date('2026-11-05T12:00:00');
  assert.equal(isValidWrappedMonth('2026-10', nov), true);
  assert.equal(isValidWrappedMonth('2025-12', nov), true);
  assert.equal(isValidWrappedMonth('2026-11', nov), false);
  assert.equal(isValidWrappedMonth('2026-12', nov), false);
  assert.equal(isValidWrappedMonth('2026-13', nov), false);
  assert.equal(isValidWrappedMonth('invalid', nov), false);

  const label = formatWrappedMonthLabel('2026-10');
  assert.equal(label.year, '2026');
  assert.equal(label.monthName, 'Outubro');
  assert.equal(label.fullLabel, 'Outubro 2026');
});

test('computeMonthlyWrapped aggregates activity, streak, evolution vs previous month, books, memories, and genres', () => {
  const books: Book[] = [
    makeBook({
      id: 'b1',
      title: 'O Ladrão de Raios',
      author: 'Rick Riordan',
      totalPages: 400,
      currentPage: 400,
      status: 'completed',
      completedOn: '2026-10-12',
      rating: 5,
      genres: ['fantasy'],
      genresConfirmed: true,
      completions: [{ id: 'c1', date: '2026-10-12', rating: 5 }],
      readingEntries: [
        {
          id: 'm1',
          title: 'Memória',
          text: 'A cena no Acampamento Meio-Sangue é inesquecível.',
          page: 84,
          isFavorite: true,
          color: '#E7DCCB',
          stickerIds: ['mare-mitologica/wave-spiral'],
          createdAt: '2026-10-11T15:00:00.000Z',
        },
      ],
    }),
    makeBook({
      id: 'b2',
      title: 'Duna',
      author: 'Frank Herbert',
      totalPages: 600,
      currentPage: 240,
      status: 'reading',
      genres: ['science_fiction'],
      genresConfirmed: true,
    }),
  ];

  const sessions: ReadingSession[] = [
    // Previous month (September 2026): 100 pages, 3600s, 2 days
    makeSession({ id: 's-prev-1', bookId: 'b1', readingDate: '2026-09-10', startingPage: 0, endingPage: 60, durationSeconds: 2000, totalPages: 400 }),
    makeSession({ id: 's-prev-2', bookId: 'b1', readingDate: '2026-09-15', startingPage: 60, endingPage: 100, durationSeconds: 1600, totalPages: 400 }),
    // Target month (October 2026): 260 pages, 4 consecutive days (10, 11, 12, 13) + day 20
    makeSession({ id: 's-oct-1', bookId: 'b1', readingDate: '2026-10-10', startingPage: 100, endingPage: 180, durationSeconds: 3600, totalPages: 400, startedAt: '2026-10-10T22:00:00' }),
    makeSession({ id: 's-oct-2', bookId: 'b1', readingDate: '2026-10-11', startingPage: 180, endingPage: 280, durationSeconds: 3600, totalPages: 400, startedAt: '2026-10-11T22:15:00' }),
    makeSession({ id: 's-oct-3', bookId: 'b1', readingDate: '2026-10-12', startingPage: 280, endingPage: 320, durationSeconds: 1800, totalPages: 400, startedAt: '2026-10-12T22:30:00' }),
    makeSession({ id: 's-oct-4', bookId: 'b2', readingDate: '2026-10-13', startingPage: 0, endingPage: 40, durationSeconds: 1800, totalPages: 600, startedAt: '2026-10-13T09:00:00' }),
    makeSession({ id: 's-oct-5', bookId: 'b2', readingDate: '2026-10-20', startingPage: 40, endingPage: 60, durationSeconds: 1200, source: 'manual', totalPages: 600 }),
  ];

  const profile: MonthlyWrappedProfile = {
    name: 'Jean',
    annualGoal: { type: 'annual', target: 12, year: 2026 },
    habitGoal: { type: 'habit', target: 30, unit: 'pages', days: 5, startedOn: '2026-09-01' },
  };

  const wrapped = computeMonthlyWrapped({ books, sessions, profile }, '2026-10');

  assert.equal(wrapped.hasActivity, true);
  assert.equal(wrapped.daysInMonth, 31);
  assert.equal(wrapped.totalPages, 280);
  assert.equal(wrapped.totalSeconds, 12000);
  assert.equal(wrapped.timedSeconds, 10800);
  assert.equal(wrapped.manualSeconds, 1200);
  assert.equal(wrapped.sessionCount, 5);
  assert.equal(wrapped.activeDaysCount, 5);
  assert.equal(wrapped.longestStreak, 4);
  assert.equal(wrapped.bestDay?.date, '2026-10-11');
  assert.equal(wrapped.bestDay?.pages, 100);
  assert.equal(wrapped.peakHour, 22);
  assert.equal(wrapped.persona.title, 'Leitor noturno');

  // Evolution vs September
  assert.equal(wrapped.hasPreviousData, true);
  assert.equal(wrapped.pagesDelta, 180);
  assert.equal(wrapped.pagesDeltaPercent, 180);
  assert.equal(wrapped.activeDaysDelta, 3);
  assert.match(wrapped.evolutionHeadline, /\+180% páginas em relação a setembro/);

  // Books & Goals
  assert.equal(wrapped.completedBooks.length, 1);
  assert.equal(wrapped.completedBooks[0].book.id, 'b1');
  assert.equal(wrapped.completedBooks[0].completionRating, 5);
  assert.equal(wrapped.inProgressBooks.length, 1);
  assert.equal(wrapped.inProgressBooks[0].book.id, 'b2');
  assert.equal(wrapped.featuredBook?.book.id, 'b1');
  assert.equal(wrapped.habitDaysReached, 4);
  assert.deepEqual(wrapped.annualGoal, { completedInYear: 1, target: 12, year: 2026 });

  // Memories & Genres
  assert.equal(wrapped.memoriesCount, 1);
  assert.equal(wrapped.featuredMemory?.id, 'm1');
  assert.equal(wrapped.topGenre?.id, 'fantasy');
  assert.deepEqual(wrapped.slides, [
    'cover',
    'time-evolution',
    'consistency',
    'books',
    'memories-genres',
    'summary',
  ]);

  const shareText = formatWrappedShareMessage(wrapped, 'Jean');
  assert.match(shareText, /Outubro 2026/);
  assert.match(shareText, /280 páginas/);
  assert.match(shareText, /1 livro concluído/);
});

test('getAvailableWrappedMonths ignores current month and includes legacy reading days', () => {
  const now = new Date('2026-11-10T12:00:00');
  const sessions = [
    makeSession({ id: 's1', bookId: 'b1', readingDate: '2026-11-02' }), // current month — excluded
    makeSession({ id: 's2', bookId: 'b1', readingDate: '2026-08-14' }),
  ];
  const months = getAvailableWrappedMonths(
    {
      books: [],
      sessions,
      legacyReadingDays: ['2026-10-05'],
      readingHistoryVersion: 1,
    },
    now,
  );
  assert.deepEqual(months, ['2026-10', '2026-08']);
});

test('empty month gracefully produces hasActivity=false and minimal slide list', () => {
  const wrapped = computeMonthlyWrapped({ books: [], sessions: [] }, '2026-10');
  assert.equal(wrapped.hasActivity, false);
  assert.deepEqual(wrapped.slides, ['cover', 'summary']);
  assert.equal(wrapped.longestStreak, 0);
  assert.equal(wrapped.bestDay, null);
});

test('readingStatus and markpoints cover completion-only, marathon, streak, and contemplative tiers', () => {
  // 1. Completion-only month (like June 2023 with 1 book completed and no timer sessions)
  const completionOnly = computeMonthlyWrapped(
    {
      books: [
        makeBook({
          id: 'b-jun',
          title: 'A Sutil Arte de Ligar o F*da-se',
          status: 'completed',
          completedOn: '2023-06-04',
          rating: 5,
          completions: [{ id: 'c-jun', date: '2023-06-04', rating: 5, notes: 'Mudou minha maneira de pensar' }],
        }),
      ],
      sessions: [],
    },
    '2023-06',
  );
  assert.equal(completionOnly.hasActivity, true);
  assert.equal(completionOnly.readingStatus.title, 'Capítulo Fechado');
  assert.ok(completionOnly.markpoints.some((m) => m.id === 'done-any'));
  assert.equal(completionOnly.completedBooks[0].completionNotes, 'Mudou minha maneira de pensar');
  assert.ok(completionOnly.slides.includes('time-evolution'));

  // 2. Marathoner tier (1000+ pages)
  const marathon = computeMonthlyWrapped(
    {
      books: [makeBook({ id: 'b-m', title: 'O Senhor dos Anéis', totalPages: 1200, currentPage: 1100 })],
      sessions: [
        makeSession({ id: 'sm1', bookId: 'b-m', readingDate: '2026-10-02', startingPage: 0, endingPage: 600, totalPages: 1200, durationSeconds: 36000 }),
        makeSession({ id: 'sm2', bookId: 'b-m', readingDate: '2026-10-05', startingPage: 600, endingPage: 1100, totalPages: 1200, durationSeconds: 30000 }),
      ],
    },
    '2026-10',
  );
  assert.equal(marathon.readingStatus.title, 'Maratonista Literário');
  assert.ok(marathon.markpoints.some((m) => m.id === 'pages-1000'));

  // 3. 14+ day streak legend
  const streakSessions = Array.from({ length: 14 }, (_, idx) =>
    makeSession({
      id: `ss-${idx}`,
      bookId: 'b-s',
      readingDate: `2026-10-${String(idx + 1).padStart(2, '0')}`,
      startingPage: idx * 10,
      endingPage: (idx + 1) * 10,
      totalPages: 400,
      durationSeconds: 1200,
    }),
  );
  const streakWrapped = computeMonthlyWrapped(
    { books: [makeBook({ id: 'b-s', title: 'Hábito', totalPages: 400 })], sessions: streakSessions },
    '2026-10',
  );
  assert.equal(streakWrapped.longestStreak, 14);
  assert.equal(streakWrapped.readingStatus.title, 'Chama Inabalável');
  assert.ok(streakWrapped.markpoints.some((m) => m.id === 'streak-14'));
});

test('groupWrappedMonthsByYear deduplicates, filters invalid keys, and sorts years and months descending', () => {
  const grouped = groupWrappedMonthsByYear([
    '2023-06',
    '2026-08',
    '2026-10',
    '2026-10',
    '2025-12',
    'invalid',
    '2025-03',
  ]);
  assert.deepEqual(grouped, [
    { year: '2026', months: ['2026-10', '2026-08'] },
    { year: '2025', months: ['2025-12', '2025-03'] },
    { year: '2023', months: ['2023-06'] },
  ]);
  assert.deepEqual(groupWrappedMonthsByYear([]), []);
});

test('shouldShowWrappedLaunchDialog strictly gates on previous month activity, seen/dismissed state, and safe UI state', () => {
  const ready: WrappedLaunchDialogInput = {
    isLoaded: true,
    previousMonthKey: '2026-10',
    hasPreviousMonthActivity: true,
    seenMonth: null,
    dialogHandledMonth: null,
    onboardingStatus: 'completed',
    onboardingRewardPending: false,
    completingBookId: undefined,
    coverRewardBookId: undefined,
    notificationHydrated: true,
    notificationInvitation: 'resolved',
    hasPendingDeepLink: false,
    hasActiveTimer: false,
    hasUnlockedCollection: false,
    isOrganizingRoom: false,
    hasOpenDialog: false,
    isAuthLoading: false,
    pathname: '/',
  };

  assert.equal(shouldShowWrappedLaunchDialog(ready), true);
  assert.equal(shouldShowWrappedLaunchDialog({ ...ready, onboardingStatus: 'skipped' }), true);
  assert.equal(shouldShowWrappedLaunchDialog({ ...ready, pathname: '/profile' }), true);
  assert.equal(shouldShowWrappedLaunchDialog({ ...ready, pathname: '/books' }), true);

  // Previous month had no activity (e.g. only old June 2023 exists)
  assert.equal(shouldShowWrappedLaunchDialog({ ...ready, hasPreviousMonthActivity: false }), false);

  // Already seen or dismissed for previousMonthKey
  assert.equal(shouldShowWrappedLaunchDialog({ ...ready, seenMonth: '2026-10' }), false);
  assert.equal(shouldShowWrappedLaunchDialog({ ...ready, dialogHandledMonth: '2026-10' }), false);

  // Seen/dismissed in an earlier month still allows new month dialog on Day 1
  assert.equal(
    shouldShowWrappedLaunchDialog({
      ...ready,
      seenMonth: '2026-09',
      dialogHandledMonth: '2026-09',
    }),
    true,
  );

  // Unsafe lifecycle or modal states block the dialog
  const blockers: Partial<WrappedLaunchDialogInput>[] = [
    { isLoaded: false },
    { onboardingStatus: 'in_progress' },
    { onboardingStatus: 'not_started' },
    { onboardingRewardPending: true },
    { completingBookId: 'book-1' },
    { coverRewardBookId: 'book-2' },
    { notificationHydrated: false },
    { notificationInvitation: 'pending' },
    { hasPendingDeepLink: true },
    { hasActiveTimer: true },
    { hasUnlockedCollection: true },
    { isOrganizingRoom: true },
    { hasOpenDialog: true },
    { isAuthLoading: true },
    { pathname: '/monthly-wrapped' },
    { pathname: '/reading-timer' },
    { pathname: '/onboarding' },
    { pathname: '/book-reward' },
    { pathname: '/wrapped-history' },
  ];
  for (const blocker of blockers) {
    assert.equal(shouldShowWrappedLaunchDialog({ ...ready, ...blocker }), false, JSON.stringify(blocker));
  }
});
