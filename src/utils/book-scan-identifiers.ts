import { isValidIsbn, normalizeIsbn } from '@/src/services/open-library';

export function scanIdentifiers(lines: readonly string[]) {
  const text = lines.join('\n').toUpperCase();
  const asin = text.match(/\bASIN[\s:#-]*([A-Z0-9]{10})\b/)?.[1]
    ?? text.match(/\/(?:DP|GP\/PRODUCT)\/([A-Z0-9]{10})\b/)?.[1]
    ?? text.trim().match(/^B0[A-Z0-9]{8}$/)?.[0];
  const candidates = lines.flatMap(line => line.match(/(?:97[89][\s-]*)?[0-9][0-9\s-]{7,24}[0-9X]/gi) ?? []);
  const isbn = candidates.map(normalizeIsbn).find(isValidIsbn) ?? (asin && isValidIsbn(asin) ? normalizeIsbn(asin) : undefined);
  return { isbn, asin };
}
