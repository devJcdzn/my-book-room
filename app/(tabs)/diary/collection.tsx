import { useAppTheme } from '@/src/app-theme';
import { showAlert } from '@/src/components/app-dialog';
import { CollectionEditor, CollectionOptionsMenu, FolderCover } from '@/src/components/diary-collection-editor';
import { ReadingEmptyState } from '@/src/components/reading-empty-state';
import { ScreenHeader } from '@/src/components/screen-header';
import { StickerRow } from '@/src/components/sticker-picker';
import { TactileCard, TactileTopSheen, tactileReliefStyle } from '@/src/components/tactile-card';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, getReadingNotePalette, radii, typography } from '@/src/theme';
import type { Book, ReadingEntry } from '@/src/types/book';
import { READING_NOTE_COLORS, getReadingNoteText } from '@/src/utils/reading-note';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type CollectionNoteItem = {
  book: Book;
  entry: ReadingEntry;
  preview: string;
  noteColor: string;
};

const shortNoteDate = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });
const fullNoteDate = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });
const NOTE_PREVIEW_LINES = 5;

function estimateNoteCardHeight(item: CollectionNoteItem) {
  const contentLines = Math.min(NOTE_PREVIEW_LINES, Math.max(1, Math.ceil(item.preview.length / 22)));
  return 96 + (item.entry.stickerIds?.length ? 56 : 0) + (item.entry.tags?.length ? 18 : 0) + contentLines * 22;
}

export default function DiaryCollectionScreen() {
  const { colors, darkTheme, isNight } = useAppTheme();
  const { folderId } = useLocalSearchParams<{ folderId: string }>();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const folder = useLibraryStore((state) => state.readingFolders.find((item) => item.id === folderId));
  const books = useLibraryStore((state) => state.books);
  const toggleFavorite = useLibraryStore((state) => state.toggleReadingEntryFavorite);
  const [editing, setEditing] = useState(false);

  const screenBg = isNight ? darkTheme.bg : colors.cream;
  const textColor = isNight ? darkTheme.text : colors.ink;
  const mutedColor = isNight ? darkTheme.textMuted : colors.muted;
  const primaryBg = isNight ? darkTheme.primary : colors.sageDark;
  const primaryFg = isNight ? darkTheme.actionText : colors.paper;

  const notes = useMemo<CollectionNoteItem[]>(() => {
    const items = books
      .flatMap((book) =>
        (book.readingEntries ?? [])
          .filter((entry) => entry.folderId === folderId)
          .map((entry) => ({
            book,
            entry,
            preview: getReadingNoteText(entry),
          })),
      )
      .sort((a, b) => b.entry.createdAt.localeCompare(a.entry.createdAt));

    return items.map((item, index) => ({
      ...item,
      noteColor: item.entry.color ?? READING_NOTE_COLORS[index % READING_NOTE_COLORS.length],
    }));
  }, [books, folderId]);

  const favoriteCount = useMemo(
    () => notes.filter((item) => item.entry.isFavorite).length,
    [notes],
  );

  const columnCount = notes.length <= 1 || width < 360 || fontScale > 1.2 ? 1 : 2;
  const columns = useMemo(() => {
    const result: CollectionNoteItem[][] = Array.from({ length: columnCount }, () => []);
    const heights = Array.from({ length: columnCount }, () => 0);
    notes.forEach((item) => {
      const index = columnCount === 1 || heights[0] <= heights[1] ? 0 : 1;
      result[index].push(item);
      heights[index] += estimateNoteCardHeight(item) + 11;
    });
    return result;
  }, [columnCount, notes]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/diary'));

  const handleNewMemory = () => {
    if (!folder) return;
    if (process.env.EXPO_OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.navigate({ pathname: '/diary/note', params: { folderId: folder.id } });
  };

  const confirmDelete = () => {
    if (!folder) return;
    showAlert('Excluir coleção?', 'As memórias continuam no Diário, sem coleção.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: () => {
          useLibraryStore.getState().removeReadingFolder(folder.id);
          goBack();
        },
      },
    ]);
  };

  const countLabel = notes.length === 0
    ? 'Nenhuma memória guardada'
    : `${notes.length} ${notes.length === 1 ? 'memória' : 'memórias'}${
        favoriteCount > 0 ? ` · ${favoriteCount} ${favoriteCount === 1 ? 'favorita' : 'favoritas'}` : ''
      }`;

  return (
    <View style={[styles.screen, { backgroundColor: screenBg }]}>
      <ScreenHeader
        title="Coleção"
        isNight={isNight}
        onBack={goBack}
        right={
          folder ? (
            <CollectionOptionsMenu
              variant="header"
              folderName={folder.name}
              isNight={isNight}
              onEdit={() => setEditing(true)}
              onNewMemory={handleNewMemory}
              onDelete={confirmDelete}
            />
          ) : undefined
        }
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + (notes.length > 0 ? 92 : 24) },
        ]}
      >
        {folder ? (
          <>
            <TactileCard isNight={isNight} radius={22} style={styles.hero}>
              <FolderCover folder={folder} isNight={isNight} width={152} />
              <Text accessibilityRole="header" style={[styles.title, { color: textColor }]}>
                {folder.name}
              </Text>
              <Text style={[styles.subtitle, { color: mutedColor }]}>{countLabel}</Text>
            </TactileCard>

            {notes.length === 0 ? (
              <ReadingEmptyState
                isNight={isNight}
                artwork={require('@/assets/onboarding/reading-journal.webp')}
                title="Sua coleção está pronta"
                description={`Guarde um trecho ou uma ideia em ${folder.name}.`}
                label="Nova memória"
                icon="add"
                onPress={handleNewMemory}
              />
            ) : (
              <View style={styles.grid}>
                {columns.map((column, columnIndex) => (
                  <View key={columnIndex} style={styles.column}>
                    {column.map(({ book, entry, preview, noteColor }) => {
                      const notePalette = getReadingNotePalette(noteColor);
                      return (
                        <View
                          key={entry.id}
                          style={[
                            styles.entryCard,
                            { backgroundColor: notePalette.surface },
                            tactileReliefStyle(false, { borderColor: notePalette.border, compact: true }),
                          ]}
                        >
                          <TactileTopSheen isNight={false} subtle />
                          <Pressable
                            accessibilityHint="Abre esta memória para editar"
                            accessibilityLabel={`${preview}. Livro: ${book.title}${entry.page ? `, página ${entry.page}` : ''}. ${fullNoteDate.format(new Date(entry.createdAt))}`}
                            accessibilityRole="button"
                            onPress={() =>
                              router.push({
                                pathname: '/diary/note',
                                params: { bookId: book.id, entryId: entry.id, color: noteColor },
                              })
                            }
                            style={({ pressed }) => [styles.entryContent, pressed && controls.buttonPressed]}
                          >
                            <Text
                              numberOfLines={NOTE_PREVIEW_LINES}
                              ellipsizeMode="tail"
                              style={[styles.entryText, styles.entryHeadingWithFavorite, { color: notePalette.text }]}
                            >
                              {preview}
                            </Text>
                            <StickerRow ids={entry.stickerIds} size={38} gap={8} scrapbook />
                            {entry.tags?.length ? (
                              <Text numberOfLines={1} style={[styles.entryDate, { color: notePalette.muted }]}>
                                {entry.tags.map((tag) => `#${tag}`).join(' · ')}
                              </Text>
                            ) : null}
                            <View style={styles.entryMetadata}>
                              <Text numberOfLines={2} style={[styles.bookTitle, { color: notePalette.muted }]}>
                                {book.title}
                              </Text>
                              <Text style={[styles.entryDate, { color: notePalette.muted }]}>
                                {entry.page ? `p. ${entry.page} · ` : ''}
                                {shortNoteDate.format(new Date(entry.createdAt))}
                              </Text>
                            </View>
                          </Pressable>
                          <Pressable
                            accessibilityLabel={
                              entry.isFavorite ? 'Remover memória dos favoritos' : 'Adicionar memória aos favoritos'
                            }
                            accessibilityRole="button"
                            accessibilityState={{ selected: Boolean(entry.isFavorite) }}
                            onPress={() => {
                              if (process.env.EXPO_OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                              toggleFavorite(book.id, entry.id);
                            }}
                            style={({ pressed }) => [styles.favoriteButton, pressed && styles.favoritePressed]}
                          >
                            <Ionicons
                              name={entry.isFavorite ? 'star' : 'star-outline'}
                              size={17}
                              color={entry.isFavorite ? notePalette.accent : notePalette.muted}
                              accessible={false}
                            />
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                ))}
              </View>
            )}
          </>
        ) : (
          <ReadingEmptyState
            isNight={isNight}
            artwork={require('@/assets/onboarding/book-stack.webp')}
            title="Coleção indisponível"
            description="Esta pasta foi removida ou não existe mais no seu Diário."
            label="Voltar ao Diário"
            icon="arrow-back"
            onPress={goBack}
          />
        )}
      </ScrollView>

      {folder && notes.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Nova memória nesta coleção"
          onPress={handleNewMemory}
          style={({ pressed }) => [
            styles.fab,
            {
              bottom: Math.max(insets.bottom, 16) + 12,
              backgroundColor: primaryBg,
              boxShadow: [
                {
                  offsetX: 0,
                  offsetY: 1,
                  blurRadius: 0,
                  color: isNight ? 'rgba(255, 255, 255, 0.20)' : 'rgba(255, 255, 255, 0.18)',
                  inset: true,
                },
                {
                  offsetX: 0,
                  offsetY: pressed ? -0.5 : -2,
                  blurRadius: 0,
                  color: isNight ? 'rgba(0, 0, 0, 0.34)' : 'rgba(20, 14, 10, 0.24)',
                  inset: true,
                },
                {
                  offsetX: 0,
                  offsetY: 4,
                  blurRadius: 12,
                  color: isNight ? 'rgba(0, 0, 0, 0.28)' : 'rgba(32, 20, 14, 0.14)',
                },
              ],
            },
            pressed && controls.buttonPressed,
          ]}
        >
          <Ionicons name="add" size={21} color={primaryFg} accessible={false} />
          <Text style={[styles.fabLabel, { color: primaryFg }]}>Nova memória</Text>
        </Pressable>
      ) : null}

      {editing && folder ? (
        <CollectionEditor folder={folder} isNight={isNight} onClose={() => setEditing(false)} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 6, gap: 14 },
  hero: { alignItems: 'center', paddingVertical: 22, paddingHorizontal: 20, gap: 8 },
  title: { fontFamily: typography.editorial, fontSize: 28, lineHeight: 34, textAlign: 'center', marginTop: 4 },
  subtitle: { fontSize: 13, lineHeight: 18, textAlign: 'center' },
  grid: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  column: { flex: 1, gap: 11 },
  entryCard: { borderRadius: radii.large, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth },
  entryContent: { padding: 14, gap: 8 },
  entryHeadingWithFavorite: { paddingRight: 28 },
  entryText: { fontFamily: typography.editorial, fontSize: 16, lineHeight: 22 },
  favoriteButton: { position: 'absolute', top: 0, right: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  favoritePressed: { opacity: 0.55 },
  entryMetadata: { gap: 2 },
  bookTitle: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
  entryDate: { fontSize: 11, lineHeight: 15 },
  fab: {
    position: 'absolute',
    right: 20,
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: radii.full,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  fabLabel: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
});
