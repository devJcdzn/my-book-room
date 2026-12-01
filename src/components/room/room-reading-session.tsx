import { useReadingClock } from '@/src/hooks/use-reading-clock';
import { skipTourStep, TourHint, TourSpotlight, tourTargetStyle, useTourStep } from '@/src/components/onboarding-tour';
import { readingTourTask, TOUR } from '@/src/utils/onboarding';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useIsFocused } from 'expo-router/react-navigation';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BookCover } from '@/src/components/book-cover';
import { LibrarySheet } from '@/src/components/library-sheet';
import { showAlert } from '@/src/components/app-dialog';
import { ReadingMemorySheet } from '@/src/components/reading-memory-sheet';
import { getReadingTimerElapsedMs, useLibraryStore } from '@/src/store/library-store';
import { colors, controls, darkTheme } from '@/src/theme';
import type { ReadingTimer } from '@/src/types/book';
import type { BookArtwork } from '@/src/types/book-artwork';

export function RoomReadingSession({ timer, isNight, bottom, top }: {
  timer: ReadingTimer; isNight: boolean; bottom: number; top: number;
}) {
  const focused = useIsFocused();
  const [sheet, setSheet] = useState<'details' | 'memory'>();
  const now = useReadingClock(focused && timer.phase === 'running');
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
  const tourStep = useTourStep();
  const guided = tourStep !== undefined && tourStep >= TOUR.start && tourStep < TOUR.goal
    && store.activeBookId === timer.bookId;
  const task = readingTourTask(tourStep ?? TOUR.pause, timer.phase);
  const guideAction = guided && (task.target === 'toggle' || task.target === 'memory' || task.target === 'finish') ? task.target : undefined;
  const toggle = timer.phase === 'running' ? store.pauseReadingTimer : store.resumeReadingTimer;
  const [targets, setTargets] = useState<Partial<Record<'toggle' | 'memory' | 'finish', number>>>({});
  return <>
    <View style={[styles.topActions, { top }]}>
      {action('Modo foco', 'expand-outline', openTimer, false, true)}
      {action('Cancelar sessão', 'close', () => confirmReadingSessionDiscard(store.discardReadingTimer), false, true)}
    </View>
    {focused && guided && !sheet && <View style={[styles.tourHint, { bottom: bottom + 70 }]}>
      <TourHint
        night={isNight}
        pointLeft={guideAction ? targets[guideAction] : undefined}
        title={task.title}
        text={task.text}
        tapTargetHint={
          timer.phase !== 'review' && tourStep !== TOUR.diary && task.target !== 'memory'
            ? 'Toque no botão destacado'
            : undefined
        }
        action={
          timer.phase === 'review'
            ? 'Revisar sessão'
            : tourStep === TOUR.diary
              ? 'Abrir Diário'
              : task.target === 'memory'
                ? 'Escrever memória'
                : undefined
        }
        onSkipStep={skipTourStep}
        onAction={
          timer.phase === 'review'
            ? openTimer
            : tourStep === TOUR.diary
              ? () => router.push({ pathname: '/book-journal', params: { bookId: timer.bookId } })
              : task.target === 'memory'
                ? () => setSheet('memory')
                : undefined
        }
      />
    </View>}
    <ReadingSessionDock isNight={isNight} bottom={bottom} bookId={timer.bookId} artwork={book?.artwork} title={timer.bookTitle} clock={clock}
      coverColor={timer.coverColor} coverUrl={timer.coverUrl} onDetails={() => setSheet('details')}
      running={timer.phase === 'running'} onToggle={timer.phase === 'review' ? undefined : toggle} guideAction={guideAction} onTargetLayout={(target, center) => setTargets(current => current[target] === center ? current : { ...current, [target]: center })}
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

export function ReadingSessionDock({ isNight, bottom, bookId, artwork, title, clock, coverColor, coverUrl, running, onToggle, onFinish, onDetails, onMemory, toggleLabel, guideAction, onTargetLayout }: {
  isNight: boolean; bottom?: number; bookId?: string; artwork?: BookArtwork; title: string; clock: string; coverColor: string; coverUrl?: string;
  running: boolean; onToggle?: () => void; onFinish?: () => void; onDetails?: () => void; onMemory?: () => void; toggleLabel?: string;
  guideAction?: 'toggle' | 'finish' | 'memory'; onTargetLayout?: (target: 'toggle' | 'finish' | 'memory', center: number) => void;
}) {
  const ink = isNight ? darkTheme.text : colors.ink;
  const paper = isNight ? darkTheme.surface : colors.paper;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const action = (label: string, icon: keyof typeof Ionicons.glyphMap, onPress?: () => void, primary = false, target?: 'toggle' | 'finish' | 'memory') => (
    <TourSpotlight active={Boolean(target && target === guideAction)} night={isNight}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={!onPress} onPress={onPress} onLayout={target ? event => onTargetLayout?.(target, event.nativeEvent.layout.x + event.nativeEvent.layout.width / 2) : undefined}
        style={({ pressed }) => [controls.iconButton, primary && { backgroundColor: isNight ? darkTheme.selection : colors.sageSoft },
          target === guideAction && tourTargetStyle(isNight),
          !onPress && controls.buttonDisabled, pressed && controls.buttonPressed]}>
        <Ionicons name={icon} size={18} color={primary ? (isNight ? darkTheme.selectionText : colors.sageDark) : ink} />
      </Pressable>
    </TourSpotlight>
  );
  const contents = <>
    <BookCover bookId={bookId} color={coverColor} coverUrl={coverUrl} artwork={artwork} style={styles.cover} />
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
      {action(toggleLabel ?? (running ? 'Pausar' : 'Continuar'), running ? 'pause' : 'play', onToggle, true, 'toggle')}
      {action('Finalizar', 'stop', onFinish, false, 'finish')}
      {onMemory && action('Nova memória', 'create-outline', onMemory, false, 'memory')}
    </View>
  );
}

const styles = StyleSheet.create({
  tourHint: { position: 'absolute', left: 14, right: 14 },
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
