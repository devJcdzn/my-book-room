export type CoverSize = 'thumbnail' | 'shelf' | 'detail';

export function coverSize(pixels: number): CoverSize {
  return pixels <= 170 ? 'thumbnail' : pixels <= 360 ? 'shelf' : 'detail';
}

// Only resize catalog images. Scans, signed storage URLs and other providers stay intact.
export function coverVariants(uri: string, size: CoverSize): string[] {
  if (/^https:\/\/books\.(google|googleusercontent)\.com\/books\/content\?/.test(uri)) {
    const url = new URL(uri);
    if (!url.searchParams.has('id')) return [];
    const zooms = size === 'detail' ? [3, 2] : size === 'shelf' ? [2] : [];
    const current = Number(url.searchParams.get('zoom') ?? 1);
    return zooms.filter(zoom => current === 5 || zoom > current).map(zoom => {
      url.searchParams.set('zoom', String(zoom));
      return url.href;
    });
  }
  if (/^https:\/\/covers\.openlibrary\.org\/b\/(id|isbn|olid)\/[\w-]+-[SML]\.jpg(\?default=false)?$/.test(uri)) {
    const target = size === 'thumbnail' ? 'M' : 'L';
    const variant = uri.replace(/-[SML]\.jpg/, '-' + target + '.jpg');
    if (variant !== uri) return [variant];
  }
  return [];
}

// Only look up the same edition when a catalog thumbnail is visibly undersized.
export function editionUpgrade(uri: string, width: number, isbnUri?: string) {
  if (!isbnUri || width <= 0 || width >= 300) return;
  if (!/^https:\/\/(books\.(google|googleusercontent)\.com\/books\/content\?|covers\.openlibrary\.org\/b\/)/.test(uri)) return;
  const large = coverVariants(isbnUri, 'detail')[0];
  if (large && uri !== large && uri !== isbnUri) return large;
}

// Google Books can return its generic PNG with HTTP 200 for unavailable zoom levels.
export function isGenericCover(header: Uint8Array) {
  if (header.length < 24) return true;
  if (header[0] !== 137 || header[1] !== 80 || header[2] !== 78 || header[3] !== 71) return false;
  const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  return (width === 300 && height === 391) || (width === 575 && height === 750);
}
