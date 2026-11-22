import type { ShelfPropId } from '@/src/library-palette';
import type { ShelfPropPlacement } from '@/src/store/library-store';
import type { Book } from '@/src/types/book';

export type ShelfRowItem =
  | { kind: 'book'; key: string; book: Book }
  | { kind: 'prop'; key: string; propId: ShelfPropId; placement: ShelfPropPlacement };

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
}: {
  rowIndex: number;
  rowCount: number;
  shelfBooks: readonly Book[];
  shelfProps: readonly ShelfPropId[];
  propPlacements: Record<string, ShelfPropPlacement>;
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
