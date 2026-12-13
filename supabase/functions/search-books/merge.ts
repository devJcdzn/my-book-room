export type CatalogLocale = 'pt' | 'en' | 'es';
export type BookPagesSource = 'open_library' | 'google_books' | 'user';
export type CandidateSource = 'catalog' | 'open_library' | 'google_books';
export type CoverSource = 'open_library' | 'google_books';

export type LocalizedBookData = {
  locale: CatalogLocale;
  title: string;
  subtitle?: string;
  author?: string;
  coverId?: number;
  coverUrl?: string;
  coverSource?: CoverSource;
  isbn?: string;
  editionKey?: string;
  googleVolumeId?: string;
  totalPages?: number;
  pagesSource?: BookPagesSource;
  publisher?: string;
  publishDate?: string;
  description?: string;
  subjects?: string[];
  metadataSource: 'open_library' | 'google_books' | 'merged' | 'user';
  qualityScore: number;
};

export type NormalizedBookCandidate = {
  source: CandidateSource;
  workKey?: string;
  editionKey?: string;
  googleVolumeId?: string;
  wikidataQid?: string;
  language?: CatalogLocale;
  title: string;
  subtitle?: string;
  author: string;
  authors?: { name: string; key?: string }[];
  isbn?: string;
  isbns: string[];
  firstPublishYear?: number;
  totalPages?: number;
  totalPagesSource?: BookPagesSource;
  coverId?: number;
  coverUrl?: string;
  coverSource?: CoverSource;
  coverLanguage?: CatalogLocale;
  publisher?: string;
  publishDate?: string;
  description?: string;
  subjects?: string[];
  qualityScore?: number;
  series?: {
    collectionId: string;
    title: string;
    position?: number;
    positionLabel?: string;
    source: 'open_library' | 'google_books' | 'wikidata' | 'combined';
  };
  extraLocales?: LocalizedBookData[];
};

export type MergedBookResult = {
  workKey: string;
  openLibraryWorkKey?: string;
  editionKey?: string;
  googleVolumeId?: string;
  wikidataQid?: string;
  locale: CatalogLocale;
  matchedLocale?: CatalogLocale;
  title: string;
  subtitle?: string;
  author: string;
  authors?: { name: string; key?: string }[];
  isbn?: string;
  allIsbns: string[];
  firstPublishYear?: number;
  totalPages?: number;
  totalPagesSource?: BookPagesSource;
  coverId?: number;
  coverUrl?: string;
  coverSource?: CoverSource;
  coverLanguage?: CatalogLocale;
  publisher?: string;
  publishDate?: string;
  description?: string;
  subjects?: string[];
  series?: NormalizedBookCandidate['series'];
  metadataSource: 'open_library' | 'google_books' | 'merged' | 'user';
  qualityScore: number;
  sources: CandidateSource[];
  extraLocales: LocalizedBookData[];
};

const OPEN_LIBRARY_COVER_BASE = 'https://covers.openlibrary.org/b/id';
const ALLOWED_COVER_HOSTS = new Set([
  'covers.openlibrary.org',
  'books.google.com',
  'books.googleusercontent.com',
]);

export const normalizeLocale = (value?: string | null): CatalogLocale => {
  if (!value) return 'pt';
  const lowered = value.trim().toLowerCase();
  if (lowered === 'pt' || lowered === 'por' || lowered.startsWith('pt-') || lowered.startsWith('pt_')) return 'pt';
  if (lowered === 'es' || lowered === 'spa' || lowered.startsWith('es-') || lowered.startsWith('es_')) return 'es';
  if (lowered === 'en' || lowered === 'eng' || lowered.startsWith('en-') || lowered.startsWith('en_')) return 'en';
  return 'pt';
};

export const detectLocaleCode = (value?: string | null): CatalogLocale | undefined => {
  if (!value) return undefined;
  const lowered = value.trim().toLowerCase();
  if (lowered === 'pt' || lowered === 'por' || lowered.startsWith('pt-') || lowered.startsWith('pt_')) return 'pt';
  if (lowered === 'es' || lowered === 'spa' || lowered.startsWith('es-') || lowered.startsWith('es_')) return 'es';
  if (lowered === 'en' || lowered === 'eng' || lowered.startsWith('en-') || lowered.startsWith('en_')) return 'en';
  return undefined;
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

export const isBrazilianIsbn = (isbn?: string) => {
  if (!isbn) return false;
  const clean = normalizeIsbn(isbn);
  return clean.startsWith('97885') || clean.startsWith('97865') || (clean.length === 10 && clean.startsWith('85'));
};

export const isSpanishIsbn = (isbn?: string) => {
  if (!isbn) return false;
  const clean = normalizeIsbn(isbn);
  return clean.startsWith('97884') || clean.startsWith('978950') || clean.startsWith('978607') || (clean.length === 10 && clean.startsWith('84'));
};

export const openLibraryCoverUrl = (coverId?: number) =>
  typeof coverId === 'number' && Number.isInteger(coverId) && coverId > 0
    ? `${OPEN_LIBRARY_COVER_BASE}/${coverId}-M.jpg?default=false`
    : undefined;

export const normalizeGoogleCoverUrl = (rawUrl?: string): string | undefined => {
  if (!rawUrl || typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  try {
    const secure = trimmed.replace(/^http:\/\//i, 'https://');
    const url = new URL(secure);
    if (url.protocol !== 'https:' || !ALLOWED_COVER_HOSTS.has(url.hostname)) return undefined;
    url.searchParams.delete('edge');
    if (url.hostname === 'books.google.com') {
      const currentZoom = url.searchParams.get('zoom');
      if (!currentZoom || currentZoom === '5' || currentZoom === '0') {
        url.searchParams.set('zoom', '1');
      }
    }
    return url.toString();
  } catch {
    return undefined;
  }
};

export const sanitizeCoverUrl = (rawUrl?: string): string | undefined => {
  if (!rawUrl || typeof rawUrl !== 'string') return undefined;
  try {
    const url = new URL(rawUrl.trim().replace(/^http:\/\//i, 'https://'));
    if (url.protocol !== 'https:' || !ALLOWED_COVER_HOSTS.has(url.hostname)) return undefined;
    if (url.hostname === 'books.google.com' || url.hostname === 'books.googleusercontent.com') {
      return normalizeGoogleCoverUrl(url.toString());
    }
    return url.toString();
  } catch {
    return undefined;
  }
};

export const normalizeSearchText = (value: string) => value
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

export const normalizeMatchTitle = (title: string) => {
  const withoutParens = title.replace(/\s*\([^)]*\)\s*/g, ' ');
  const mainPart = withoutParens.split(/\s*[:|–—]\s*/)[0] ?? withoutParens;
  return normalizeSearchText(mainPart);
};

export const extractAuthorSurname = (author: string): string => {
  const normalized = normalizeSearchText(author);
  if (!normalized || normalized === 'autor desconhecido' || normalized === 'unknown author') return '';
  const tokens = normalized.split(' ').filter((token) => token.length >= 2 && !['de', 'da', 'do', 'dos', 'das', 'jr', 'filho', 'neto'].includes(token));
  return tokens.at(-1) ?? normalized;
};

const isUnknownAuthor = (author?: string) => {
  const normalized = normalizeSearchText(author ?? '');
  return !normalized || normalized === 'autor desconhecido' || normalized === 'unknown author' || normalized === 'anonymous';
};

const isAllCaps = (text: string) => {
  const letters = text.replace(/[^a-zA-ZÀ-ÿ]/g, '');
  return letters.length >= 6 && letters === letters.toUpperCase();
};

const isNoiseBookTitle = (title: string) =>
  /^(resumo|summary|study guide|guia de estudo|analise de|análise de|fichamento|workbook for|review of)\b/i.test(title.trim());

export const isOpenLibraryWorkKey = (key?: string): key is string =>
  typeof key === 'string' && /^\/works\/[A-Za-z0-9_-]+$/.test(key) && key.length <= 200;

export const computeCandidateQuality = (
  candidate: Pick<NormalizedBookCandidate, 'language' | 'title' | 'author' | 'coverUrl' | 'coverId' | 'totalPages' | 'isbn' | 'description' | 'source' | 'totalPagesSource'>,
  targetLocale: CatalogLocale,
): number => {
  let score = 0;
  if (candidate.language === targetLocale) score += 30;
  else if (candidate.language === 'en') score += 10;

  if (candidate.coverUrl || candidate.coverId) score += 20;
  if (candidate.totalPages && candidate.totalPages > 0) score += 12;
  if (candidate.totalPagesSource === 'user') score += 8;
  if (candidate.isbn && isValidIsbn(candidate.isbn)) {
    score += 10;
    if (targetLocale === 'pt' && isBrazilianIsbn(candidate.isbn)) score += 10;
    if (targetLocale === 'es' && isSpanishIsbn(candidate.isbn)) score += 8;
  }
  if (!isUnknownAuthor(candidate.author)) score += 6;
  if (candidate.description && candidate.description.trim().length >= 40) score += 8;
  if (isAllCaps(candidate.title)) score -= 8;
  if (isNoiseBookTitle(candidate.title)) score -= 30;
  return Math.max(0, Math.min(100, score));
};

const pickPreferredIsbn = (isbns: string[], targetLocale: CatalogLocale): string | undefined => {
  const valid = [...new Set(isbns.map(normalizeIsbn).filter(isValidIsbn))];
  if (!valid.length) return undefined;
  if (targetLocale === 'pt') {
    const br13 = valid.find((code) => code.length === 13 && isBrazilianIsbn(code));
    if (br13) return br13;
  }
  if (targetLocale === 'es') {
    const es13 = valid.find((code) => code.length === 13 && isSpanishIsbn(code));
    if (es13) return es13;
  }
  return valid.find((code) => code.length === 13) ?? valid[0];
};

const sharesIsbn = (a: string[], b: string[]) => {
  if (!a.length || !b.length) return false;
  const set = new Set(a);
  return b.some((code) => set.has(code));
};

const shouldMergeCluster = (cluster: NormalizedBookCandidate[], incoming: NormalizedBookCandidate): boolean => {
  const incomingOl = isOpenLibraryWorkKey(incoming.workKey) ? incoming.workKey : undefined;
  const incomingTitle = normalizeMatchTitle(incoming.title);
  const incomingSurname = extractAuthorSurname(incoming.author);

  return cluster.some((existing) => {
    if (incoming.workKey && existing.workKey && incoming.workKey === existing.workKey) return true;
    if (incomingOl && existing.workKey === incomingOl) return true;
    if (incoming.googleVolumeId && existing.googleVolumeId && incoming.googleVolumeId === existing.googleVolumeId) return true;
    if (sharesIsbn(existing.isbns, incoming.isbns)) return true;

    const existingTitle = normalizeMatchTitle(existing.title);
    const existingSurname = extractAuthorSurname(existing.author);
    if (incomingTitle.length >= 3 && existingTitle === incomingTitle) {
      if (!incomingSurname || incomingSurname !== existingSurname) return false;
      const a = normalizeSearchText(incoming.author);
      const b = normalizeSearchText(existing.author);
      const volume = (title: string) => /(?:vol(?:ume)?\.?|livro|book|#)\s*(\d+|[ivxlcdm]+)\b/i.exec(title)?.[1];
      if (volume(incoming.title) !== volume(existing.title)) return false;
      return a === b || (a.includes(' ') && b.endsWith(' ' + a)) || (b.includes(' ') && a.endsWith(' ' + b));

    }
    return false;
  });
};

const pickBestBy = <T>(
  items: NormalizedBookCandidate[],
  extract: (item: NormalizedBookCandidate) => T | undefined,
  score: (item: NormalizedBookCandidate) => number,
): { value: T; item: NormalizedBookCandidate } | undefined => {
  let best: { value: T; item: NormalizedBookCandidate; rank: number } | undefined;
  for (const item of items) {
    const value = extract(item);
    if (value === undefined) continue;
    const rank = score(item);
    if (!best || rank > best.rank) {
      best = { value, item, rank };
    }
  }
  return best ? { value: best.value, item: best.item } : undefined;
};

const buildLocaleSnapshot = (
  cluster: NormalizedBookCandidate[],
  locale: CatalogLocale,
): LocalizedBookData | undefined => {
  const matching = cluster.filter((item) => item.language === locale);
  if (!matching.length) return undefined;

  const titlePick = pickBestBy(
    matching,
    (item) => item.title.trim() || undefined,
    (item) => computeCandidateQuality(item, locale) + (item.source === 'google_books' ? 4 : 0) - (isAllCaps(item.title) ? 10 : 0),
  );
  if (!titlePick) return undefined;

  const coverPick = pickBestBy(
    matching,
    (item) => sanitizeCoverUrl(item.coverUrl) ?? openLibraryCoverUrl(item.coverId),
    (item) => (item.source === 'google_books' ? 12 : 8) + computeCandidateQuality(item, locale),
  );
  const pagesPick = pickBestBy(
    matching,
    (item) => item.totalPages,
    (item) => (item.totalPagesSource === 'user' ? 100 : item.source === 'google_books' ? 20 : 10),
  );
  const descPick = pickBestBy(
    matching,
    (item) => item.description?.trim() || undefined,
    (item) => Math.min(item.description?.length ?? 0, 500) + (item.source === 'google_books' ? 30 : 10),
  );
  const authorPick = pickBestBy(
    matching,
    (item) => (!isUnknownAuthor(item.author) ? item.author.trim() : undefined),
    (item) => computeCandidateQuality(item, locale),
  );

  const localeIsbns = matching.flatMap((item) => item.isbns);
  const isbn = pickPreferredIsbn(localeIsbns, locale);
  const editionKey = matching.find((item) => item.editionKey)?.editionKey;
  const googleVolumeId = matching.find((item) => item.googleVolumeId)?.googleVolumeId;
  const publisher = matching.find((item) => item.publisher?.trim())?.publisher?.trim();
  const publishDate = matching.find((item) => item.publishDate?.trim())?.publishDate?.trim();
  const subjects = matching.find((item) => item.subjects?.length)?.subjects?.slice(0, 8);
  const uniqueSources = new Set(matching.map((item) => item.source));
  const metadataSource: LocalizedBookData['metadataSource'] = pagesPick?.item.totalPagesSource === 'user'
    ? 'user'
    : uniqueSources.size > 1
      ? 'merged'
      : matching[0].source === 'google_books'
        ? 'google_books'
        : 'open_library';

  const qualityScore = computeCandidateQuality(
    {
      language: locale,
      title: titlePick.value,
      author: authorPick?.value ?? 'Autor desconhecido',
      coverUrl: coverPick?.value,
      coverId: coverPick?.item.coverId,
      totalPages: pagesPick?.value,
      totalPagesSource: pagesPick?.item.totalPagesSource,
      isbn,
      description: descPick?.value,
      source: titlePick.item.source,
    },
    locale,
  );

  return {
    locale,
    title: titlePick.value,
    subtitle: titlePick.item.subtitle?.trim() || undefined,
    author: authorPick?.value,
    coverId: coverPick?.item.coverId,
    coverUrl: coverPick?.value,
    coverSource: coverPick?.item.coverSource ?? (coverPick?.item.source === 'google_books' ? 'google_books' : coverPick ? 'open_library' : undefined),
    isbn,
    editionKey,
    googleVolumeId,
    totalPages: pagesPick?.value,
    pagesSource: pagesPick?.item.totalPagesSource ?? (pagesPick?.item.source === 'google_books' ? 'google_books' : pagesPick ? 'open_library' : undefined),
    publisher,
    publishDate,
    description: descPick?.value,
    subjects,
    metadataSource,
    qualityScore,
  };
};

export const mergeBookCandidates = (
  rawCandidates: NormalizedBookCandidate[],
  targetLocale: CatalogLocale = 'pt',
): MergedBookResult[] => {
  const clusters: NormalizedBookCandidate[][] = [];

  for (const raw of rawCandidates) {
    const title = raw.title?.trim();
    if (!title) continue;
    const allIsbns = [...new Set([
      ...(raw.isbn ? [raw.isbn] : []),
      ...(raw.isbns ?? []),
    ].map(normalizeIsbn).filter(isValidIsbn))];

    const normalized: NormalizedBookCandidate = {
      ...raw,
      title,
      author: raw.author?.trim() || 'Autor desconhecido',
      isbn: pickPreferredIsbn(allIsbns, raw.language ?? targetLocale),
      isbns: allIsbns,
      coverUrl: sanitizeCoverUrl(raw.coverUrl) ?? openLibraryCoverUrl(raw.coverId),
    };

    const existingCluster = clusters.find((cluster) => shouldMergeCluster(cluster, normalized));
    if (existingCluster) {
      existingCluster.push(normalized);
    } else {
      clusters.push([normalized]);
    }
  }

  return clusters.map((cluster) => {
    const allIsbns = [...new Set(cluster.flatMap((item) => item.isbns))];
    const openLibraryWorkKey = cluster.find((item) => isOpenLibraryWorkKey(item.workKey))?.workKey;
    const existingCanonicalKey = cluster.find((item) => item.source === 'catalog' && item.workKey)?.workKey;
    const googleVolumeId = cluster.find((item) => item.language === targetLocale && item.googleVolumeId)?.googleVolumeId
      ?? cluster.find((item) => item.googleVolumeId)?.googleVolumeId;
    const preferredIsbn = pickPreferredIsbn(allIsbns, targetLocale);

    const workKey = openLibraryWorkKey
      ?? existingCanonicalKey
      ?? (preferredIsbn ? `isbn:${preferredIsbn}` : undefined)
      ?? (googleVolumeId ? `gb:${googleVolumeId}` : `gb:${normalizeSearchText(cluster[0].title).replace(/\s+/g, '-').slice(0, 48)}`);

    const titlePick = pickBestBy(
      cluster,
      (item) => item.title.trim() || undefined,
      (item) => {
        let s = computeCandidateQuality(item, targetLocale);
        if (item.language === targetLocale) s += 40;
        if (item.source === 'catalog' && item.language === targetLocale) s += 5;
        if (isAllCaps(item.title)) s -= 12;
        return s;
      },
    )!;

    const authorPick = pickBestBy(
      cluster,
      (item) => (!isUnknownAuthor(item.author) ? item.author.trim() : undefined),
      (item) => (item.language === targetLocale ? 20 : 10) + (item.source === 'open_library' ? 5 : 4),
    );

    const coverPick = pickBestBy(
      cluster,
      (item) => sanitizeCoverUrl(item.coverUrl) ?? openLibraryCoverUrl(item.coverId),
      (item) => {
        const effectiveCoverLang = item.coverLanguage ?? item.language;
        let s = 0;
        // Prefer English/original canonical covers for visual consistency; fall back to localized covers (e.g. Brazilian originals) when English is unavailable.
        if (effectiveCoverLang === 'en') s += 55;
        else if (effectiveCoverLang === undefined && item.source === 'open_library') s += 45;
        else if (effectiveCoverLang === targetLocale) s += 25;

        if (item.source === 'open_library' && item.coverId) s += 18;
        if (item.source === 'google_books') s += 12;
        if (item.source === 'catalog') s += 8;
        if (effectiveCoverLang === 'pt' && item.isbn && isBrazilianIsbn(item.isbn)) s += 8;
        if (effectiveCoverLang === 'es' && item.isbn && isSpanishIsbn(item.isbn)) s += 6;
        return s;
      },
    );

    const pagesPick = pickBestBy(
      cluster,
      (item) => item.totalPages,
      (item) => {
        if (item.totalPagesSource === 'user') return 200;
        let s = 0;
        if (item.language === targetLocale) s += 40;
        if (item.source === 'google_books') s += 15;
        if (item.editionKey) s += 10;
        return s;
      },
    );

    const descriptionPick = pickBestBy(
      cluster,
      (item) => item.description?.trim() || undefined,
      (item) => (item.language === targetLocale ? 100 : item.language === 'en' ? 30 : 10) + Math.min(item.description?.length ?? 0, 500) / 10,
    );

    const subjectsPick = pickBestBy(
      cluster,
      (item) => (item.subjects?.length ? item.subjects.slice(0, 8) : undefined),
      (item) => (item.language === targetLocale ? 50 : 10) + (item.subjects?.length ?? 0),
    );

    const editionKey = cluster.find((item) => item.language === targetLocale && item.editionKey)?.editionKey
      ?? cluster.find((item) => item.editionKey)?.editionKey;
    const publisher = cluster.find((item) => item.language === targetLocale && item.publisher)?.publisher
      ?? cluster.find((item) => item.publisher)?.publisher;
    const publishDate = cluster.find((item) => item.language === targetLocale && item.publishDate)?.publishDate
      ?? cluster.find((item) => item.publishDate)?.publishDate;
    const wikidataQid = cluster.find((item) => item.wikidataQid)?.wikidataQid;
    const series = cluster.find((item) => item.series)?.series;

    const years = cluster
      .map((item) => item.firstPublishYear)
      .filter((year): year is number => typeof year === 'number' && Number.isInteger(year) && year > 0 && year <= 3000);
    const firstPublishYear = years.length ? Math.min(...years) : undefined;

    const matchedLocale = cluster.some((item) => item.language === targetLocale)
      ? targetLocale
      : titlePick.item.language;

    const uniqueSources = [...new Set(cluster.map((item) => item.source))];
    const externalSources = new Set(cluster.map((item) => item.source).filter((s) => s !== 'catalog'));
    const metadataSource: MergedBookResult['metadataSource'] = pagesPick?.item.totalPagesSource === 'user'
      ? 'user'
      : externalSources.size > 1 || uniqueSources.length > 1
        ? 'merged'
        : cluster[0].source === 'google_books'
          ? 'google_books'
          : 'open_library';

    const coverSource: CoverSource | undefined = coverPick
      ? coverPick.item.coverSource ?? (coverPick.value.includes('books.google') ? 'google_books' : 'open_library')
      : undefined;

    const totalPagesSource: BookPagesSource | undefined = pagesPick
      ? pagesPick.item.totalPagesSource ?? (pagesPick.item.source === 'google_books' ? 'google_books' : 'open_library')
      : undefined;

    const qualityScore = computeCandidateQuality(
      {
        language: matchedLocale,
        title: titlePick.value,
        author: authorPick?.value ?? 'Autor desconhecido',
        coverUrl: coverPick?.value,
        coverId: coverPick?.item.coverId,
        totalPages: pagesPick?.value,
        totalPagesSource,
        isbn: preferredIsbn,
        description: descriptionPick?.value,
        source: titlePick.item.source,
      },
      targetLocale,
    );

    const extraLocales: LocalizedBookData[] = [];
    for (const loc of ['pt', 'en', 'es'] as const) {
      if (loc === (matchedLocale ?? targetLocale)) continue;
      const snapshot = buildLocaleSnapshot(cluster, loc);
      if (snapshot) extraLocales.push(snapshot);
    }

    return {
      workKey,
      openLibraryWorkKey,
      editionKey,
      googleVolumeId,
      wikidataQid,
      locale: matchedLocale ?? targetLocale,
      matchedLocale,
      title: titlePick.value,
      subtitle: titlePick.item.subtitle?.trim() || undefined,
      author: authorPick?.value ?? 'Autor desconhecido',
      authors: cluster.find(item => item.authors?.length && item.author === authorPick?.value)?.authors,
      isbn: preferredIsbn,
      allIsbns,
      firstPublishYear,
      totalPages: pagesPick?.value,
      totalPagesSource,
      coverId: coverPick?.item.coverId,
      coverUrl: coverPick?.value,
      coverSource,
      publisher: publisher?.trim() || undefined,
      publishDate: publishDate?.trim() || undefined,
      description: descriptionPick?.value,
      subjects: subjectsPick?.value,
      series,
      metadataSource,
      qualityScore,
      sources: uniqueSources,
      extraLocales,
    };
  });
};

export const rankMergedBooks = (
  books: MergedBookResult[],
  rawQuery: string,
  targetLocale: CatalogLocale = 'pt',
): MergedBookResult[] => {
  const trimmed = rawQuery.trim();
  const cleanIsbn = normalizeIsbn(trimmed);
  const queryIsIsbn = isValidIsbn(cleanIsbn);
  const isSubjectQuery = /^subject:/i.test(trimmed);
  const normQuery = isSubjectQuery ? '' : normalizeSearchText(trimmed);
  const queryTokens = normQuery ? normQuery.split(' ').filter((token) => token.length >= 2) : [];

  const scoreBook = (book: MergedBookResult): number => {
    let score = 0;

    if (queryIsIsbn && book.allIsbns.includes(cleanIsbn)) {
      score += 150;
    } else if (normQuery) {
      const normTitle = normalizeSearchText(book.title);
      const normMatch = normalizeMatchTitle(book.title);
      const normAuthor = normalizeSearchText(book.author);

      if (normTitle === normQuery || normMatch === normQuery) score += 90;
      else if (normTitle.startsWith(normQuery) || normMatch.startsWith(normQuery)) score += 55;
      else if (normTitle.includes(normQuery)) score += 35;
      else if (normAuthor === normQuery || normAuthor.includes(normQuery)) score += 45;

      if (queryTokens.length) {
        const haystack = `${normTitle} ${normAuthor}`;
        const matchedTokens = queryTokens.filter((token) => haystack.includes(token)).length;
        score += (matchedTokens / queryTokens.length) * 30;
      }
    }

    const isNoise = isNoiseBookTitle(book.title);
    if (!isNoise && book.matchedLocale === targetLocale) score += 25;
    if (!isNoise && targetLocale === 'pt' && book.allIsbns.some(isBrazilianIsbn)) score += 12;
    if (!isNoise && targetLocale === 'es' && book.allIsbns.some(isSpanishIsbn)) score += 10;

    if (book.coverUrl) score += 18;
    if (book.totalPages) score += 8;
    if (book.isbn) score += 5;
    if (book.description && book.description.length >= 40) score += 5;
    if (!isUnknownAuthor(book.author)) score += 6;
    if (book.sources.length >= 2) score += 8;

    if (isNoise) score -= 110;
    if (isUnknownAuthor(book.author) && !book.coverUrl && !book.isbn) score -= 25;

    return score;
  };

  return [...books].sort((a, b) => scoreBook(b) - scoreBook(a)).map(book =>
    queryIsIsbn && book.allIsbns.includes(cleanIsbn) ? { ...book, isbn: cleanIsbn } : book,
  );
};
