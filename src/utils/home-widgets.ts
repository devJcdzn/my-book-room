import type { Book, ReadingSession } from '@/src/types/book';
import { annualProgress } from './reading-goal';
import { localDateKey } from './reading-days';

export const WIDGET_SIZES = { small: { width: 160, height: 160, rows: 1 }, medium: { width: 320, height: 160, rows: 1 }, large: { width: 320, height: 368, rows: 4 }, tall: { width: 160, height: 368, rows: 4 }, wide: { width: 320, height: 110, rows: 1 } } as const;
export type WidgetSize = keyof typeof WIDGET_SIZES;

export function widgetReadingData(books: Book[], sessions: ReadingSession[], activeBookId?: string,
  goal?: { year: number; target: number }, now = new Date()) {
  const book = books.find(book => book.id === activeBookId && book.status === 'reading');
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  start.setDate(start.getDate() - (start.getDay() + 6) % 7);
  const end = new Date(start); end.setDate(end.getDate() + 7);
  const today = localDateKey(now);
  const week = sessions.filter(session => session.readingDate >= localDateKey(start) && session.readingDate <= today);
  return {
    book: book ? { id: book.id, title: book.title, author: book.author,
      progress: Math.max(0, Math.min(1, book.currentPage / Math.max(1, book.totalPages))),
      page: book.currentPage, totalPages: book.totalPages } : null,
    weeklyPages: week.reduce((sum, session) => sum + session.pagesRead, 0),
    weeklyMinutes: Math.floor(week.reduce((sum, session) => sum + (session.durationSeconds ?? 0), 0) / 60),
    weekEnds: end.getTime() / 1000,
    year: now.getFullYear(), completed: annualProgress(books, now.getFullYear()),
    annualTarget: goal?.year === now.getFullYear() ? goal.target : 0,
  };
}

// react-native-view-shot returns an absolute path on iOS, not a file URL.
export function widgetFileUri(value: string): string | undefined {
  if (value.startsWith('file://')) return value;
  return value.startsWith('/') ? `file://${value}` : undefined;
}
