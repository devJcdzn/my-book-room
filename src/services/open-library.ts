import { editionThickness } from '../types/book-artwork';
import { supabase } from '@/src/services/supabase';
import type { BookSearchResult, CatalogLocale } from '@/src/types/book';
import {
  extractGoogleVolumeId,
  extractIsbnFromBookKey,
  getPreferredCatalogLocale,
  isCanonicalBookKey,
  isOpenLibraryWorkKey,
} from '@/src/utils/book-key';

const API_URL = 'https://openlibrary.org';
const COVER_URL = 'https://covers.openlibrary.org/b/id';
export const OPEN_LIBRARY_PAGE_SIZE = 10;
const PAGE_SIZE = OPEN_LIBRARY_PAGE_SIZE;
const SEARCH_TTL = 15 * 60_000;
const TRENDING_TTL = 30 * 60_000;
const MAX_CACHE_ENTRIES = 50;

const BASE_FIELDS = [
  'key',
  'title',
  'author_name',
  'author_key',
  'cover_i',
  'number_of_pages_median',
  'first_publish_year',
  'edition_key',
].join(',');

const EDITION_FIELDS = [
  'editions',
  'editions.key',
  'editions.title',
  'editions.isbn',
  'editions.cover_i',
  'editions.language',
  'editions.number_of_pages',
].join(',');

type SearchDocument = {
  key?: string;
  title?: string;
  author_name?: string[];
  author_key?: string[];
  isbn?: string[];
  cover_i?: number;
  number_of_pages_median?: number;
  first_publish_year?: number;
  edition_key?: string[];
  editions?: {
    docs?: {
      key?: string;
      title?: string;
      isbn?: string[];
      cover_i?: number;
      language?: string[];
      number_of_pages?: number;
    }[];
  };
};

type OpenLibraryDescription = string | { value?: string };

type WorkDetailsResponse = {
  description?: OpenLibraryDescription;
  first_publish_date?: string;
  subjects?: string[];
};

type EditionDetailsResponse = {
  description?: OpenLibraryDescription;
  languages?: { key?: string }[];
  number_of_pages?: number;
  publishers?: string[];
  physical_dimensions?: string;
  publish_date?: string;
  isbn_10?: string[];
  isbn_13?: string[];
  series?: string[];
};

export type OpenLibraryBookDetails = {
  description?: string;
  firstPublishDate?: string;
  subjects: string[];
  publishers: string[];
  publishDate?: string;
  editionPageCount?: number;
  thickness?: number;
  isbn?: string;
  series?: string[];
};

export type BookDetailsLookup = {
  workKey?: string;
  editionKey?: string;
  googleVolumeId?: string;
  locale?: CatalogLocale;
  isbn?: string;
  title: string;
  author: string;
};

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const expoFetch: FetchLike = async (input, init) => {
  const { fetch } = await import('expo/fetch');
  return fetch(input, init as Parameters<typeof fetch>[1]) as unknown as Promise<Response>;
};

type CachedBookText = {
  description_pt_br: string | null;
  subjects_pt_br: string[];
  first_publish_date: string | null;
};

type CachedCatalogLocaleDetails = {
  description: string | null;
  subjects: string[] | null;
  publisher: string | null;
  publish_date: string | null;
  total_pages: number | null;
  isbn: string | null;
};

async function getCachedCatalogLocaleDetails(
  bookKey: string,
  locale: CatalogLocale,
  signal?: AbortSignal,
): Promise<OpenLibraryBookDetails | undefined> {
  if (!supabase || !isCanonicalBookKey(bookKey)) return undefined;
  try {
    const request = supabase
      .from('catalog_book_locales')
      .select('description,subjects,publisher,publish_date,total_pages,isbn')
      .eq('book_key', bookKey)
      .eq('locale', locale);
    if (signal) request.abortSignal(signal);
    const { data, error } = await request.maybeSingle<CachedCatalogLocaleDetails>();
    if (error || !data) return undefined;
    const description = cleanText(data.description);
    const subjects = cleanTextList(data.subjects);
    const publisher = cleanText(data.publisher);
    const publishDate = cleanText(data.publish_date);
    const editionPageCount = positivePageCount(data.total_pages);
    const isbn = data.isbn && isValidIsbn(data.isbn) ? normalizeIsbn(data.isbn) : undefined;
    if (!description && !subjects.length && !publisher && !publishDate) return undefined;
    return {
      description,
      subjects,
      publishers: publisher ? [publisher] : [],
      publishDate,
      editionPageCount,
      isbn,
    };
  } catch {
    return undefined;
  }
}

async function getCachedBookText(workKey: string, signal?: AbortSignal): Promise<CachedBookText | undefined> {
  if (!supabase || !/^\/works\/OL\d{1,16}W$/.test(workKey)) return;
  try {
    const request = supabase.from('open_library_book_text')
      .select('description_pt_br,subjects_pt_br,first_publish_date')
      .eq('work_key', workKey);
    if (signal) request.abortSignal(signal);
    const { data, error } = await request.maybeSingle<CachedBookText>();
    if (data) return data;
    if (error || signal?.aborted) return;

    const { data: { session } } = await supabase.auth.getSession();
    if (!session || signal?.aborted) return;
    const result = await supabase.functions.invoke<CachedBookText>('cache-book-text', {
      body: { workKey },
      signal,
    });
    return result.data ?? undefined;
  } catch {
    // Catalog details still load directly from Open Library if the cache is unavailable.
    return undefined;
  }
}

type ClientOptions = {
  getBookText?: typeof getCachedBookText;
  getCatalogLocaleDetails?: typeof getCachedCatalogLocaleDetails;
  fetcher?: FetchLike;
  minIntervalMs?: number;
  timeoutMs?: number;
  retryDelayMs?: number;
};

export type BookSearchPage = {
  results: BookSearchResult[];
  page: number;
  hasMore: boolean;
};

export class OpenLibraryError extends Error {
  constructor(message: string, public readonly status?: number, public readonly retryAfterMs?: number) {
    super(message);
    this.name = 'OpenLibraryError';
  }
}

const positivePageCount = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 99_999
    ? value
    : undefined;

const cleanTextList = (values: unknown, limit = 8) => Array.isArray(values)
  ? values.filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    .map((value) => value.trim())
    .slice(0, limit)
  : [];

const portugueseSubjects = new Map([
  ['fiction', 'Ficção'],
  ['fantasy', 'Fantasia'],
  ['science fiction', 'Ficção científica'],
  ['historical fiction', 'Ficção histórica'],
  ['juvenile fiction', 'Ficção infantojuvenil'],
  ['young adult fiction', 'Ficção juvenil'],
  ['mystery', 'Mistério'],
  ['horror', 'Terror'],
  ['poetry', 'Poesia'],
  ['biography', 'Biografia'],
  ['history', 'História'],
  ['self-help', 'Autoajuda'],
  ['psychology', 'Psicologia'],
]);

const descriptionText = (value: OpenLibraryDescription | undefined) => {
  const description = typeof value === 'string' ? value : value?.value;
  return typeof description === 'string' ? description.trim() || undefined : undefined;
};

const cleanText = (value: unknown) => typeof value === 'string' ? value.trim() || undefined : undefined;

const normalizeMatchText = (value: string) => value.normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase()
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

const cleanKey = (key: string | undefined, prefix: 'works' | 'books') => {
  if (!key) return undefined;
  const identifier = key.split('/').filter(Boolean).at(-1);
  return identifier ? `/${prefix}/${identifier}` : undefined;
};

export const normalizeIsbn = (value: string) => value.replace(/[\s-]/g, '').toUpperCase();

export const isValidIsbn = (value: string) => {
  const isbn = normalizeIsbn(value);
  if (/^\d{13}$/.test(isbn)) {
    const sum = isbn.slice(0, 12).split('').reduce(
      (total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 1 : 3),
      0,
    );
    return (10 - (sum % 10)) % 10 === Number(isbn[12]);
  }
  if (/^\d{9}[\dX]$/.test(isbn)) {
    const sum = isbn.split('').reduce(
      (total, digit, index) => total + (digit === 'X' ? 10 : Number(digit)) * (10 - index),
      0,
    );
    return sum % 11 === 0;
  }
  return false;
};

export const coverUrlForId = (coverId?: number) =>
  coverId ? `${COVER_URL}/${coverId}-M.jpg?default=false` : undefined;

export const mergeUniqueResults = (
  current: BookSearchResult[],
  incoming: BookSearchResult[],
) => {
  const byWork = new Map(current.map((book) => [book.workKey, book]));
  incoming.forEach((book) => {
    if (!byWork.has(book.workKey)) byWork.set(book.workKey, book);
  });
  return [...byWork.values()];
};

export const mapOpenLibraryDocument = (
  document: SearchDocument,
  searchedIsbn?: string,
): BookSearchResult | undefined => {
  const workKey = cleanKey(document.key, 'works');
  const title = document.title?.trim();
  if (!workKey || !title) return undefined;

  const editionDocs = document.editions?.docs ?? [];
  const matchingEdition = searchedIsbn
    ? editionDocs.find((edition) => edition.isbn?.some((isbn) => normalizeIsbn(isbn) === searchedIsbn))
    : undefined;
  const portugueseEdition = editionDocs.find((edition) => edition.language?.includes('por'));
  const edition = matchingEdition ?? portugueseEdition ?? editionDocs[0];
  const matchingCoverId = positiveCoverId(matchingEdition?.cover_i);
  const englishCoverId = positiveCoverId(editionDocs.find((item) => item.language?.includes('eng') && item.cover_i)?.cover_i);
  const workCoverId = positiveCoverId(document.cover_i);
  const portugueseCoverId = positiveCoverId(editionDocs.find((item) => item.language?.includes('por') && item.cover_i)?.cover_i);
  const fallbackCoverId = positiveCoverId(editionDocs.find((item) => item.cover_i)?.cover_i);
  const editionKey = cleanKey(edition?.key ?? document.edition_key?.[0], 'books');
  const coverId = matchingCoverId ?? englishCoverId ?? workCoverId ?? portugueseCoverId ?? fallbackCoverId;
  const totalPages = positivePageCount(edition?.number_of_pages)
    ?? positivePageCount(document.number_of_pages_median);

  return {
    workKey,
    editionKey,
    title: cleanText((matchingEdition ?? portugueseEdition)?.title) ?? title,
    ...(document.author_name?.length ? {
      authors: document.author_name.map((name, i) => ({ name: name.trim(), key: document.author_key?.[i] })).filter(a => a.name),
    } : {}),
    author: document.author_name?.find((author) => author.trim())?.trim() || 'Autor desconhecido',
    totalPages,
    ...(totalPages ? { totalPagesSource: 'open_library' as const } : {}),
    coverId,
    coverUrl: coverUrlForId(coverId),
    isbn: searchedIsbn,
    firstPublishYear: typeof document.first_publish_year === 'number'
      ? document.first_publish_year
      : undefined,
  };
};

function positiveCoverId(value: unknown) {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : undefined;
}

const parseRetryAfter = (value: string | null) => {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1_000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
};

const delay = (milliseconds: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  if (signal?.aborted) {
    reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
    return;
  }
  const timer = setTimeout(resolve, milliseconds);
  signal?.addEventListener('abort', () => {
    clearTimeout(timer);
    reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
  }, { once: true });
});

const isAbortError = (error: unknown) => error instanceof Error && error.name === 'AbortError';

export const createOpenLibraryClient = ({
  getBookText,
  getCatalogLocaleDetails,
  fetcher = expoFetch,
  minIntervalMs = 1_100,
  timeoutMs = 15_000,
  retryDelayMs = 2_000,
}: ClientOptions = {}) => {
  const cache = new Map<string, { expiresAt: number; value: unknown }>();
  const inFlight = new Map<string, Promise<unknown>>();
  let queue = Promise.resolve();
  let lastRequestStartedAt = 0;

  const schedule = <T>(task: () => Promise<T>, signal?: AbortSignal) => {
    const run = queue.then(async () => {
      if (signal?.aborted) throw signal.reason ?? new DOMException('Aborted', 'AbortError');
      const wait = Math.max(0, minIntervalMs - (Date.now() - lastRequestStartedAt));
      if (wait) await delay(wait, signal);
      lastRequestStartedAt = Date.now();
      return task();
    });
    queue = run.then(() => undefined, () => undefined);
    return run;
  };

  const getCached = <T>(url: string) => {
    const entry = cache.get(url);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      cache.delete(url);
      return undefined;
    }
    cache.delete(url);
    cache.set(url, entry);
    return entry.value as T;
  };

  const setCached = (url: string, value: unknown, ttl: number) => {
    cache.delete(url);
    cache.set(url, { expiresAt: Date.now() + ttl, value });
    while (cache.size > MAX_CACHE_ENTRIES) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cache.delete(oldest);
    }
  };

  const fetchAttempt = async (url: string, signal?: AbortSignal) => {
    const controller = new AbortController();
    const onAbort = () => controller.abort(signal?.reason);
    signal?.addEventListener('abort', onAbort, { once: true });
    const timer = setTimeout(() => controller.abort(new DOMException('Timeout', 'TimeoutError')), timeoutMs);
    try {
      return await schedule(() => fetcher(url, { signal: controller.signal }), controller.signal);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    }
  };

  const requestJson = <T>(url: string, ttl: number, signal?: AbortSignal): Promise<T> => {
    const cached = getCached<T>(url);
    if (cached !== undefined) return Promise.resolve(cached);
    const pending = inFlight.get(url) as Promise<T> | undefined;
    if (pending) return pending;

    const request = (async () => {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const response = await fetchAttempt(url, signal);
          if (!response.ok) {
            throw new OpenLibraryError(
              `Open Library respondeu com status ${response.status}.`,
              response.status,
              parseRetryAfter(response.headers.get('Retry-After')),
            );
          }
          let value: T;
          try {
            value = await response.json() as T;
          } catch {
            throw new SyntaxError('A Open Library retornou JSON inválido.');
          }
          setCached(url, value, ttl);
          return value;
        } catch (error) {
          if (isAbortError(error) || (error instanceof Error && error.name === 'TimeoutError')) throw error;
          const status = error instanceof OpenLibraryError ? error.status : undefined;
          const retryable = status === 429 || (status !== undefined && status >= 500) || status === undefined;
          if (!retryable || attempt === 1 || error instanceof SyntaxError) throw error;
          const retryAfter = error instanceof OpenLibraryError ? error.retryAfterMs : undefined;
          await delay(retryAfter ?? retryDelayMs, signal);
        }
      }
      throw new OpenLibraryError('Não foi possível consultar a Open Library.');
    })().finally(() => inFlight.delete(url));

    inFlight.set(url, request);
    return request;
  };

  const editionMetadata = async (editionKey: string, signal?: AbortSignal) => {
    const response = await requestJson<EditionDetailsResponse>(
      `${API_URL}${editionKey}.json`,
      SEARCH_TTL,
      signal,
    );
    return response;
  };

  const getOpenLibraryDetails = async (
    book: BookDetailsLookup,
    signal?: AbortSignal,
  ): Promise<OpenLibraryBookDetails | undefined> => {
    let workKey = isOpenLibraryWorkKey(book.workKey) ? cleanKey(book.workKey, 'works') : undefined;
    let editionKey = cleanKey(book.editionKey, 'books');

    if (!workKey && !editionKey) {
      const isbn = book.isbn && isValidIsbn(book.isbn) ? normalizeIsbn(book.isbn) : undefined;
      const query = isbn
        ? `isbn:${isbn}`
        : `title:${JSON.stringify(book.title.trim())} AND author:${JSON.stringify(book.author.trim())}`;
      const params = new URLSearchParams({
        q: query,
        lang: 'pt',
        limit: String(PAGE_SIZE),
        fields: 'key,title,author_name,isbn,edition_key,editions,editions.key,editions.isbn,editions.language,editions.number_of_pages',
      });
      const search = await requestJson<{ docs?: SearchDocument[] }>(
        `${API_URL}/search.json?${params}`,
        SEARCH_TTL,
        signal,
      );
      const matches = (search.docs ?? []).filter((document) => {
        if (isbn) {
          return document.isbn?.some((value) => normalizeIsbn(value) === isbn)
            || document.editions?.docs?.some((edition) =>
              edition.isbn?.some((value) => normalizeIsbn(value) === isbn));
        }
        return normalizeMatchText(document.title ?? '') === normalizeMatchText(book.title)
          && document.author_name?.some((author) =>
            normalizeMatchText(author) === normalizeMatchText(book.author));
      });
      const uniqueMatchesByWork = new Map<string, SearchDocument>();
      matches.forEach((document) => {
        const key = cleanKey(document.key, 'works');
        if (key) uniqueMatchesByWork.set(key, document);
      });
      const uniqueMatches = [...uniqueMatchesByWork.values()];
      if (uniqueMatches.length !== 1) return undefined;

      const match = uniqueMatches[0];
      workKey = cleanKey(match.key, 'works');
      const matchedEdition = isbn
        ? match.editions?.docs?.find((edition) =>
          edition.isbn?.some((value) => normalizeIsbn(value) === isbn))
        : undefined;
      const portugueseEdition = match.editions?.docs?.find((edition) => edition.language?.includes('por'));
      editionKey = cleanKey(isbn
        ? matchedEdition?.key
        : portugueseEdition?.key ?? match.edition_key?.[0], 'books');
    }

    const workDetails = async () => {
      if (!workKey) return {};
      const cached = await getBookText?.(workKey, signal);
      if (cached) return { cached };
      const work = await requestJson<WorkDetailsResponse>(`${API_URL}${workKey}.json`, SEARCH_TTL, signal);
      return { work };
    };
    const [{ work, cached }, edition] = await Promise.all([
      workDetails(),
      editionKey ? requestJson<EditionDetailsResponse>(`${API_URL}${editionKey}.json`, SEARCH_TTL, signal) : undefined,
    ]);
    const portugueseDescription = edition?.languages?.some(({ key }) => key === '/languages/por')
      ? descriptionText(edition.description)
      : undefined;
    const isbn = [edition?.isbn_13?.[0], edition?.isbn_10?.[0], book.isbn]
      .find((value): value is string => typeof value === 'string' && value.trim().length > 0);

    const thickness = editionThickness(edition?.physical_dimensions);
    const editionSeries = cleanTextList(edition?.series, 4);

    return {
      description: portugueseDescription ?? cleanText(cached?.description_pt_br) ?? descriptionText(work?.description),
      firstPublishDate: cleanText(cached?.first_publish_date ?? work?.first_publish_date),
      subjects: [...new Set(cleanTextList(cached?.subjects_pt_br ?? work?.subjects).map(subject =>
        portugueseSubjects.get(subject.toLowerCase()) ?? subject))],
      publishers: cleanTextList(edition?.publishers, 3),
      publishDate: cleanText(edition?.publish_date),
      editionPageCount: positivePageCount(edition?.number_of_pages),
      ...(thickness ? { thickness } : {}),
      isbn: isbn ? normalizeIsbn(isbn) : undefined,
      ...(editionSeries.length ? { series: editionSeries } : {}),
    };
  };

  const searchBooks = async (query: string, page = 1, signal?: AbortSignal): Promise<BookSearchPage> => {
    const trimmed = query.trim();
    const normalizedIsbn = normalizeIsbn(trimmed);
    const isbn = isValidIsbn(normalizedIsbn) ? normalizedIsbn : undefined;
    const fields = `${BASE_FIELDS},${EDITION_FIELDS}`;
    const params = new URLSearchParams({
      q: isbn ? `isbn:${isbn}` : trimmed,
      lang: 'pt',
      page: String(page),
      limit: String(PAGE_SIZE),
      fields,
    });
    const response = await requestJson<{ docs?: SearchDocument[]; numFound?: number; start?: number }>(
      `${API_URL}/search.json?${params}`,
      SEARCH_TTL,
      signal,
    );
    const documents = response.docs ?? [];
    const results = documents
      .map((document) => mapOpenLibraryDocument(document, isbn))
      .filter((book): book is BookSearchResult => Boolean(book));

    if (isbn && results[0]?.editionKey) {
      try {
        const edition = await editionMetadata(results[0].editionKey, signal);
        const exactPages = positivePageCount(edition.number_of_pages);
        const publisher = cleanTextList(edition.publishers, 1)[0];
        const thickness = editionThickness(edition.physical_dimensions);
        if (publisher) results[0].publisher = publisher;
        if (thickness) results[0].thickness = thickness;
        if (exactPages) {
          results[0].totalPages = exactPages;
          results[0].totalPagesSource = 'open_library';
        }
      } catch (error) {
        if (isAbortError(error)) throw error;
        // A edição é um refinamento opcional; a mediana ou confirmação manual continuam válidas.
      }
    }

    const loaded = (response.start ?? (page - 1) * PAGE_SIZE) + documents.length;
    return {
      results: mergeUniqueResults([], results),
      page,
      hasMore: typeof response.numFound === 'number'
        ? loaded < response.numFound
        : documents.length === PAGE_SIZE,
    };
  };

  const trendingBooks = async (page = 1, signal?: AbortSignal): Promise<BookSearchPage> => {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(PAGE_SIZE),
      lang: 'pt',
      fields: `${BASE_FIELDS},${EDITION_FIELDS}`,
    });
    const response = await requestJson<{ works?: SearchDocument[] }>(
      `${API_URL}/trending/daily.json?${params}`,
      TRENDING_TTL,
      signal,
    );
    const documents = response.works ?? [];
    return {
      results: mergeUniqueResults([], documents
        .map((document) => mapOpenLibraryDocument(document))
        .filter((book): book is BookSearchResult => Boolean(book))),
      page,
      hasMore: documents.length === PAGE_SIZE,
    };
  };

  type GoogleVolumeInfo = {
    industryIdentifiers?: { identifier: string }[];
    description?: string;
    categories?: string[];
    publisher?: string;
    publishedDate?: string;
    pageCount?: number;
    dimensions?: { height?: string; width?: string; thickness?: string };
  };

  const fetchGoogleVolumeDetails = async (
    options: { volumeId?: string; isbn?: string },
    signal?: AbortSignal,
  ): Promise<GoogleVolumeInfo | undefined> => {
    if (options.volumeId) {
      const response = await requestJson<{ volumeInfo?: GoogleVolumeInfo }>(
        `https://www.googleapis.com/books/v1/volumes/${encodeURIComponent(options.volumeId)}`,
        SEARCH_TTL,
        signal,
      );
      if (response.volumeInfo) return response.volumeInfo;
    }
    if (options.isbn) {
      const query = new URLSearchParams({ q: `isbn:${options.isbn}`, maxResults: '5' });
      const response = await requestJson<{ items?: { volumeInfo?: GoogleVolumeInfo }[] }>(
        `https://www.googleapis.com/books/v1/volumes?${query}`,
        SEARCH_TTL,
        signal,
      );
      return response.items?.map(item => item.volumeInfo).find(info =>
        info?.industryIdentifiers?.some(item => normalizeIsbn(item.identifier) === options.isbn));
    }
    return undefined;
  };

  const mergeGoogleDetails = (
    base: OpenLibraryBookDetails | undefined,
    match: GoogleVolumeInfo,
    fallbackIsbn?: string,
  ): OpenLibraryBookDetails => {
    const matchedIsbn = match.industryIdentifiers
      ?.map((entry) => entry.identifier)
      .find((value) => value && isValidIsbn(value));
    const publisher = cleanText(match.publisher);
    const dims = match.dimensions;
    const values = [dims?.height, dims?.width, dims?.thickness];
    const thickness = base?.thickness ?? (values.every(v => typeof v === 'string' && /cm$/i.test(v))
      ? editionThickness(values.map(v => v?.slice(0, -2)).join(' x ')) : undefined);
    return {
      ...(thickness ? { thickness } : {}),
      publishers: base?.publishers.length ? base.publishers : publisher ? [publisher] : [],
      isbn: base?.isbn ?? fallbackIsbn ?? (matchedIsbn ? normalizeIsbn(matchedIsbn) : undefined),
      publishDate: base?.publishDate ?? cleanText(match.publishedDate),
      firstPublishDate: base?.firstPublishDate,
      editionPageCount: base?.editionPageCount ?? positivePageCount(match.pageCount),
      series: base?.series,
      description: base?.description ?? cleanText(match.description),
      subjects: base?.subjects.length ? base.subjects : cleanTextList(match.categories),
    };
  };

  const getBookDetails = async (book: BookDetailsLookup, signal?: AbortSignal) => {
    const locale = book.locale ?? getPreferredCatalogLocale();
    const keyIsbn = extractIsbnFromBookKey(book.workKey);
    const rawIsbn = book.isbn ?? keyIsbn;
    const isbn = rawIsbn && isValidIsbn(rawIsbn) ? normalizeIsbn(rawIsbn) : undefined;
    const googleVolumeId = book.googleVolumeId ?? extractGoogleVolumeId(book.workKey);
    const hasOpenLibraryKey = isOpenLibraryWorkKey(book.workKey);

    const cachedLocale = book.workKey
      ? await getCatalogLocaleDetails?.(book.workKey, locale, signal)
      : undefined;

    if (cachedLocale?.description && (cachedLocale.subjects.length || cachedLocale.publishers.length)) {
      return cachedLocale;
    }

    // Books keyed solely by Google Volume ID (gb:...) skip Open Library to avoid invalid /works/gb:... requests.
    if (googleVolumeId && !hasOpenLibraryKey) {
      try {
        const match = await fetchGoogleVolumeDetails({ volumeId: googleVolumeId, isbn }, signal);
        return match ? mergeGoogleDetails(cachedLocale, match, isbn) : cachedLocale;
      } catch (error) {
        if (signal?.aborted) throw error;
        return cachedLocale;
      }
    }

    const openLibraryDetails = await getOpenLibraryDetails(book, signal).catch(error => {
      if ((!isbn && !cachedLocale) || signal?.aborted) throw error;
      return undefined;
    });

    const mergedBase: OpenLibraryBookDetails | undefined = cachedLocale || openLibraryDetails
      ? {
          description: cachedLocale?.description ?? openLibraryDetails?.description,
          firstPublishDate: openLibraryDetails?.firstPublishDate,
          subjects: cachedLocale?.subjects.length
            ? cachedLocale.subjects
            : openLibraryDetails?.subjects ?? [],
          publishers: cachedLocale?.publishers.length
            ? cachedLocale.publishers
            : openLibraryDetails?.publishers ?? [],
          publishDate: cachedLocale?.publishDate ?? openLibraryDetails?.publishDate,
          ...(openLibraryDetails?.thickness ? { thickness: openLibraryDetails.thickness } : {}),
          editionPageCount: cachedLocale?.editionPageCount ?? openLibraryDetails?.editionPageCount,
          isbn: cachedLocale?.isbn ?? openLibraryDetails?.isbn ?? isbn,
          ...(openLibraryDetails?.series?.length ? { series: openLibraryDetails.series } : {}),
        }
      : undefined;

    if ((!isbn && !googleVolumeId) || (mergedBase?.description && mergedBase.subjects.length)) {
      return mergedBase;
    }

    try {
      const match = await fetchGoogleVolumeDetails({ volumeId: googleVolumeId, isbn }, signal);
      if (!match) return mergedBase;
      return mergeGoogleDetails(mergedBase, match, isbn);
    } catch (error) {
      if (signal?.aborted) throw error;
      return mergedBase;
    }
  };

  return { searchBooks, trendingBooks, getBookDetails };
};

export const openLibraryClient = createOpenLibraryClient({
  getBookText: getCachedBookText,
  getCatalogLocaleDetails: getCachedCatalogLocaleDetails,
});
