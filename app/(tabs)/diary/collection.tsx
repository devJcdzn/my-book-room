import { StickerRow } from '@/src/components/sticker-picker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { showAlert, showMenu } from '@/src/components/app-dialog';
import { CollectionEditor, FolderCover } from '@/src/components/diary-collection-editor';
import { ScreenHeader } from '@/src/components/screen-header';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, controls, darkTheme, getReadingNotePalette, radii, typography } from '@/src/theme';
import { resolveAmbience } from '@/src/types/ambience';
import { getReadingNoteText, READING_NOTE_COLORS } from '@/src/utils/reading-note';

export default function DiaryCollectionScreen() {
  const { folderId } = useLocalSearchParams<{ folderId: string }>();
  const folder = useLibraryStore(state => state.readingFolders.find(item => item.id === folderId));
  const books = useLibraryStore(state => state.books);
  const isNight = resolveAmbience(useLibraryStore(state => state.ambienceMode)) === 'night';
  const text = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const surface = isNight ? darkTheme.surface : colors.paper;
  const { width, fontScale } = useWindowDimensions();
  const columnCount = width < 360 || fontScale > 1.2 ? 1 : 2;
  const [editing, setEditing] = useState(false);
  const notes = books.flatMap(book => (book.readingEntries ?? [])
    .filter(entry => entry.folderId === folderId)
    .map(entry => ({ book, entry, preview: getReadingNoteText(entry) })))
    .sort((a, b) => b.entry.createdAt.localeCompare(a.entry.createdAt));

  const goBack = () => router.canGoBack() ? router.back() : router.replace('/diary');
  const openMenu = () => {
    if (!folder) return;
    showMenu(folder.name, [
      { text: 'Editar nome e capa', onPress: () => setEditing(true) },
      { text: 'Excluir coleção', style: 'destructive', onPress: () => {
        showAlert('Excluir coleção?', 'As memórias continuam no Diário, sem coleção.', [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Excluir', style: 'destructive', onPress: () => {
            useLibraryStore.getState().removeReadingFolder(folder.id);
            goBack();
          } },
        ]);
      } },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: isNight ? darkTheme.bg : colors.cream }}>
      <ScreenHeader title="Coleção" isNight={isNight}
        onBack={goBack} right={folder && (
          <Pressable accessibilityRole="button" accessibilityLabel="Opções da coleção" onPress={openMenu}
            style={({ pressed }) => [controls.iconButton, { backgroundColor: surface }, pressed && controls.buttonPressed]}>
            <Ionicons name="ellipsis-horizontal" size={22} color={text} />
          </Pressable>
        )} />
      <ScrollView contentContainerStyle={styles.content}>
        {folder ? (
          <>
            <View style={[styles.hero, { backgroundColor: surface }]}>
              <FolderCover folder={folder} isNight={isNight} width={156} />
              <Text accessibilityRole="header" style={[styles.title, { color: text }]}>{folder.name}</Text>
              <Text style={{ color: muted }}>
                {notes.length} {notes.length === 1 ? 'memória' : 'memórias'}
              </Text>
            </View>
            <View style={styles.grid}>
              {Array.from({ length: columnCount }, (_, columnIndex) => (
                <View key={columnIndex} style={styles.column}>
                  {notes.map(({ book, entry, preview }, index) => {
                    if (index % columnCount !== columnIndex) return null;
                    const color = entry.color ?? READING_NOTE_COLORS[index % READING_NOTE_COLORS.length];
                    const palette = getReadingNotePalette(color, isNight);
                    return (
                      <Pressable key={entry.id} accessibilityRole="button"
                        accessibilityLabel={`${preview}. Livro: ${book.title}`}
                        accessibilityHint="Abre esta memória para editar"
                        onPress={() => router.push({ pathname: '/(tabs)/diary/note', params: { bookId: book.id, entryId: entry.id, color } })}
                        style={({ pressed }) => [styles.tile, { backgroundColor: palette.surface, borderColor: palette.border }, pressed && controls.buttonPressed]}>
                        <Text numberOfLines={5} style={[styles.note, { color: palette.text }]}>{preview}</Text>
                        <StickerRow ids={entry.stickerIds} size={48} gap={8} scrapbook />
                        <Text numberOfLines={1} style={[styles.book, { color: palette.muted }]}>{book.title}</Text>
                      </Pressable>
                    );
                  })}
                  {notes.length % columnCount === columnIndex && (
                    <Pressable accessibilityRole="button"
                      onPress={() => router.push({ pathname: '/(tabs)/diary/note', params: { folderId: folder.id } })}
                      style={({ pressed }) => [styles.tile, styles.create, { backgroundColor: surface, borderColor: isNight ? darkTheme.border : colors.line }, pressed && controls.buttonPressed]}>
                      <Ionicons name="add" size={21} color={isNight ? darkTheme.selectionText : colors.sageDark} />
                      <Text style={[styles.createLabel, { color: isNight ? darkTheme.selectionText : colors.sageDark }]}>Nova memória</Text>
                    </Pressable>
                  )}
                </View>
              ))}
            </View>
          </>
        ) : <Text style={[styles.empty, { color: muted }]}>Coleção indisponível.</Text>}
      </ScrollView>
      {editing && folder && <CollectionEditor folder={folder} isNight={isNight} onClose={() => setEditing(false)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 20, paddingBottom: 28, gap: 12 },
  hero: { alignItems: 'center', padding: 22, gap: 8, borderRadius: radii.large, borderCurve: 'continuous' },
  title: { fontFamily: typography.editorial, fontSize: 30, textAlign: 'center' },
  grid: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  column: { flex: 1, gap: 11 },
  tile: { padding: 14, gap: 9, borderRadius: radii.large, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth },
  create: { minHeight: 104, alignItems: 'center', justifyContent: 'center', gap: 5, borderWidth: 1, borderStyle: 'dashed' },
  createLabel: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
  note: { fontFamily: typography.editorial, fontSize: 16, lineHeight: 22 },
  book: { fontSize: 12, lineHeight: 17 },
  empty: { textAlign: 'center', paddingVertical: 18 },
});
