import type { BookArtwork } from './book-artwork';
import type { BookCategoryRatings } from '@/src/utils/book-rating';
export type BookStatus = 'want-to-read' | 'reading' | 'completing' | 'completed';

export type BookSource = 'open-library' | 'manual';

export type ReadingEntry = {
  id: string;
  title?: string;
  text: string;
  createdAt: string;
  page?: number;
  isFavorite: boolean;
  color?: string;
  folderId?: string;
  tags?: string[];
};

export type ReadingFolder = {
  id: string;
  name: string;
  colorId: string;
  coverImage?: string;
};

export type ReadingTimerPhase = 'running' | 'paused' | 'review';

export type ReadingTimer = {
  id: string;
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  coverUrl?: string;
  coverColor: string;
  totalPages: number;
  startingPage: number;
  startedAt: string;
  phase: ReadingTimerPhase;
  elapsedMs: number;
  segmentStartedAt?: string;
  endedAt?: string;
};

type ReadingSessionDetails = {
  id: string;
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  coverUrl?: string;
  coverColor: string;
  totalPages: number;
  name: string;
  description?: string;
  startingPage: number;
  endingPage: number;
  pagesRead: number;
  readingDate: string;
  createdAt: string;
};

export type ReadingSession = ReadingSessionDetails & (
  | { source: 'timer'; startedAt: string; endedAt: string; durationSeconds: number }
  | { source: 'manual'; startedAt?: never; endedAt?: never; durationSeconds?: number }
);

export type BookSearchResult = {
  workKey: string;
  editionKey?: string;
  title: string;
  author: string;
  totalPages?: number;
  totalPagesSource?: 'open_library' | 'user';
  coverId?: number;
  coverUrl?: string;
  isbn?: string;
  firstPublishYear?: number;
};

export type BookCompletion = {
  id: string;
  date: string;
  createdAt?: string;
  rating?: number;
  notes?: string;
  categoryRatings?: BookCategoryRatings;
};

export type Book = {
  id: string;
  source: BookSource;
  openLibraryWorkKey?: string;
  openLibraryEditionKey?: string;
  catalogIsbn?: string;
  coverId?: number;
  coverUrl?: string;
  isbn?: string;
  asin?: string;
  artwork?: BookArtwork;
  shelfFace?: 'cover';
  firstPublishYear?: number;
  title: string;
  author: string;
  coverColor: string;
  dominantCoverColor?: string;
  totalPages: number;
  currentPage: number;
  status: BookStatus;
  shelfId?: string;
  completedOn?: string;
  completions?: BookCompletion[];
  rating?: number;
  categoryRatings?: BookCategoryRatings;
  notes?: string;
  readingEntries?: ReadingEntry[];
};
