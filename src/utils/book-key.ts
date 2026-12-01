import type { CatalogLocale } from '@/src/types/book';

const MAX_BOOK_KEY_LENGTH = 200;

export const SUPPORTED_CATALOG_LOCALES: readonly CatalogLocale[] = ['pt', 'en', 'es'];

export const getPreferredCatalogLocale = (): CatalogLocale => 'pt';

export const normalizeCatalogLocale = (value?: string | null): CatalogLocale => {
  if (!value) return 'pt';
  const lowered = value.trim().toLowerCase();
  if (lowered === 'pt' || lowered === 'por' || lowered.startsWith('pt-') || lowered.startsWith('pt_')) return 'pt';
  if (lowered === 'es' || lowered === 'spa' || lowered.startsWith('es-') || lowered.startsWith('es_')) return 'es';
  if (lowered === 'en' || lowered === 'eng' || lowered.startsWith('en-') || lowered.startsWith('en_')) return 'en';
  return 'pt';
};

export const isOpenLibraryWorkKey = (value?: string): boolean =>
  typeof value === 'string'
  && value.length <= MAX_BOOK_KEY_LENGTH
  && /^\/works\/[A-Za-z0-9_-]+$/.test(value);

export const isStrictOpenLibraryWorkKey = (value?: string): boolean =>
  typeof value === 'string' && /^\/works\/OL\d{1,16}W$/.test(value);

export const isGoogleBookKey = (value?: string): boolean =>
  typeof value === 'string' && /^gb:[A-Za-z0-9_-]{4,64}$/.test(value);

export const isIsbnBookKey = (value?: string): boolean =>
  typeof value === 'string' && /^isbn:([0-9]{13}|[0-9]{9}[0-9X])$/.test(value);

export const isCanonicalBookKey = (value?: string): boolean =>
  isOpenLibraryWorkKey(value) || isIsbnBookKey(value) || isGoogleBookKey(value);

export const extractGoogleVolumeId = (workKey?: string): string | undefined => {
  if (!workKey || !isGoogleBookKey(workKey)) return undefined;
  return workKey.slice(3);
};

export const extractIsbnFromBookKey = (workKey?: string): string | undefined => {
  if (!workKey || !isIsbnBookKey(workKey)) return undefined;
  return workKey.slice(5);
};

const normalizeRawIsbn = (value: string) => value.replace(/[\s-]/g, '').toUpperCase();

const isBasicValidIsbn = (value: string) => {
  const isbn = normalizeRawIsbn(value);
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

/**
 * Resolves the canonical key stored in `community_book_reviews.book_key`:
 * - `/works/OL<num>W` for Open Library works
 * - `isbn:<ISBN13_or_10>` when a valid ISBN is available
 * - `gb:<volumeId>` for Google Books entries without ISBN
 */
export const resolveCommunityReviewKey = ({
  workKey,
  isbn,
}: {
  workKey?: string;
  isbn?: string;
}): string | undefined => {
  if (workKey) {
    if (isStrictOpenLibraryWorkKey(workKey)) return workKey;
    const tail = workKey.split('/').filter(Boolean).at(-1);
    if (tail && /^OL\d{1,16}W$/.test(tail)) return `/works/${tail}`;
    if (isIsbnBookKey(workKey)) return workKey;
  }

  if (isbn && isBasicValidIsbn(isbn)) {
    return `isbn:${normalizeRawIsbn(isbn)}`;
  }

  if (isGoogleBookKey(workKey)) return workKey;

  return undefined;
};
