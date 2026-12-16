import { type ProfileTheme } from '@/src/profile-theme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { isLibraryStorageScope, useLibraryStore } from '@/src/store/library-store';
import type { Book, ReadingSession } from '@/src/types/book';
import { bookFaces } from '@/src/types/book-artwork';
import { publishedVersion, sharedSessionFields, type SessionSharing, type PublicBook } from '@/src/utils/community';
import { resolveCommunityReviewKey } from '@/src/utils/book-key';
import {
  buildPublicSharedRoomPayload,
  communityLibrarySource,
  type CommunityLibrary,
  prioritizePublicBooks,
  MAX_PUBLIC_PIECES,
  catalogCover,
} from './shared-room-hub';
import { supabase } from './supabase';

type Profile = {
  id: string;
  period: string;
  visible: boolean;
  chosen: boolean;
  progress: boolean;
  library_visible: boolean;
  library_selection: CommunityLibrary;
};
export type Person = {
  isPlus?: boolean;
  id: string;
  name: string;
  handle?: string;
  avatar?: string;
  bio?: string;
  visible: boolean;
};
export type Post = {
  id: string;
  person: Person;
  created: string;
  kind: 'session' | 'completion' | 'start' | 'room' | 'welcome';
  profileTheme?: ProfileTheme;
  coverVersion?: string;
  body: { legacy?: boolean; book?: PublicBook; pages?: number; seconds?: number; sessionName?: string; sessionNote?: string; sessionColor?: string; sessionAccent?: string; favorite?: boolean; rating?: number; review?: string };
  likes: number;
  liked: boolean;
};
type Args = Record<string, unknown>;
export const useCommunity = create<{
  account?: string;
  profile?: Profile;
  failed: boolean;
  pending: boolean;
  ready: boolean;
}>(() => ({ failed: false, pending: false, ready: false }));

export async function social<T = unknown>(
  action: string,
  args: Args = {},
  account = useCommunity.getState().account,
): Promise<T> {
  if (!supabase || !account) throw Error('offline');
  const rpc = action === 'feed_check' ? 'community_feed_check'
    : ['profile', 'search'].includes(action) ? 'community_directory'
    : ['sync', 'settings', 'room'].includes(action) ? 'community_profile' : 'community';
  const { data, error } = await supabase.rpc(rpc, { action, args: { ...args, account } });
  if (error) throw Error(error.message);
  if (useCommunity.getState().account !== account) throw Error('account');
  return data as T;
}

export function sharedBook(b: Book, progress = false): PublicBook {
  return {
    id: b.id,
    title: b.title,
    author: b.author,
    coverColor: b.coverColor,
    totalPages: b.totalPages,
    openLibraryWorkKey: b.openLibraryWorkKey,
    isbn: b.catalogIsbn || b.isbn,
    coverUrl: catalogCover(b),
    ...(progress ? { status: b.status, currentPage: b.currentPage } : {}),
  };
}
const cacheKey = (id: string) => 'community.profile.' + id;
async function remember(p: Profile) {
  if (useCommunity.getState().account !== p.id) return;
  useCommunity.setState({ profile: p, failed: false });
  await AsyncStorage.setItem(cacheKey(p.id), JSON.stringify(p));
}
export async function connectCommunity(account: string) {
  try {
    const saved = await AsyncStorage.getItem(cacheKey(account));
    if (useCommunity.getState().account !== account) return;
    if (saved && !useCommunity.getState().profile) useCommunity.setState({ profile: JSON.parse(saved) });
    const profile = await social<Profile>(
      'init',
      { name: useLibraryStore.getState().profile.name.slice(0, 50) },
      account,
    );
    const retrySync = useCommunity.getState().failed && useCommunity.getState().ready;
    await remember(profile);
    if (retrySync) await syncCommunity();
    await flush(account);
  } catch {
    if (useCommunity.getState().account === account) useCommunity.setState({ failed: true });
  }
}
export async function syncCommunity(settings?: Partial<Pick<Profile, 'visible' | 'library_visible' | 'library_selection'>>, profileTheme?: ProfileTheme) {
  const { profile, account, ready } = useCommunity.getState();
  if (!profile || !account || !ready || !isLibraryStorageScope(`user:${account}`)) throw Error('unavailable');
  const { visible, progress, library_visible: libraryVisible = true } = { ...profile, ...settings };
  const state = useLibraryStore.getState();
  const { name, bio, avatar } = state.profile;
  const identity = {
    period: profile.period,
    name: name.trim().slice(0, 50) || 'Leitor(a)',
    bio: bio.slice(0, 280),
    avatar: avatar?.providerUrl || avatar?.storagePath || null,
  };
  if (!profile.chosen && !settings) {
    const result = await social<Profile>('sync', identity, account);
    await remember(result);
    return result;
  }
  const selection = settings?.library_selection ?? profile.library_selection ?? 'main';
  const library = communityLibrarySource(state, selection, visible && libraryVisible);
  const roomIds = new Map(
    visible && libraryVisible
      ? prioritizePublicBooks(library).map((book, index) => [book.id, `book-${index + 1}`] as const)
      : [],
  );
  const frames = Object.fromEntries(
    state.roomLayout.pieces.slice(0, MAX_PUBLIC_PIECES).flatMap((piece, index) => {
      if (piece.bookId || !['frame', 'poster'].includes(piece.category)) return [];
      const version = publishedVersion(account, piece.photo);
      return visible && version ? [[`piece-${index + 1}`, version]] : [];
    }),
  );
  const result = await social<Profile>(
    settings ? 'settings' : 'sync',
    {
      ...identity,
      enabled: visible,
      listed: visible,
      frames,
      libraryVisible: settings?.library_visible,
      librarySelection: settings?.library_selection,
      publishedLibrary: selection,
      pagesRead: state.books.reduce((sum, book) => sum + book.currentPage, 0),
      progress,
      profileTheme: profileTheme ?? state.profile.profileTheme ?? 'default',
      banner: state.profile.banner?.storagePath,
      attribution: state.profile.bioAttribution,
      featured: library.favoriteBookIds?.slice(0, 3) ?? [],
      ...(visible
        ? {
            room: buildPublicSharedRoomPayload(
              library,
              { isListed: visible, includeProgress: progress },
            ),
            books: libraryVisible
              ? library.books.map((b) => {
                  const book = {
                    ...sharedBook(b, progress),
                    reading: { status: b.status, currentPage: b.currentPage },
                  };
                  if (!b.artwork) return book;
                  const faces = bookFaces.flatMap((face) => {
                    const version = publishedVersion(account, b.artwork?.faces[face]);
                    return version ? [[face, version]] : [];
                  });
                  if (!faces.length) return book;
                  return {
                    ...book,
                    roomId: roomIds.get(b.id),
                    scan: {
                      ...Object.fromEntries(faces),
                      shelfFace: b.shelfFace,
                      aspect: b.artwork.aspect,
                      thickness: b.artwork.thickness,
                    },
                  };
                })
              : [],
          }
        : {}),
    },
    account,
  );
  await remember(result);
  return result;
}

// Each pending write belongs to one account and one public period.
const prefix = (account: string) => 'community.queue.' + account + '.';
const running = new Map<string, Promise<void>>();
export async function flush(account: string) {
  if (running.has(account)) return running.get(account);
  const run = async () => {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefix(account))).sort();
    for (const key of keys) {
      if (useCommunity.getState().account !== account) return;
      const raw = await AsyncStorage.getItem(key);
      if (!raw) continue;
      const { action, args } = JSON.parse(raw);
      try {
        await social(action, args, account);
      } catch (e) {
        if (!(e instanceof Error) || e.message !== 'stale_period') throw e;
      }
      await AsyncStorage.removeItem(key);
    }
  };
  const work = run()
    .then(() => {
      if (useCommunity.getState().account === account) useCommunity.setState({ pending: false });
    })
    .catch(() => {
      if (useCommunity.getState().account === account) useCommunity.setState({ pending: true });
    })
    .finally(() => running.delete(account));
  running.set(account, work);
  return work;
}
let sequence = 0;
async function enqueue(action: string, args: Args) {
  const { account, profile } = useCommunity.getState();
  if (
    !account ||
    !profile ||
    !isLibraryStorageScope(`user:${account}`) ||
    (!profile.visible && action === 'publish')
  )
    return;
  const key = prefix(account) + Date.now() + '-' + String(sequence++).padStart(8, '0');
  try {
    await AsyncStorage.setItem(key, JSON.stringify({ action, args: { ...args, period: profile.period } }));
    await running.get(account);
    await flush(account);
  } catch {
    useCommunity.setState({ pending: true });
  }
}
export function postSession(session: ReadingSession, choice?: SessionSharing) {
  const profile = useCommunity.getState().profile;
  const fields = sharedSessionFields(session, choice, profile?.period);
  if (!profile?.visible || !profile.chosen || !fields) return;
  const book = useLibraryStore.getState().books.find((b) => b.id === session.bookId);
  if (book)
    void enqueue('publish', {
      source: 'session:' + session.id,
      kind: 'session',
      body: {
        sessionId: session.id,
        ...fields,
        book: sharedBook(book),
        pages: session.pagesRead,
        seconds: session.durationSeconds,
      },
    });
}
export const editSharedSession = (session: ReadingSession) =>
  enqueue('edit_session', { sessionId: session.id, pages: session.pagesRead, seconds: session.durationSeconds });
export const withdrawSession = (sessionId: string) => enqueue('withdraw_session', { sessionId });
export function postCompletion(book: Book, rating: number, notes: string | undefined, sourceId?: string) {
  const state = useLibraryStore.getState();
  const last = state.readingSessions.find((s) => s.bookId === book.id);
  const completion = book.completions?.at(-1);
  const sessionId =
    last && last.endingPage === book.totalPages && last.readingDate === completion?.date ? last.id : undefined;
  return enqueue('publish', {
    source: 'completion:' + (sourceId || completion?.id || book.id),
    kind: 'completion',
    sessionId,
    reviewKey: resolveCommunityReviewKey({
      workKey: book.openLibraryWorkKey,
      isbn: book.catalogIsbn || book.isbn,
    }),
    body: { book: sharedBook(book), favorite: !!book.isFavorite, rating, review: notes?.trim().slice(0, 2000) || null },
  });
}
export function postStart(book: Book) {
  return enqueue('publish', {
    kind: 'start',
    source: 'start:' + book.id + ':' + (book.completions?.length ?? 0),
    body: { book: sharedBook(book) },
  });
}
export function postRoom() {
  return enqueue('publish', { kind: 'room', source: 'room:' + Date.now(), body: {} });
}
