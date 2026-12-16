import { shelfPropSlotWidth, SHELF_PROP_SLOT_WIDTH, type ShelfPropId } from '@/src/library-palette';
import type { ShelfPropPlacement } from '@/src/store/library-store';
import type { Book } from '@/src/types/book';
import { bookThickness } from '@/src/types/book-artwork';

export type ShelfRowItem =
  | { kind: 'book'; key: string; book: Book }
  | { kind: 'prop'; key: string; propId: ShelfPropId; placement: ShelfPropPlacement };

export const SHELF_COVER_WIDTH = 104;
export const SHELF_COVER_HEIGHT = 156;
export const SHELF_SPINE_HEIGHT = 172;
export const SHELF_MIN_SPINE_WIDTH = 26;
export const SHELF_MAX_SPINE_WIDTH = 56;
export const SHELF_ITEM_GAP = 6;

// Signed points per frame. Keep the same speed at 60 and 120 Hz.
export function shelfEdgeDelta(pointer: number, size: number, elapsedMs: number) {
  'worklet';
  if (size <= 0) return 0;
  const edge = Math.min(80, size / 4);
  const distance = Math.min(pointer, size - pointer);
  const pressure = Math.min(1, Math.max(0, 1 - distance / edge));
  return (pointer < edge ? -1 : 1) * pressure * pressure * 0.95 * Math.min(elapsedMs, 32);
}

export function estimateShelfBookWidth(book: Book, measuredSpineAspect?: number): number {
  const hasSpine = Boolean(book.artwork?.faces.spine);
  const showingSpine = hasSpine && book.shelfFace !== 'cover';
  if (!showingSpine) {
    return SHELF_COVER_WIDTH;
  }
  const aspect = measuredSpineAspect ?? book.artwork?.thickness ?? bookThickness(book.totalPages);
  const naturalWidth = Math.round(SHELF_SPINE_HEIGHT * aspect);
  return Math.max(SHELF_MIN_SPINE_WIDTH, Math.min(SHELF_MAX_SPINE_WIDTH, naturalWidth));
}

export function estimateShelfEntryWidth(entry: ShelfRowItem, measuredSpineAspect?: number): number {
  if (entry.kind === 'prop') {
    return shelfPropSlotWidth(entry.propId);
  }
  return estimateShelfBookWidth(entry.book, measuredSpineAspect);
}

export function computeRowOccupiedWidth(
  items: readonly ShelfRowItem[],
  gap = SHELF_ITEM_GAP,
  spineAspects?: ReadonlyMap<string, number>,
): number {
  if (items.length === 0) return 0;
  let total = 0;
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const spineUri = item.kind === 'book' ? item.book.artwork?.faces.spine?.localUri : undefined;
    const aspect = spineUri ? spineAspects?.get(spineUri) : undefined;
    total += estimateShelfEntryWidth(item, aspect);
    if (i > 0) total += gap;
  }
  return total;
}

export function maxPropsForShelfBooks(
  shelfBooks: readonly Book[],
  maxRowWidth = 324,
  gap = SHELF_ITEM_GAP,
): number {
  const bookItems: ShelfRowItem[] = shelfBooks.map((book) => ({
    kind: 'book',
    key: `book:${book.id}`,
    book,
  }));
  const booksWidth = computeRowOccupiedWidth(bookItems, gap);
  const remaining = maxRowWidth - booksWidth;
  if (remaining <= 0) return 0;
  const perPropCost = SHELF_PROP_SLOT_WIDTH + (bookItems.length > 0 ? gap : 0);
  if (remaining < perPropCost) return 0;
  return Math.max(0, Math.floor((remaining + (bookItems.length === 0 ? gap : 0)) / (SHELF_PROP_SLOT_WIDTH + gap)));
}

export function resolvePropPlacement(
  propId: ShelfPropId,
  propIndex: number,
  rowCount: number,
  placements: Record<string, ShelfPropPlacement>,
  defaultPositionForRow: (rowIndex: number) => number,
): ShelfPropPlacement {
  const safeRowCount = Math.max(1, rowCount);
  const saved = placements[propId];
  if (saved) {
    return {
      shelfIndex: Math.min(Math.max(0, saved.shelfIndex), safeRowCount - 1),
      position: Math.max(0, saved.position),
    };
  }
  const shelfIndex = propIndex % safeRowCount;
  return {
    shelfIndex,
    position: Math.max(0, defaultPositionForRow(shelfIndex)),
  };
}

export function buildShelfRowItems({
  rowIndex,
  rowCount,
  shelfBooks,
  shelfProps,
  propPlacements,
  maxRowWidth,
}: {
  rowIndex: number;
  rowCount: number;
  shelfBooks: readonly Book[];
  shelfProps: readonly ShelfPropId[];
  propPlacements: Record<string, ShelfPropPlacement>;
  maxRowWidth?: number;
}): ShelfRowItem[] {
  const items: ShelfRowItem[] = shelfBooks.map((book) => ({
    kind: 'book',
    key: `book:${book.id}`,
    book,
  }));

  const rowProps: { propId: ShelfPropId; placement: ShelfPropPlacement; order: number }[] = [];
  shelfProps.forEach((propId, propIndex) => {
    const placement = resolvePropPlacement(
      propId,
      propIndex,
      rowCount,
      propPlacements,
      () => Math.min(2, shelfBooks.length),
    );
    if (placement.shelfIndex === rowIndex) {
      rowProps.push({ propId, placement, order: propIndex });
    }
  });

  rowProps.sort((a, b) => a.placement.position - b.placement.position || a.order - b.order);

  let lastInsertedAt = -1;
  for (const entry of rowProps) {
    if (maxRowWidth !== undefined && computeRowOccupiedWidth(items) + (items.length ? SHELF_ITEM_GAP : 0) + shelfPropSlotWidth(entry.propId) > maxRowWidth) continue;
    let insertAt = Math.min(Math.max(0, entry.placement.position), items.length);
    if (insertAt <= lastInsertedAt) {
      insertAt = Math.min(lastInsertedAt + 1, items.length);
    }
    items.splice(insertAt, 0, {
      kind: 'prop',
      key: `prop:${entry.propId}`,
      propId: entry.propId,
      placement: entry.placement,
    });
    lastInsertedAt = insertAt;
  }

  return items;
}

export function buildAllShelfRows({
  shelvesByRow,
  shelfProps,
  propPlacements,
  maxRowWidth = 324,
}: {
  shelvesByRow: readonly (readonly Book[])[];
  shelfProps: readonly ShelfPropId[];
  propPlacements: Record<string, ShelfPropPlacement>;
  maxRowWidth?: number;
}): ShelfRowItem[][] {
  const rowCount = Math.max(1, shelvesByRow.length);
  const assignedByRow: { propId: ShelfPropId; placement: ShelfPropPlacement; order: number }[][] =
    Array.from({ length: rowCount }, () => []);

  const fitsRow = (rowIndex: number, propId: ShelfPropId) => {
    const books = shelvesByRow[rowIndex] ?? [];
    const props = assignedByRow[rowIndex];
    const booksWidth = computeRowOccupiedWidth(books.map(book => ({ kind: 'book', key: book.id, book })));
    const propsWidth = props.reduce((width, entry) => width + shelfPropSlotWidth(entry.propId) + SHELF_ITEM_GAP, 0);
    return booksWidth + propsWidth + (books.length ? SHELF_ITEM_GAP : 0) + shelfPropSlotWidth(propId) <= maxRowWidth;
  };

  shelfProps.forEach((propId, propIndex) => {
    const preferred = resolvePropPlacement(
      propId,
      propIndex,
      rowCount,
      propPlacements,
      (rIdx) => Math.min(2, shelvesByRow[rIdx]?.length ?? 0),
    );

    if (fitsRow(preferred.shelfIndex, propId)) {
      assignedByRow[preferred.shelfIndex].push({ propId, placement: preferred, order: propIndex });
      return;
    }

    // Relocate to the nearest shelf row that still has capacity for an ornament
    for (let offset = 1; offset < rowCount; offset += 1) {
      const candidateRow = (preferred.shelfIndex + offset) % rowCount;
      if (fitsRow(candidateRow, propId)) {
        const relocated: ShelfPropPlacement = {
          shelfIndex: candidateRow,
          position: Math.min(preferred.position, shelvesByRow[candidateRow]?.length ?? 0),
        };
        assignedByRow[candidateRow].push({ propId, placement: relocated, order: propIndex });
        return;
      }
    }
  });

  return shelvesByRow.map((shelfBooks, rowIndex) => {
    const items: ShelfRowItem[] = shelfBooks.map((book) => ({
      kind: 'book',
      key: `book:${book.id}`,
      book,
    }));
    const rowProps = assignedByRow[rowIndex] ?? [];
    rowProps.sort((a, b) => a.placement.position - b.placement.position || a.order - b.order);

    let lastInsertedAt = -1;
    for (const entry of rowProps) {
      let insertAt = Math.min(Math.max(0, entry.placement.position), items.length);
      if (insertAt <= lastInsertedAt) {
        insertAt = Math.min(lastInsertedAt + 1, items.length);
      }
      items.splice(insertAt, 0, {
        kind: 'prop',
        key: `prop:${entry.propId}`,
        propId: entry.propId,
        placement: entry.placement,
      });
      lastInsertedAt = insertAt;
    }
    return items;
  });
}
