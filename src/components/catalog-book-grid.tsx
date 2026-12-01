import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { BookCover } from '@/src/components/book-cover';
import { extractSeriesSignal } from '@/src/services/book-series';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, darkTheme, radii } from '@/src/theme';
import type { LibraryPalette } from '@/src/library-palette';
import type { BookSearchResult } from '@/src/types/book';

export function CatalogBookGrid({
  isNight,
  onOpen,
  results,
  palette,
  addedWorkKeys,
}: {
  isNight: boolean;
  onOpen: (book: BookSearchResult) => void;
  results: BookSearchResult[];
  palette?: LibraryPalette['light'];
  addedWorkKeys?: ReadonlySet<string>;
}) {
  const { width, fontScale } = useWindowDimensions();
  const libraryBooks = useLibraryStore((state) => state.books);
  const twoColumns = width < 360 || fontScale > 1.2;
  return (
    <View style={styles.grid}>
      {results.map((book) => {
        const savedBook = libraryBooks.find(
          (item) => item.openLibraryWorkKey === book.workKey || item.id === book.workKey,
        );
        const isSaved = (addedWorkKeys?.has(book.workKey) ?? false) || Boolean(savedBook);
        const seriesSignal = book.series ?? extractSeriesSignal({ title: book.title });
        const seriesBadgeLabel = seriesSignal
          ? seriesSignal.positionLabel
            ? `${seriesSignal.positionLabel} · ${seriesSignal.title}`
            : seriesSignal.title
          : undefined;
        return (
          <Pressable
            key={book.workKey}
            accessibilityLabel={`Ver detalhes de ${book.title}, de ${book.author}${isSaved ? ', já está na biblioteca' : ''}${seriesBadgeLabel ? `, série ${seriesBadgeLabel}` : ''}`}
            accessibilityRole="button"
            onPress={() => onOpen(book)}
            style={({ pressed }) => [styles.book, twoColumns && styles.bookWide, pressed && styles.pressed]}
          >
            <BookCover
              bookId={savedBook?.id}
              color={isNight ? darkTheme.surfaceElevated : colors.softFill}
              coverUrl={savedBook?.coverUrl ?? book.coverUrl}
              artwork={savedBook?.artwork}
              style={styles.cover}
            >
              <Ionicons name="book-outline" size={26} color={isNight ? darkTheme.textMuted : colors.muted} accessible={false} />
            </BookCover>
            {isSaved ? (
              <View style={[styles.savedMark, { backgroundColor: palette?.surface ?? (isNight ? darkTheme.surface : colors.paper) }]}>
                <Ionicons color={isNight ? darkTheme.selectionText : colors.sageDark} name="checkmark" size={13} />
              </View>
            ) : null}
            {seriesBadgeLabel ? (
              <View
                style={[
                  styles.seriesPill,
                  {
                    backgroundColor: isNight ? darkTheme.selection : colors.sageSoft,
                  },
                ]}
              >
                <Ionicons
                  color={isNight ? darkTheme.selectionText : colors.sageDark}
                  name="albums-outline"
                  size={10}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.seriesPillText,
                    { color: isNight ? darkTheme.selectionText : colors.sageDark },
                  ]}
                >
                  {seriesBadgeLabel}
                </Text>
              </View>
            ) : null}
            <Text numberOfLines={2} style={[styles.title, palette && { color: palette.text }, isNight && !palette && styles.darkText]}>{book.title}</Text>
            <Text numberOfLines={1} style={[styles.author, palette && { color: palette.mutedText }, isNight && !palette && styles.darkMuted]}>{book.author}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 22 },
  book: { width: '31%', gap: 4, position: 'relative' },
  bookWide: { width: '47%' },
  cover: { width: '100%', aspectRatio: 0.68, borderRadius: radii.small, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  seriesPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    gap: 4,
    marginTop: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    borderCurve: 'continuous',
  },
  seriesPillText: {
    fontSize: 10,
    fontWeight: '700',
    lineHeight: 13,
    flexShrink: 1,
  },
  title: { color: colors.ink, fontSize: 13, fontWeight: '600', lineHeight: 18, marginTop: 2 },
  author: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  savedMark: { position: 'absolute', top: 7, right: 7, width: 22, height: 22, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  darkText: { color: darkTheme.text },
  darkMuted: { color: darkTheme.textMuted },
  pressed: { opacity: 0.68, transform: [{ scale: 0.98 }] },
});
