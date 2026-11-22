import type { Book, ReadingSession } from '@/src/types/book';
import { isReadingDate, localDateKey } from '@/src/utils/reading-days';

export type InsightsPeriod = 'week' | 'month' | 'year';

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
    pagesPerSession: sessionCount ? totalPages / sessionCount : null,
    pagesPerHour: paceSeconds ? (pacePages * 3600) / paceSeconds : null,
    activity, hours,
  };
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
    start, today, days, buckets, byDay,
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
  const pace = summarize(sessions.filter(session => session.bookId === book.id)).pagesPerHour;
  return pace ? ((book.totalPages - book.currentPage) / pace) * 3600 : null;
}
