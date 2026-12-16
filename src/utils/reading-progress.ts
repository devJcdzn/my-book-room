import type { Book } from '@/src/types/book';

export type PercentRange = { startingPercent?: number; endingPercent?: number };

export function validPercent(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100;
}

export function pagePercent(page: number, total: number) {
  if (!total) return 0;
  return page >= total ? 100 : Math.min(99, Math.round(page * 100 / total));
}

export function percentPage(percent: number, total: number) {
  if (!total) return 0;
  return percent === 100 ? total : Math.min(total - 1, Math.round(percent * total / 100));
}

export function bookPercent(book: Book) {
  return book.status === 'completed' ? 100 : book.currentPercent ?? pagePercent(book.currentPage, book.totalPages);
}
