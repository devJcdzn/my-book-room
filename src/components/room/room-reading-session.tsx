import { useReadingClock } from '@/src/hooks/use-reading-clock';
import { skipTourStep, TourHint, TourSpotlight, tourTargetStyle, useTourStep } from '@/src/components/onboarding-tour';
import { readingTourTask, TOUR } from '@/src/utils/onboarding';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useIsFocused } from 'expo-router/react-navigation';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { BookCover } from '@/src/components/book-cover';
import { LibrarySheet } from '@/src/components/library-sheet';
import { showAlert } from '@/src/components/app-dialog';
import { ReadingMemorySheet } from '@/src/components/reading-memory-sheet';
import { getReadingTimerElapsedMs, useLibraryStore } from '@/src/store/library-store';
import { useAppTheme } from '@/src/app-theme';
import { controls } from '@/src/theme';
import type { ReadingTimer } from '@/src/types/book';
import { gardenInk } from './garden-palette';

function SessionClock({ timer }: { timer: ReadingTimer }) {
  const focused = useIsFocused();
  const now = useReadingClock(focused && timer.phase === 'running');
  const seconds = Math.floor(getReadingTimerElapsedMs(timer, now) / 1000);
  const clock = [Math.floor(seconds / 60), seconds % 60].map(value => String(value).padStart(2, '0')).join(':');
  return <Text style={styles.clock} numberOfLines={1} adjustsFontSizeToFit>{clock}</Text>;
}

export function RoomReadingSession({ timer, bottom, top, onLayout }: {
  timer: ReadingTimer; bottom: number; top: number; onLayout: (event: LayoutChangeEvent) => void;
}) {
  const focused = useIsFocused();
  const [sheet, setSheet] = useState<'details' | 'memory'>();
  const { reading: palette, isNight } = useAppTheme();
  const { width, fontScale } = useWindowDimensions();
  const dockWidth = Math.min(width - 32, 440);
  const compact = dockWidth / fontScale < 320;
  const [dockHeight, setDockHeight] = useState(144);
  const book = useLibraryStore(state => state.books.find(item => item.id === timer.bookId));
  const max = Math.min(timer.totalPages, book?.totalPages ?? timer.totalPages);
  const { text: ink, surface: paper, muted } = palette;
  const store = useLibraryStore.getState();
  const action = (label: string, icon: keyof typeof Ionicons.glyphMap, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [controls.iconButton, styles.floating, { backgroundColor: paper, borderColor: palette.border }, pressed && controls.buttonPressed]}>
      <Ionicons name={icon} size={19} color={ink} />
    </Pressable>
  );
  const openTimer = () => router.push({ pathname: '/reading-timer', params: { fromRoom: '1' } });
  const tourStep = useTourStep();
  const guided = tourStep !== undefined && tourStep >= TOUR.start && tourStep < TOUR.goal
    && store.activeBookId === timer.bookId;
  const task = readingTourTask(tourStep ?? TOUR.memory, timer.phase);
  const guideAction = guided && (task.target === 'memory' || task.target === 'finish') ? task.target : undefined;
  const toggle = timer.phase === 'running' ? store.pauseReadingTimer : store.resumeReadingTimer;
  const reviewing = timer.phase === 'review';
  const running = timer.phase === 'running';
  const [targets, setTargets] = useState<Partial<Record<'memory' | 'finish', number>>>({});
  const button = (target: 'toggle' | 'finish' | 'memory', label: string, icon: keyof typeof Ionicons.glyphMap, onPress: () => void) => {
    const primary = target === 'memory';
    const highlighted = target === guideAction;
    const color = primary ? paper : ink;
    return (
      <View style={primary ? styles.note : undefined}
        onLayout={guided && target !== 'toggle' ? ({ nativeEvent: { layout } }) => {
          const center = layout.x + layout.width / 2 + 14;
          setTargets(current => current[target] === center ? current : { ...current, [target]: center });
        } : undefined}>
        <TourSpotlight active={highlighted} night={isNight} style={{ alignItems: 'stretch' }}>
          <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
            style={({ pressed }) => [styles.control, { backgroundColor: primary ? gardenInk.play : palette.surfaceAlt },
              highlighted && tourTargetStyle(isNight), pressed && controls.buttonPressed]}>
            <Ionicons name={icon} size={20} color={color} />
            {(primary || (reviewing && target === 'finish' && !compact)) && <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.label, { color }]}>{label}</Text>}
          </Pressable>
        </TourSpotlight>
      </View>
    );
  };
  return <>
    <View style={[styles.topActions, { top }]}>
      {action('Modo foco', 'expand-outline', openTimer)}
      {action('Cancelar sessão', 'close', () => confirmReadingSessionDiscard(store.discardReadingTimer))}
    </View>
    {focused && guided && !sheet && <View style={[styles.tourHint, { bottom: bottom + dockHeight + 10, width: dockWidth }]}>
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
    <View style={[styles.dock, { bottom, width: dockWidth, backgroundColor: paper, borderColor: palette.border }]}
      onLayout={event => { setDockHeight(event.nativeEvent.layout.height); onLayout(event); }}>
      <Pressable accessibilityRole="button" accessibilityHint="Abre os detalhes da leitura" onPress={() => setSheet('details')}
        style={({ pressed }) => [styles.book, pressed && controls.buttonPressed]}>
        <BookCover bookId={timer.bookId} color={timer.coverColor} coverUrl={timer.coverUrl} artwork={book?.artwork} style={styles.cover} />
        <View style={styles.copy}>
          <Text numberOfLines={2} style={[styles.title, { color: ink }]}>{timer.bookTitle}</Text>
          <Text numberOfLines={1} style={[styles.page, { color: muted }]}>
            {reviewing ? 'Em revisão' : !running ? 'Pausada' : timer.startingPercent !== undefined ? `${timer.startingPercent}%` : 'Pág. ' + (book?.currentPage ?? timer.startingPage) + (max ? ' de ' + max : '')}
          </Text>
        </View>
        <SessionClock timer={timer} />
      </Pressable>
      <View style={styles.actions}>
        {book && button('memory', 'Anotar', 'create-outline', () => setSheet('memory'))}
        {button('toggle', running ? 'Pausar' : 'Retomar', running ? 'pause' : 'play', toggle)}
        {button('finish', reviewing ? 'Revisar' : 'Finalizar', reviewing ? 'checkmark' : 'stop', () => {
          if (!reviewing) store.finishReadingTimer();
          openTimer();
        })}
      </View>
    </View>
    <LibrarySheet title="Detalhes da leitura" visible={sheet === 'details'} height={360}
      onClose={() => setSheet(undefined)} backgroundColor={paper} textColor={ink} mutedColor={muted}>
      <Text style={{ color: ink }}>{timer.bookTitle}</Text>
      <Text style={{ color: muted, marginVertical: 8 }}>{timer.startingPercent !== undefined ? `${timer.startingPercent}%` : `Página ${book?.currentPage ?? timer.startingPage} de ${max}`}</Text>
      {book?.readingEntries?.slice(-5).reverse().map(entry => <Text key={entry.id} style={{ color: ink, marginBottom: 8 }}>{entry.text}</Text>)}
    </LibrarySheet>
    {book && <ReadingMemorySheet bookId={book.id} visible={sheet === 'memory'} isNight={isNight} onClose={() => setSheet(undefined)} />}
  </>;
}

const styles = StyleSheet.create({
  tourHint: { position: 'absolute', alignSelf: 'center' },
  topActions: { position: 'absolute', right: 16, flexDirection: 'row', gap: 8 },
  floating: { borderWidth: StyleSheet.hairlineWidth },
  dock: { position: 'absolute', alignSelf: 'center', padding: 14, gap: 14, borderRadius: 28, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth },
  book: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  copy: { flex: 1, minWidth: 0, gap: 4 },
  cover: { width: 38, height: 56, borderRadius: 5 },
  title: { fontSize: 16, fontWeight: '600' },
  page: { fontSize: 14 },
  clock: { color: gardenInk.text, fontSize: 24, fontWeight: '500', fontVariant: ['tabular-nums'], maxWidth: '35%' },
  actions: { flexDirection: 'row', gap: 10, justifyContent: 'center', alignItems: 'center' },
  note: { flex: 1 },
  control: { minHeight: 48, minWidth: 48, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 28 },
  label: { fontSize: 16, fontWeight: '600', flexShrink: 1 },
});

export function confirmReadingSessionDiscard(onDiscard: () => void) {
  showAlert('Excluir sessão?', 'O tempo desta sessão não será registrado.', [
    { text: 'Manter sessão', style: 'cancel' },
    { text: 'Excluir sessão', style: 'destructive', onPress: onDiscard },
  ], { cancelable: true });
}
