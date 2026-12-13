import {
  computeCandidateQuality,
  detectLocaleCode,
  isValidIsbn,
  normalizeGoogleCoverUrl,
  normalizeIsbn,
  openLibraryCoverUrl,
  type CatalogLocale,
  type NormalizedBookCandidate,
} from './merge.ts';

const OPEN_LIBRARY_API = 'https://openlibrary.org';
const GOOGLE_BOOKS_API = 'https://www.googleapis.com/books/v1/volumes';
const USER_AGENT = 'Nookly catalog (https://nooklyapp.site)';

const OPEN_LIBRARY_LANG_MAP: Record<CatalogLocale, string> = {
  pt: 'por',
  en: 'eng',
  es: 'spa',
};

const SUBJECT_TRANSLATIONS: Record<string, Record<CatalogLocale, string>> = {
  fiction: { pt: 'ficcao', en: 'fiction', es: 'ficcion' },
  fantasy: { pt: 'fantasia', en: 'fantasy', es: 'fantasia' },
  business: { pt: 'negocios', en: 'business', es: 'negocios' },
  'self-help': { pt: 'autoajuda', en: 'self-help', es: 'autoayuda' },
};

const OPEN_LIBRARY_FIELDS = [
  'key',
  'title',
  'author_name',
  'author_key',
  'isbn',
  'cover_i',
  'number_of_pages_median',
  'first_publish_year',
  'edition_key',
  'editions',
  'editions.key',
  'editions.title',
  'editions.isbn',
  'editions.cover_i',
  'editions.language',
  'editions.number_of_pages',
].join(',');

type OpenLibraryEditionDoc = {
  key?: string;
  title?: string;
  isbn?: string[];
  cover_i?: number;
  language?: string[];
  number_of_pages?: number;
};

type OpenLibrarySearchDoc = {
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
    docs?: OpenLibraryEditionDoc[];
  };
};

type GoogleBooksVolume = {
  id?: string;
  volumeInfo?: {
    title?: string;
    subtitle?: string;
    authors?: string[];
    publisher?: string;
    publishedDate?: string;
    description?: string;
    pageCount?: number;
    categories?: string[];
    language?: string;
    industryIdentifiers?: { type?: string; identifier?: string }[];
    imageLinks?: {
      thumbnail?: string;
      smallThumbnail?: string;
    };
  };
};

const positiveInt = (value: unknown, max = 99_999): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= max ? value : undefined;

const cleanKey = (key: string | undefined, prefix: 'works' | 'books') => {
  if (!key) return undefined;
  const identifier = key.split('/').filter(Boolean).at(-1);
  return identifier && /^[A-Za-z0-9_-]+$/.test(identifier) ? `/${prefix}/${identifier}` : undefined;
};

const extractYear = (raw?: string): number | undefined => {
  if (!raw) return undefined;
  const match = /^(\d{4})/.exec(raw.trim());
  if (!match) return undefined;
  const year = Number(match[1]);
  return Number.isInteger(year) && year >= 1 && year <= 3000 ? year : undefined;
};

const mapOpenLibraryDoc = (
  doc: OpenLibrarySearchDoc,
  targetLocale: CatalogLocale,
  searchedIsbn?: string,
): NormalizedBookCandidate | undefined => {
  const workKey = cleanKey(doc.key, 'works');
  const rootTitle = doc.title?.trim();
  if (!workKey || !rootTitle) return undefined;

  const targetOlLang = OPEN_LIBRARY_LANG_MAP[targetLocale];
  const editions = doc.editions?.docs ?? [];
  const matchingIsbnEdition = searchedIsbn
    ? editions.find((ed) => ed.isbn?.some((code) => normalizeIsbn(code) === searchedIsbn))
    : undefined;
  const localeEdition = editions.find((ed) => ed.language?.includes(targetOlLang));
  const selectedEdition = matchingIsbnEdition ?? localeEdition ?? editions[0];
  const englishCoverEdition = editions.find((ed) => ed.language?.includes('eng') && positiveInt(ed.cover_i, Number.MAX_SAFE_INTEGER));
  const localeCoverEdition = editions.find((ed) => ed.language?.includes(targetOlLang) && positiveInt(ed.cover_i, Number.MAX_SAFE_INTEGER));
  const anyCoverEdition = editions.find((ed) => positiveInt(ed.cover_i, Number.MAX_SAFE_INTEGER));
  const docCoverId = positiveInt(doc.cover_i, Number.MAX_SAFE_INTEGER);

  const matchingIsbnCoverId = positiveInt(matchingIsbnEdition?.cover_i, Number.MAX_SAFE_INTEGER);
  const englishCoverId = positiveInt(englishCoverEdition?.cover_i, Number.MAX_SAFE_INTEGER);
  const localeCoverId = positiveInt(localeCoverEdition?.cover_i, Number.MAX_SAFE_INTEGER);
  const anyCoverId = positiveInt(anyCoverEdition?.cover_i, Number.MAX_SAFE_INTEGER);

  const coverId = matchingIsbnCoverId ?? englishCoverId ?? docCoverId ?? localeCoverId ?? anyCoverId;
  const coverLanguage = matchingIsbnCoverId
    ? detectLocaleCode(matchingIsbnEdition?.language?.[0])
    : englishCoverId
      ? 'en'
      : docCoverId
        ? undefined
        : localeCoverId
          ? targetLocale
          : detectLocaleCode(anyCoverEdition?.language?.[0]);
  const editionKey = cleanKey(selectedEdition?.key ?? doc.edition_key?.[0], 'books');
  const totalPages = positiveInt(selectedEdition?.number_of_pages) ?? positiveInt(doc.number_of_pages_median);
  const title = (matchingIsbnEdition ?? localeEdition)?.title?.trim() || rootTitle;
  const detectedLang = matchingIsbnEdition
    ? detectLocaleCode(matchingIsbnEdition.language?.[0])
    : localeEdition
      ? targetLocale
      : detectLocaleCode(selectedEdition?.language?.[0]);

  const rawIsbns = [
    ...(searchedIsbn ? [searchedIsbn] : []),
    ...(selectedEdition?.isbn ?? []),
    ...editions.flatMap((ed) => ed.isbn ?? []).slice(0, 12),
    ...(doc.isbn ?? []).slice(0, 12),
  ];
  const isbns = [...new Set(rawIsbns.map(normalizeIsbn).filter(isValidIsbn))];
  const author = doc.author_name?.find((name) => name.trim())?.trim() || 'Autor desconhecido';

  return {
    source: 'open_library',
    workKey,
    editionKey,
    language: detectedLang,
    title,
    authors: doc.author_name?.map((name, i) => ({ name: name.trim(), key: doc.author_key?.[i] })).filter(a => a.name),
    author,
    isbn: searchedIsbn ?? isbns[0],
    isbns,
    firstPublishYear: positiveInt(doc.first_publish_year, 3000),
    totalPages,
    ...(totalPages ? { totalPagesSource: 'open_library' as const } : {}),
    coverId,
    coverUrl: openLibraryCoverUrl(coverId),
    coverSource: coverId ? 'open_library' : undefined,
    ...(coverId ? { coverLanguage } : {}),
  };
};

const mapGoogleVolume = (volume: GoogleBooksVolume): NormalizedBookCandidate | undefined => {
  const info = volume.volumeInfo;
  const title = info?.title?.trim();
  if (!title) return undefined;

  const isbns = [...new Set(
    (info?.industryIdentifiers ?? [])
      .map((entry) => entry.identifier ?? '')
      .map(normalizeIsbn)
      .filter(isValidIsbn),
  )];
  const coverUrl = normalizeGoogleCoverUrl(info?.imageLinks?.thumbnail ?? info?.imageLinks?.smallThumbnail);
  const totalPages = positiveInt(info?.pageCount);
  const author = info?.authors?.find((name) => name.trim())?.trim() || 'Autor desconhecido';
  const language = detectLocaleCode(info?.language);
  const subjects = Array.isArray(info?.categories)
    ? info.categories
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim().slice(0, 120))
      .slice(0, 8)
    : undefined;

  const candidate: NormalizedBookCandidate = {
    source: 'google_books',
    googleVolumeId: volume.id && /^[A-Za-z0-9_-]{4,64}$/.test(volume.id) ? volume.id : undefined,
    language,
    title,
    subtitle: info?.subtitle?.trim() || undefined,
    author,
    authors: info?.authors?.filter(name => name.trim()).map(name => ({ name: name.trim() })),
    isbn: isbns.find((code) => code.length === 13) ?? isbns[0],
    isbns,
    firstPublishYear: extractYear(info?.publishedDate),
    totalPages,
    ...(totalPages ? { totalPagesSource: 'google_books' as const } : {}),
    coverUrl,
    coverSource: coverUrl ? 'google_books' : undefined,
    ...(coverUrl ? { coverLanguage: language } : {}),
    publisher: info?.publisher?.trim() || undefined,
    publishDate: info?.publishedDate?.trim() || undefined,
    description: info?.description?.trim().slice(0, 8000) || undefined,
    subjects,
  };

  candidate.qualityScore = computeCandidateQuality(candidate, language ?? 'pt');
  return candidate;
};

export async function fetchOpenLibrarySearch(
  query: string,
  locale: CatalogLocale,
  page: number,
  limit: number,
  signal?: AbortSignal,
): Promise<{ candidates: NormalizedBookCandidate[]; hasMore: boolean }> {
  const trimmed = query.trim();
  const cleanIsbn = normalizeIsbn(trimmed);
  const isbn = isValidIsbn(cleanIsbn) ? cleanIsbn : undefined;

  const params = new URLSearchParams({
    q: isbn ? `isbn:${isbn}` : trimmed,
    lang: locale,
    page: String(page),
    limit: String(limit),
    fields: OPEN_LIBRARY_FIELDS,
  });

  const response = await fetch(`${OPEN_LIBRARY_API}/search.json?${params}`, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal,
  });
  if (!response.ok) throw new Error(`Open Library status ${response.status}`);
  const payload = await response.json() as { docs?: OpenLibrarySearchDoc[]; numFound?: number; start?: number };
  const docs = payload.docs ?? [];
  const candidates = docs
    .map((doc) => mapOpenLibraryDoc(doc, locale, isbn))
    .filter((item): item is NormalizedBookCandidate => Boolean(item));

  const loaded = (payload.start ?? (page - 1) * limit) + docs.length;
  const hasMore = typeof payload.numFound === 'number' ? loaded < payload.numFound : docs.length === limit;
  return { candidates, hasMore };
}

export async function fetchOpenLibraryTrending(
  locale: CatalogLocale,
  page: number,
  limit: number,
  signal?: AbortSignal,
): Promise<{ candidates: NormalizedBookCandidate[]; hasMore: boolean }> {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
    lang: locale,
    fields: OPEN_LIBRARY_FIELDS,
  });
  const response = await fetch(`${OPEN_LIBRARY_API}/trending/daily.json?${params}`, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal,
  });
  if (!response.ok) throw new Error(`Open Library trending status ${response.status}`);
  const payload = await response.json() as { works?: OpenLibrarySearchDoc[] };
  const works = payload.works ?? [];
  const candidates = works
    .map((doc) => mapOpenLibraryDoc(doc, locale))
    .filter((item): item is NormalizedBookCandidate => Boolean(item));
  return { candidates, hasMore: works.length === limit };
}

async function queryGoogleVolumes(
  q: string,
  options: {
    langRestrict?: CatalogLocale;
    startIndex: number;
    maxResults: number;
    apiKey?: string;
    signal?: AbortSignal;
  },
): Promise<{ candidates: NormalizedBookCandidate[]; totalItems: number }> {
  const params = new URLSearchParams({
    q,
    printType: 'books',
    maxResults: String(Math.min(Math.max(options.maxResults, 1), 20)),
    startIndex: String(Math.max(0, options.startIndex)),
  });
  if (options.langRestrict) params.set('langRestrict', options.langRestrict);
  if (options.apiKey) params.set('key', options.apiKey);

  const response = await fetch(`${GOOGLE_BOOKS_API}?${params}`, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: options.signal,
  });
  if (!response.ok) throw new Error(`Google Books status ${response.status}`);
  const payload = await response.json() as { items?: GoogleBooksVolume[]; totalItems?: number };
  const candidates = (payload.items ?? [])
    .map(mapGoogleVolume)
    .filter((item): item is NormalizedBookCandidate => Boolean(item));
  return { candidates, totalItems: typeof payload.totalItems === 'number' ? payload.totalItems : candidates.length };
}

export async function fetchGoogleBooksSearch(
  query: string,
  locale: CatalogLocale,
  page: number,
  limit: number,
  apiKey?: string,
  signal?: AbortSignal,
): Promise<{ candidates: NormalizedBookCandidate[]; hasMore: boolean }> {
  const trimmed = query.trim();
  const cleanIsbn = normalizeIsbn(trimmed);
  const startIndex = (page - 1) * limit;

  if (isValidIsbn(cleanIsbn)) {
    const res = await queryGoogleVolumes(`isbn:${cleanIsbn}`, {
      startIndex: 0,
      maxResults: 5,
      apiKey,
      signal,
    });
    return { candidates: res.candidates, hasMore: false };
  }

  const subjectMatch = /^subject:(.+)$/i.exec(trimmed);
  if (subjectMatch) {
    const rawSubject = subjectMatch[1].trim().toLowerCase();
    const localizedSubject = SUBJECT_TRANSLATIONS[rawSubject]?.[locale] ?? rawSubject;
    const res = await queryGoogleVolumes(`subject:${localizedSubject}`, {
      langRestrict: locale,
      startIndex,
      maxResults: Math.max(limit, 15),
      apiKey,
      signal,
    });
    return { candidates: res.candidates, hasMore: startIndex + limit < res.totalItems };
  }

  // Primary query restricted to the target locale for high-precision PT-BR/ES/EN editions
  const primary = await queryGoogleVolumes(trimmed, {
    langRestrict: locale,
    startIndex,
    maxResults: Math.max(limit, 15),
    apiKey,
    signal,
  });

  // If page 1 yields very few localized results (e.g. user typed original English title while in 'pt'),
  // supplement with an unrestricted query so the book is still found.
  if (page === 1 && primary.candidates.length < 4 && !signal?.aborted) {
    try {
      const broad = await queryGoogleVolumes(trimmed, {
        startIndex: 0,
        maxResults: 10,
        apiKey,
        signal,
      });
      return {
        candidates: [...primary.candidates, ...broad.candidates],
        hasMore: startIndex + limit < Math.max(primary.totalItems, broad.totalItems),
      };
    } catch {
      return { candidates: primary.candidates, hasMore: startIndex + limit < primary.totalItems };
    }
  }

  return {
    candidates: primary.candidates,
    hasMore: startIndex + limit < primary.totalItems,
  };
}
