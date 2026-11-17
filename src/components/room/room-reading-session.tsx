import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useIsFocused } from 'expo-router/react-navigation';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BookCover } from '@/src/components/book-cover';
import { LibrarySheet } from '@/src/components/library-sheet';
import { showAlert } from '@/src/components/app-dialog';
import { ReadingMemorySheet } from '@/src/components/reading-memory-sheet';
import { getReadingTimerElapsedMs, useLibraryStore } from '@/src/store/library-store';
import { colors, controls, darkTheme } from '@/src/theme';
import type { ReadingTimer } from '@/src/types/book';

export function RoomReadingSession({ timer, isNight, bottom, top }: {
  timer: ReadingTimer; isNight: boolean; bottom: number; top: number;
}) {
  const focused = useIsFocused();
  const [sheet, setSheet] = useState<'details' | 'memory'>();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!focused || timer.phase !== 'running') return;
    const tick = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(tick);
  }, [focused, timer.phase]);
  const book = useLibraryStore(state => state.books.find(item => item.id === timer.bookId));
  const max = Math.min(timer.totalPages, book?.totalPages ?? timer.totalPages);
  const seconds = Math.floor(getReadingTimerElapsedMs(timer, now) / 1000);
  const clock = [Math.floor(seconds / 60), seconds % 60].map(value => String(value).padStart(2, '0')).join(':');
  const ink = isNight ? darkTheme.text : colors.ink;
  const paper = isNight ? darkTheme.surface : colors.paper;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const store = useLibraryStore.getState();
  const action = (label: string, icon: keyof typeof Ionicons.glyphMap, onPress: () => void, primary = false, floating = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [controls.iconButton, floating && { backgroundColor: paper, borderColor: isNight ? darkTheme.border : colors.line, borderWidth: StyleSheet.hairlineWidth }, primary && { backgroundColor: isNight ? darkTheme.selection : colors.sageSoft }, pressed && controls.buttonPressed]}>
      <Ionicons name={icon} size={18} color={primary ? (isNight ? darkTheme.selectionText : colors.sageDark) : ink} />
    </Pressable>
  );
  const openTimer = () => router.push({ pathname: '/reading-timer', params: { fromRoom: '1' } });
  return <>
    <View style={[styles.topActions, { top }]}>
      {action('Modo foco', 'expand-outline', openTimer, false, true)}
      {action('Cancelar sessão', 'close', () => confirmReadingSessionDiscard(store.discardReadingTimer), false, true)}
    </View>
    <ReadingSessionDock isNight={isNight} bottom={bottom} title={timer.bookTitle} clock={clock}
      coverColor={timer.coverColor} coverUrl={timer.coverUrl} onDetails={() => setSheet('details')}
      running={timer.phase === 'running'} onToggle={timer.phase === 'running' ? store.pauseReadingTimer : store.resumeReadingTimer}
      onFinish={() => { store.finishReadingTimer(); openTimer(); }} onMemory={() => setSheet('memory')} />
    <LibrarySheet title="Detalhes da leitura" visible={sheet === 'details'} height={360}
      onClose={() => setSheet(undefined)} backgroundColor={paper} textColor={ink} mutedColor={muted}>
      <Text style={{ color: ink }}>{timer.bookTitle}</Text>
      <Text style={{ color: muted, marginVertical: 8 }}>Página {book?.currentPage ?? timer.startingPage} de {max}</Text>
      {book?.readingEntries?.slice(-5).reverse().map(entry => <Text key={entry.id} style={{ color: ink, marginBottom: 8 }}>{entry.text}</Text>)}
    </LibrarySheet>
    {book && <ReadingMemorySheet bookId={book.id} visible={sheet === 'memory'} isNight={isNight} onClose={() => setSheet(undefined)} />}
  </>;
}

export function ReadingSessionDock({ isNight, bottom, title, clock, coverColor, coverUrl, running, onToggle, onFinish, onDetails, onMemory, toggleLabel }: {
  isNight: boolean; bottom?: number; title: string; clock: string; coverColor: string; coverUrl?: string;
  running: boolean; onToggle?: () => void; onFinish?: () => void; onDetails?: () => void; onMemory?: () => void; toggleLabel?: string;
}) {
  const ink = isNight ? darkTheme.text : colors.ink;
  const paper = isNight ? darkTheme.surface : colors.paper;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const action = (label: string, icon: keyof typeof Ionicons.glyphMap, onPress?: () => void, primary = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={!onPress} onPress={onPress}
      style={({ pressed }) => [controls.iconButton, primary && { backgroundColor: isNight ? darkTheme.selection : colors.sageSoft },
        !onPress && controls.buttonDisabled, pressed && controls.buttonPressed]}>
      <Ionicons name={icon} size={18} color={primary ? (isNight ? darkTheme.selectionText : colors.sageDark) : ink} />
    </Pressable>
  );
  const contents = <>
    <BookCover color={coverColor} coverUrl={coverUrl} style={styles.cover} />
    <View style={styles.copy}>
      <Text numberOfLines={1} style={{ color: ink, fontWeight: '600' }}>{title}</Text>
      <Text style={{ color: muted, fontVariant: ['tabular-nums'] }}>{clock}</Text>
    </View>
  </>;
  return (
    <View style={[styles.dock, bottom !== undefined && { position: 'absolute', left: 14, right: 14, bottom },
      { backgroundColor: paper, borderColor: isNight ? darkTheme.border : colors.line }]}>
      {onDetails ? <Pressable accessibilityRole="button" accessibilityLabel="Detalhes da leitura" style={styles.book} onPress={onDetails}>
        {contents}
      </Pressable> : <View style={styles.book}>{contents}</View>}
      {action(toggleLabel ?? (running ? 'Pausar' : 'Continuar'), running ? 'pause' : 'play', onToggle, true)}
      {action('Finalizar', 'stop', onFinish)}
      {onMemory && action('Nova memória', 'create-outline', onMemory)}
    </View>
  );
}

const styles = StyleSheet.create({
  topActions: { position: 'absolute', right: 14, flexDirection: 'row', gap: 8 },
  dock: { flexDirection: 'row', alignItems: 'center', padding: 6, borderRadius: 24, borderWidth: StyleSheet.hairlineWidth },
  book: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 4, minHeight: 44 },
  copy: { flex: 1, minWidth: 0 },
  cover: { width: 28, height: 42, borderRadius: 4 },
});

export function confirmReadingSessionDiscard(onDiscard: () => void) {
  showAlert('Excluir sessão?', 'O tempo desta sessão não será registrado.', [
    { text: 'Manter sessão', style: 'cancel' },
    { text: 'Excluir sessão', style: 'destructive', onPress: onDiscard },
  ], { cancelable: true });
}
