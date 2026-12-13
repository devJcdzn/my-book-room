import {
  bookCatalogClient,
  findCatalogEditionByIsbn,
  type BookCatalogClient,
} from '@/src/services/book-catalog';
import {
  isValidIsbn,
  mergeUniqueResults,
  normalizeIsbn,
  OPEN_LIBRARY_PAGE_SIZE,
  openLibraryClient,
  type BookSearchPage,
} from '@/src/services/open-library';
import { supabase } from '@/src/services/supabase';
import type { BookSearchResult, CatalogLocale } from '@/src/types/book';
import { getPreferredCatalogLocale, isCanonicalBookKey } from '@/src/utils/book-key';

type SearchProvider = Pick<typeof openLibraryClient, 'searchBooks' | 'trendingBooks'>;

export type EdgeSearchRequest = {
  query: string;
  page: number;
  limit: number;
  locale: CatalogLocale;
  mode: 'catalog' | 'scanner';
  isbn?: string;
  title?: string;
  author?: string;
};

export type EdgeSearchInvoker = (
  body: EdgeSearchRequest,
  signal?: AbortSignal,
) => Promise<BookSearchPage | undefined>;

export type SearchSources = {
  catalog: BookCatalogClient;
  openLibrary: SearchProvider;
  edgeSearch?: EdgeSearchInvoker;
};

const EDGE_TIMEOUT_MS = 8_500;

const emptyPage = (page: number): BookSearchPage => ({ results: [], page, hasMore: false });

const isValidSearchResult = (item: unknown): item is BookSearchResult => {
  if (!item || typeof item !== 'object') return false;
  const book = item as Partial<BookSearchResult>;
  return typeof book.workKey === 'string'
    && isCanonicalBookKey(book.workKey)
    && typeof book.title === 'string'
    && book.title.trim().length > 0
    && typeof book.author === 'string'
    && book.author.trim().length > 0;
};

const invokeEdgeSearch: EdgeSearchInvoker = async (body, signal) => {
  if (!supabase) return undefined;
  const controller = new AbortController();
  const onAbort = () => controller.abort(signal?.reason);
  signal?.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(new DOMException('Timeout', 'TimeoutError')), EDGE_TIMEOUT_MS);

  try {
    const { data, error } = await supabase.functions.invoke<{
      results?: unknown[];
      page?: number;
      hasMore?: boolean;
    }>('search-books', {
      body,
      signal: controller.signal,
    });
    if (error || !data || !Array.isArray(data.results)) return undefined;
    const results = data.results.filter(isValidSearchResult);
    return {
      results,
      page: typeof data.page === 'number' ? data.page : body.page,
      hasMore: Boolean(data.hasMore),
    };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
};

const defaultSources = (): SearchSources => ({
  catalog: bookCatalogClient,
  openLibrary: openLibraryClient,
  edgeSearch: supabase ? invokeEdgeSearch : undefined,
});

export const searchBookSources = async (
  query: string,
  page: number,
  signal: AbortSignal | undefined,
  sources: SearchSources = defaultSources(),
  locale: CatalogLocale = getPreferredCatalogLocale(),
): Promise<BookSearchPage> => {
  const normalizedQuery = query.trim();

  if (sources.edgeSearch) {
    try {
      const edgePage = await sources.edgeSearch(
        {
          query: normalizedQuery,
          page,
          limit: OPEN_LIBRARY_PAGE_SIZE,
          locale,
          mode: 'catalog',
        },
        signal,
      );
      if (edgePage) return edgePage;
    } catch (error) {
      if (signal?.aborted) throw error;
      // Edge Function fallback: continua para busca local (Supabase + Open Library) para não interromper o usuário.
    }
  }

  if (signal?.aborted) throw signal.reason ?? new Error('Busca cancelada');
  if (normalizedQuery.length < 2) return sources.openLibrary.trendingBooks(page, signal);

  let catalogPage = emptyPage(page);
  try {
    catalogPage = await sources.catalog.searchBooks(normalizedQuery, page, signal, locale);
  } catch {
    // O catálogo remoto é uma aceleração opcional; a Open Library continua sendo o fallback.
  }

  if (signal?.aborted) throw signal.reason ?? new Error('Busca cancelada');
  if (catalogPage.results.length >= OPEN_LIBRARY_PAGE_SIZE) return catalogPage;

  try {
    const openLibraryPage = await sources.openLibrary.searchBooks(normalizedQuery, page, signal);
    if (!signal?.aborted && sources.catalog.available) {
      for (const result of openLibraryPage.results) {
        void sources.catalog.upsertBook({ result, locale }).catch(() => undefined);
      }
    }
    return {
      results: mergeUniqueResults(catalogPage.results, openLibraryPage.results),
      page,
      hasMore: catalogPage.hasMore || openLibraryPage.hasMore,
    };
  } catch (error) {
    if (catalogPage.results.length) return catalogPage;
    throw error;
  }
};

export const searchScannerBookSources = async (
  input: {
    isbn?: string;
    title?: string;
    author?: string;
    locale?: CatalogLocale;
  },
  signal?: AbortSignal,
  sources: SearchSources = defaultSources(),
): Promise<BookSearchResult[]> => {
  const locale = input.locale ?? getPreferredCatalogLocale();
  const cleanIsbn = input.isbn && isValidIsbn(input.isbn) ? normalizeIsbn(input.isbn) : undefined;
  const title = input.title?.trim() || undefined;
  const author = input.author?.trim() || undefined;
  const text = [title, author].filter(Boolean).join(' ').trim();

  if (!cleanIsbn && !text) return [];

  if (sources.edgeSearch) {
    try {
      const edgePage = await sources.edgeSearch(
        {
          query: cleanIsbn ?? text,
          page: 1,
          limit: 6,
          locale,
          mode: 'scanner',
          isbn: cleanIsbn,
          title,
          author,
        },
        signal,
      );
      if (edgePage) return edgePage.results.slice(0, 6);
    } catch (error) {
      if (signal?.aborted) throw error;
    }
  }

  // Fallback local se a Edge Function estiver indisponível
  let matches: BookSearchResult[] = [];
  if (cleanIsbn) {
    const official = await sources.openLibrary.searchBooks(cleanIsbn, 1, signal).catch(() => undefined);
    matches = official?.results ?? [];
    if (!matches.length) {
      const cached = await findCatalogEditionByIsbn(cleanIsbn, locale).catch(() => undefined);
      if (cached) matches = [cached];
    }
  }
  if (!matches.length && text) {
    matches = (await sources.catalog.searchBooks(text, 1, signal, locale).catch(() => emptyPage(1))).results;
    if (!matches.length) matches = (await sources.openLibrary.searchBooks(text, 1, signal)).results;
    if (!matches.length && author && title) {
      matches = (await sources.openLibrary.searchBooks(title, 1, signal)).results;
    }
  }
  return matches.slice(0, 6);
};
