import { useAppTheme, makeThemeStyles } from '@/src/app-theme';
import { postSession } from '@/src/services/community';
import { readingSessionNative } from '@/src/services/reading-session-native';
import { useReadingClock } from '@/src/hooks/use-reading-clock';
import { skipTourStep, TourHint, tourTargetStyle, useTourStep } from '@/src/components/onboarding-tour';
import { readingTourTask, TOUR } from '@/src/utils/onboarding';
import { useCollectionPurchases } from '@/src/services/collection-access';
import { hasPlusAccess } from '@/src/config/features';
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
import { useCallback, useEffect, useRef, useState } from 'react';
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
import { useLibraryStore, getReadingTimerElapsedMs } from '@/src/store/library-store';
import { controls, radii, typography } from '@/src/theme';
import { formatReadingDuration, getReadingControlsPalette, suggestedSessionName } from '@/src/utils/reading-session';

export default function ReadingTimerScreen() {
  const styles = useStyles();
  const { fromRoom, sessionId } = useLocalSearchParams<{ fromRoom?: string; sessionId?: string }>();
  const insets = useSafeAreaInsets();
  const timer = useLibraryStore((state) => state.activeReadingTimer);
  const books = useLibraryStore((state) => state.books);
  const pauseTimer = useLibraryStore((state) => state.pauseReadingTimer);
  const resumeTimer = useLibraryStore((state) => state.resumeReadingTimer);
  const finishTimer = useLibraryStore((state) => state.finishReadingTimer);
  const discardTimer = useLibraryStore((state) => state.discardReadingTimer);
  const tourStep = useTourStep();
  const task = readingTourTask(tourStep ?? TOUR.pause, timer?.phase ?? 'running');
  const guided = tourStep !== undefined && tourStep >= TOUR.start && tourStep < TOUR.goal;
  const saveSession = useLibraryStore((state) => state.saveReadingSession);
  const { isNight, reading: palette, colors } = useAppTheme();
  const fieldBackground = palette.surface;
  const fieldBorder = palette.border;
  const fieldPlaceholder = palette.muted;
  const now = useReadingClock(timer?.phase === 'running');
  const [isNoteVisible, setNoteVisible] = useState(false);
  const closeNote = useCallback(() => setNoteVisible(false), []);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [nameDraft, setNameDraft] = useState<string>();
  const [descriptionOpen, setDescriptionOpen] = useState(false);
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
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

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
  const totalPages = Math.min(timer.totalPages, book?.totalPages ?? timer.totalPages);
  const suggestedName = suggestedSessionName(timer.startedAt);
  const sessionName = nameDraft?.trim() || suggestedName;
  const parsedEndingPage = endingPage.trim() ? Number(endingPage) : Number.NaN;
  const isPageValid = Number.isInteger(parsedEndingPage)
    && parsedEndingPage >= timer.startingPage && parsedEndingPage <= totalPages;
  const elapsedMilliseconds = timer.phase === 'running' && now > 0
    ? getReadingTimerElapsedMs(timer, now)
    : timer.elapsedMs;
  const elapsedSeconds = Math.floor(elapsedMilliseconds / 1000);
  const progress = totalPages > 0 ? timer.startingPage / totalPages : 0;

  const saveReading = () => {
    if (!isPageValid) return;
    Keyboard.dismiss();
    const before = useLibraryStore.getState();
    const session = saveSession({ name: sessionName, description, endingPage: parsedEndingPage });
    if (!session) {
      showSaveFailure('Não foi possível salvar a leitura. Confira a página final e tente salvar novamente.');
      return;
    }
    if (Platform.OS === 'ios') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showSaveFeedback(goalSessionFeedback(before.profile, before.readingSessions, useLibraryStore.getState().readingSessions, session.readingDate, hasPlusAccess(useCollectionPurchases.getState().plus)));
    postSession(session);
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
    tapTargetHint={task.target === 'finish' ? 'Toque no botão destacado' : undefined}
    action={task.target === 'memory' ? 'Escrever memória' : undefined}
    onAction={task.target === 'memory' ? () => setNoteVisible(true) : undefined}
    onSkipStep={skipTourStep} /> : null;

  const content = (
    <View style={[styles.screen, { backgroundColor: palette.background, paddingTop: insets.top + 10 }]}>
      <StatusBar style={isNight ? 'light' : 'dark'} />
      <View style={styles.header}>
        <Pressable accessibilityLabel="Voltar" accessibilityRole="button" hitSlop={10} onPress={closeTimer} style={styles.backButton}>
          <Ionicons color={palette.text} name="chevron-back" size={24} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: palette.text }]}>{timer.phase === 'review' ? 'Resumo da sessão' : 'Leitura'}</Text>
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
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.reviewKeyboard}>
          <FormScrollView
            contentContainerStyle={styles.reviewContent}
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {guided && <TourHint night={isNight} title={task.title} text={task.text} onSkipStep={skipTourStep} />}

            <View style={styles.reviewBookRow}>
              <BookCover bookId={timer.bookId} color={timer.coverColor} coverUrl={timer.coverUrl} style={styles.reviewCover}>
                <Ionicons name="book-outline" color={colors.paper} size={18} accessible={false} />
              </BookCover>
              <View style={styles.reviewBookCopy}>
                <Text numberOfLines={2} style={[styles.reviewBookTitle, { color: palette.text }]}>{timer.bookTitle}</Text>
                <Text numberOfLines={1} style={[styles.reviewBookAuthor, { color: palette.muted }]}>{timer.bookAuthor}</Text>
              </View>
              <View style={styles.reviewDurationBlock}>
                <Text style={[styles.reviewDurationValue, { color: palette.text }]}>{formatReadingDuration(elapsedSeconds)}</Text>
                <Text style={[styles.reviewDurationLabel, { color: palette.muted }]}>de leitura</Text>
              </View>
            </View>

            <View style={[styles.reviewHairline, { backgroundColor: palette.border }]} />

            <SessionPageReview
              startingPage={timer.startingPage}
              totalPages={totalPages}
              endingPage={endingPage}
              onChange={(value) => setEndingPageDraft({ timerId: timer.id, value })}
            />

            <View style={styles.reviewDetails}>
              <View style={[styles.reviewHairline, { backgroundColor: palette.border }]} />

              <View style={styles.reviewNameRow}>
                <AppTextInput
                  accessibilityLabel="Nome da sessão"
                  keyboardAppearance={isNight ? 'dark' : 'light'}
                  maxLength={80}
                  onChangeText={setNameDraft}
                  selectTextOnFocus
                  onBlur={() => { if (!nameDraft?.trim()) setNameDraft(undefined); }}
                  onSubmitEditing={() => Keyboard.dismiss()}
                  placeholder={suggestedName}
                  placeholderTextColor={fieldPlaceholder}
                  returnKeyType="done"
                  selectionColor={palette.accent}
                  style={[styles.reviewNameInput, { color: palette.text }]}
                  value={nameDraft ?? suggestedName}
                />
                <Ionicons name="pencil-outline" size={16} color={palette.muted} accessible={false} />
              </View>

              <View style={[styles.reviewHairlineSubtle, { backgroundColor: palette.border }]} />

              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: descriptionOpen }}
                onPress={() => { if (descriptionOpen) Keyboard.dismiss(); setDescriptionOpen((open) => !open); }}
                style={({ pressed }) => [styles.reviewImpressionToggle, pressed && styles.pressed]}
              >
                <Ionicons
                  name="create-outline"
                  size={18}
                  color={description.trim() || descriptionOpen ? palette.accent : palette.muted}
                  accessible={false}
                />
                <Text
                  numberOfLines={1}
                  style={[styles.reviewImpressionLabel, { color: description.trim() || descriptionOpen ? palette.text : palette.muted }]}
                >
                  {descriptionOpen ? 'Sobre esta leitura' : description.trim() || 'Adicionar uma impressão…'}
                </Text>
                <Ionicons name={descriptionOpen ? 'chevron-up' : 'chevron-down'} color={palette.muted} size={16} accessible={false} />
              </Pressable>

              {descriptionOpen && (
                <View style={[styles.reviewQuoteBlock, { borderLeftColor: palette.accent }]}>
                  <AppTextInput
                    autoFocus
                    accessibilityLabel="Descrição opcional da sessão"
                    keyboardAppearance={isNight ? 'dark' : 'light'}
                    maxLength={500}
                    multiline
                    onChangeText={setDescription}
                    placeholder="O que ficou desta leitura?"
                    placeholderTextColor={fieldPlaceholder}
                    selectionColor={palette.accent}
                    style={[styles.reviewDescriptionInput, { color: palette.text }]}
                    textAlignVertical="top"
                    value={description}
                  />
                  <Text style={[styles.characterCount, { color: palette.muted }]}>{description.length}/500</Text>
                </View>
              )}
            </View>
          </FormScrollView>

          <View
            style={[
              styles.reviewFooter,
              {
                backgroundColor: palette.background,
                paddingBottom: keyboardVisible ? 12 : Math.max(insets.bottom, 16) + 4,
              },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              disabled={!isPageValid}
              onPress={saveReading}
              style={({ pressed }) => [
                styles.primaryButton,
                styles.reviewSaveButton,
                guided && tourTargetStyle(isNight),
                { backgroundColor: palette.action },
                !isPageValid && styles.disabled,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.primaryButtonText, styles.reviewSaveText, { color: palette.actionText }]}>Salvar sessão</Text>
            </Pressable>
          </View>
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
                style={({ pressed }) => [styles.primaryButton, styles.timerActionButton, { backgroundColor: palette.action }, pressed && styles.pressed]}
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

      {book && <ReadingMemorySheet key={timer.id} bookId={book.id} visible={isNoteVisible} isNight={isNight}
        onClose={closeNote} />}
    </View>
  );

  return Platform.OS === 'ios' ? <GestureDetector gesture={edgeBack}>{content}</GestureDetector> : content;
}

function BookIdentity({ timer, palette, compact = false, children }: {
  timer: NonNullable<ReturnType<typeof useLibraryStore.getState>['activeReadingTimer']>;
  palette: ReturnType<typeof getReadingControlsPalette>;
  compact?: boolean;
  children?: React.ReactNode;
}) {
  const { colors } = useAppTheme();
  const styles = useStyles();
  return (
    <View style={[styles.bookIdentity, compact && styles.compactIdentity]}>
      <BookCover bookId={timer.bookId} color={timer.coverColor} coverUrl={timer.coverUrl} style={[styles.cover, compact && styles.compactCover]}>
        <Ionicons name="book-outline" color={colors.paper} size={compact ? 23 : 32} accessible={false} />
      </BookCover>
      <View style={[styles.identityCopy, compact && styles.compactIdentityCopy]}>
        <Text numberOfLines={compact ? 3 : 2} style={[styles.bookTitle, { color: palette.text }, compact && styles.compactBookTitle]}>{timer.bookTitle}</Text>
        <Text numberOfLines={1} style={[styles.bookAuthor, { color: palette.muted }, compact && styles.compactAuthor]}>{timer.bookAuthor}</Text>
        {children}
      </View>
    </View>
  );
}

const useStyles = makeThemeStyles(({ colors }) => StyleSheet.create({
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
  compactCover: { width: 64, height: 96 },
  bookTitle: { maxWidth: '90%', fontFamily: typography.editorial, fontSize: 20, lineHeight: 26, textAlign: 'center' },
  compactBookTitle: { maxWidth: '100%', fontSize: 21, lineHeight: 26, textAlign: 'left' },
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
  reviewKeyboard: { flex: 1 },
  reviewContent: { gap: 20, paddingHorizontal: 22, paddingTop: 12, paddingBottom: 24 },
  reviewBookRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  reviewCover: { width: 44, height: 66, borderRadius: 6, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  reviewBookCopy: { flex: 1, minWidth: 0, gap: 2 },
  reviewBookTitle: { fontFamily: typography.editorial, fontSize: 18, lineHeight: 22 },
  reviewBookAuthor: { fontSize: 13 },
  reviewDurationBlock: { alignItems: 'flex-end', flexShrink: 0, gap: 1 },
  reviewDurationValue: { fontFamily: typography.editorial, fontSize: 22, lineHeight: 26, fontVariant: ['tabular-nums'] },
  reviewDurationLabel: { fontSize: 11 },
  reviewHairline: { height: StyleSheet.hairlineWidth, opacity: 0.65 },
  reviewHairlineSubtle: { height: StyleSheet.hairlineWidth, opacity: 0.5 },
  reviewDetails: { gap: 0 },
  reviewNameRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50 },
  reviewNameInput: { flex: 1, fontFamily: typography.editorial, fontSize: 19, paddingHorizontal: 0, paddingVertical: 6 },
  reviewImpressionToggle: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50 },
  reviewImpressionLabel: { flex: 1, fontSize: 15 },
  reviewQuoteBlock: { borderLeftWidth: 2.5, paddingLeft: 12, marginTop: 2, marginBottom: 8, gap: 6 },
  reviewDescriptionInput: { minHeight: 80, fontSize: 16, lineHeight: 24, paddingHorizontal: 0, paddingVertical: 2 },
  characterCount: { fontSize: 11, textAlign: 'right', fontVariant: ['tabular-nums'] },
  reviewFooter: { paddingHorizontal: 22, paddingTop: 8 },
  reviewSaveButton: { minHeight: 52 },
  reviewSaveText: { fontSize: 16, fontWeight: '600' },
  disabled: controls.buttonDisabled,
  pressed: controls.buttonPressed,
}));
