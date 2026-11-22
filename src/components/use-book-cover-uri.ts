import { useEffect, useState } from 'react';

import { resolveBookTexture } from '@/src/services/book-textures';
import { supabase } from '@/src/services/supabase';
import { useLibraryStore } from '@/src/store/library-store';
import type { BookFace } from '@/src/types/book-artwork';
import type { Book } from '@/src/types/book';

export function useBookCoverUri(book?: Pick<Book, 'coverUrl' | 'artwork'>, face: BookFace = 'cover') {
  const photo = book?.artwork?.faces[face];
  const scope = useLibraryStore.persist.getOptions().name?.split('user:')[1] ?? 'guest';
  const [resolved, setResolved] = useState<{ key: string; uri?: string }>();
  const key = photo ? `${scope}:${photo.version}` : undefined;
  useEffect(() => {
    if (!photo || !key) return;
    let live = true;
    void resolveBookTexture(supabase, scope, photo).then(uri => {
      if (live) setResolved({ key, uri });
    }).catch(() => undefined);
    return () => { live = false; };
  }, [key, photo, scope]);
  return (resolved?.key === key ? resolved?.uri : undefined) ?? photo?.localUri ?? (face === 'cover' ? book?.coverUrl : undefined);
}
