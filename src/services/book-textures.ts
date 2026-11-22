import type { SupabaseClient } from '@supabase/supabase-js';

import type { Book } from '@/src/types/book';
import { bookFaces, type BookArtwork } from '@/src/types/book-artwork';
import { type ProfileAvatar } from '@/src/types/profile-avatar';
import { hasPendingBookTextures } from '@/src/utils/book-texture-state';
import { adoptAvatar, cacheAvatar, guestAvatar, uploadAvatar } from '@/src/services/profile-avatar';

export const BOOK_TEXTURES_BUCKET = 'book-textures';

export async function uploadBookTextures(client: SupabaseClient, userId: string, books: Book[]) {
  if (!hasPendingBookTextures(books)) return books;
  const uploaded: Book[] = [];
  for (const book of books) {
    if (!book.artwork) { uploaded.push(book); continue; }
    const faces = { ...book.artwork.faces };
    for (const key of bookFaces) {
      const photo = faces[key];
      if (!photo || (!photo.pending && photo.storagePath?.startsWith(`${userId}/`))) continue;
      faces[key] = await uploadAvatar(client, userId, adoptAvatar(photo, userId, BOOK_TEXTURES_BUCKET), BOOK_TEXTURES_BUCKET);
    }
    uploaded.push({ ...book, artwork: { ...book.artwork, faces } });
  }
  return uploaded;
}

const textureDownloads = new Map<string, Promise<string | undefined>>();

export function resolveBookTexture(client: SupabaseClient | undefined, scope: string, photo: ProfileAvatar) {
  const key = `${scope}:${photo.version}`;
  const current = textureDownloads.get(key);
  if (current) return current;
  const pending = cacheAvatar(client, scope, photo, BOOK_TEXTURES_BUCKET)
    .finally(() => { textureDownloads.delete(key); });
  textureDownloads.set(key, pending);
  return pending;
}

export async function preserveGuestBookTextures(client: SupabaseClient, userId: string, books: Book[]) {
  const restored: Book[] = [];
  for (const book of books) {
    if (!book.artwork) { restored.push(book); continue; }
    const faces: BookArtwork['faces'] = {};
    for (const key of bookFaces) {
      const photo = book.artwork.faces[key];
      if (photo) faces[key] = await guestAvatar(client, userId, photo, BOOK_TEXTURES_BUCKET);
    }
    restored.push({ ...book, artwork: { ...book.artwork, faces } });
  }
  return restored;
}
