import type { SupabaseClient } from '@supabase/supabase-js';
import { coverUrlForId, isValidIsbn, normalizeIsbn } from '@/src/services/open-library';
import { supabase } from '@/src/services/supabase';
import type {
  Book,
  BookCollection,
  BookCollectionItem,
  BookSearchResult,
  BookSeriesMembership,
  BookSeriesSource,
} from '@/src/types/book';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const expoFetch: FetchLike = async (input, init) => {
  const { fetch } = await import('expo/fetch');
  return fetch(input, init as Parameters<typeof fetch>[1]) as unknown as Promise<Response>;
};

const OPEN_LIBRARY_API = 'https://openlibrary.org';
const GOOGLE_BOOKS_API = 'https://www.googleapis.com/books/v1/volumes';
const WIKIDATA_SPARQL_API = 'https://query.wikidata.org/sparql';

export const normalizeSeriesText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export const slugifyCollectionId = (title: string, wikidataQid?: string) => {
  if (wikidataQid && /^Q\d+$/i.test(wikidataQid.trim())) {
    return `wd:${wikidataQid.trim().toLowerCase()}`;
  }
  const slug = normalizeSeriesText(title).replace(/\s+/g, '-').slice(0, 96);
  return `ol:${slug || 'serie'}`;
};

const ROMAN_MAP: Record<string, number> = {
  i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10,
  xi: 11, xii: 12, xiii: 13, xiv: 14, xv: 15,
};

export const parseSeriesOrderNumber = (raw?: string | number | null): number | undefined => {
  if (typeof raw === 'number') return Number.isFinite(raw) && raw > 0 && raw < 1000 ? raw : undefined;
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const numMatch = /(\d+(?:\.\d+)?)/.exec(trimmed);
  if (numMatch) {
    const num = Number(numMatch[1]);
    if (Number.isFinite(num) && num > 0 && num < 1000) return num;
  }
  const roman = ROMAN_MAP[trimmed.toLowerCase()];
  return roman;
};

/**
 * Extracts series name and optional position from Open Library `series` strings,
 * subjects (`series:harry_potter`), or title patterns (`Title (Series Name, #2)`).
 */
export function extractSeriesSignal({
  openLibrarySeries,
  subjects = [],
  title,
}: {
  openLibrarySeries?: string[];
  subjects?: string[];
  title?: string;
}): {
  collectionId: string;
  title: string;
  position?: number;
  positionLabel?: string;
  openLibraryTag?: string;
  source: BookSeriesSource;
} | undefined {
  // 1. Explicit Open Library edition `series` array (e.g. ["Harry Potter #1", "The Chronicles of Narnia (2)"])
  for (const entry of openLibrarySeries ?? []) {
    const cleaned = entry.trim();
    if (!cleaned) continue;
    const match = /^(.*?)(?:[,;:\s-]+\s*(?:#|vol\.?|volume|livro|book|tome|parte|part)\s*(\d+(?:\.\d+)?|[ivxlcdm]+)|\s*\(\s*#?(\d+(?:\.\d+)?)\s*\))?$/i.exec(cleaned);
    const seriesTitle = (match?.[1] ?? cleaned).replace(/[,;:\s-]+$/, '').trim();
    if (seriesTitle.length >= 2) {
      const posToken = match?.[2] ?? match?.[3];
      const position = parseSeriesOrderNumber(posToken);
      return {
        collectionId: slugifyCollectionId(seriesTitle),
        title: seriesTitle,
        position,
        positionLabel: position !== undefined ? `Livro ${position}` : undefined,
        source: 'open_library',
      };
    }
  }

  // 2. Open Library subject tags: `series:Name_of_Series`
  for (const subject of subjects) {
    const match = /^series:(.+)$/i.exec(subject.trim());
    if (match) {
      const tag = match[1].trim();
      const humanTitle = tag
        .replace(/_/g, ' ')
        .replace(/\b\w/g, char => char.toUpperCase())
        .trim();
      if (humanTitle.length >= 2) {
        return {
          collectionId: slugifyCollectionId(humanTitle),
          title: humanTitle,
          openLibraryTag: tag,
          source: 'open_library',
        };
      }
    }
  }

  // 3. Title parenthetical or subtitle patterns:
  // e.g. "A Sociedade do Anel (O Senhor dos Anéis, #1)" or "Trono de Vidro: Livro 2"
  if (title) {
    const parenMatch = /\(([^()]{2,80}?)\s*(?:,\s*|\s+)(?:#|livro\s+|vol\.?\s*|volume\s+|book\s+)(\d+(?:\.\d+)?|[ivx]+)\)/i.exec(title);
    if (parenMatch) {
      const seriesTitle = parenMatch[1].trim();
      const position = parseSeriesOrderNumber(parenMatch[2]);
      return {
        collectionId: slugifyCollectionId(seriesTitle),
        title: seriesTitle,
        position,
        positionLabel: position !== undefined ? `Livro ${position}` : undefined,
        source: 'open_library',
      };
    }

    const suffixMatch = /[-–—:]\s*(?:série|coleção|trilogia|crônicas de)\s+([^,()]{2,70}?)(?:,\s*(?:livro|vol\.?|volume|#)\s*(\d+(?:\.\d+)?))?$/i.exec(title);
    if (suffixMatch) {
      const seriesTitle = suffixMatch[1].trim();
      const position = parseSeriesOrderNumber(suffixMatch[2]);
      return {
        collectionId: slugifyCollectionId(seriesTitle),
        title: seriesTitle,
        position,
        positionLabel: position !== undefined ? `Livro ${position}` : undefined,
        source: 'open_library',
      };
    }

    const colonNumberMatch = /^([^:()]{2,70}?)\s*[-–—:]\s*(?:livro|vol\.?|volume|book|parte|tomo)\s+(\d+(?:\.\d+)?|[ivx]+)$/i.exec(title.trim());
    if (colonNumberMatch) {
      const seriesTitle = colonNumberMatch[1].trim();
      const position = parseSeriesOrderNumber(colonNumberMatch[2]);
      return {
        collectionId: slugifyCollectionId(seriesTitle),
        title: seriesTitle,
        position,
        positionLabel: position !== undefined ? `Livro ${position}` : undefined,
        source: 'open_library',
      };
    }
  }

  return undefined;
}

export function cleanBookDisplayTitle(title: string, seriesTitle?: string): string {
  let cleaned = title.trim();
  cleaned = cleaned.replace(/\s*\([^()]*?(?:#|livro\s+|vol\.?\s*|volume\s+|book\s+)(?:\d+(?:\.\d+)?|[ivx]+)\)\s*$/i, '').trim();
  if (seriesTitle) {
    const normSeries = normalizeSeriesText(seriesTitle);
    const parts = cleaned.split(/\s*[-–—:]\s*/);
    if (parts.length > 1 && normalizeSeriesText(parts[0]) === normSeries) {
      cleaned = parts.slice(1).join(' - ').trim() || cleaned;
    }
  }
  return cleaned;
}

export function deduplicateAndOrderCollectionItems(
  items: BookCollectionItem[],
  seriesTitle?: string,
): BookCollectionItem[] {
  const byKey = new Map<string, BookCollectionItem>();

  for (const item of items) {
    const cleanTitle = cleanBookDisplayTitle(item.title, seriesTitle);
    const normTitle = normalizeSeriesText(cleanTitle);
    if (!normTitle) continue;

    // Exclude box sets, omnibus compilations, graphic novel adaptations, and companion guides
    if (
      /\b(box|boxed set|complete collection|colecao completa|omnibus|compendium|anthology|antologia|kit\b|pack\b|collection\b|\d+\s+books?\s+in\s+1|graphic novel|coloring book|livro de colorir|study guide|companion|guia\b|almanaque|almanac|demigod files|arquivos do semideus|ultimate guide)\b/i.test(
        item.title,
      )
      || /\b\d+\s*[-–]\s*\d+\b/.test(item.title)
    ) {
      continue;
    }

    const existingKey = [...byKey.keys()].find(key => {
      const current = byKey.get(key)!;
      if (item.workKey && current.workKey && item.workKey === current.workKey) return true;
      if (item.wikidataQid && current.wikidataQid && item.wikidataQid === current.wikidataQid) return true;
      if (item.isbn && current.isbn && normalizeIsbn(item.isbn) === normalizeIsbn(current.isbn)) return true;
      if (item.position !== undefined && current.position !== undefined && item.position === current.position) {
        return true;
      }
      const currentNorm = normalizeSeriesText(cleanBookDisplayTitle(current.title, seriesTitle));
      if (currentNorm === normTitle) return true;
      if (
        currentNorm.length >= 6
        && normTitle.length >= 6
        && (currentNorm.startsWith(`${normTitle} `) || normTitle.startsWith(`${currentNorm} `))
      ) {
        return true;
      }
      return false;
    });

    if (!existingKey) {
      byKey.set(item.itemKey, { ...item, title: cleanTitle });
    } else {
      const current = byKey.get(existingKey)!;
      const mergedSource: BookSeriesSource = current.source !== item.source ? 'combined' : current.source;
      byKey.set(existingKey, {
        itemKey: current.workKey ? current.itemKey : item.workKey ? item.itemKey : current.itemKey,
        workKey: current.workKey ?? item.workKey,
        editionKey: current.editionKey ?? item.editionKey,
        isbn: current.isbn ?? item.isbn,
        wikidataQid: current.wikidataQid ?? item.wikidataQid,
        title: current.title.length <= cleanTitle.length ? current.title : cleanTitle,
        author: current.author !== 'Autor desconhecido' ? current.author : item.author,
        position: current.position ?? item.position,
        positionLabel: current.positionLabel ?? item.positionLabel,
        firstPublishYear: current.firstPublishYear && item.firstPublishYear
          ? Math.min(current.firstPublishYear, item.firstPublishYear)
          : current.firstPublishYear ?? item.firstPublishYear,
        totalPages: current.totalPages ?? item.totalPages,
        coverId: current.coverId ?? item.coverId,
        coverUrl: current.coverUrl ?? item.coverUrl,
        source: mergedSource,
      });
    }
  }

  let list = [...byKey.values()];

  // When we have at least 2 items with explicit series positions (e.g. from Wikidata, edition series, or title #N),
  // discard unnumbered noise works returned by broad search queries so a 5-book series doesn't balloon to 25 items.
  const numberedItems = list.filter((item) => item.position !== undefined && Number.isInteger(item.position));
  if (numberedItems.length >= 2) {
    const maxKnownPos = Math.max(...numberedItems.map((item) => item.position!));
    list = list.filter(
      (item) =>
        item.position !== undefined
        && item.position >= 1
        && item.position <= Math.max(maxKnownPos, 15),
    );
  }

  list.sort((a, b) => {
    if (a.position !== undefined && b.position !== undefined && a.position !== b.position) {
      return a.position - b.position;
    }
    if (a.position !== undefined && b.position === undefined) return -1;
    if (a.position === undefined && b.position !== undefined) return 1;
    if (a.firstPublishYear !== undefined && b.firstPublishYear !== undefined && a.firstPublishYear !== b.firstPublishYear) {
      return a.firstPublishYear - b.firstPublishYear;
    }
    return a.title.localeCompare(b.title, 'pt-BR');
  });

  return list.map((item, index) => {
    const position = item.position ?? index + 1;
    return {
      ...item,
      position,
      positionLabel: item.positionLabel ?? `Livro ${position}`,
    };
  });
}

export function matchLibraryBookToCollectionItem(
  item: BookCollectionItem,
  userBooks: readonly Book[],
  seriesTitle?: string,
): Book | undefined {
  const itemIsbn = item.isbn && isValidIsbn(item.isbn) ? normalizeIsbn(item.isbn) : undefined;
  const itemNormTitle = normalizeSeriesText(cleanBookDisplayTitle(item.title, seriesTitle));

  return userBooks.find(book => {
    if (item.workKey && book.openLibraryWorkKey && item.workKey === book.openLibraryWorkKey) return true;
    const bookIsbn = (book.catalogIsbn ?? book.isbn);
    if (itemIsbn && bookIsbn && isValidIsbn(bookIsbn) && normalizeIsbn(bookIsbn) === itemIsbn) return true;
    if (item.position && book.series?.position && item.position !== book.series.position) return false;
    const author = normalizeSeriesText(item.author ?? '').replace(/ /g, '');
    const names = [book.author, ...(book.authors ?? []).map(a => a.name)];
    if (author && author !== 'autordesconhecido' && book.author && !names.some(name => normalizeSeriesText(name).replace(/ /g, '') === author)) return false;
    const bookNormTitle = normalizeSeriesText(cleanBookDisplayTitle(book.title, seriesTitle));
    return Boolean(itemNormTitle && bookNormTitle && itemNormTitle === bookNormTitle);
  });
}

export function computeCollectionProgress(
  collection: Pick<BookCollection, 'title' | 'items'>,
  userBooks: readonly Book[],
) {
  let completedCount = 0;
  let readingCount = 0;
  let wantToReadCount = 0;
  let inLibraryCount = 0;
  let nextItem: BookCollectionItem | undefined;

  const enriched = collection.items.map(item => {
    const matchedBook = matchLibraryBookToCollectionItem(item, userBooks, collection.title);
    const status = matchedBook?.status;
    if (matchedBook) {
      inLibraryCount += 1;
      if (status === 'completed') completedCount += 1;
      else if (status === 'reading' || status === 'completing') readingCount += 1;
      else if (status === 'want-to-read') wantToReadCount += 1;
    }
    if (!nextItem && status !== 'completed') {
      nextItem = item;
    }
    return { item, matchedBook, status };
  });

  const totalBooks = Math.max(collection.items.length, 1);
  const completionRatio = Math.min(1, completedCount / totalBooks);

  return {
    items: enriched,
    totalBooks: collection.items.length,
    completedCount,
    readingCount,
    wantToReadCount,
    inLibraryCount,
    completionRatio,
    isCompleted: collection.items.length > 0 && completedCount === collection.items.length,
    nextItem,
  };
}

export type BookSeriesLookupInput = {
  workKey?: string;
  editionKey?: string;
  isbn?: string;
  title: string;
  author: string;
  subjects?: string[];
  openLibrarySeries?: string[];
};

export function createBookSeriesService({
  fetcher = expoFetch,
  client = supabase,
}: {
  fetcher?: FetchLike;
  client?: SupabaseClient;
} = {}) {
  const memoryCache = new Map<string, BookCollection>();

  const fetchJson = async <T>(url: string, signal?: AbortSignal, headers?: Record<string, string>): Promise<T | undefined> => {
    try {
      const response = await fetcher(url, {
        signal,
        headers: {
          Accept: 'application/json',
          ...headers,
        },
      });
      if (!response.ok) return undefined;
      return (await response.json()) as T;
    } catch {
      return undefined;
    }
  };

  /**
   * 1. Wikidata SPARQL lookup: resolves P179 (part of the series) and P1545 (series ordinal)
   * by ISBN-13, ISBN-10, Open Library Work ID (P648), or exact title + author.
   */
  const queryWikidataSeries = async (
    lookup: BookSeriesLookupInput,
    signal?: AbortSignal,
  ): Promise<{
    seriesQid: string;
    seriesTitle: string;
    currentPosition?: number;
    items: BookCollectionItem[];
  } | undefined> => {
    const cleanWorkId = lookup.workKey?.split('/').pop();
    const isbn = lookup.isbn && isValidIsbn(lookup.isbn) ? normalizeIsbn(lookup.isbn) : undefined;
    if (!cleanWorkId && !isbn) return undefined;

    const filterClause = [
      cleanWorkId ? `{ ?targetBook wdt:P648 "${cleanWorkId}". }` : '',
      isbn && isbn.length === 13 ? `{ ?targetEdition wdt:P212 "${isbn}"; wdt:P629 ?targetBook. }` : '',
      isbn && isbn.length === 10 ? `{ ?targetEdition wdt:P957 "${isbn}"; wdt:P629 ?targetBook. }` : '',
    ].filter(Boolean).join(' UNION ');

    if (!filterClause) return undefined;

    const sparql = `
      SELECT ?series ?seriesLabel ?item ?itemLabel ?ordinal ?olWork ?pubYear WHERE {
        ${filterClause}
        ?targetBook wdt:P179 ?series.
        ?item p:P179 ?seriesStmt.
        ?seriesStmt ps:P179 ?series.
        OPTIONAL { ?seriesStmt pq:P1545 ?ordinal. }
        OPTIONAL { ?item wdt:P648 ?olWork. }
        OPTIONAL { ?item wdt:P577 ?pubDate. BIND(YEAR(?pubDate) AS ?pubYear) }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "pt-br,pt,en". }
      }
      LIMIT 60
    `.trim();

    const url = `${WIKIDATA_SPARQL_API}?format=json&query=${encodeURIComponent(sparql)}`;
    const data = await fetchJson<{
      results?: {
        bindings?: {
          series?: { value: string };
          seriesLabel?: { value: string };
          item?: { value: string };
          itemLabel?: { value: string };
          ordinal?: { value: string };
          olWork?: { value: string };
          pubYear?: { value: string };
        }[];
      };
    }>(url, signal);

    const bindings = data?.results?.bindings;
    if (!bindings?.length) return undefined;

    const first = bindings[0];
    const seriesQid = first.series?.value.split('/').pop();
    const seriesTitle = first.seriesLabel?.value;
    if (!seriesQid || !seriesTitle || /^Q\d+$/.test(seriesTitle)) return undefined;

    let currentPosition: number | undefined;
    const items: BookCollectionItem[] = [];

    for (const row of bindings) {
      const itemQid = row.item?.value.split('/').pop();
      const itemTitle = row.itemLabel?.value;
      if (!itemQid || !itemTitle || /^Q\d+$/.test(itemTitle)) continue;

      const workKey = row.olWork?.value && /^OL\d+W$/.test(row.olWork.value)
        ? `/works/${row.olWork.value}`
        : undefined;
      const position = parseSeriesOrderNumber(row.ordinal?.value);
      const firstPublishYear = row.pubYear?.value ? Number(row.pubYear.value) : undefined;

      if (workKey && lookup.workKey && workKey === lookup.workKey && position !== undefined) {
        currentPosition = position;
      }

      items.push({
        itemKey: workKey ?? `wd:${itemQid.toLowerCase()}`,
        workKey,
        wikidataQid: itemQid,
        title: itemTitle,
        author: lookup.author,
        position,
        positionLabel: position !== undefined ? `Livro ${position}` : undefined,
        firstPublishYear: Number.isInteger(firstPublishYear) ? firstPublishYear : undefined,
        source: 'wikidata',
      });
    }

    if (!items.length) return undefined;
    return { seriesQid, seriesTitle, currentPosition, items };
  };

  /**
   * 2. Google Books lookup: checks volumeInfo.seriesInfo or title/subtitle series metadata
   * and fetches sibling books in the series.
   */
  const queryGoogleBooksSeries = async (
    lookup: BookSeriesLookupInput,
    knownSeriesTitle?: string,
    signal?: AbortSignal,
  ): Promise<{
    seriesTitle?: string;
    currentPosition?: number;
    items: BookCollectionItem[];
  }> => {
    const isbn = lookup.isbn && isValidIsbn(lookup.isbn) ? normalizeIsbn(lookup.isbn) : undefined;
    let detectedTitle = knownSeriesTitle;
    let currentPosition: number | undefined;

    type GoogleVolume = {
      id?: string;
      volumeInfo?: {
        title?: string;
        subtitle?: string;
        authors?: string[];
        publishedDate?: string;
        pageCount?: number;
        industryIdentifiers?: { type?: string; identifier?: string }[];
        imageLinks?: { thumbnail?: string; smallThumbnail?: string };
        seriesInfo?: {
          bookDisplayNumber?: string;
          shortSeriesBookTitle?: string;
        };
      };
    };

    if (!detectedTitle && isbn) {
      const byIsbn = await fetchJson<{ items?: GoogleVolume[] }>(
        `${GOOGLE_BOOKS_API}?q=${encodeURIComponent(`isbn:${isbn}`)}&maxResults=3`,
        signal,
      );
      for (const vol of byIsbn?.items ?? []) {
        const info = vol.volumeInfo;
        if (!info) continue;
        const numberFromSeriesInfo = parseSeriesOrderNumber(info.seriesInfo?.bookDisplayNumber);
        const signalFromTitle = extractSeriesSignal({
          title: [info.title, info.subtitle].filter(Boolean).join(': '),
        });
        if (signalFromTitle) {
          detectedTitle = signalFromTitle.title;
          currentPosition = numberFromSeriesInfo ?? signalFromTitle.position;
          break;
        }
      }
    }

    if (!detectedTitle) return { items: [] };

    const q = `intitle:${JSON.stringify(detectedTitle)} inauthor:${JSON.stringify(lookup.author)}`;
    const response = await fetchJson<{ items?: GoogleVolume[] }>(
      `${GOOGLE_BOOKS_API}?q=${encodeURIComponent(q)}&maxResults=20`,
      signal,
    );

    const items: BookCollectionItem[] = [];
    for (const vol of response?.items ?? []) {
      const info = vol.volumeInfo;
      if (!info?.title) continue;
      const fullTitle = [info.title, info.subtitle].filter(Boolean).join(': ');
      const extracted = extractSeriesSignal({ title: fullTitle });
      const position = parseSeriesOrderNumber(info.seriesInfo?.bookDisplayNumber) ?? extracted?.position;
      const volIsbn = info.industryIdentifiers
        ?.map(id => id.identifier ?? '')
        .find(code => isValidIsbn(code));
      const cleanIsbn = volIsbn ? normalizeIsbn(volIsbn) : undefined;
      const rawThumb = info.imageLinks?.thumbnail ?? info.imageLinks?.smallThumbnail;
      const coverUrl = rawThumb ? rawThumb.replace(/^http:\/\//i, 'https://') : undefined;
      const year = info.publishedDate ? Number(info.publishedDate.slice(0, 4)) : undefined;

      items.push({
        itemKey: cleanIsbn ? `isbn:${cleanIsbn}` : `gb:${vol.id ?? normalizeSeriesText(info.title)}`,
        isbn: cleanIsbn,
        title: info.title,
        author: info.authors?.[0]?.trim() || lookup.author,
        position,
        positionLabel: position !== undefined ? `Livro ${position}` : undefined,
        firstPublishYear: Number.isInteger(year) ? year : undefined,
        totalPages: typeof info.pageCount === 'number' && info.pageCount > 0 ? info.pageCount : undefined,
        coverUrl,
        source: 'google_books',
      });
    }

    return { seriesTitle: detectedTitle, currentPosition, items };
  };

  /**
   * 3. Open Library series search: fetches all works tagged with `series:<tag>` or matching series + author.
   */
  const queryOpenLibrarySeriesWorks = async (
    seriesTitle: string,
    author: string,
    openLibraryTag?: string,
    signal?: AbortSignal,
  ): Promise<BookCollectionItem[]> => {
    const query = openLibraryTag
      ? `subject:${JSON.stringify(`series:${openLibraryTag}`)}`
      : `${JSON.stringify(seriesTitle)} AND author:${JSON.stringify(author)}`;
    const params = new URLSearchParams({
      q: query,
      limit: '30',
      fields: 'key,title,author_name,cover_i,first_publish_year,number_of_pages_median,isbn',
    });
    const data = await fetchJson<{
      docs?: {
        key?: string;
        title?: string;
        author_name?: string[];
        cover_i?: number;
        first_publish_year?: number;
        number_of_pages_median?: number;
        isbn?: string[];
      }[];
    }>(`${OPEN_LIBRARY_API}/search.json?${params}`, signal);

    const items: BookCollectionItem[] = [];
    for (const doc of data?.docs ?? []) {
      if (!doc.key || !doc.title) continue;
      const workKey = `/works/${doc.key.split('/').pop()}`;
      const extracted = extractSeriesSignal({ title: doc.title });
      const coverId = typeof doc.cover_i === 'number' && doc.cover_i > 0 ? doc.cover_i : undefined;
      const validIsbn = doc.isbn?.find(code => isValidIsbn(code));

      items.push({
        itemKey: workKey,
        workKey,
        isbn: validIsbn ? normalizeIsbn(validIsbn) : undefined,
        title: doc.title,
        author: doc.author_name?.[0]?.trim() || author,
        position: extracted?.position,
        positionLabel: extracted?.positionLabel,
        firstPublishYear: doc.first_publish_year,
        totalPages: doc.number_of_pages_median,
        coverId,
        coverUrl: coverUrlForId(coverId),
        source: 'open_library',
      });
    }
    return items;
  };

  const loadCachedCollectionFromSupabase = async (
    collectionId: string,
    signal?: AbortSignal,
  ): Promise<BookCollection | undefined> => {
    if (!client) return undefined;
    try {
      const colReq = client
        .from('book_collections')
        .select('id,title,author,wikidata_qid,open_library_series,total_books')
        .eq('id', collectionId);
      if (signal) colReq.abortSignal(signal);
      const { data: col } = await colReq.maybeSingle<{
        id: string;
        title: string;
        author: string | null;
        wikidata_qid: string | null;
        open_library_series: string | null;
        total_books: number | null;
      }>();
      if (!col) return undefined;

      const itemsReq = client
        .from('book_collection_items')
        .select('*')
        .eq('collection_id', collectionId)
        .order('position', { ascending: true });
      if (signal) itemsReq.abortSignal(signal);
      const { data: rows } = await itemsReq;
      if (!rows?.length) return undefined;

      const items: BookCollectionItem[] = rows.map((row: Record<string, unknown>) => ({
        itemKey: String(row.item_key),
        workKey: typeof row.work_key === 'string' ? row.work_key : undefined,
        editionKey: typeof row.edition_key === 'string' ? row.edition_key : undefined,
        isbn: typeof row.isbn === 'string' ? row.isbn : undefined,
        wikidataQid: typeof row.wikidata_qid === 'string' ? row.wikidata_qid : undefined,
        title: String(row.title),
        author: String(row.author ?? col.author ?? 'Autor desconhecido'),
        position: row.position != null ? Number(row.position) : undefined,
        positionLabel: typeof row.position_label === 'string' ? row.position_label : undefined,
        firstPublishYear: typeof row.first_publish_year === 'number' ? row.first_publish_year : undefined,
        totalPages: typeof row.total_pages === 'number' ? row.total_pages : undefined,
        coverId: typeof row.cover_id === 'number' ? row.cover_id : undefined,
        coverUrl: typeof row.cover_url === 'string' ? row.cover_url : coverUrlForId(typeof row.cover_id === 'number' ? row.cover_id : undefined),
        source: (row.source as BookSeriesSource) ?? 'combined',
      }));

      const sources = [...new Set(items.map(i => i.source))];
      const collection: BookCollection = {
        id: col.id,
        title: col.title,
        author: col.author ?? undefined,
        wikidataQid: col.wikidata_qid ?? undefined,
        openLibrarySeries: col.open_library_series ?? undefined,
        totalBooks: items.length,
        items,
        sources,
      };
      memoryCache.set(collection.id, collection);
      return collection;
    } catch {
      return undefined;
    }
  };

  /**
   * Checks Supabase first by work_key or isbn in `book_collection_items`
   * so once a collection is stored in Supabase, external APIs are completely skipped.
   */
  const findCachedCollectionByBookInSupabase = async (
    lookup: BookSeriesLookupInput,
    signal?: AbortSignal,
  ): Promise<{ membership: BookSeriesMembership; collection: BookCollection } | undefined> => {
    if (!client) return undefined;
    try {
      const cleanIsbn = lookup.isbn && isValidIsbn(lookup.isbn) ? normalizeIsbn(lookup.isbn) : undefined;
      let collectionId: string | undefined;
      let matchedPosition: number | undefined;

      if (lookup.workKey) {
        const byWork = client
          .from('book_collection_items')
          .select('collection_id,position')
          .eq('work_key', lookup.workKey);
        if (signal && typeof byWork.abortSignal === 'function') byWork.abortSignal(signal);
        const { data } = await byWork.maybeSingle<{ collection_id: string; position: number | null }>();
        if (data?.collection_id) {
          collectionId = data.collection_id;
          matchedPosition = data.position != null ? Number(data.position) : undefined;
        }
      }

      if (!collectionId && cleanIsbn) {
        const byIsbn = client
          .from('book_collection_items')
          .select('collection_id,position')
          .eq('isbn', cleanIsbn);
        if (signal && typeof byIsbn.abortSignal === 'function') byIsbn.abortSignal(signal);
        const { data } = await byIsbn.maybeSingle<{ collection_id: string; position: number | null }>();
        if (data?.collection_id) {
          collectionId = data.collection_id;
          matchedPosition = data.position != null ? Number(data.position) : undefined;
        }
      }

      if (!collectionId) return undefined;

      const collection = await loadCachedCollectionFromSupabase(collectionId, signal);
      if (!collection || collection.items.length < 2) return undefined;

      const position = matchedPosition
        ?? collection.items.find(
          (i) => (lookup.workKey && i.workKey === lookup.workKey)
            || (cleanIsbn && i.isbn === cleanIsbn),
        )?.position;

      return {
        membership: {
          collectionId: collection.id,
          title: collection.title,
          position,
          positionLabel: position !== undefined ? `Livro ${position}` : undefined,
          wikidataQid: collection.wikidataQid,
          openLibrarySeries: collection.openLibrarySeries,
          totalBooks: collection.totalBooks,
          source: 'combined',
        },
        collection,
      };
    } catch {
      return undefined;
    }
  };

  const persistCollectionToSupabase = async (collection: BookCollection) => {
    if (!client || collection.items.length < 2) return;
    try {
      await client.rpc('upsert_book_collection', {
        p_id: collection.id,
        p_title: collection.title,
        p_author: collection.author ?? null,
        p_wikidata_qid: collection.wikidataQid ?? null,
        p_open_library_series: collection.openLibrarySeries ?? null,
        p_items: collection.items,
      });
    } catch {
      // Cache persistence is best-effort.
    }
  };

  /**
   * Resolves a book's series membership and full ordered collection across
   * Supabase cache -> Open Library + Wikidata + Google Books.
   */
  const resolveBookCollection = async (
    lookup: BookSeriesLookupInput,
    signal?: AbortSignal,
  ): Promise<{ membership: BookSeriesMembership; collection: BookCollection } | undefined> => {
    // Step 0: Check Supabase first so already-populated collections don't hit external APIs
    const remoteByBook = await findCachedCollectionByBookInSupabase(lookup, signal);
    if (remoteByBook) return remoteByBook;

    // Step 1: Check local signal from Open Library edition/work subjects or title
    const localSignal = extractSeriesSignal({
      openLibrarySeries: lookup.openLibrarySeries,
      subjects: lookup.subjects,
      title: lookup.title,
    });

    if (localSignal?.collectionId) {
      const remoteBySignal = await loadCachedCollectionFromSupabase(localSignal.collectionId, signal);
      if (remoteBySignal && remoteBySignal.items.length >= 2) {
        const matched = remoteBySignal.items.find(
          (i) => (lookup.workKey && i.workKey === lookup.workKey)
            || normalizeSeriesText(i.title) === normalizeSeriesText(cleanBookDisplayTitle(lookup.title, remoteBySignal.title)),
        );
        const pos = matched?.position ?? localSignal.position;
        return {
          membership: {
            collectionId: remoteBySignal.id,
            title: remoteBySignal.title,
            position: pos,
            positionLabel: pos !== undefined ? `Livro ${pos}` : undefined,
            wikidataQid: remoteBySignal.wikidataQid,
            openLibrarySeries: remoteBySignal.openLibrarySeries,
            totalBooks: remoteBySignal.totalBooks,
            source: 'combined',
          },
          collection: remoteBySignal,
        };
      }
    }

    // Step 2: Query Wikidata and Google Books in parallel
    const [wikidataResult, googleResult] = await Promise.all([
      queryWikidataSeries(lookup, signal),
      queryGoogleBooksSeries(lookup, localSignal?.title, signal),
    ]);

    const seriesTitle = wikidataResult?.seriesTitle ?? localSignal?.title ?? googleResult.seriesTitle;
    if (!seriesTitle) return undefined;

    const collectionId = slugifyCollectionId(seriesTitle, wikidataResult?.seriesQid);

    // Check memory cache first
    const cachedMem = memoryCache.get(collectionId);
    if (cachedMem && cachedMem.items.length >= 2) {
      const matchedItem = cachedMem.items.find(
        i => (lookup.workKey && i.workKey === lookup.workKey)
          || (lookup.isbn && i.isbn && normalizeIsbn(lookup.isbn) === normalizeIsbn(i.isbn))
          || normalizeSeriesText(i.title) === normalizeSeriesText(cleanBookDisplayTitle(lookup.title, seriesTitle)),
      );
      const pos = matchedItem?.position ?? wikidataResult?.currentPosition ?? localSignal?.position ?? googleResult.currentPosition;
      return {
        membership: {
          collectionId: cachedMem.id,
          title: cachedMem.title,
          position: pos,
          positionLabel: pos !== undefined ? `Livro ${pos}` : undefined,
          wikidataQid: cachedMem.wikidataQid,
          openLibrarySeries: cachedMem.openLibrarySeries,
          totalBooks: cachedMem.totalBooks,
          source: 'combined',
        },
        collection: cachedMem,
      };
    }

    // Step 3: Fetch Open Library sibling works in the series
    const olItems = await queryOpenLibrarySeriesWorks(
      seriesTitle,
      lookup.author,
      localSignal?.openLibraryTag,
      signal,
    );

    // Ensure the current book itself is included in the items pool
    const currentBookItem: BookCollectionItem = {
      itemKey: lookup.workKey ?? (lookup.isbn ? `isbn:${normalizeIsbn(lookup.isbn)}` : `book:${normalizeSeriesText(lookup.title)}`),
      workKey: lookup.workKey,
      editionKey: lookup.editionKey,
      isbn: lookup.isbn && isValidIsbn(lookup.isbn) ? normalizeIsbn(lookup.isbn) : undefined,
      title: lookup.title,
      author: lookup.author,
      position: wikidataResult?.currentPosition ?? localSignal?.position ?? googleResult.currentPosition,
      source: 'open_library',
    };

    const mergedItems = deduplicateAndOrderCollectionItems(
      [
        ...(wikidataResult?.items ?? []),
        ...olItems,
        ...googleResult.items,
        currentBookItem,
      ],
      seriesTitle,
    );

    if (mergedItems.length < 2 && !wikidataResult && !localSignal) {
      return undefined;
    }

    const sources = [...new Set<BookSeriesSource>([
      ...(wikidataResult ? ['wikidata' as const] : []),
      ...(olItems.length ? ['open_library' as const] : []),
      ...(googleResult.items.length ? ['google_books' as const] : []),
    ])];

    const collection: BookCollection = {
      id: collectionId,
      title: seriesTitle,
      author: lookup.author,
      wikidataQid: wikidataResult?.seriesQid,
      openLibrarySeries: localSignal?.openLibraryTag ?? seriesTitle,
      totalBooks: mergedItems.length,
      items: mergedItems,
      sources: sources.length ? sources : ['open_library'],
    };

    memoryCache.set(collection.id, collection);
    void persistCollectionToSupabase(collection);

    const matchedInCollection = mergedItems.find(
      i => (lookup.workKey && i.workKey === lookup.workKey)
        || (lookup.isbn && i.isbn && isValidIsbn(lookup.isbn) && normalizeIsbn(i.isbn) === normalizeIsbn(lookup.isbn))
        || normalizeSeriesText(i.title) === normalizeSeriesText(cleanBookDisplayTitle(lookup.title, seriesTitle)),
    );
    const position = matchedInCollection?.position ?? wikidataResult?.currentPosition ?? localSignal?.position ?? googleResult.currentPosition;

    const membership: BookSeriesMembership = {
      collectionId: collection.id,
      title: collection.title,
      position,
      positionLabel: position !== undefined ? `Livro ${position}` : undefined,
      wikidataQid: collection.wikidataQid,
      openLibrarySeries: collection.openLibrarySeries,
      totalBooks: collection.totalBooks,
      source: sources.length > 1 ? 'combined' : (sources[0] ?? 'open_library'),
    };

    return { membership, collection };
  };

  const getCollectionById = async (
    collectionId: string,
    fallbackLookup?: BookSeriesLookupInput,
    signal?: AbortSignal,
  ): Promise<BookCollection | undefined> => {
    const mem = memoryCache.get(collectionId);
    if (mem) return mem;

    const remote = await loadCachedCollectionFromSupabase(collectionId, signal);
    if (remote) return remote;

    if (fallbackLookup) {
      const resolved = await resolveBookCollection(fallbackLookup, signal);
      return resolved?.collection;
    }
    return undefined;
  };

  /**
   * Discovers other collections and standalone books by the same author.
   * Queries our own Supabase catalog first (`book_collections` & `open_library_books`),
   * and falls back to Open Library search when more items are needed, persisting new discoveries.
   */
  const getAuthorMoreWorks = async ({
    author,
    excludeCollectionId,
    excludeWorkKeys = [],
    signal,
  }: {
    author: string;
    excludeCollectionId?: string;
    excludeWorkKeys?: string[];
    signal?: AbortSignal;
  }): Promise<{
    collections: Pick<BookCollection, 'id' | 'title' | 'author' | 'totalBooks'>[];
    books: BookSearchResult[];
  }> => {
    const cleanAuthor = author.trim();
    if (!cleanAuthor || cleanAuthor === 'Autor desconhecido') {
      return { collections: [], books: [] };
    }

    const excludedWorks = new Set(excludeWorkKeys);
    const collectionsMap = new Map<string, Pick<BookCollection, 'id' | 'title' | 'author' | 'totalBooks'>>();
    const booksMap = new Map<string, BookSearchResult>();

    // 1. Check our own Supabase catalog first
    if (client) {
      try {
        const colQuery = client
          .from('book_collections')
          .select('id,title,author,total_books')
          .ilike('author', cleanAuthor)
          .limit(6);
        if (signal && typeof colQuery.abortSignal === 'function') colQuery.abortSignal(signal);
        const { data: colRows } = await colQuery;
        for (const row of (colRows ?? []) as { id: string; title: string; author: string | null; total_books: number | null }[]) {
          if (row.id === excludeCollectionId) continue;
          collectionsMap.set(row.id, {
            id: row.id,
            title: row.title,
            author: row.author ?? cleanAuthor,
            totalBooks: row.total_books ?? 0,
          });
        }

        const booksQuery = client
          .from('open_library_books')
          .select('work_key,edition_key,title,author,isbn,first_publish_year,total_pages,cover_id,collection_id,series_title,series_position')
          .ilike('author', cleanAuthor)
          .limit(12);
        if (signal && typeof booksQuery.abortSignal === 'function') booksQuery.abortSignal(signal);
        const { data: bookRows } = await booksQuery;
        for (const row of (bookRows ?? []) as Record<string, unknown>[]) {
          const workKey = typeof row.work_key === 'string' ? row.work_key : undefined;
          const title = typeof row.title === 'string' ? row.title : undefined;
          if (!workKey || !title || excludedWorks.has(workKey)) continue;
          const rowCollectionId = typeof row.collection_id === 'string' ? row.collection_id : undefined;
          if (rowCollectionId && rowCollectionId === excludeCollectionId) continue;

          const coverId = typeof row.cover_id === 'number' && row.cover_id > 0 ? row.cover_id : undefined;
          const seriesTitle = typeof row.series_title === 'string' ? row.series_title : undefined;
          const seriesPos = row.series_position != null ? Number(row.series_position) : undefined;
          if (rowCollectionId && seriesTitle && !collectionsMap.has(rowCollectionId)) {
            collectionsMap.set(rowCollectionId, {
              id: rowCollectionId,
              title: seriesTitle,
              author: cleanAuthor,
              totalBooks: 0,
            });
          }

          booksMap.set(workKey, {
            workKey,
            editionKey: typeof row.edition_key === 'string' ? row.edition_key : undefined,
            title,
            author: typeof row.author === 'string' ? row.author : cleanAuthor,
            isbn: typeof row.isbn === 'string' ? row.isbn : undefined,
            firstPublishYear: typeof row.first_publish_year === 'number' ? row.first_publish_year : undefined,
            totalPages: typeof row.total_pages === 'number' ? row.total_pages : undefined,
            coverId,
            coverUrl: coverUrlForId(coverId),
            ...(rowCollectionId && seriesTitle
              ? {
                  series: {
                    collectionId: rowCollectionId,
                    title: seriesTitle,
                    ...(seriesPos && Number.isFinite(seriesPos)
                      ? { position: seriesPos, positionLabel: `Livro ${seriesPos}` }
                      : {}),
                    source: 'combined' as const,
                  },
                }
              : {}),
          });
        }
      } catch {
        // Fallback to external lookup if Supabase query fails.
      }
    }

    // 2. If our Supabase catalog has fewer than 4 other books by this author, enrich from Open Library and persist
    if (booksMap.size < 4 && !signal?.aborted) {
      const params = new URLSearchParams({
        q: `author:${JSON.stringify(cleanAuthor)}`,
        lang: 'pt',
        limit: '12',
        fields: 'key,title,author_name,cover_i,first_publish_year,number_of_pages_median,isbn',
      });
      const data = await fetchJson<{
        docs?: {
          key?: string;
          title?: string;
          author_name?: string[];
          cover_i?: number;
          first_publish_year?: number;
          number_of_pages_median?: number;
          isbn?: string[];
        }[];
      }>(`${OPEN_LIBRARY_API}/search.json?${params}`, signal);

      for (const doc of data?.docs ?? []) {
        if (!doc.key || !doc.title) continue;
        const workKey = `/works/${doc.key.split('/').pop()}`;
        if (excludedWorks.has(workKey) || booksMap.has(workKey)) continue;

        const signalFromTitle = extractSeriesSignal({ title: doc.title });
        if (signalFromTitle?.collectionId === excludeCollectionId) continue;

        if (
          signalFromTitle
          && signalFromTitle.collectionId !== excludeCollectionId
          && !collectionsMap.has(signalFromTitle.collectionId)
        ) {
          collectionsMap.set(signalFromTitle.collectionId, {
            id: signalFromTitle.collectionId,
            title: signalFromTitle.title,
            author: cleanAuthor,
            totalBooks: 0,
          });
        }

        const coverId = typeof doc.cover_i === 'number' && doc.cover_i > 0 ? doc.cover_i : undefined;
        const validIsbn = doc.isbn?.find((code) => isValidIsbn(code));
        const cleanTitle = cleanBookDisplayTitle(doc.title, signalFromTitle?.title);
        const result: BookSearchResult = {
          workKey,
          title: cleanTitle,
          author: doc.author_name?.[0]?.trim() || cleanAuthor,
          isbn: validIsbn ? normalizeIsbn(validIsbn) : undefined,
          firstPublishYear: doc.first_publish_year,
          totalPages: doc.number_of_pages_median,
          coverId,
          coverUrl: coverUrlForId(coverId),
          ...(signalFromTitle
            ? {
                series: {
                  collectionId: signalFromTitle.collectionId,
                  title: signalFromTitle.title,
                  position: signalFromTitle.position,
                  positionLabel: signalFromTitle.positionLabel,
                  source: 'open_library' as const,
                },
              }
            : {}),
        };
        booksMap.set(workKey, result);

        // Populate our Supabase catalog in the background so future visits don't need Open Library
        if (client) {
          void Promise.resolve(
            client.rpc('upsert_open_library_book', {
              p_work_key: result.workKey,
              p_edition_key: null,
              p_title: result.title,
              p_author: result.author,
              p_total_pages: result.totalPages ?? null,
              p_pages_source: 'open_library',
              p_isbn: result.isbn ?? null,
              p_first_publish_year: result.firstPublishYear ?? null,
              p_cover_id: result.coverId ?? null,
            }),
          ).catch(() => undefined);
        }
      }
    }

    return {
      collections: [...collectionsMap.values()].slice(0, 4),
      books: [...booksMap.values()].slice(0, 8),
    };
  };

  return {
    resolveBookCollection,
    getCollectionById,
    loadCachedCollectionFromSupabase,
    getAuthorMoreWorks,
  };
}

export const bookSeriesService = createBookSeriesService();
