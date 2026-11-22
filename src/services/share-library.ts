import { SHELF_PROP_DIMENSIONS, type ShelfPropId } from '@/src/library-palette';
import { buildShelfRowItems } from '@/src/services/shelf-order';
import type { ShelfPropPlacement } from '@/src/store/library-store';
import type { Book } from '@/src/types/book';
import { bookThickness } from '@/src/types/book-artwork';

export type LibraryShareFormat = 'story' | 'feed';
export type LibraryShareFilter = 'all' | 'reading' | 'completed' | 'want-to-read';
export type LibraryShareDisplayMode = 'mixed' | 'covers';

export type ShareBookSlot = {
  book: Book;
  face: 'cover' | 'spine';
  width: number;
  height: number;
  lean: number;
};

export type ShareOrderedEntry =
  | { kind: 'book'; key: string; slot: ShareBookSlot }
  | { kind: 'prop'; key: string; propId: ShelfPropId };

export type ShareShelfRow = {
  index: number;
  items: ShareBookSlot[];
  props: ShelfPropId[];
  ordered?: ShareOrderedEntry[];
};

const COVER_WIDTH = 44;
const COVER_HEIGHT = 64;
const SPINE_HEIGHT = 68;

const statusPriority: Record<Book['status'], number> = {
  reading: 0,
  completing: 1,
  completed: 1,
  'want-to-read': 2,
};

export function selectLibraryShareBooks(
  books: readonly Book[],
  filter: LibraryShareFilter,
  favoriteBookIds: readonly string[] = [],
  activeBookId?: string,
  maxBooks = 28,
): Book[] {
  const favorites = new Set(favoriteBookIds);
  const filtered = filter === 'all' ? [...books] : books.filter((b) => b.status === filter);

  filtered.sort((a, b) => {
    if (a.id === activeBookId) return -1;
    if (b.id === activeBookId) return 1;
    const favA = favorites.has(a.id) ? 0 : 1;
    const favB = favorites.has(b.id) ? 0 : 1;
    if (favA !== favB) return favA - favB;
    if (filter === 'all') {
      const pDiff = statusPriority[a.status] - statusPriority[b.status];
      if (pDiff !== 0) return pDiff;
    }
    // Prefer books with cover or spine artwork when building visual showcase
    const artA = a.coverUrl || a.artwork?.faces.cover || a.artwork?.faces.spine ? 0 : 1;
    const artB = b.coverUrl || b.artwork?.faces.cover || b.artwork?.faces.spine ? 0 : 1;
    return artA - artB;
  });

  return filtered.slice(0, maxBooks);
}

export function resolveShareBookSlot(
  book: Book,
  indexInRow: number,
  displayMode: LibraryShareDisplayMode,
): ShareBookSlot {
  const hasSpine = Boolean(book.artwork?.faces.spine);
  const preferCover =
    displayMode === 'covers'
    || book.shelfFace === 'cover'
    || (!hasSpine && (indexInRow === 1 || indexInRow === 4));

  if (preferCover) {
    return {
      book,
      face: 'cover',
      width: COVER_WIDTH,
      height: COVER_HEIGHT,
      lean: 0,
    };
  }

  const aspect = bookThickness(book.totalPages || 240);
  const computedWidth = Math.round(SPINE_HEIGHT * aspect);
  const width = Math.max(15, Math.min(27, computedWidth));
  const heightVariation = (book.title.length % 3) * 2;

  return {
    book,
    face: 'spine',
    width,
    height: SPINE_HEIGHT - heightVariation,
    lean: 0,
  };
}

export function layoutShareShelves({
  books,
  shelfProps,
  format,
  displayMode,
  rowWidth = 264,
}: {
  books: readonly Book[];
  shelfProps: readonly ShelfPropId[];
  format: LibraryShareFormat;
  displayMode: LibraryShareDisplayMode;
  rowWidth?: number;
}): { rows: ShareShelfRow[]; remainingCount: number } {
  const maxRows = format === 'story' ? 4 : 3;
  const rows: ShareShelfRow[] = Array.from({ length: maxRows }, (_, index) => ({
    index,
    items: [],
    props: [],
  }));

  shelfProps.forEach((propId, index) => rows[index % maxRows].props.push(propId));
  if (books.length === 0) return { rows, remainingCount: 0 };

  const propReserve = (rowIdx: number) => rows[rowIdx].props.reduce((width, id) =>
    width + Math.round(SHELF_PROP_DIMENSIONS[id].width * 0.44) + 8, 0);
  const gap = displayMode === 'covers' ? 8 : 5;
  let bookCursor = 0;

  for (let rowIdx = 0; rowIdx < maxRows && bookCursor < books.length; rowIdx += 1) {
    const row = rows[rowIdx];
    const limit = rowWidth - propReserve(rowIdx);
    let used = 0;

    while (bookCursor < books.length) {
      const slot = resolveShareBookSlot(books[bookCursor], row.items.length, displayMode);
      const nextWidth = row.items.length === 0 ? slot.width : used + gap + slot.width;
      if (nextWidth > limit && row.items.length > 0) break;
      row.items.push(slot);
      used = nextWidth;
      bookCursor += 1;
    }
  }

  // Give the final book in non-full rows a subtle cozy lean when rendered as a spine
  for (const row of rows) {
    const last = row.items.at(-1);
    if (last && last.face === 'spine' && row.items.length >= 3 && row.items.length <= 7) {
      last.lean = -3;
    }
  }

  // Drop trailing empty rows beyond 3 on Story if user has fewer books so layout stays balanced
  const minVisibleRows = format === 'story' ? 3 : 2;
  let activeCount = rows.length;
  while (activeCount > minVisibleRows && rows[activeCount - 1].items.length === 0 && rows[activeCount - 1].props.length === 0) {
    activeCount -= 1;
  }

  return {
    rows: rows.slice(0, activeCount),
    remainingCount: Math.max(0, books.length - bookCursor),
  };
}


export function layoutRealLibraryShareShelves({
  books,
  readingShelves,
  completedShelves,
  wantToReadShelves,
  shelfProps,
  propPlacements,
  format,
  rowWidth = 266,
}: {
  books: readonly Book[];
  readingShelves: readonly string[];
  completedShelves: readonly string[];
  wantToReadShelves: readonly string[];
  shelfProps: readonly ShelfPropId[];
  propPlacements: Record<string, ShelfPropPlacement>;
  format: LibraryShareFormat;
  rowWidth?: number;
}): { rows: ShareShelfRow[]; remainingCount: number } {
  const totalRealRows = Math.max(1, readingShelves.length, completedShelves.length, wantToReadShelves.length);
  const maxRows = format === 'story' ? 4 : 3;
  const visibleRowCount = Math.min(totalRealRows, maxRows);
  const gap = 5;

  const rows: ShareShelfRow[] = [];
  let shownBooks = 0;

  for (let rowIndex = 0; rowIndex < visibleRowCount; rowIndex += 1) {
    const rowShelfIds = new Set(
      [readingShelves[rowIndex], completedShelves[rowIndex], wantToReadShelves[rowIndex]].filter(Boolean),
    );
    const shelfBooks = books.filter((b) => Boolean(b.shelfId) && rowShelfIds.has(b.shelfId!));
    const unified = buildShelfRowItems({
      rowIndex,
      rowCount: totalRealRows,
      shelfBooks,
      shelfProps,
      propPlacements,
    });

    const ordered: ShareOrderedEntry[] = [];
    const items: ShareBookSlot[] = [];
    const props: ShelfPropId[] = [];
    let usedWidth = 0;

    for (const entry of unified) {
      if (entry.kind === 'book') {
        const hasSpine = Boolean(entry.book.artwork?.faces.spine);
        const showCover = !hasSpine || entry.book.shelfFace === 'cover';
        const aspect = bookThickness(entry.book.totalPages || 240);
        const slot: ShareBookSlot = showCover
          ? {
            book: entry.book,
            face: 'cover',
            width: COVER_WIDTH,
            height: COVER_HEIGHT,
            lean: 0,
          }
          : {
            book: entry.book,
            face: 'spine',
            width: Math.max(15, Math.min(27, Math.round(SPINE_HEIGHT * aspect))),
            height: SPINE_HEIGHT,
            lean: 0,
          };
        const nextWidth = ordered.length === 0 ? slot.width : usedWidth + gap + slot.width;
        if (nextWidth > rowWidth && ordered.length > 0) continue;
        usedWidth = nextWidth;
        items.push(slot);
        ordered.push({ kind: 'book', key: entry.key, slot });
        shownBooks += 1;
      } else {
        const w = Math.round(SHELF_PROP_DIMENSIONS[entry.propId].width * 0.44);
        const nextWidth = ordered.length === 0 ? w : usedWidth + gap + w;
        if (nextWidth > rowWidth && ordered.length > 0) continue;
        usedWidth = nextWidth;
        props.push(entry.propId);
        ordered.push({ kind: 'prop', key: entry.key, propId: entry.propId });
      }
    }

    const lastBook = items.at(-1);
    if (lastBook && lastBook.face === 'spine' && items.length > 1) {
      lastBook.lean = -3;
    }

    rows.push({ index: rowIndex, items, props, ordered });
  }

  return {
    rows,
    remainingCount: Math.max(0, books.length - shownBooks),
  };
}
