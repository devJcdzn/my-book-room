import { useAppTheme } from '@/src/app-theme';
import { useState } from 'react';
import { showAlert } from '@/src/components/app-dialog';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { ScreenHeader } from '@/src/components/screen-header';
import { DiaryEntryForm } from '@/src/components/diary-entry-form';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, controls, getReadingNotePalette } from '@/src/theme';
import { READING_NOTE_COLORS } from '@/src/utils/reading-note';

export default function DiaryNoteScreen() {
  const { isNight: appIsNight } = useAppTheme();
  const { bookId, entryId, color, folderId } = useLocalSearchParams<{ bookId?: string; entryId?: string; color?: string; folderId?: string }>();
  const books = useLibraryStore((state) => state.books);
  const removeEntry = useLibraryStore((state) => state.removeReadingEntry);
  const entryBook = entryId ? books.find(book => book.readingEntries?.some(item => item.id === entryId)) : undefined;
  const entry = entryBook?.readingEntries?.find(item => item.id === entryId);
  const routeColor = READING_NOTE_COLORS.includes(color as typeof READING_NOTE_COLORS[number]) ? color : undefined;
  const initialColor = entry?.color ?? routeColor ?? READING_NOTE_COLORS[0];
  const [previewColor, setPreviewColor] = useState<{ key: string; color: string }>();
  const noteKey = entryId ?? "new-note";
  const notePalette = getReadingNotePalette(previewColor?.key === noteKey ? previewColor.color : initialColor);
  const background = notePalette.surface;
  const danger = colors.danger;

  const handleDelete = () => {
    if (!entryId || !entryBook) return;
    showAlert('Excluir memória', 'Esta memória será removida do seu diário.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Excluir', style: 'destructive', onPress: () => {
        removeEntry(entryBook.id, entryId);
        router.back();
      } },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: background }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader
        title={entryId ? 'Editar memória' : 'Nova memória'}
        isNight={appIsNight}
        titleColor={notePalette.text}
        ornamentColor={{ line: notePalette.border, dot: notePalette.accent }}
        onBack={() => router.canGoBack() ? router.back() : router.replace('/diary')}
        right={entryId ? (
          <Pressable accessibilityLabel="Excluir memória" accessibilityRole="button" onPress={handleDelete} style={styles.deleteButton}>
            <Ionicons color={danger} name="trash-outline" size={21} />
          </Pressable>
        ) : undefined}
      />
      <StatusBar style="dark" />
      <DiaryEntryForm
        key={entryId ?? 'new-note'}
        bookId={bookId}
        entryId={entryId}
        folderId={folderId}
        initialColor={initialColor}
        onPageColorChange={(color) => setPreviewColor({ key: noteKey, color })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  deleteButton: { ...controls.iconButton },
});
