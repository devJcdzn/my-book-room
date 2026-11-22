import type { Book } from '@/src/types/book';
import { bookFaces, type BookArtwork } from '@/src/types/book-artwork';
import { cloudAvatar, type ProfileAvatar } from '@/src/types/profile-avatar';

export function mapBookFaces(artwork: BookArtwork | undefined, map: (face: ProfileAvatar) => ProfileAvatar | undefined) {
  if (!artwork) return undefined;
  const faces: BookArtwork['faces'] = {};
  for (const key of bookFaces) {
    const face = artwork.faces[key];
    if (face) faces[key] = map(face);
  }
  return { ...artwork, faces };
}

export function cloudBookTextures(book: Book): Book {
  return { ...book, artwork: mapBookFaces(book.artwork, cloudAvatar) };
}

export function hasPendingBookTextures(books: readonly Book[]) {
  return books.some(book => bookFaces.some(key => {
    const photo = book.artwork?.faces[key];
    return photo && (photo.pending || !photo.storagePath);
  }));
}

export function commitBookTextures(books: Book[], uploaded: Book[]) {
  const byId = new Map(uploaded.map(book => [book.id, book.artwork]));
  return books.map(book => {
    const artwork = byId.get(book.id);
    if (!book.artwork || !artwork) return book;
    const faces = { ...book.artwork.faces };
    let changed = false;
    for (const key of bookFaces) {
      const local = faces[key];
      const confirmed = artwork.faces[key];
      if (!local || !confirmed?.storagePath || local.version !== confirmed.version || local.storagePath === confirmed.storagePath && !local.pending) continue;
      faces[key] = { ...confirmed, previousPath: undefined, pending: false };
      changed = true;
    }
    return changed ? { ...book, artwork: { ...book.artwork, faces } } : book;
  });
}
