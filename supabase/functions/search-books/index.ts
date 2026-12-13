import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

import {
  detectLocaleCode,
  isValidIsbn,
  mergeBookCandidates,
  normalizeIsbn,
  normalizeLocale,
  openLibraryCoverUrl,
  rankMergedBooks,
  sanitizeCoverUrl,
  type BookPagesSource,
  type CatalogLocale,
  type MergedBookResult,
  type NormalizedBookCandidate,
} from './merge.ts';
import {
  fetchGoogleBooksSearch,
  fetchOpenLibrarySearch,
  fetchOpenLibraryTrending,
} from './providers.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const EXTERNAL_TIMEOUT_MS = 5_500;
const MAX_QUERY_LENGTH = 200;

type SearchRequestBody = {
  query?: string;
  locale?: string;
  page?: number;
  limit?: number;
  mode?: 'catalog' | 'scanner';
  isbn?: string;
  title?: string;
  author?: string;
};

type CatalogSearchRpcRow = {
  book_key: string;
  open_library_work_key: string | null;
  edition_key: string | null;
  google_volume_id: string | null;
  wikidata_qid: string | null;
  title: string;
  author: string;
  isbn: string | null;
  first_publish_year: number | null;
  total_pages: number | null;
  pages_source: string | null;
  cover_id: number | null;
  cover_url: string | null;
  publisher: string | null;
  publish_date: string | null;
  description: string | null;
  subjects: string[] | null;
  matched_locale: string | null;
  quality_score: number | null;
  collection_id: string | null;
  series_title: string | null;
  series_position: number | string | null;
};

const mapCatalogRpcRow = (row: CatalogSearchRpcRow, matchedIsbn?: string): NormalizedBookCandidate => {
  const coverId = typeof row.cover_id === 'number' && row.cover_id > 0 ? row.cover_id : undefined;
  const coverUrl = sanitizeCoverUrl(row.cover_url ?? undefined) ?? openLibraryCoverUrl(coverId);
  const isbn = row.isbn && isValidIsbn(row.isbn) ? normalizeIsbn(row.isbn) : undefined;
  const pagesSource: BookPagesSource | undefined = row.pages_source === 'user'
    || row.pages_source === 'google_books'
    || row.pages_source === 'open_library'
    ? row.pages_source
    : undefined;
  const rawPos = row.series_position != null ? Number(row.series_position) : undefined;
  const seriesPosition = rawPos !== undefined && Number.isFinite(rawPos) && rawPos > 0 && rawPos < 1000
    ? rawPos
    : undefined;

  return {
    source: 'catalog',
    workKey: row.book_key,
    editionKey: row.edition_key ?? undefined,
    googleVolumeId: row.google_volume_id ?? undefined,
    wikidataQid: row.wikidata_qid ?? undefined,
    language: detectLocaleCode(row.matched_locale),
    title: row.title,
    author: row.author || 'Autor desconhecido',
    isbn,
    isbns: [...new Set([isbn, matchedIsbn].filter((value): value is string => Boolean(value)))],
    firstPublishYear: typeof row.first_publish_year === 'number' ? row.first_publish_year : undefined,
    totalPages: typeof row.total_pages === 'number' && row.total_pages > 0 ? row.total_pages : undefined,
    totalPagesSource: pagesSource,
    coverId,
    coverUrl,
    coverSource: coverUrl?.includes('books.google') ? 'google_books' : coverUrl ? 'open_library' : undefined,
    publisher: row.publisher ?? undefined,
    publishDate: row.publish_date ?? undefined,
    description: row.description ?? undefined,
    subjects: Array.isArray(row.subjects) && row.subjects.length ? row.subjects : undefined,
    qualityScore: typeof row.quality_score === 'number' ? row.quality_score : undefined,
    ...(row.collection_id && row.series_title
      ? {
          series: {
            collectionId: row.collection_id,
            title: row.series_title,
            ...(seriesPosition !== undefined
              ? { position: seriesPosition, positionLabel: `Livro ${seriesPosition}` }
              : {}),
            source: 'combined' as const,
          },
        }
      : {}),
  };
};

const toClientResult = (book: MergedBookResult) => ({
  workKey: book.workKey,
  ...(book.editionKey ? { editionKey: book.editionKey } : {}),
  ...(book.googleVolumeId ? { googleVolumeId: book.googleVolumeId } : {}),
  ...(book.wikidataQid ? { wikidataQid: book.wikidataQid } : {}),
  locale: book.locale,
  title: book.title,
  author: book.author,
  authors: book.authors,
  ...(book.totalPages ? { totalPages: book.totalPages, totalPagesSource: book.totalPagesSource ?? 'open_library' } : {}),
  ...(book.coverId ? { coverId: book.coverId } : {}),
  ...(book.coverUrl ? { coverUrl: book.coverUrl } : {}),
  ...(book.isbn ? { isbn: book.isbn } : {}),
  ...(book.firstPublishYear ? { firstPublishYear: book.firstPublishYear } : {}),
  ...(book.publisher ? { publisher: book.publisher } : {}),
  ...(book.description ? { description: book.description } : {}),
  ...(book.subjects?.length ? { subjects: book.subjects } : {}),
  ...(book.series ? { series: book.series } : {}),
});

async function querySupabaseCatalog(
  admin: SupabaseClient | undefined,
  query: string,
  locale: CatalogLocale,
  page: number,
  limit: number,
): Promise<NormalizedBookCandidate[]> {
  if (!admin) return [];
  try {
    const { data, error } = await admin.rpc('search_catalog_books', {
      p_query: query,
      p_locale: locale,
      p_page: page,
      p_limit: limit,
    });
    if (error || !Array.isArray(data)) return [];
    // The ISBN branch of the RPC matches catalog identifiers, even when its locale row returns another edition.
    const matchedIsbn = isValidIsbn(query) ? normalizeIsbn(query) : undefined;
    return (data as CatalogSearchRpcRow[]).map(row => mapCatalogRpcRow(row, matchedIsbn));
  } catch {
    return [];
  }
}

async function indexMergedBooks(admin: SupabaseClient | undefined, books: MergedBookResult[]) {
  if (!admin || !books.length) return;
  const targets = books.filter((book) => book.sources.some((s) => s !== 'catalog')).slice(0, 15);
  await Promise.allSettled(
    targets.map((book) =>
      admin.rpc('upsert_catalog_book', {
        p_book_key: book.workKey,
        p_locale: book.locale,
        p_title: book.title,
        p_author: book.author,
        p_subtitle: book.subtitle ?? null,
        p_open_library_work_key: book.openLibraryWorkKey ?? null,
        p_open_library_edition_key: book.editionKey ?? null,
        p_google_volume_id: book.googleVolumeId ?? null,
        p_wikidata_qid: book.wikidataQid ?? null,
        p_isbn: book.isbn ?? null,
        p_isbns: book.allIsbns,
        p_first_publish_year: book.firstPublishYear ?? null,
        p_total_pages: book.totalPages ?? null,
        p_pages_source: book.totalPagesSource ?? (book.sources.includes('google_books') ? 'google_books' : 'open_library'),
        p_cover_id: book.coverId ?? null,
        p_cover_url: book.coverUrl ?? null,
        p_cover_source: book.coverSource ?? null,
        p_publisher: book.publisher ?? null,
        p_publish_date: book.publishDate ?? null,
        p_description: book.description ?? null,
        p_subjects: book.subjects ?? [],
        p_metadata_source: book.metadataSource,
        p_quality_score: book.qualityScore,
        p_extra_locales: book.extraLocales,
      }),
    ),
  );
}

const scheduleBackground = (task: Promise<unknown>) => {
  const runtime = (globalThis as unknown as {
    EdgeRuntime?: { waitUntil?: (promise: Promise<unknown>) => void };
  }).EdgeRuntime;
  if (runtime?.waitUntil) {
    runtime.waitUntil(task);
  } else {
    void task.catch(() => undefined);
  }
};

const isHighQualityLocalSet = (
  candidates: NormalizedBookCandidate[],
  targetLocale: CatalogLocale,
  requiredCount: number,
  isIsbnQuery: boolean,
) => {
  if (isIsbnQuery) {
    return candidates.some(
      (item) => item.language === targetLocale && Boolean(item.coverUrl) && Boolean(item.totalPages),
    );
  }
  if (candidates.length < requiredCount) return false;
  const goodInLocale = candidates.filter(
    (item) => item.language === targetLocale && Boolean(item.coverUrl) && (item.qualityScore ?? 0) >= 45,
  ).length;
  return goodInLocale >= Math.ceil(requiredCount * 0.7);
};

async function runExternalSearch(
  query: string,
  locale: CatalogLocale,
  page: number,
  limit: number,
  googleApiKey?: string,
) {
  const [googleRes, openLibraryRes] = await Promise.allSettled([
    fetchGoogleBooksSearch(query, locale, page, limit, googleApiKey, AbortSignal.timeout(EXTERNAL_TIMEOUT_MS)),
    fetchOpenLibrarySearch(query, locale, page, limit, AbortSignal.timeout(EXTERNAL_TIMEOUT_MS)),
  ]);

  const candidates: NormalizedBookCandidate[] = [];
  const sourcesUsed: string[] = [];
  let hasMore = false;
  let externalSucceeded = false;

  if (googleRes.status === 'fulfilled') {
    externalSucceeded = true;
    sourcesUsed.push('google_books');
    candidates.push(...googleRes.value.candidates);
    hasMore = hasMore || googleRes.value.hasMore;
  }
  if (openLibraryRes.status === 'fulfilled') {
    externalSucceeded = true;
    sourcesUsed.push('open_library');
    candidates.push(...openLibraryRes.value.candidates);
    hasMore = hasMore || openLibraryRes.value.hasMore;
  }

  return { candidates, hasMore, externalSucceeded, sourcesUsed };
}

async function handleRequest(request: Request) {
  if (request.method !== 'POST') return new Response(null, { status: 405 });

  const body = await request.json().catch(() => null) as SearchRequestBody | null;
  if (!body || typeof body !== 'object') {
    return Response.json({ error: 'Payload inválido.' }, { status: 400 });
  }

  const locale = normalizeLocale(body.locale);
  const mode = body.mode === 'scanner' ? 'scanner' : 'catalog';
  const page = typeof body.page === 'number' && Number.isInteger(body.page) && body.page >= 1 && body.page <= 20
    ? body.page
    : 1;
  const limit = typeof body.limit === 'number' && Number.isInteger(body.limit) && body.limit >= 1 && body.limit <= 20
    ? body.limit
    : 10;

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const googleApiKey = Deno.env.get('GOOGLE_BOOKS_API_KEY') || undefined;
  const admin = supabaseUrl && serviceKey ? createClient(supabaseUrl, serviceKey) : undefined;

  // Scanner mode: ISBN first, then title + author, then title only
  if (mode === 'scanner') {
    const cleanIsbn = body.isbn && isValidIsbn(body.isbn) ? normalizeIsbn(body.isbn) : undefined;
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, MAX_QUERY_LENGTH) : '';
    const author = typeof body.author === 'string' ? body.author.trim().slice(0, MAX_QUERY_LENGTH) : '';
    const textQuery = [title, author].filter(Boolean).join(' ').trim() || (typeof body.query === 'string' ? body.query.trim().slice(0, MAX_QUERY_LENGTH) : '');

    if (!cleanIsbn && !textQuery) {
      return Response.json({ results: [], page: 1, hasMore: false, locale });
    }

    const sourcesUsed: string[] = [];
    let merged: MergedBookResult[] = [];

    if (cleanIsbn) {
      const localIsbn = await querySupabaseCatalog(admin, cleanIsbn, locale, 1, 5);
      if (localIsbn.length) sourcesUsed.push('catalog');
      if (isHighQualityLocalSet(localIsbn, locale, 1, true)) {
        merged = rankMergedBooks(mergeBookCandidates(localIsbn, locale), cleanIsbn, locale);
      } else {
        const external = await runExternalSearch(cleanIsbn, locale, 1, 6, googleApiKey);
        sourcesUsed.push(...external.sourcesUsed);
        merged = rankMergedBooks(mergeBookCandidates([...localIsbn, ...external.candidates], locale), cleanIsbn, locale);
      }
    }

    if (!merged.length && textQuery) {
      const localText = await querySupabaseCatalog(admin, textQuery, locale, 1, 6);
      if (localText.length) sourcesUsed.push('catalog');
      const external = await runExternalSearch(textQuery, locale, 1, 8, googleApiKey);
      sourcesUsed.push(...external.sourcesUsed);
      merged = rankMergedBooks(mergeBookCandidates([...localText, ...external.candidates], locale), textQuery, locale);

      if (!merged.length && title && author) {
        const titleOnly = await runExternalSearch(title, locale, 1, 8, googleApiKey);
        sourcesUsed.push(...titleOnly.sourcesUsed);
        merged = rankMergedBooks(mergeBookCandidates(titleOnly.candidates, locale), title, locale);
      }
    }

    const sliced = merged.slice(0, Math.min(limit, 6));
    scheduleBackground(indexMergedBooks(admin, sliced));
    return Response.json({
      results: sliced.map(toClientResult),
      page: 1,
      hasMore: false,
      locale,
      sourcesUsed: [...new Set(sourcesUsed)],
    });
  }

  // Catalog mode
  const query = typeof body.query === 'string' ? body.query.trim().slice(0, MAX_QUERY_LENGTH) : '';
  const cleanIsbn = normalizeIsbn(query);
  const queryIsIsbn = isValidIsbn(cleanIsbn);

  // Empty query => Trending / Discover
  if (query.length < 2) {
    const localPopular = await querySupabaseCatalog(admin, '', locale, page, limit);
    if (localPopular.length >= limit) {
      const merged = mergeBookCandidates(localPopular, locale);
      return Response.json({
        results: merged.slice(0, limit).map(toClientResult),
        page,
        hasMore: true,
        locale,
        sourcesUsed: ['catalog'],
      });
    }

    try {
      const trending = await fetchOpenLibraryTrending(locale, page, limit, AbortSignal.timeout(EXTERNAL_TIMEOUT_MS));
      const merged = mergeBookCandidates([...localPopular, ...trending.candidates], locale);
      const sliced = merged.slice(0, limit);
      scheduleBackground(indexMergedBooks(admin, sliced));
      return Response.json({
        results: sliced.map(toClientResult),
        page,
        hasMore: trending.hasMore,
        locale,
        sourcesUsed: [...(localPopular.length ? ['catalog'] : []), 'open_library'],
      });
    } catch {
      if (localPopular.length) {
        return Response.json({
          results: mergeBookCandidates(localPopular, locale).slice(0, limit).map(toClientResult),
          page,
          hasMore: false,
          locale,
          sourcesUsed: ['catalog'],
        });
      }
      return Response.json({ error: 'Não foi possível carregar os livros populares agora.' }, { status: 502 });
    }
  }

  // Standard search (text, ISBN, or subject:<category>)
  const isSubjectQuery = /^subject:/i.test(query);
  const localCandidates = isSubjectQuery
    ? []
    : await querySupabaseCatalog(admin, query, locale, page, limit);

  if (!isSubjectQuery && isHighQualityLocalSet(localCandidates, locale, limit, queryIsIsbn)) {
    const merged = rankMergedBooks(mergeBookCandidates(localCandidates, locale), query, locale);
    return Response.json({
      results: merged.slice(0, limit).map(toClientResult),
      page,
      hasMore: !queryIsIsbn && localCandidates.length >= limit,
      locale,
      sourcesUsed: ['catalog'],
    });
  }

  const external = await runExternalSearch(query, locale, page, limit, googleApiKey);
  if (!external.externalSucceeded && !localCandidates.length) {
    return Response.json({ error: 'Não foi possível consultar os provedores de catálogo agora.' }, { status: 502 });
  }

  const merged = rankMergedBooks(
    mergeBookCandidates([...localCandidates, ...external.candidates], locale),
    query,
    locale,
  );
  const sliced = merged.slice(0, limit);
  scheduleBackground(indexMergedBooks(admin, sliced));

  return Response.json({
    results: sliced.map(toClientResult),
    page,
    hasMore: !queryIsIsbn && (external.hasMore || merged.length > limit),
    locale,
    sourcesUsed: [...new Set([...(localCandidates.length ? ['catalog'] : []), ...external.sourcesUsed])],
  });
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
  const response = await handleRequest(request);
  for (const [name, value] of Object.entries(cors)) response.headers.set(name, value);
  return response;
});
