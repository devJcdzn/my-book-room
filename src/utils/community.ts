import type { ProfileTheme } from '@/src/profile-theme';
import { bookFaces, normalizeBookArtwork, type BookFace } from '@/src/types/book-artwork';
import type { ProfileAvatar } from '@/src/types/profile-avatar';
import type { Book } from '@/src/types/book';
import { resolveCommunityReviewKey } from './book-key';

// The community RPC preserves the same JSON field on publish, edit and withdrawal.
export type SessionProgress = number | `${number}%`;

export function sessionProgress(pages: number, endingPercent?: number): SessionProgress {
  return endingPercent === undefined ? pages : `${endingPercent}%`;
}

export type SessionTone = ProfileTheme | 'paper' | 'dark' | 'cover';
export type CardStyle = { sessionTone?: SessionTone; sessionColor?: string; sessionAccent?: string };

export function cardStyle(value?: CardStyle): CardStyle | undefined {
  if (!value) return;
  const hex = (color?: string) => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color);
  if (hex(value.sessionColor)) return {
    sessionColor: value.sessionColor,
    ...(hex(value.sessionAccent) && { sessionAccent: value.sessionAccent }),
  };
  if (value.sessionTone && ['paper', 'dark', 'bound', 'night', 'notebook', 'gold', 'goldDark', 'default'].includes(value.sessionTone))
    return { sessionTone: value.sessionTone };
}

export type SessionSharing = { period?: string; publish?: boolean; name?: boolean; tone?: SessionTone; color?: string; accent?: string };

export function sharedSessionFields(
  session: { name: string; description?: string }, choice?: SessionSharing, period?: string,
) {
  if (!period || !choice?.publish || choice.period !== period) return undefined;
  const name = session.name.trim().slice(0, 80);
  const themed = choice.tone === 'cover' && choice.color && /^#[0-9a-f]{6}$/i.test(choice.color);
  const note = session.description?.trim().slice(0, 500);
  return {
    ...(choice.name && name ? { sessionName: name } : {}),
    ...(note ? { sessionNote: note } : {}),
    ...(choice.tone && choice.tone !== 'default' && choice.tone !== 'cover' ? { sessionTone: choice.tone } : {}),
    ...(themed ? { sessionColor: choice.color } : {}),
    ...(themed && choice.accent && /^#[0-9a-f]{6}$/i.test(choice.accent) ? { sessionAccent: choice.accent } : {}),
  };
}

export type PublicBook = Pick<
  Book,
  'id' | 'author' | 'title' | 'totalPages' | 'coverColor' | 'coverUrl' | 'isbn' | 'openLibraryWorkKey'
> &
  Partial<Pick<Book, 'status' | 'currentPage' | 'artwork'>> & {
    scan?: SharedScan;
    reading?: Pick<Book, 'currentPage' | 'status'>;
  };

export type SharedScan = Partial<Record<BookFace, string>> & { aspect?: number; thickness?: number; shelfFace?: Book['shelfFace'] };

export function publishedVersion(owner: string, photo?: ProfileAvatar) {
  return photo?.source === 'custom' && !photo.pending && photo.storagePath === `${owner}/${photo.version}.jpg`
    ? photo.version
    : undefined;
}

// Never accept local file paths or a different owner's storage key from another reader.
export function visitorPhoto(owner: string, version?: string): ProfileAvatar | undefined {
  if (!/^[a-f0-9-]{36}$/.test(owner) || typeof version !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(version))
    return;
  return { source: 'custom', version: `${owner}-${version}`, storagePath: `${owner}/${version}.jpg` };
}

export function visitorArtwork(owner: string, scan?: SharedScan) {
  if (!scan) return;
  return normalizeBookArtwork({
    aspect: scan.aspect,
    thickness: scan.thickness,
    faces: Object.fromEntries(bookFaces.map((face) => [face, visitorPhoto(owner, scan[face])])),
  });
}

type Work = Pick<PublicBook, 'title' | 'author' | 'isbn' | 'openLibraryWorkKey'> & { catalogIsbn?: string };

export const normalizeText = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

export function workKeys(book: Work) {
  const isbn = book.catalogIsbn || book.isbn;
  const key = resolveCommunityReviewKey({ workKey: book.openLibraryWorkKey, isbn });
  const title = normalizeText(book.title),
    author = normalizeText(book.author);
  return [
    key,
    resolveCommunityReviewKey({ isbn }),
    title && author && author !== 'autor desconhecido' ? title + '|' + author : undefined,
  ].filter((v): v is string => !!v);
}

const indexes = new WeakMap<Work[], Set<string>>();
function libraryKeys(local: Work[]) {
  let keys = indexes.get(local);
  if (!keys) {
    keys = new Set(local.flatMap(workKeys));
    indexes.set(local, keys);
  }
  return keys;
}

export function hasCommonBook(local: Work[], book: PublicBook) {
  const mine = libraryKeys(local);
  return workKeys(book).some((key) => mine.has(key));
}

export function commonBooks(local: Work[], remote: PublicBook[]) {
  const mine = libraryKeys(local),
    seen = new Set<string>();
  return remote.filter((book) => {
    const keys = workKeys(book);
    if (!keys.some((k) => mine.has(k)) || keys.some((k) => seen.has(k))) return false;
    keys.forEach((k) => seen.add(k));
    return true;
  });
}

// Keep the reader's position and local reactions until they request the new page.
export function reconcileFeed<T extends { id: string }>(posts: T[], latest: string | null, hidden: string[]) {
  const removed = new Set(hidden);
  return {
    posts: removed.size ? posts.filter(post => !removed.has(post.id)) : posts,
    news: !!latest && !posts.some(post => post.id === latest),
  };
}

export function feedTimestamp(created: string, now = new Date()) {
  const date = new Date(created);
  if (Number.isNaN(date.getTime())) return undefined;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', hour12: false });
  if (date.toDateString() === now.toDateString()) return `Hoje às ${time}`;
  if (date.toDateString() === yesterday.toDateString()) return `Ontem às ${time}`;
  const day = date.toLocaleDateString('pt-BR', {
    day: '2-digit', month: '2-digit', year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
  return `${day} às ${time}`;
}

export function visibilityRequest(account: string | undefined, profile: { id: string; period: string } | undefined, enabled: boolean) {
  if (!account || profile?.id !== account || !profile.period) throw Error('account');
  return { account, expected_period: profile.period, enabled };
}
