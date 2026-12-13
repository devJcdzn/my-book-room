/** Only canonical Open Library cover resources; never a general URL proxy. */
export function validateOpenLibraryCoverUrl(value: string): string | undefined {
  if (
    value.length > 2048 ||
    value.includes("/../") ||
    value.includes("/./") ||
    /[%\\]/.test(value)
  )
    return undefined;
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.hostname !== "covers.openlibrary.org" ||
      url.port ||
      url.username ||
      url.password ||
      url.hash
    )
      return undefined;
    if (
      !/^\/b\/(id\/\d{1,12}|isbn\/[\dXx]{10,13}|olid\/OL\d+M)-[SML]\.jpg$/.test(
        url.pathname,
      )
    )
      return undefined;
    if (
      [...url.searchParams].some(
        ([key, val]) => key !== "default" || val !== "false",
      ) ||
      url.searchParams.getAll("default").length > 1
    )
      return undefined;
    url.searchParams.set("default", "false");
    return url.href;
  } catch {
    return undefined;
  }
}
export function getProxiedBookCoverUrl(coverUrl?: string): string | undefined {
  if (!coverUrl) return undefined;
  const url = validateOpenLibraryCoverUrl(coverUrl);
  return url ? `/api/book-cover?url=${encodeURIComponent(url)}` : undefined;
}
export const coverUrlForId = (id?: number) =>
  Number.isSafeInteger(id) && id! > 0
    ? `https://covers.openlibrary.org/b/id/${id}-L.jpg?default=false`
    : undefined;
export const normalizeIsbn = (value: string) =>
  value.replace(/[\s-]/g, "").toUpperCase();
export function isValidIsbn(value: string) {
  const isbn = normalizeIsbn(value);
  if (/^\d{13}$/.test(isbn))
    return (
      [...isbn].reduce((sum, n, i) => sum + Number(n) * (i % 2 ? 3 : 1), 0) %
        10 ===
      0
    );
  if (/^\d{9}[\dX]$/.test(isbn))
    return (
      [...isbn].reduce(
        (sum, n, i) => sum + (n === "X" ? 10 : Number(n)) * (10 - i),
        0,
      ) %
        11 ===
      0
    );
  return false;
}
