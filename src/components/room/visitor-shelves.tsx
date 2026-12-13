import { useMemo, useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Shelf, libraryStyles as lib } from '@/app/(tabs)/books';
import { BookModelPreview } from '../book-model-preview';
import { useLibraryStore } from '@/src/store/library-store';
import { hasCommonBook } from '@/src/utils/community';
import { savePublicBook } from '../community';

import { buildAllShelfRows, SHELF_COVER_WIDTH, SHELF_ITEM_GAP } from '@/src/services/shelf-order';
import { SHELF_PROPS, type LibraryPaletteTokens } from '@/src/library-palette';
import type { SceneAmbience } from '@/src/types/ambience';
import type { PublicSharedLibraryAppearance } from '@/src/services/shared-room-hub';
import type { PublicBook } from '@/src/utils/community';
import type { Book } from '@/src/types/book';

export function VisitorShelves({
  books,
  initialBook,
  appearance,
  ambience,
  palette,
  isNight,
}: {
  books: PublicBook[];
  initialBook?: PublicBook;
  appearance: PublicSharedLibraryAppearance;
  ambience: SceneAmbience;
  palette: LibraryPaletteTokens;
  isNight: boolean;
}) {
  const width = Math.max(268, Math.min(useWindowDimensions().width, 680) - 52);
  const [active, setActive] = useState(initialBook);
  const owned = useLibraryStore((s) => (active ? hasCommonBook(s.books, active) : false));
  const rows = useMemo(() => {
    const props = appearance.shelfProps.filter((id) => SHELF_PROPS.some((prop) => prop.id === id));
    const capacity = Math.max(1, Math.floor(width / (SHELF_COVER_WIDTH + SHELF_ITEM_GAP)));
    const shelvesByRow: Book[][] = [];
    let index = 0;
    while (index < books.length) {
      const slots = Math.max(1, capacity - (shelvesByRow.length < props.length ? 1 : 0));
      shelvesByRow.push(
        books.slice(index, index + slots).map((b) => ({
          ...b,
          source: 'manual',
          currentPage: b.currentPage ?? 0,
          status: b.status ?? 'want-to-read',
        })),
      );
      index += slots;
    }
    return buildAllShelfRows({
      shelvesByRow,
      shelfProps: props,
      propPlacements: appearance.placements ?? {},
      maxRowWidth: width,
    });
  }, [books, appearance, width]);
  const preview = useMemo<Book | undefined>(
    () =>
      active && {
        ...active,
        source: 'manual',
        currentPage: active.currentPage ?? 0,
        status: active.status ?? 'want-to-read',
      },
    [active],
  );
  return (
    <>
      <Shelf
        appearance={{
          ...appearance,
          lightingMode: appearance.lightingMode ?? 'auto',
          adaptMode: appearance.adaptMode ?? 'fixed',
          sceneAmbience: ambience,
        }}
        palette={palette}
        isNight={isNight}
        lightsOn={appearance.lightsOn}
        fairyLightsActive={appearance.fairyLights || appearance.wallpaperId === 'fairylights'}
        editing={false}
        dragging={null}
        dropPreview={null}
        propReactions={{}}
        isActive={() => false}
        viewportSignal={String(width)}
        shelfInnerWidth={width}
        emptyState={null}
        bookCount={books.length}
        shelfRows={rows.map((_, index) => ({ id: String(index), index, shelves: [] }))}
        rowItemsByIndex={rows}
        onTapItem={(index, key) => {
          const item = rows[index]?.find((entry) => entry.key === key);
          if (item?.kind === 'book') setActive(books.find((book) => book.id === item.book.id));
        }}
      />
      {active && preview && (
        <BookModelPreview
          visible
          book={preview}
          progressLabel={readingProgress(active)}
          onClose={() => setActive(undefined)}
          footer={(lighting) => (
            <View style={{ width: '100%', maxWidth: 380, gap: 10, alignItems: 'center' }}>
              <View
                style={[
                  lib.previewDock,
                  { backgroundColor: lighting.dockSurface, borderColor: lighting.dockBorder },
                ]}
              >
                {owned ? (
                  <View style={lib.previewDockButton}>
                    <Text style={[lib.previewDockLabel, { color: lighting.text }]}>Na sua biblioteca</Text>
                  </View>
                ) : (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Adicionar à minha biblioteca como Lendo"
                      style={[lib.previewDockButton, lib.previewDockPrimaryButton, { backgroundColor: lighting.primaryBg }]}
                      onPress={() => savePublicBook(active, 'reading')}
                    >
                      <Text style={[lib.previewDockLabel, lib.previewDockPrimaryLabel, { color: lighting.primaryText }]}>
                        Adicionar
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      style={lib.previewDockButton}
                      onPress={() => savePublicBook(active, 'want-to-read')}
                    >
                      <Text style={[lib.previewDockLabel, { color: lighting.text }]}>Quero ler</Text>
                    </Pressable>
                  </>
                )}
              </View>
            </View>
          )}
        />
      )}
    </>
  );
}

function readingProgress(book: PublicBook) {
  if (book.status === 'want-to-read') return 'Leitura ainda não iniciada';
  if (book.status === 'completed') return 'Leitura concluída · 100%';
  if (book.currentPage == null) return 'Progresso indisponível';
  if (!book.totalPages) return `${book.currentPage} páginas lidas`;
  return `${book.currentPage} de ${book.totalPages} páginas · ${Math.min(100, Math.round((100 * book.currentPage) / book.totalPages))}%`;
}
