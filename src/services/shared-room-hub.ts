import type { SupabaseClient } from '@supabase/supabase-js';

import {
  DEFAULT_LIBRARY_PALETTE_ID,
  DEFAULT_SHELF_STYLE_ID,
  DEFAULT_WALLPAPER_EFFECT_ID,
  LIBRARY_PALETTES,
  LIBRARY_WALLPAPER_EFFECTS,
  MAX_SHELF_PROPS,
  SHELF_PROPS,
  SHELF_STYLES,
  type ShelfPropId, type LibraryLightingMode, type LibraryPaletteAdaptMode,
} from '@/src/library-palette';
import type { AmbienceMode } from '@/src/types/ambience';
import { mainLibraryBooks, type PersistedLibraryState } from '@/src/store/library-store';
import type { Book } from '@/src/types/book';
import {
  BOOKCASE_PALETTES,
  CAT_OPTIONS, petSettings, type PetSettings,
  DEFAULT_BOOKCASE_PALETTE_ID,
  DEFAULT_CAT_ID,
  DEFAULT_FLOOR_PALETTE_ID,
  DEFAULT_PICTURE_FRAME_STYLE_ID,
  DEFAULT_POSTER_FRAME_ID,
  DEFAULT_RUG_PALETTE_ID,
  DEFAULT_WALL_PALETTE_ID,
  DEFAULT_WINDOW_STYLE_ID,
  FLOOR_PALETTES,
  PICTURE_FRAME_STYLES,
  POSTER_FRAME_OPTIONS,
  RUG_PALETTES,
  WALL_PALETTES,
  WINDOW_STYLES,
} from '@/src/types/room-customization';
import {
  WALL_FINISHES,
  createDefaultRoomLayout,
  type RoomLayout,
  type RoomPiece,
  type WallFinish,
} from '@/src/types/room-layout';

export const DEFAULT_WEB_HUB_URL = 'https://hub.nooklyapp.site';
export const MAX_PUBLIC_BOOKS = 100;
export const MAX_PUBLIC_PIECES = 100;
export const MAX_FEATURED_COVERS = 4;

export type PublicBookStatus = 'reading' | 'finished' | 'want_to_read';

export type PublicSharedBook = {
  id: string;
  title: string;
  author: string;
  coverColor: string;
  coverUrl?: string;
  totalPages: number;
  status?: PublicBookStatus;
  currentPage?: number;
};

export type PublicFeaturedCover = {
  title: string;
  author: string;
  coverColor: string;
  coverUrl?: string;
};

export type PublicSharedLibraryAppearance = {
  libraryName: string;
  backgroundId: string;
  lightingMode?: LibraryLightingMode;
  adaptMode?: LibraryPaletteAdaptMode;
  shelfStyleId: string;
  wallpaperId: (typeof LIBRARY_WALLPAPER_EFFECTS)[number]['id'];
  fairyLights: boolean;
  lightsOn: boolean;
  shelfProps: ShelfPropId[];
  placements?: Record<string, {shelfIndex:number;position:number}>;
};

export type PublicSharedRoomSnapshot = {
  schemaVersion: 1;
  libraryVisible?: boolean;
  code: string;
  publishedAt: string;
  publicProfile: {
    displayName: string;
    handle: string;
  };
  layout: RoomLayout;
  roomAppearance: {
    wallPaletteId: string;
    floorPaletteId: string;
    rugPaletteId: string;
    bookcasePaletteId: string;
    windowStyleId: string;
    posterFrameId: string;
    pictureFrameStyleId: string;
    petPresence?: PetSettings["presence"];
    catId: string;
    wallFinish: WallFinish;
    ambienceMode: AmbienceMode;
    isLampOn: boolean;
    themeId: WallFinish;
  };
  libraryAppearance: PublicSharedLibraryAppearance;
  displayedBooks: PublicSharedBook[];
  deskBookIds: string[];
};

export type SharedRoomSourceState = {
  profile: { name: string };
  books: Book[];
  deskBookIds: string[];
  favoriteBookIds?: string[];
  activeBookId?: string;
  roomLayout?: RoomLayout;
  wallPaletteId: string;
  floorPaletteId: string;
  rugPaletteId: string;
  bookcasePaletteId: string;
  leftWallWindowStyle: string;
  leftWallFrameColor: string;
  pictureFrameStyleId: string;
  pet?: PetSettings;
  catId: string;
  ambienceMode: AmbienceMode;
  isLampOn: boolean;
  libraryName: string;
  libraryBackgroundId: string;
  libraryLightingMode?: LibraryLightingMode;
  libraryPaletteAdaptMode?: LibraryPaletteAdaptMode;
  libraryShelfStyleId: string;
  libraryWallpaperId: string;
  libraryFairyLights: boolean;
  libraryLightsOn: boolean;
  libraryShelfProps: ShelfPropId[];
  libraryPropPlacements?: PublicSharedLibraryAppearance["placements"];
};

export type CommunityLibrary = 'main' | 'favorites';

export function communityLibrarySource(
  state: SharedRoomSourceState & Pick<PersistedLibraryState, 'collections'>,
  selection: CommunityLibrary,
  visible: boolean,
): SharedRoomSourceState {
  if (!visible) return { ...state, books: [], deskBookIds: [], favoriteBookIds: [] };
  if (selection === 'main') {
    const books = mainLibraryBooks(state.books);
    const ids = new Set(books.map(book => book.id));
    return {
      ...state,
      books,
      deskBookIds: state.deskBookIds.filter(id => ids.has(id)),
      favoriteBookIds: state.favoriteBookIds?.filter(id => ids.has(id)),
    };
  }

  const saved = state.collections?.favorites;
  const theme = saved?.appearance;
  const books = state.books.filter(book => book.isFavorite && book.status !== 'want-to-read');
  const ids = new Set(books.map(book => book.id));
  return {
    ...state,
    books,
    deskBookIds: state.deskBookIds.filter(id => ids.has(id)),
    favoriteBookIds: state.favoriteBookIds?.filter(id => ids.has(id)),
    libraryName: 'Favoritos',
    libraryBackgroundId: theme?.backgroundId ?? state.libraryBackgroundId,
    libraryShelfStyleId: theme?.shelfStyleId ?? state.libraryShelfStyleId,
    libraryWallpaperId: theme?.wallpaperId ?? state.libraryWallpaperId,
    libraryLightingMode: theme?.lightingMode ?? state.libraryLightingMode,
    libraryPaletteAdaptMode: theme?.adaptMode ?? state.libraryPaletteAdaptMode,
    libraryFairyLights: theme?.fairyLights ?? state.libraryFairyLights,
    libraryLightsOn: theme?.lightsOn ?? state.libraryLightsOn,
    libraryShelfProps: theme?.shelfProps ?? state.libraryShelfProps,
    libraryPropPlacements: saved?.placements ?? state.libraryPropPlacements,
  };
}

export type PublishSharedRoomOptions = {
  handle?: string;
  isListed: boolean;
  includeProgress: boolean;
};

export type PublishedSharedRoomMeta = {
  handle: string;
  isListed: boolean;
  includeProgress: boolean;
  publishedAt: string;
  updatedAt: string;
};

const VALID_THEMES = WALL_FINISHES.map((finish) => finish.id);
const VALID_HEX_COLOR = /^#[a-f\d]{6}$/i;
const DEFAULT_BOOK_COLOR = '#657457';

export function getWebHubBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_WEB_HUB_URL?.trim();
  if (!configured) return DEFAULT_WEB_HUB_URL;
  return configured.replace(/\/+$/, '');
}

export function normalizeSharedHandle(value?: string | null): string {
  if (!value) return '';
  return value.trim().replace(/^@+/, '').toLowerCase();
}

export function getSharedRoomUrl(handle: string): string {
  const normalized = normalizeSharedHandle(handle);
  return `${getWebHubBaseUrl()}/@${normalized}`;
}

// Rebuild catalog URLs rather than forwarding private paths or untrusted query parameters.
export function catalogCover(book: Pick<Book, 'coverUrl' | 'coverId' | 'isbn' | 'catalogIsbn' | 'openLibraryEditionKey'>) {
  const url = sanitizePublicCoverUrl(book.coverUrl) ?? sanitizePublicCoverUrl(undefined, book.coverId);
  if (url) return url;
  const edition = /^(?:\/books\/)?(OL\d+M)$/.exec(book.openLibraryEditionKey ?? '');
  if (edition) return `https://covers.openlibrary.org/b/olid/${edition[1]}-M.jpg?default=false`;
  return isbnCover(book.catalogIsbn || book.isbn);
}

export function isbnCover(value?: string) {
  const isbn = String(value || '').replace(/[-\s]/g, '').toUpperCase();
  if (/^(?:\d{9}[\dX]|\d{13})$/.test(isbn))
    return `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false`;
}

const googleCover = (id: string) =>
  `https://books.google.com/books/content?id=${id}&printsec=frontcover&img=1&zoom=1`;


export function sanitizePublicCoverUrl(coverUrl?: string | null, coverId?: number): string | undefined {
  const candidate =
    typeof coverUrl === 'string' && coverUrl.trim()
      ? coverUrl.trim()
      : Number.isSafeInteger(coverId) && (coverId ?? 0) > 0
        ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg?default=false`
        : undefined;

  if (!candidate || candidate.length > 2048 || candidate.includes('/../') || candidate.includes('/./') || /[%\\]/.test(candidate)) {
    return undefined;
  }

  try {
    const url = new URL(candidate);
    const id = url.searchParams.get('id');
    if (url.protocol === 'https:' && !url.port && !url.username && !url.password && !url.hash &&
        ['books.google.com', 'books.googleusercontent.com'].includes(url.hostname) &&
        url.pathname === '/books/content' && id && /^[a-zA-Z0-9_-]{1,64}$/.test(id))
      return googleCover(id);
    if (
      url.protocol !== 'https:' ||
      url.hostname !== 'covers.openlibrary.org' ||
      url.port ||
      url.username ||
      url.password ||
      url.hash
    ) {
      return undefined;
    }
    if (!/^\/b\/(id\/\d{1,12}|isbn\/[\dXx]{10,13}|olid\/OL\d+M)-[SML]\.jpg$/.test(url.pathname)) {
      return undefined;
    }
    const entries = [...url.searchParams.entries()];
    if (entries.some(([key, val]) => key !== 'default' || val !== 'false') || url.searchParams.getAll('default').length > 1) {
      return undefined;
    }
    url.searchParams.set('default', 'false');
    return url.href;
  } catch {
    return undefined;
  }
}

function sanitizeHexColor(value?: string): string {
  const trimmed = (value ?? '').trim();
  return VALID_HEX_COLOR.test(trimmed) ? trimmed : DEFAULT_BOOK_COLOR;
}

function mapBookStatus(status: Book['status']): PublicBookStatus {
  if (status === 'reading') return 'reading';
  if (status === 'completed' || status === 'completing') return 'finished';
  return 'want_to_read';
}

function inferThemeId(layout: RoomLayout): WallFinish {
  if (layout.wallFinish && VALID_THEMES.includes(layout.wallFinish)) {
    return layout.wallFinish;
  }

  const counts = new Map<WallFinish, number>();
  for (const piece of layout.pieces) {
    for (const theme of VALID_THEMES) {
      if (theme !== 'isometric' && piece.modelId.startsWith(`${theme}-`)) {
        counts.set(theme, (counts.get(theme) ?? 0) + 1);
      }
    }
  }

  let best: WallFinish = 'isometric';
  let bestCount = 0;
  for (const [theme, count] of counts) {
    if (count > bestCount) {
      best = theme;
      bestCount = count;
    }
  }
  return best;
}

function pickId<T extends { id: string }>(candidate: string | undefined, list: readonly T[], fallback: string): string {
  return candidate && list.some((item) => item.id === candidate) ? candidate : fallback;
}

export function prioritizePublicBooks(state: SharedRoomSourceState): Book[] {
  const deskSet = new Set(state.deskBookIds);
  const favSet = new Set(state.favoriteBookIds ?? []);
  const priority: Record<Book['status'], number> = {
    reading: 0,
    completing: 1,
    completed: 1,
    'want-to-read': 2,
  };

  return [...state.books]
    .sort((a, b) => {
      if (a.id === state.activeBookId) return -1;
      if (b.id === state.activeBookId) return 1;
      const deskDiff = (deskSet.has(a.id) ? 0 : 1) - (deskSet.has(b.id) ? 0 : 1);
      if (deskDiff !== 0) return deskDiff;
      const favDiff = (favSet.has(a.id) ? 0 : 1) - (favSet.has(b.id) ? 0 : 1);
      if (favDiff !== 0) return favDiff;
      return priority[a.status] - priority[b.status];
    })
    .slice(0, MAX_PUBLIC_BOOKS);
}

export function buildPublicSharedRoomPayload(
  state: SharedRoomSourceState,
  options: PublishSharedRoomOptions,
) {
  const displayName = (state.profile.name ?? '').trim().slice(0, 50) || 'Leitor(a)';
  const handle = normalizeSharedHandle(options.handle) || 'leitor';
  const rawLayout = state.roomLayout ?? createDefaultRoomLayout();
  const wallFinish: WallFinish = rawLayout.wallFinish && VALID_THEMES.includes(rawLayout.wallFinish)
    ? rawLayout.wallFinish
    : 'isometric';
  const themeId = inferThemeId({ ...rawLayout, wallFinish });

  const orderedBooks = prioritizePublicBooks(state);
  const bookIdMap = new Map<string, string>();
  let readingCount = 0;
  let completedCount = 0;

  const displayedBooks: PublicSharedBook[] = orderedBooks.map((book, index) => {
    const publicId = `book-${index + 1}`;
    bookIdMap.set(book.id, publicId);
    const totalPages = Math.max(0, Math.min(100000, Math.round(Number(book.totalPages) || 0)));
    const mappedStatus = mapBookStatus(book.status);
    if (mappedStatus === 'reading') readingCount += 1;
    if (mappedStatus === 'finished') completedCount += 1;

    const entry: PublicSharedBook = {
      id: publicId,
      title: (book.title ?? '').trim().slice(0, 300) || 'Sem título',
      author: (book.author ?? '').trim().slice(0, 200) || 'Autor desconhecido',
      coverColor: sanitizeHexColor(book.coverColor),
      totalPages,
    };

    const coverUrl = catalogCover(book);
    if (coverUrl) entry.coverUrl = coverUrl;

    if (options.includeProgress) {
      entry.status = mappedStatus;
      const rawCurrent = Math.max(0, Math.round(Number(book.currentPage) || 0));
      entry.currentPage = mappedStatus === 'finished' ? totalPages : Math.min(rawCurrent, totalPages);
    }

    return entry;
  });

  const featuredCovers: PublicFeaturedCover[] = displayedBooks
    .slice(0, MAX_FEATURED_COVERS)
    .map((book) => ({
      title: book.title,
      author: book.author,
      coverColor: book.coverColor,
      ...(book.coverUrl ? { coverUrl: book.coverUrl } : {}),
    }));

  const rawPieces = rawLayout.pieces.slice(0, MAX_PUBLIC_PIECES);
  const pieceIdMap = new Map<string, string>();
  rawPieces.forEach((piece, index) => {
    pieceIdMap.set(piece.id, `piece-${index + 1}`);
  });

  // Never include personal photoUri, photo, or legacyPhoto in public snapshots.
  const pieces: RoomPiece[] = rawPieces.map((piece) => {
    const clean: RoomPiece = {
      id: pieceIdMap.get(piece.id)!,
      category: piece.category,
      modelId: piece.modelId,
      finish: piece.finish,
      surface: piece.surface,
      position: [
        Math.max(-20, Math.min(20, Number(piece.position[0]) || 0)),
        Math.max(-20, Math.min(20, Number(piece.position[1]) || 0)),
        Math.max(-20, Math.min(20, Number(piece.position[2]) || 0)),
      ],
      rotation: Math.max(-100, Math.min(100, Number(piece.rotation) || 0)),
    };

    if (piece.color && VALID_HEX_COLOR.test(piece.color)) clean.color = piece.color;
    if (piece.supportId) {
      const mappedSupport = pieceIdMap.get(piece.supportId);
      if (mappedSupport && piece.supportSurfaceId) {
        clean.supportId = mappedSupport;
        clean.supportSurfaceId = piece.supportSurfaceId;
      }
    }
    if (piece.bookId) {
      const mappedBook = bookIdMap.get(piece.bookId);
      if (mappedBook) clean.bookId = mappedBook;
    }
    if (piece.aspect === 'square' || piece.aspect === 'portrait') {
      clean.aspect = piece.aspect;
    }

    return clean;
  });

  const roomSize: RoomLayout['roomSize'] = ([6, 8, 10, 12] as const).includes(rawLayout.roomSize)
    ? rawLayout.roomSize
    : 8;

  const wallPaletteId = pickId(state.wallPaletteId, WALL_PALETTES, DEFAULT_WALL_PALETTE_ID);
  const floorPaletteId = pickId(state.floorPaletteId, FLOOR_PALETTES, DEFAULT_FLOOR_PALETTE_ID);

  const libraryAppearance: PublicSharedLibraryAppearance = {
    libraryName: (state.libraryName ?? '').trim().slice(0, 32),
    backgroundId: pickId(state.libraryBackgroundId, LIBRARY_PALETTES, DEFAULT_LIBRARY_PALETTE_ID),
    lightingMode: state.libraryLightingMode,
    adaptMode: state.libraryPaletteAdaptMode,
    shelfStyleId: pickId(state.libraryShelfStyleId, SHELF_STYLES, DEFAULT_SHELF_STYLE_ID),
    wallpaperId: LIBRARY_WALLPAPER_EFFECTS.find(effect => effect.id === state.libraryWallpaperId)?.id ?? DEFAULT_WALLPAPER_EFFECT_ID,
    fairyLights: Boolean(state.libraryFairyLights),
    lightsOn: Boolean(state.libraryLightsOn),
    placements: Object.fromEntries(state.libraryShelfProps.flatMap(id=>{
      const slot=state.libraryPropPlacements?.[id];
      return slot ? [[id,{shelfIndex:slot.shelfIndex,position:slot.position}]] : [];
    })),
    shelfProps: [...new Set(state.libraryShelfProps)]
      .filter((id) => SHELF_PROPS.some((prop) => prop.id === id))
      .slice(0, MAX_SHELF_PROPS),
  };

  const deskBookIds = state.deskBookIds
    .slice(0, 3)
    .flatMap((id) => {
      const mapped = bookIdMap.get(id);
      return mapped ? [mapped] : [];
    });

  const snapshot: PublicSharedRoomSnapshot = {
    schemaVersion: 1,
    code: handle,
    publishedAt: new Date().toISOString(),
    publicProfile: {
      displayName,
      handle,
    },
    layout: {
      version: 3,
      roomSize,
      wallFinish,
      pieces,
    },
    roomAppearance: {
      wallPaletteId,
      floorPaletteId,
      rugPaletteId: pickId(state.rugPaletteId, RUG_PALETTES, DEFAULT_RUG_PALETTE_ID),
      bookcasePaletteId: pickId(state.bookcasePaletteId, BOOKCASE_PALETTES, DEFAULT_BOOKCASE_PALETTE_ID),
      windowStyleId: pickId(state.leftWallWindowStyle, WINDOW_STYLES, DEFAULT_WINDOW_STYLE_ID),
      posterFrameId: pickId(state.leftWallFrameColor, POSTER_FRAME_OPTIONS, DEFAULT_POSTER_FRAME_ID),
      pictureFrameStyleId: pickId(state.pictureFrameStyleId, PICTURE_FRAME_STYLES, DEFAULT_PICTURE_FRAME_STYLE_ID),
      petPresence: petSettings(state.pet).presence,
      catId: pickId(state.catId, CAT_OPTIONS, DEFAULT_CAT_ID),
      wallFinish,
      ambienceMode: state.ambienceMode,
      isLampOn: Boolean(state.isLampOn),
      themeId,
    },
    libraryAppearance,
    displayedBooks,
    deskBookIds,
  };

  return {
    displayName,
    libraryName: libraryAppearance.libraryName,
    themeId,
    wallPaletteId,
    floorPaletteId,
    bookCount: displayedBooks.length,
    readingCount,
    completedCount,
    isListed: options.isListed,
    includeProgress: options.includeProgress,
    featuredCovers,
    snapshot,
  };
}

function mapPublishedRow(row: Record<string, unknown>): PublishedSharedRoomMeta {
  return {
    handle: String(row.handle ?? ''),
    isListed: Boolean(row.is_listed),
    includeProgress: Boolean(row.include_progress),
    publishedAt: String(row.published_at ?? ''),
    updatedAt: String(row.updated_at ?? ''),
  };
}

export async function fetchMySharedRoom(
  client: SupabaseClient,
): Promise<PublishedSharedRoomMeta | null> {
  const { data, error } = await client.rpc('get_my_shared_room');
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== 'object') return null;
  return mapPublishedRow(row as Record<string, unknown>);
}
