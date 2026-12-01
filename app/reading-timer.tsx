import { readingSessionNative } from '@/src/services/reading-session-native';
import { useReadingClock } from '@/src/hooks/use-reading-clock';
import { skipTourStep, TourHint, tourTargetStyle, useTourStep } from '@/src/components/onboarding-tour';
import { readingTourTask, TOUR } from '@/src/utils/onboarding';
import { useCollectionPurchases } from '@/src/services/collection-access';
import { SessionPageReview } from '@/src/components/session-page-review';
import { goalSessionFeedback } from '@/src/utils/reading-goal';
import { FormScrollView } from '@/src/components/form-scroll-view';
import { ReadingMemorySheet } from '@/src/components/reading-memory-sheet';
import { showSaveFailure, showSaveFeedback } from '@/src/components/save-feedback';
import { AppTextInput } from '@/src/components/app-text-input';
import { showAlert } from '@/src/components/app-dialog';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/src/components/book-cover';
import { resolveAmbience } from '@/src/types/ambience';
import { useLibraryStore, getReadingTimerElapsedMs } from '@/src/store/library-store';
import { controls, colors, radii, typography } from '@/src/theme';
import { formatReadingDuration, getReadingControlsPalette } from '@/src/utils/reading-session';

export default function ReadingTimerScreen() {
  const { fromRoom, sessionId } = useLocalSearchParams<{ fromRoom?: string; sessionId?: string }>();
  const insets = useSafeAreaInsets();
  const timer = useLibraryStore((state) => state.activeReadingTimer);
  const books = useLibraryStore((state) => state.books);
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);
  const pauseTimer = useLibraryStore((state) => state.pauseReadingTimer);
  const resumeTimer = useLibraryStore((state) => state.resumeReadingTimer);
  const finishTimer = useLibraryStore((state) => state.finishReadingTimer);
  const discardTimer = useLibraryStore((state) => state.discardReadingTimer);
  const tourStep = useTourStep();
  const task = readingTourTask(tourStep ?? TOUR.pause, timer?.phase ?? 'running');
  const guided = tourStep !== undefined && tourStep >= TOUR.start && tourStep < TOUR.goal;
  const saveSession = useLibraryStore((state) => state.saveReadingSession);
  const isNight = resolveAmbience(ambienceMode) === 'night';
  const palette = getReadingControlsPalette(isNight);
  const fieldBackground = palette.surface;
  const fieldBorder = palette.border;
  const fieldPlaceholder = palette.muted;
  const now = useReadingClock(timer?.phase === 'running');
  const [isNoteVisible, setNoteVisible] = useState(false);
  const [sessionName, setSessionName] = useState('');
  const [description, setDescription] = useState('');
  const [endingPageDraft, setEndingPageDraft] = useState<{ timerId: string; value: string }>();
  const [savedSessionId, setSavedSessionId] = useState<string>();
  const [allowExit, setAllowExit] = useState(false);
  const pendingExit = useRef<(() => void) | undefined>(undefined);
  const navigation = useNavigation();
  const endingPage = timer?.phase === 'review'
    ? endingPageDraft?.timerId === timer.id ? endingPageDraft.value : String(timer.startingPage)
    : '';
  const timerId = timer?.id;
  useEffect(() => {
    if (sessionId && timerId && timerId !== sessionId) router.replace('/(tabs)');
  }, [sessionId, timerId]);

  useEffect(() => {
    if (!timer || timer.phase !== 'review') return;
    try { readingSessionNative()?.acknowledgeReview(useLibraryStore.persist.getOptions().name!, timer.id); }
    catch { /* Keep the handoff pending if local storage is temporarily unavailable. */ }
  }, [timer]);

  const returnToTimer = () => {
    pauseTimer();
  };

  const confirmExitSession = (onExit: () => void) => {
    showAlert(
      'Leitura em andamento',
      'Você pode pausar e retomar pela mesa sem perder a sessão.',
      [
        { text: 'Continuar lendo', style: 'cancel', onPress: resumeTimer },
        {
          text: 'Pausar e voltar',
          onPress: () => {
            pendingExit.current = onExit;
            pauseTimer();
            setAllowExit(true);
          },
        },
        {
          text: 'Excluir sessão',
          style: 'destructive',
          onPress: () => {
            pendingExit.current = onExit;
            discardTimer();
            setAllowExit(true);
          },
        },
      ],
      { cancelable: true },
    );
  };

  usePreventRemove(Boolean(timer) && !allowExit && !fromRoom, ({ data }) => {
    if (timer?.phase === 'review') {
      returnToTimer();
      return;
    }
    confirmExitSession(() => navigation.dispatch(data.action));
  });

  useEffect(() => {
    if (savedSessionId) {
      router.replace({ pathname: '/reading-session', params: { sessionId: savedSessionId } });
      return;
    }
    if (allowExit) {
      const exit = pendingExit.current;
      pendingExit.current = undefined;
      exit?.();
      return;
    }
    if (!timer) router.replace('/');
  }, [allowExit, savedSessionId, timer]);

  if (!timer) return <View style={styles.loading} />;

  const book = books.find((item) => item.id === timer.bookId);
  const totalPages = timer.totalPages;
  const parsedEndingPage = endingPage.trim() ? Number(endingPage) : Number.NaN;
  const isPageValid = Number.isInteger(parsedEndingPage)
    && parsedEndingPage >= timer.startingPage && parsedEndingPage <= totalPages;
  const pagesRead = isPageValid ? parsedEndingPage - timer.startingPage : 0;
  const elapsedMilliseconds = timer.phase === 'running' && now > 0
    ? getReadingTimerElapsedMs(timer, now)
    : timer.elapsedMs;
  const elapsedSeconds = Math.floor(elapsedMilliseconds / 1000);
  const progress = totalPages > 0 ? timer.startingPage / totalPages : 0;

  const saveReading = () => {
    if (!isPageValid || !sessionName.trim()) return;
    const before = useLibraryStore.getState();
    const session = saveSession({ name: sessionName, description, endingPage: parsedEndingPage });
    if (!session) {
      showSaveFailure('Não foi possível salvar a leitura. Confira a página final e tente salvar novamente.');
      return;
    }
    if (Platform.OS === 'ios') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showSaveFeedback(goalSessionFeedback(before.profile, before.readingSessions, useLibraryStore.getState().readingSessions, session.readingDate, useCollectionPurchases.getState().plus));
    setSavedSessionId(session.id);
  };

  const closeTimer = () => {
    if (fromRoom) {
      if (timer.phase === 'review') returnToTimer();
      router.back();
      return;
    }
    if (timer.phase === 'review') {
      returnToTimer();
      return;
    }
    confirmExitSession(() => {
      if (navigation.canGoBack()) router.back();
      else router.replace('/');
    });
  };

  const edgeBack = Gesture.Pan()
    .enabled(Platform.OS === 'ios' && !allowExit && !savedSessionId && !isNoteVisible)
    .hitSlop({ left: 0, width: 24 })
    .activeOffsetX(12)
    .failOffsetY([-16, 16])
    .maxPointers(1)
    .runOnJS(true)
    // eslint-disable-next-line react-hooks/refs -- Gesture Handler calls this callback after the swipe ends.
    .onEnd((event, success) => {
      if (success && (event.translationX >= 52 || (event.translationX >= 20 && event.velocityX >= 550))) {
        closeTimer();
      }
    });

  const guide = guided ? <TourHint night={isNight} title={task.title} text={task.text}
    tapTargetHint={task.target !== 'diary' && task.target !== 'memory' && task.target !== 'save' ? 'Toque no botão destacado' : undefined}
    action={task.target === 'diary' ? 'Abrir Diário' : task.target === 'memory' ? 'Escrever memória' : undefined}
    onAction={task.target === 'diary' ? () => router.push({ pathname: '/book-journal', params: { bookId: timer.bookId } })
      : task.target === 'memory' ? () => setNoteVisible(true) : undefined}
    onSkipStep={skipTourStep} /> : null;

  const content = (
    <View style={[styles.screen, { backgroundColor: palette.background, paddingTop: insets.top + 10 }]}>
      <StatusBar style={isNight ? 'light' : 'dark'} />
      <View style={styles.header}>
        <Pressable accessibilityLabel="Voltar" accessibilityRole="button" hitSlop={10} onPress={closeTimer} style={styles.backButton}>
          <Ionicons color={palette.text} name="chevron-back" size={24} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: palette.text }]}>{timer.phase === 'review' ? 'Salvar sessão' : 'Leitura'}</Text>
        {timer.phase === 'review' ? <View style={styles.headerSpacer} /> : (
          <Pressable
            accessibilityLabel="Adicionar memória rápida"
            accessibilityRole="button"
            disabled={!book}
            onPress={() => setNoteVisible(true)}
            style={({ pressed }) => [styles.noteButton, guided && task.target === 'memory' && tourTargetStyle(isNight), { backgroundColor: fieldBackground, borderColor: fieldBorder }, !book && styles.disabled, pressed && styles.pressed]}
          >
            <Ionicons color={palette.accent} name="create-outline" size={21} />
          </Pressable>
        )}
      </View>

      {timer.phase === 'review' ? (
        <KeyboardAvoidingView behavior={Platform.OS === 'android' ? 'height' : undefined} style={styles.reviewKeyboard}>
          <FormScrollView
            automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
            contentContainerStyle={[styles.reviewContent, { paddingBottom: insets.bottom + 24 }]}
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {guided && <TourHint night={isNight} title={task.title} text={task.text} onSkipStep={skipTourStep} />}
            <BookIdentity timer={timer} palette={palette} compact />
            <View style={[styles.bookStats, { backgroundColor: palette.surface }]}>
              <View style={styles.bookStat}>
                <Text style={[styles.statLabel, { color: palette.muted }]}>Tempo cronometrado</Text>
                <Text style={[styles.statValue, { color: palette.text }]}>{formatReadingDuration(elapsedSeconds)}</Text>
              </View>
              <View style={[styles.bookStat, { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: palette.border }]}>
                <Text style={[styles.statLabel, { color: palette.muted }]}>Páginas lidas</Text>
                <Text style={[styles.statValue, { color: palette.text }]}>{isPageValid ? pagesRead : '—'}</Text>
              </View>
            </View>

            <SessionPageReview startingPage={timer.startingPage} totalPages={totalPages} endingPage={endingPage}
              onChange={value => setEndingPageDraft({ timerId: timer.id, value })} isNight={isNight} />

            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: palette.text }]}>Nome da sessão</Text>
              <AppTextInput
                accessibilityLabel="Nome da sessão"
                keyboardAppearance={isNight ? 'dark' : 'light'}
                maxLength={80}
                onChangeText={setSessionName}
                onSubmitEditing={() => Keyboard.dismiss()}
                placeholder="Ex.: Antes de dormir"
                placeholderTextColor={fieldPlaceholder}
                returnKeyType="done"
                style={[styles.input, { backgroundColor: palette.surfaceAlt, borderColor: palette.border, color: palette.text }]}
                value={sessionName}
              />
            </View>

            <View style={styles.fieldGroup}>
              <View style={styles.pageHeading}>
                <Text style={[styles.fieldLabel, { color: palette.text }]}>Sobre esta leitura</Text>
                <Text style={[styles.pageRange, { color: palette.muted }]}>Opcional</Text>
              </View>
              <AppTextInput
                accessibilityLabel="Descrição opcional da sessão"
                keyboardAppearance={isNight ? 'dark' : 'light'}
                maxLength={500}
                multiline
                onChangeText={setDescription}
                placeholder="Uma impressão sobre esta sessão…"
                placeholderTextColor={fieldPlaceholder}
                selectionColor={palette.accent}
                style={[styles.input, styles.descriptionInput, { backgroundColor: palette.surfaceAlt, borderColor: palette.border, color: palette.text }]}
                textAlignVertical="top"
                value={description}
              />
              <Text style={[styles.characterCount, { color: palette.muted }]}>{description.length}/500</Text>
            </View>

            <Pressable
              accessibilityRole="button"
              disabled={!sessionName.trim() || !isPageValid}
              onPress={saveReading}
              style={({ pressed }) => [styles.primaryButton, guided && tourTargetStyle(isNight), { backgroundColor: palette.action }, (!sessionName.trim() || !isPageValid) && styles.disabled, pressed && styles.pressed]}
            >
              <Text style={[styles.primaryButtonText, { color: palette.actionText }]}>Salvar sessão</Text>
            </Pressable>
          </FormScrollView>
        </KeyboardAvoidingView>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.timerContent, { paddingBottom: insets.bottom + 24 }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.bookProgressSection}>
            <BookIdentity timer={timer} palette={palette} compact={guided} />
            <View style={[styles.progressSection, { backgroundColor: palette.surface }]}>
              <View style={[styles.progressTrack, { backgroundColor: fieldBorder }]}>
                <View style={[styles.progressFill, { width: `${Math.round(progress * 100)}%`, backgroundColor: palette.accent }]} />
              </View>
              <View style={styles.progressInfo}>
                <Text style={[styles.progressPercent, { color: palette.accent }]}>{Math.round(progress * 100)}%</Text>
                <Text style={[styles.progressPages, { color: palette.muted }]}>{timer.startingPage} de {totalPages} páginas</Text>
              </View>
            </View>
          </View>

          <View style={[styles.timerDisplay, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[styles.timerCaption, { color: palette.muted }]}>
              {timer.phase === 'paused' ? 'Leitura pausada' : 'Seu tempo de leitura'}
            </Text>
            <Text adjustsFontSizeToFit minimumFontScale={0.5} numberOfLines={1} style={[styles.timerValue, { color: palette.text }]}>{formatReadingDuration(elapsedSeconds)}</Text>
          </View>

          <View style={{ gap: 12 }}>
            {guide}
            <View style={styles.timerActions}>
              <Pressable
                accessibilityRole="button"
                onPress={timer.phase === 'running' ? pauseTimer : resumeTimer}
                style={({ pressed }) => [styles.primaryButton, styles.timerActionButton, guided && task.target === 'toggle' && tourTargetStyle(isNight), { backgroundColor: palette.action }, pressed && styles.pressed]}
              >
                <Ionicons color={palette.actionText} name={timer.phase === 'running' ? 'pause' : 'play'} size={18} />
                <Text style={[styles.primaryButtonText, styles.timerActionText, { color: palette.actionText }]}>{timer.phase === 'running' ? 'Pausar' : 'Continuar'}</Text>
              </Pressable>
              <Pressable
                accessibilityLabel="Encerrar leitura e revisar sessão"
                accessibilityRole="button"
                onPress={finishTimer}
                style={({ pressed }) => [styles.primaryButton, styles.timerActionButton, guided && task.target === 'finish' && tourTargetStyle(isNight), { backgroundColor: palette.selection }, pressed && styles.pressed]}
              >
                <Ionicons name="stop" size={16} color={palette.accent} accessible={false} />
                <Text style={[styles.primaryButtonText, styles.timerActionText, { color: palette.accent }]}>Finalizar</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      )}

      {book && <ReadingMemorySheet bookId={book.id} visible={isNoteVisible} isNight={isNight}
        onClose={() => setNoteVisible(false)} />}
    </View>
  );

  return Platform.OS === 'ios' ? <GestureDetector gesture={edgeBack}>{content}</GestureDetector> : content;
}

function BookIdentity({ timer, palette, compact = false }: {
  timer: NonNullable<ReturnType<typeof useLibraryStore.getState>['activeReadingTimer']>;
  palette: ReturnType<typeof getReadingControlsPalette>;
  compact?: boolean;
}) {
  return (
    <View style={[styles.bookIdentity, compact && styles.compactIdentity]}>
      <BookCover bookId={timer.bookId} color={timer.coverColor} coverUrl={timer.coverUrl} style={[styles.cover, compact && styles.compactCover]}>
        <Ionicons name="book-outline" color={colors.paper} size={compact ? 23 : 32} accessible={false} />
      </BookCover>
      <View style={[styles.identityCopy, compact && styles.compactIdentityCopy]}>
        <Text numberOfLines={compact ? 3 : 2} style={[styles.bookTitle, { color: palette.text }, compact && styles.compactBookTitle]}>{timer.bookTitle}</Text>
        <Text numberOfLines={1} style={[styles.bookAuthor, { color: palette.muted }, compact && styles.compactAuthor]}>{timer.bookAuthor}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  loading: { flex: 1, backgroundColor: colors.cream },
  header: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 },
  backButton: { ...controls.iconButton },
  headerTitle: { fontFamily: typography.editorial, fontSize: 22 },
  headerSpacer: { width: 44 },
  timerContent: { flexGrow: 1, justifyContent: 'space-between', gap: 18, paddingHorizontal: 24, paddingTop: 18 },
  bookProgressSection: { alignItems: 'center', gap: 23 },
  bookIdentity: { alignItems: 'center', gap: 7 },
  compactIdentity: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  identityCopy: { alignItems: 'center', gap: 5 },
  compactIdentityCopy: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  compactAuthor: { textAlign: 'left', fontSize: 13 },
  cover: { width: 120, height: 180, marginBottom: 3, borderRadius: radii.small, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  compactCover: { width: 96, height: 144 },
  bookTitle: { maxWidth: '90%', fontFamily: typography.editorial, fontSize: 20, lineHeight: 26, textAlign: 'center' },
  compactBookTitle: { maxWidth: '100%', fontSize: 25, lineHeight: 30, textAlign: 'left' },
  bookAuthor: { fontSize: 13, textAlign: 'center' },
  progressSection: { width: '100%', gap: 12, padding: 16, borderRadius: 18 },
  progressTrack: { height: 10, overflow: 'hidden', borderRadius: radii.full },
  progressFill: { height: '100%', borderRadius: radii.full },
  progressInfo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  progressPercent: { fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
  progressPages: { fontSize: 14 },
  timerDisplay: { flex: 1, minHeight: 150, alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: radii.large, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth },
  timerValue: { width: '100%', textAlign: 'center', fontFamily: typography.editorial, fontSize: 88, lineHeight: 106, fontVariant: ['tabular-nums'], letterSpacing: -3 },
  timerCaption: { fontSize: 14, fontWeight: '600' },
  timerActions: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 10 },
  noteButton: { ...controls.iconButton, borderWidth: 1 },
  timerActionButton: { flex: 1, flexDirection: 'row', gap: 8, paddingHorizontal: 8 },
  timerActionText: { fontSize: 15, flexShrink: 1, textAlign: 'center' },
  primaryButton: { ...controls.button },
  primaryButtonText: { ...controls.buttonText },
  reviewContent: { gap: 16, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
  reviewKeyboard: { flex: 1 },
  bookStats: { flexDirection: 'row', borderRadius: 18, paddingVertical: 14 },
  bookStat: { flex: 1, alignItems: 'center', gap: 5, paddingHorizontal: 4 },
  statLabel: { fontSize: 11, textAlign: 'center' },
  statValue: { fontFamily: typography.editorial, fontSize: 25, fontVariant: ['tabular-nums'] },
  characterCount: { fontSize: 11, textAlign: 'right' },
  fieldGroup: { gap: 10 },
  fieldLabel: { fontFamily: typography.editorial, fontSize: 18, lineHeight: 24 },
  input: { ...controls.input },
  descriptionInput: { minHeight: 100, lineHeight: 23 },
  pageHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  pageRange: { fontSize: 12 },
  disabled: controls.buttonDisabled,
  pressed: controls.buttonPressed,
});
