import type { Book, ReadingSession } from '@/src/types/book';
import { isReadingDate, localDateKey } from '@/src/utils/reading-days';
import { GENRES, genresOf, type Genre } from '@/src/utils/sticker-rewards';

export type InsightsPeriod = 'week' | 'month' | 'year';

export const MIN_RELIABLE_PACE_SECONDS = 120;
const MAX_REALISTIC_PAGES_PER_HOUR = 180;

const positive = (value: number | undefined) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;

function sessionPages(session: ReadingSession) {
  const { startingPage, endingPage, totalPages } = session;
  return Number.isInteger(startingPage) && Number.isInteger(endingPage)
    && startingPage >= 0 && endingPage <= totalPages
    ? positive(endingPage - startingPage)
    : 0;
}

function periodStart(date: Date, period: InsightsPeriod, offset = 0) {
  const year = date.getFullYear();
  const month = date.getMonth();
  if (period === 'year') return new Date(year + offset, 0, 1, 12);
  if (period === 'month') return new Date(year, month + offset, 1, 12);
  const mondayOffset = (date.getDay() + 6) % 7;
  return new Date(year, month, date.getDate() - mondayOffset + offset * 7, 12);
}

function summarize(sessions: readonly ReadingSession[]) {
  let timedSeconds = 0;
  let manualSeconds = 0;
  let totalPages = 0;
  let pacePages = 0;
  let paceSeconds = 0;
  let sessionCount = 0;
  const activity = new Map<string, number>();
  const hours = Array<number>(24).fill(0);

  for (const session of sessions) {
    const pages = sessionPages(session);
    const seconds = positive(session.durationSeconds);
    if (!pages && !seconds) continue;

    sessionCount += 1;
    totalPages += pages;
    activity.set(session.readingDate, (activity.get(session.readingDate) ?? 0) + 1);
    if (session.source === 'timer') {
      timedSeconds += seconds;
      const hour = new Date(session.startedAt).getHours();
      if (Number.isInteger(hour)) hours[hour] += 1;
    } else {
      manualSeconds += seconds;
    }
    if (pages && seconds) {
      pacePages += pages;
      paceSeconds += seconds;
    }
  }

  return {
    sessionCount, totalPages, timedSeconds, manualSeconds,
    totalSeconds: timedSeconds + manualSeconds,
    pacePages,
    paceSeconds,
    pagesPerSession: sessionCount ? totalPages / sessionCount : null,
    pagesPerHour: paceSeconds ? (pacePages * 3600) / paceSeconds : null,
    activity, hours,
  };
}

export function getReliablePagesPerHour(pacePages: number, paceSeconds: number): number | null {
  if (pacePages <= 0 || paceSeconds < MIN_RELIABLE_PACE_SECONDS) return null;
  const raw = (pacePages * 3600) / paceSeconds;
  if (!Number.isFinite(raw) || raw <= 0 || raw > MAX_REALISTIC_PAGES_PER_HOUR) return null;
  return raw;
}

export function getReadingInsights(
  sessions: readonly ReadingSession[],
  period: InsightsPeriod,
  now = new Date(),
  offset = 0,
) {
  const previousStart = localDateKey(periodStart(now, period, offset - 1));
  const start = localDateKey(periodStart(now, period, offset));
  const end = localDateKey(periodStart(now, period, offset + 1));
  const today = localDateKey(now);
  const valid = sessions.filter(session => isReadingDate(session.readingDate)
    && session.readingDate <= today && (sessionPages(session) > 0 || positive(session.durationSeconds) > 0));
  const lastReading = valid.reduce((last, { readingDate }) =>
    readingDate < start && readingDate > last ? readingDate : last, '');
  const lastDate = new Date(lastReading + 'T12:00:00');
  const yearDelta = lastDate.getFullYear() - now.getFullYear();
  const lastOffset = !lastReading ? undefined
    : period === 'year' ? yearDelta
    : period === 'month' ? yearDelta * 12 + lastDate.getMonth() - now.getMonth()
    : Math.round((+periodStart(lastDate, 'week', 0) - +periodStart(now, 'week', 0)) / 604_800_000);
  const currentSessions = valid.filter(session => session.readingDate >= start && session.readingDate < end);
  const byDay = new Map<string, ReadingSession[]>();
  const byMonth = new Map<string, ReadingSession[]>();
  for (const session of currentSessions) {
    const month = session.readingDate.slice(0, 7);
    if (!byDay.has(session.readingDate)) byDay.set(session.readingDate, []);
    if (!byMonth.has(month)) byMonth.set(month, []);
    byDay.get(session.readingDate)!.push(session);
    byMonth.get(month)!.push(session);
  }
  const days: string[] = [];
  for (const date = new Date(`${start}T12:00:00`); localDateKey(date) < end; date.setDate(date.getDate() + 1)) {
    days.push(localDateKey(date));
  }
  const buckets = period === 'year'
    ? days.filter(day => day.endsWith('-01')).map(day => summarize(byMonth.get(day.slice(0, 7)) ?? []))
    : days.map(day => summarize(byDay.get(day) ?? []));
  return {
    start, end, today, days, buckets, byDay, lastOffset, lastReading, currentSessions,
    current: summarize(currentSessions),
    previous: summarize(valid.filter(session => session.readingDate >= previousStart && session.readingDate < start)),
  };
}

export function estimateRemainingReadingSeconds(
  book: Pick<Book, 'id' | 'currentPage' | 'totalPages'>,
  sessions: readonly ReadingSession[],
) {
  if (!Number.isInteger(book.totalPages) || !Number.isInteger(book.currentPage)
    || book.currentPage < 0 || book.currentPage >= book.totalPages) return null;
  const stats = summarize(sessions.filter(session => session.bookId === book.id));
  const pace = getReliablePagesPerHour(stats.pacePages, stats.paceSeconds);
  return pace ? ((book.totalPages - book.currentPage) / pace) * 3600 : null;
}

export type GenreBreakdownItem = {
  id: Genre;
  label: string;
  count: number;
};

export type GenreBreakdownResult = {
  items: GenreBreakdownItem[];
  categorizedBooks: number;
  totalBooksInScope: number;
};

export function getGenreBreakdown(
  books: readonly Book[],
  sessions: readonly ReadingSession[],
  scope: 'period' | 'all',
  start?: string,
  end?: string,
): GenreBreakdownResult {
  const periodBookIds = new Set<string>();
  if (scope === 'period' && start && end) {
    for (const session of sessions) {
      if (isReadingDate(session.readingDate) && session.readingDate >= start && session.readingDate < end) {
        periodBookIds.add(session.bookId);
      }
    }
    for (const book of books) {
      const completedInPeriod =
        (book.completions ?? []).some((c) => c.date >= start && c.date < end)
        || (Boolean(book.completedOn) && book.completedOn! >= start && book.completedOn! < end);
      if (completedInPeriod) periodBookIds.add(book.id);
    }
  }

  const scopedBooks = scope === 'period'
    ? books.filter((book) => periodBookIds.has(book.id))
    : books.filter((book) => book.status !== 'want-to-read' || (book.completions?.length ?? 0) > 0);

  const counts = new Map<Genre, number>();
  let categorizedBooks = 0;

  for (const book of scopedBooks) {
    const bookGenres = genresOf(book.genres);
    if (!bookGenres.length) continue;
    categorizedBooks += 1;
    for (const genre of bookGenres) {
      counts.set(genre, (counts.get(genre) ?? 0) + 1);
    }
  }

  const items: GenreBreakdownItem[] = [...counts.entries()]
    .map(([id, count]) => ({ id, label: GENRES[id], count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'pt-BR'));

  return {
    items,
    categorizedBooks,
    totalBooksInScope: scopedBooks.length,
  };
}

export function getReadingStreaks(sessions: readonly ReadingSession[], todayKey: string) {
  const daySet = new Set<string>();
  for (const session of sessions) {
    if (
      isReadingDate(session.readingDate)
      && session.readingDate <= todayKey
      && (sessionPages(session) > 0 || positive(session.durationSeconds) > 0)
    ) {
      daySet.add(session.readingDate);
    }
  }
  const sorted = [...daySet].sort();
  if (!sorted.length) return { currentStreak: 0, bestStreak: 0, totalActiveDays: 0 };

  const diffDays = (a: string, b: string) =>
    Math.round((+new Date(`${b}T12:00:00`) - +new Date(`${a}T12:00:00`)) / 86_400_000);

  let bestStreak = 1;
  let running = 1;
  for (let i = 1; i < sorted.length; i += 1) {
    if (diffDays(sorted[i - 1], sorted[i]) === 1) {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else {
      running = 1;
    }
  }

  const last = sorted[sorted.length - 1];
  const gapFromToday = diffDays(last, todayKey);
  let currentStreak = 0;
  if (gapFromToday <= 1) {
    currentStreak = 1;
    for (let i = sorted.length - 2; i >= 0; i -= 1) {
      if (diffDays(sorted[i], sorted[i + 1]) === 1) currentStreak += 1;
      else break;
    }
  }

  return { currentStreak, bestStreak, totalActiveDays: sorted.length };
}

export function getWeekdayDistribution(sessions: readonly ReadingSession[]) {
  // Monday (0) .. Sunday (6)
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const session of sessions) {
    if (!isReadingDate(session.readingDate)) continue;
    if (sessionPages(session) <= 0 && positive(session.durationSeconds) <= 0) continue;
    const day = new Date(`${session.readingDate}T12:00:00`).getDay();
    const mondayIndex = (day + 6) % 7;
    counts[mondayIndex] += 1;
  }
  const peakCount = Math.max(...counts);
  const peakIndex = peakCount > 0 ? counts.indexOf(peakCount) : -1;
  return { counts, peakCount, peakIndex };
}

export function getCompletedBooksSummary(books: readonly Book[], start: string, end: string) {
  const ratings: number[] = [];
  let completedCount = 0;

  for (const book of books) {
    const completions = book.completions ?? [];
    if (completions.length > 0) {
      const inRange = completions.filter((c) => c.date >= start && c.date < end);
      if (inRange.length > 0) {
        completedCount += inRange.length;
        for (const c of inRange) {
          const rating = c.rating ?? book.rating;
          if (typeof rating === 'number' && rating > 0) ratings.push(rating);
        }
      }
    } else if (book.status === 'completed' && book.completedOn && book.completedOn >= start && book.completedOn < end) {
      completedCount += 1;
      if (typeof book.rating === 'number' && book.rating > 0) ratings.push(book.rating);
    }
  }

  const averageRating = ratings.length > 0
    ? ratings.reduce((sum, r) => sum + r, 0) / ratings.length
    : null;

  return { completedCount, averageRating, ratedCount: ratings.length };
}
