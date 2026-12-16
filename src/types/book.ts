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
  stickerIds?: string[];
};

export type ReadingFolder = {
  id: string;
  name: string;
  colorId: string;
  coverImage?: string;
  stickerId?: string;
  stickerPosition?: 'left' | 'center' | 'right';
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
  startingPercent?: number;
  startingPage: number;
  startedAt: string;
  phase: ReadingTimerPhase;
  elapsedMs: number;
  segmentStartedAt?: string;
  endedAt?: string;
};

type ReadingSessionDetails = {
  cardStyle?: import('../utils/community').CardStyle;
  id: string;
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  coverUrl?: string;
  coverColor: string;
  totalPages: number;
  name: string;
  description?: string;
  startingPercent?: number;
  startingPage: number;
  endingPercent?: number;
  endingPage: number;
  pagesRead: number;
  readingDate: string;
  createdAt: string;
};

export type ReadingSession = ReadingSessionDetails & (
  | { source: 'timer'; startedAt: string; endedAt: string; durationSeconds: number }
  | { source: 'manual'; startedAt?: never; endedAt?: never; durationSeconds?: number }
);

export type BookSeriesSource = 'open_library' | 'google_books' | 'wikidata' | 'combined';

export type BookSeriesMembership = {
  collectionId: string;
  title: string;
  position?: number;
  positionLabel?: string;
  wikidataQid?: string;
  openLibrarySeries?: string;
  totalBooks?: number;
  source: BookSeriesSource;
};

export type BookCollectionItem = {
  itemKey: string;
  workKey?: string;
  editionKey?: string;
  isbn?: string;
  wikidataQid?: string;
  title: string;
  author: string;
  position?: number;
  positionLabel?: string;
  firstPublishYear?: number;
  totalPages?: number;
  coverId?: number;
  coverUrl?: string;
  source: BookSeriesSource;
};

export type BookCollection = {
  id: string;
  title: string;
  author?: string;
  wikidataQid?: string;
  openLibrarySeries?: string;
  totalBooks: number;
  items: BookCollectionItem[];
  sources: BookSeriesSource[];
};

export type CatalogLocale = 'pt' | 'en' | 'es';
export type BookPagesSource = 'open_library' | 'google_books' | 'user';

export type BookAuthor = { name: string; key?: string };

export type BookSearchResult = {
  authors?: BookAuthor[];
  workKey: string;
  editionKey?: string;
  googleVolumeId?: string;
  wikidataQid?: string;
  locale?: CatalogLocale;
  title: string;
  author: string;
  totalPages?: number;
  totalPagesSource?: BookPagesSource;
  coverId?: number;
  coverUrl?: string;
  isbn?: string;
  firstPublishYear?: number;
  publisher?: string;
  thickness?: number;
  description?: string;
  subjects?: string[];
  series?: BookSeriesMembership;
};

export type BookCompletion = {
  cardStyle?: import('../utils/community').CardStyle;
  id: string;
  date: string;
  createdAt?: string;
  rating?: number;
  notes?: string;
  categoryRatings?: BookCategoryRatings;
};

export type Book = {
  addedAt?: number;
  readingPlan?: import('../utils/reading-plan').ReadingPlan;
  authors?: BookAuthor[];
  pendingCatalog?: boolean;
  genres?: import('../utils/sticker-rewards').Genre[];
  genresConfirmed?: boolean;
  id: string;
  source: BookSource;
  openLibraryWorkKey?: string;
  openLibraryEditionKey?: string;
  catalogIsbn?: string;
  publisher?: string;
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
  currentPercent?: number;
  currentPage: number;
  status: BookStatus;
  shelfId?: string;
  completedOn?: string;
  completions?: BookCompletion[];
  isFavorite?: boolean;
  rating?: number;
  categoryRatings?: BookCategoryRatings;
  notes?: string;
  readingEntries?: ReadingEntry[];
  series?: BookSeriesMembership;
};
