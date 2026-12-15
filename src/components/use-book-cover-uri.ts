import { resolveCatalogCover } from '@/src/services/cover-quality';
import { coverVariants, type CoverSize } from '@/src/utils/cover-quality';
import { useEffect, useState } from 'react';

import { resolveBookTexture } from '@/src/services/book-textures';
import { supabase } from '@/src/services/supabase';
import { useLibraryStore } from '@/src/store/library-store';
import type { BookFace } from '@/src/types/book-artwork';
import type { Book } from '@/src/types/book';

const resolvedUriCache = new Map<string, string>();

/**
 * Resolves the display URI for a book face.
 * Scanned artwork ALWAYS takes priority; `book.coverUrl` (Open Library / catalog)
 * is strictly used as a fallback when no scanned cover exists or when resolving
 * the scanned texture completes without a valid URI.
 */
export function useBookCoverUri(book?: Pick<Book, 'coverUrl' | 'artwork'>, face: BookFace = 'cover') {
  const photo = book?.artwork?.faces[face];
  const scope = useLibraryStore.persist.getOptions().name?.split('user:')[1] ?? 'guest';
  const key = photo ? `${scope}:${face}:${photo.version}` : undefined;
  const cached = key ? resolvedUriCache.get(key) : undefined;
  const [resolved, setResolved] = useState<{ key: string; uri?: string; settled: boolean }>(() =>
    key && cached ? { key, uri: cached, settled: true } : { key: '', settled: false },
  );

  useEffect(() => {
    if (!photo || !key) return;
    let live = true;
    void resolveBookTexture(supabase, scope, photo)
      .then((uri) => {
        if (uri) {
          resolvedUriCache.set(key, uri);
          if (resolvedUriCache.size > 256) {
            const oldest = resolvedUriCache.keys().next().value;
            if (oldest) resolvedUriCache.delete(oldest);
          }
        }
        if (live) setResolved({ key, uri, settled: true });
      })
      .catch(() => {
        if (live) setResolved({ key, uri: undefined, settled: true });
      });
    return () => { live = false; };
  }, [key, photo, scope]);

  const fallbackCover = face === 'cover' ? book?.coverUrl : undefined;
  if (!photo) return fallbackCover;

  const scannedUri = (resolved.key === key ? resolved.uri : undefined) ?? cached ?? photo.localUri;
  if (scannedUri) return scannedUri;

  // Visitors can read the catalog cover while the owner's scan downloads.
  if (photo.storagePath && !photo.storagePath.startsWith(scope + '/')) return fallbackCover;
  return resolved.key === key && resolved.settled ? fallbackCover : undefined;
}

// Keep a usable image visible while the native cache warms a larger variant.
export function useAdaptiveCover(uri: string | undefined, size: CoverSize | undefined) {
  const [ready, setReady] = useState<{ original: string; size: CoverSize; url: string }>();
  useEffect(() => {
    if (!uri || !size || size === 'thumbnail' || !uri.startsWith('https://')) return;
    let live = true;
    void resolveCatalogCover(uri, size, () => !live, 'background').then(url => {
      if (live && url && url !== uri) setReady({ original: uri, size, url });
    });
    return () => { live = false; };
  }, [uri, size]);
  if (uri && size === 'thumbnail') return coverVariants(uri, size)[0] ?? uri;
  return ready && ready.original === uri && ready.size === size ? ready.url : uri;
}
