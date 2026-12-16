import { SessionPreview, useSessionSharing } from '@/src/components/community';
import { pagePercent, percentPage } from '@/src/utils/reading-progress';
import { PaperSurface } from '@/src/components/paper-surface';
import { planFeedback } from '@/src/utils/reading-plan';
import { useAppTheme, makeThemeStyles } from '@/src/app-theme';
import { postSession } from '@/src/services/community';
import { readingSessionNative } from '@/src/services/reading-session-native';
import { useReadingClock } from '@/src/hooks/use-reading-clock';
import { skipTourStep, TourHint, tourTargetStyle, useTourStep } from '@/src/components/onboarding-tour';
import { readingTourTask, TOUR } from '@/src/utils/onboarding';
import { useCollectionPurchases } from '@/src/services/collection-access';
import { hasPlusAccess } from '@/src/config/features';
import { SessionPageReview } from '@/src/components/session-page-review';
import { goalSessionFeedback, routineProgress } from '@/src/utils/reading-goal';
import { FormScrollView } from '@/src/components/form-scroll-view';
import { PrimaryButton } from '@/src/components/primary-button';
import { ReadingMemorySheet } from '@/src/components/reading-memory-sheet';
import { ScreenBackButton, ScreenHeader } from '@/src/components/screen-header';
import { showSaveFailure, showSaveFeedback } from '@/src/components/save-feedback';
import { TactileCard, tactileReliefStyle } from '@/src/components/tactile-card';
import { AppTextInput, useFormFieldStyles } from '@/src/components/app-text-input';
import { showAlert } from '@/src/components/app-dialog';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Canvas, RadialGradient, Rect, vec } from '@shopify/react-native-skia';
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
  type TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/src/components/book-cover';
import { useLibraryStore, getReadingTimerElapsedMs } from '@/src/store/library-store';
import { controls, radii, typography } from '@/src/theme';
import { hexToRgba } from '@/src/utils/book-details-palette';
import { localDateKey } from '@/src/utils/reading-days';
import { formatReadingDuration, getReadingControlsPalette, suggestedSessionName } from '@/src/utils/reading-session';

export default function ReadingTimerScreen() {
  const styles = useStyles();
  const { fromRoom, sessionId } = useLocalSearchParams<{ fromRoom?: string; sessionId?: string }>();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const timer = useLibraryStore((state) => state.activeReadingTimer);
  const books = useLibraryStore((state) => state.books);
  const profile = useLibraryStore((state) => state.profile);
  const readingSessions = useLibraryStore((state) => state.readingSessions);
  const habitGoalsEnabled = useCollectionPurchases((state) => hasPlusAccess(state.plus));
  const pauseTimer = useLibraryStore((state) => state.pauseReadingTimer);
  const resumeTimer = useLibraryStore((state) => state.resumeReadingTimer);
  const finishTimer = useLibraryStore((state) => state.finishReadingTimer);
  const discardTimer = useLibraryStore((state) => state.discardReadingTimer);
  const tourStep = useTourStep();
  const task = readingTourTask(tourStep ?? TOUR.pause, timer?.phase ?? 'running');
  const guided = tourStep !== undefined && tourStep >= TOUR.start && tourStep < TOUR.goal;
  const saveSession = useLibraryStore((state) => state.saveReadingSession);
  const { isNight, reading: palette, colors } = useAppTheme();
  const fieldPlaceholder = palette.muted;
  const now = useReadingClock(timer?.phase === 'running');
  const [isNoteVisible, setNoteVisible] = useState(false);
  const closeNote = useCallback(() => setNoteVisible(false), []);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [nameDraft, setNameDraft] = useState<string>();
  const fields = useFormFieldStyles();
  const nameInput = useRef<TextInput>(null);
  const [editingName, setEditingName] = useState(false);
  const impression = useRef<TextInput>(null);
  const book = books.find(item => item.id === timer?.bookId);
  const [sharing, setSharing] = useSessionSharing(book, timer?.id);
  const [description, setDescription] = useState('');
  const [percentMode, setPercentMode] = useState<boolean>();
  const [endingPageDraft, setEndingPageDraft] = useState<{ timerId: string; value: string }>();
  const [savedSessionId, setSavedSessionId] = useState<string>();
  const [allowExit, setAllowExit] = useState(false);
  const pendingExit = useRef<(() => void) | undefined>(undefined);
  const navigation = useNavigation();
  const timerId = timer?.id;
  const timerPhase = timer?.phase;
  const pulseOpacity = useSharedValue(1);
  useEffect(() => {
    if (timerPhase === 'running') {
      pulseOpacity.value = withRepeat(
        withSequence(
          withTiming(0.32, { duration: 1100, easing: Easing.inOut(Easing.ease), reduceMotion: ReduceMotion.System }),
          withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.ease), reduceMotion: ReduceMotion.System }),
        ),
        -1,
        false,
      );
    } else {
      pulseOpacity.value = withTiming(1, { duration: 200, reduceMotion: ReduceMotion.System });
    }
  }, [timerPhase, pulseOpacity]);
  const pulseStyle = useAnimatedStyle(() => ({ opacity: pulseOpacity.value }));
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

  const totalPages = Math.min(timer.totalPages, book?.totalPages ?? timer.totalPages);
  const percent = !totalPages || (percentMode ?? timer.startingPercent !== undefined);
  const initialPercent = timer.startingPercent ?? pagePercent(timer.startingPage, totalPages);
  const initial = percent ? initialPercent : timer.startingPage;
  const endingPage = endingPageDraft?.timerId === timer.id ? endingPageDraft.value : String(initial);
  const suggestedName = suggestedSessionName(timer.startedAt);
  const sessionName = nameDraft?.trim() || suggestedName;
  const parsedEndingPage = endingPage.trim() ? Number(endingPage) : Number.NaN;
  const isPageValid = Number.isInteger(parsedEndingPage)
    && parsedEndingPage >= initial && parsedEndingPage <= (percent ? 100 : totalPages);
  const finalPage = !percent ? parsedEndingPage : parsedEndingPage === initialPercent
    ? timer.startingPage : Math.max(timer.startingPage, percentPage(parsedEndingPage, totalPages));
  const elapsedMilliseconds = timer.phase === 'running' && now > 0
    ? getReadingTimerElapsedMs(timer, now)
    : timer.elapsedMs;
  const elapsedSeconds = Math.floor(elapsedMilliseconds / 1000);
  const progress = percent ? initialPercent / 100 : timer.startingPage / totalPages;

  const saveReading = () => {
    if (!isPageValid) return;
    Keyboard.dismiss();
    const before = useLibraryStore.getState();
    const session = saveSession({ name: sessionName, description, endingPage: finalPage,
      ...(percent && { startingPercent: initialPercent, endingPercent: parsedEndingPage }) });

    if (!session) {
      showSaveFailure('Não foi possível salvar a leitura. Confira o progresso final e tente salvar novamente.');
      return;
    }
    if (Platform.OS === 'ios') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const after = useLibraryStore.getState();
    const plus = hasPlusAccess(useCollectionPurchases.getState().plus);
    const feedback = goalSessionFeedback(before.profile, before.readingSessions, after.readingSessions, session.readingDate, plus);
    const plan = plus && session.readingDate === localDateKey(new Date()) && feedback === 'Leitura salva'
      ? planFeedback(after.books.find(item => item.id === session.bookId)) : undefined;
    showSaveFeedback(plan ?? feedback);
    postSession(session, sharing);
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

  const haloColor = /^#[\da-f]{6}$/i.test(timer.coverColor ?? '') ? timer.coverColor : palette.accent;
  const habitGoal = habitGoalsEnabled && profile.habitGoal?.unit === 'minutes' ? profile.habitGoal : undefined;
  const todayHabitMinutes = habitGoal
    ? routineProgress(habitGoal, profile.habitHistory ?? [], readingSessions, localDateKey(new Date())).value
      + Math.floor(elapsedSeconds / 60)
    : 0;
  const habitGoalReached = Boolean(habitGoal && todayHabitMinutes >= habitGoal.target);

  const guide = guided ? <TourHint night={isNight} title={task.title} text={task.text}
    tapTargetHint={task.target === 'finish' ? 'Toque no botão destacado' : undefined}
    action={task.target === 'memory' ? 'Escrever memória' : undefined}
    onAction={task.target === 'memory' ? () => setNoteVisible(true) : undefined}
    onSkipStep={skipTourStep} /> : null;

  const content = (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <StatusBar style={isNight ? 'light' : 'dark'} />

      {timer.phase !== 'review' && (
        <Canvas pointerEvents="none" style={[styles.ambientHalo, { width: screenWidth }]}>
          <Rect x={0} y={0} width={screenWidth} height={380}>
            <RadialGradient
              c={vec(screenWidth / 2, 165)}
              r={Math.min(screenWidth * 0.72, 280)}
              colors={[
                hexToRgba(haloColor, isNight ? 0.24 : 0.16),
                hexToRgba(haloColor, isNight ? 0.08 : 0.05),
                hexToRgba(haloColor, 0),
              ]}
            />
          </Rect>
        </Canvas>
      )}

      {timer.phase === 'review' ? (
        <>
          <ScreenHeader title="Resumo da sessão" isNight={isNight} onBack={closeTimer} />
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.reviewKeyboard}>
            <FormScrollView
              contentContainerStyle={styles.reviewContent}
              keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {guided && <TourHint night={isNight} title={task.title} text={task.text} onSkipStep={skipTourStep} />}

              <TactileCard isNight={isNight} compact backgroundColor={palette.surface} borderColor={palette.border} style={styles.reviewBookCard}>
                <View style={styles.reviewBookRow}>
                  <BookCover bookId={timer.bookId} color={timer.coverColor} coverUrl={timer.coverUrl} style={styles.reviewCover}>
                    <Ionicons name="book-outline" color={colors.paper} size={18} accessible={false} />
                  </BookCover>
                  <View style={styles.reviewBookCopy}>
                    <Text numberOfLines={2} style={[styles.reviewBookTitle, { color: palette.text }]}>{timer.bookTitle}</Text>
                    <Text numberOfLines={1} style={[styles.reviewBookAuthor, { color: palette.muted }]}>{timer.bookAuthor}</Text>
                  </View>
                  <View style={[styles.reviewDurationPill, { backgroundColor: palette.selection }]}>
                    <Text style={[styles.reviewDurationValue, { color: palette.accent }]}>{formatReadingDuration(elapsedSeconds)}</Text>
                    <Text style={[styles.reviewDurationLabel, { color: palette.muted }]}>de leitura</Text>
                  </View>
                </View>
              </TactileCard>

              <PaperSurface isNight={isNight} backgroundColor={palette.surface} borderColor={palette.border} style={styles.reviewStageCard}>
                <SessionPageReview
                  startingPage={initial}
                  totalPages={percent ? 100 : totalPages}
                  percent={percent}
                  onUnitChange={totalPages ? next => {
                    const value = !isPageValid ? undefined : next ? pagePercent(finalPage, totalPages) : finalPage;
                    setPercentMode(next);
                    setEndingPageDraft(value === undefined ? undefined : { timerId: timer.id, value: String(value) });
                  } : undefined}
                  endingPage={endingPage}
                  onChange={(value) => setEndingPageDraft({ timerId: timer.id, value })}
                />
              </PaperSurface>

              <TactileCard isNight={isNight} compact backgroundColor={palette.surface} borderColor={palette.border} style={styles.reviewDetailsCard}>
                <View style={[styles.nameRow, { borderColor: palette.border }]}>
                  <AppTextInput
                    ref={nameInput}
                    accessibilityLabel="Nome da sessão"
                    keyboardAppearance={isNight ? 'dark' : 'light'}
                    maxLength={80}
                    onChangeText={setNameDraft}
                    selectTextOnFocus
                    onFocus={() => setEditingName(true)}
                    onBlur={() => {
                      setEditingName(false);
                      if (!nameDraft?.trim()) setNameDraft(undefined);
                    }}
                    onSubmitEditing={() => impression.current?.focus()}
                    submitBehavior="submit"
                    placeholder="Nome da sessão"
                    placeholderTextColor={fieldPlaceholder}
                    returnKeyType="next"
                    selectionColor={palette.accent}
                    style={[
                      styles.nameInput,
                      editingName ? [fields.field, isNight && fields.night, styles.nameEditing] : styles.nameTitle,
                      { color: palette.text },
                    ]}
                    value={nameDraft ?? suggestedName}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={editingName ? 'Concluir edição do nome' : 'Editar nome da sessão'}
                    onPress={() => editingName ? nameInput.current?.blur() : nameInput.current?.focus()}
                    style={({ pressed }) => [styles.editName, { backgroundColor: palette.selection }, pressed && styles.pressed]}
                  >
                    <Ionicons name={editingName ? 'checkmark' : 'pencil-outline'} size={editingName ? 21 : 15} color={palette.accent} />
                    {!editingName && <Text style={[styles.editLabel, { color: palette.accent }]}>Editar</Text>}
                  </Pressable>
                </View>
                <View style={styles.impressionLabel}>
                  <Text style={[styles.fieldLabel, { color: palette.text }]}>Impressão da sessão</Text>
                  <Text style={[styles.characterCount, { color: palette.muted }]}>
                    {description.length ? `${description.length}/500` : 'Opcional'}
                  </Text>
                </View>
                <AppTextInput
                  ref={impression}
                  accessibilityLabel="Impressão opcional da sessão"
                  keyboardAppearance={isNight ? 'dark' : 'light'}
                  maxLength={500}
                  multiline
                  onChangeText={setDescription}
                  placeholder="O que chamou sua atenção?"
                  placeholderTextColor={fieldPlaceholder}
                  selectionColor={palette.accent}
                  style={[styles.reviewDescriptionInput, { color: palette.text, borderLeftColor: palette.accent }]}
                  value={description}
                />
              </TactileCard>
              {book && isPageValid && (
                <SessionPreview book={book} name={sessionName} description={description}
                  pages={finalPage - timer.startingPage} seconds={elapsedSeconds}
                  choice={sharing} onChange={setSharing} />
              )}
            </FormScrollView>

            {keyboardVisible ? (
              <View style={[styles.keyboardBar, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <Pressable accessibilityRole="button" onPress={Keyboard.dismiss}
                  style={({ pressed }) => [styles.dismissKeyboard, pressed && styles.pressed]}>
                  <Ionicons name="chevron-down" size={18} color={palette.accent} accessible={false} />
                  <Text style={[styles.fieldLabel, { color: palette.accent }]}>Recolher teclado</Text>
                </Pressable>
              </View>
            ) : (
              <View style={[styles.reviewFooter, { backgroundColor: palette.background, paddingBottom: Math.max(insets.bottom, 16) + 4 }]}>
                <PrimaryButton
                  label={sharing.publish ? 'Salvar e publicar' : 'Salvar sessão'}
                  isNight={isNight}
                  disabled={!isPageValid}
                  onPress={saveReading}
                  style={guided ? tourTargetStyle(isNight) : undefined}
                />
              </View>
            )}
          </KeyboardAvoidingView>
        </>
      ) : (
        <>
          <View style={[styles.timerHeader, { paddingTop: insets.top + 8 }]}>
            <ScreenBackButton isNight={isNight} onPress={closeTimer} />
            <View
              style={[
                styles.statusPill,
                { backgroundColor: palette.surface },
                tactileReliefStyle(isNight, { borderColor: palette.border, compact: true }),
              ]}
            >
              <Animated.View
                style={[
                  styles.liveDot,
                  { backgroundColor: timer.phase === 'running' ? palette.accent : palette.muted },
                  pulseStyle,
                ]}
              />
              <Text style={[styles.statusLabel, { color: timer.phase === 'running' ? palette.text : palette.muted }]}>
                {timer.phase === 'running' ? 'Lendo agora' : 'Leitura pausada'}
              </Text>
            </View>
            <View style={styles.headerSpacer} />
          </View>

          <ScrollView
            contentContainerStyle={styles.timerContent}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.bookStage}>
              <BookIdentity timer={timer} palette={palette} compact={guided} />
              <View style={styles.openProgressWrap}>
                <View
                  style={[
                    styles.openProgressTrack,
                    { backgroundColor: isNight ? 'rgba(246, 239, 229, 0.14)' : 'rgba(50, 37, 31, 0.12)' },
                  ]}
                >
                  <View style={[styles.openProgressFill, { width: `${Math.round(progress * 100)}%`, backgroundColor: palette.accent }]} />
                </View>
                <Text style={[styles.openProgressText, { color: palette.muted }]}>
                  <Text style={[styles.openProgressPercent, { color: palette.accent }]}>{Math.round(progress * 100)}%</Text>
                  {!percent && ` · pág. ${timer.startingPage} de ${totalPages}`}
                </Text>
              </View>
            </View>

            <View style={styles.clockStage}>
              <Text
                adjustsFontSizeToFit
                minimumFontScale={0.55}
                numberOfLines={1}
                style={[styles.timerValue, { color: palette.text }]}
              >
                {formatReadingDuration(elapsedSeconds)}
              </Text>
              <View style={styles.clockOrnament} accessible={false}>
                <View style={[styles.ornamentLine, { backgroundColor: palette.border }]} />
                <View style={[styles.ornamentDot, { backgroundColor: palette.accent }]} />
                <View style={[styles.ornamentLine, { backgroundColor: palette.border }]} />
              </View>
              {habitGoal && (
                <View style={[styles.habitPill, { backgroundColor: palette.selection }]}>
                  <Ionicons
                    name={habitGoalReached ? 'checkmark-circle' : 'flame-outline'}
                    size={13}
                    color={palette.accent}
                    accessible={false}
                  />
                  <Text style={[styles.habitPillText, { color: palette.accent }]}>
                    {habitGoalReached
                      ? 'Meta diária alcançada'
                      : `Meta de hoje · ${todayHabitMinutes}/${habitGoal.target} min`}
                  </Text>
                </View>
              )}
            </View>
          </ScrollView>

          <View style={[styles.dockWrap, { paddingBottom: Math.max(insets.bottom, 16) + 6 }]}>
            {guide}
            <View style={styles.dockRow}>
              <View style={styles.dockSideCol}>
                <Pressable
                  accessibilityLabel="Adicionar memória rápida"
                  accessibilityRole="button"
                  disabled={!book}
                  onPress={() => {
                    if (Platform.OS === 'ios') void Haptics.selectionAsync();
                    setNoteVisible(true);
                  }}
                  style={({ pressed }) => [
                    styles.dockSquircle,
                    { backgroundColor: palette.surface },
                    tactileReliefStyle(isNight, { borderColor: palette.border, compact: true }),
                    guided && task.target === 'memory' && tourTargetStyle(isNight),
                    !book && styles.disabled,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons color={palette.accent} name="create-outline" size={22} />
                </Pressable>
                <Text style={[styles.dockCaption, { color: palette.muted }]}>Memória</Text>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={timer.phase === 'running' ? 'Pausar leitura' : 'Continuar leitura'}
                onPress={() => {
                  if (Platform.OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  if (timer.phase === 'running') pauseTimer();
                  else resumeTimer();
                }}
                style={({ pressed }) => [
                  styles.dockPrimary,
                  { backgroundColor: palette.action },
                  tactileReliefStyle(isNight, { borderColor: palette.action, compact: true }),
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons color={palette.actionText} name={timer.phase === 'running' ? 'pause' : 'play'} size={20} />
                <Text style={[styles.dockPrimaryText, { color: palette.actionText }]}>
                  {timer.phase === 'running' ? 'Pausar' : 'Continuar'}
                </Text>
              </Pressable>

              <View style={styles.dockSideCol}>
                <Pressable
                  accessibilityLabel="Encerrar leitura e revisar sessão"
                  accessibilityRole="button"
                  onPress={() => {
                    if (Platform.OS === 'ios') void Haptics.selectionAsync();
                    finishTimer();
                  }}
                  style={({ pressed }) => [
                    styles.dockSquircle,
                    { backgroundColor: palette.selection },
                    tactileReliefStyle(isNight, { borderColor: palette.border, compact: true }),
                    guided && task.target === 'finish' && tourTargetStyle(isNight),
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons name="stop" size={19} color={palette.accent} accessible={false} />
                </Pressable>
                <Text style={[styles.dockCaption, { color: palette.accent }]}>Finalizar</Text>
              </View>
            </View>
          </View>
        </>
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
      <View style={[styles.coverFrame, !compact && styles.coverShadow, { borderColor: palette.border }]}>
        <BookCover bookId={timer.bookId} color={timer.coverColor} coverUrl={timer.coverUrl} style={[styles.cover, compact && styles.compactCover]}>
          <Ionicons name="book-outline" color={colors.paper} size={compact ? 23 : 32} accessible={false} />
        </BookCover>
      </View>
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
  ambientHalo: { position: 'absolute', top: 0, left: 0, height: 380 },
  timerHeader: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: radii.full,
  },
  liveDot: { width: 7, height: 7, borderRadius: 4 },
  statusLabel: { fontSize: 13, fontWeight: '600' },
  headerSpacer: { width: 44 },
  timerContent: {
    flexGrow: 1,
    justifyContent: 'space-evenly',
    gap: 20,
    paddingHorizontal: 24,
    paddingVertical: 14,
  },
  bookStage: { alignItems: 'center', gap: 16 },
  bookIdentity: { alignItems: 'center', gap: 10 },
  compactIdentity: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  identityCopy: { alignItems: 'center', gap: 4 },
  compactIdentityCopy: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  compactAuthor: { textAlign: 'left', fontSize: 13 },
  coverFrame: {
    borderRadius: 10,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  coverShadow: {
    boxShadow: '0px 18px 36px rgba(10, 6, 4, 0.32)',
  },
  cover: {
    width: 132,
    height: 198,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactCover: { width: 64, height: 96 },
  bookTitle: { maxWidth: 300, fontFamily: typography.editorial, fontSize: 22, lineHeight: 28, textAlign: 'center' },
  compactBookTitle: { maxWidth: '100%', fontSize: 20, lineHeight: 25, textAlign: 'left' },
  bookAuthor: { fontSize: 13.5, textAlign: 'center' },
  openProgressWrap: { width: '100%', maxWidth: 268, alignItems: 'center', gap: 8 },
  openProgressTrack: { width: '100%', height: 4, borderRadius: 2, overflow: 'hidden' },
  openProgressFill: { height: '100%', borderRadius: 2 },
  openProgressText: { fontSize: 13, fontVariant: ['tabular-nums'] },
  openProgressPercent: { fontWeight: '700' },
  clockStage: { alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 8 },
  timerValue: {
    width: '100%',
    textAlign: 'center',
    fontFamily: typography.editorial,
    fontSize: 82,
    lineHeight: 96,
    fontVariant: ['tabular-nums'],
    letterSpacing: -2.5,
  },
  clockOrnament: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ornamentLine: { width: 24, height: StyleSheet.hairlineWidth },
  ornamentDot: { width: 4, height: 4, borderRadius: 2 },
  habitPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: radii.full,
    marginTop: 4,
  },
  habitPillText: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  dockWrap: { paddingHorizontal: 22, paddingTop: 6, gap: 12 },
  dockRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', gap: 14 },
  dockSideCol: { alignItems: 'center', gap: 6 },
  dockSquircle: {
    width: 60,
    height: 60,
    borderRadius: 20,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dockCaption: { fontSize: 11.5, fontWeight: '600' },
  dockPrimary: {
    flex: 1,
    maxWidth: 196,
    height: 60,
    borderRadius: 20,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
  },
  dockPrimaryText: { fontSize: 16, fontWeight: '700' },
  reviewKeyboard: { flex: 1 },
  reviewContent: { width: '100%', maxWidth: 600, alignSelf: 'center', gap: 14, paddingHorizontal: 18, paddingTop: 6, paddingBottom: 24 },
  reviewBookCard: { padding: 14 },
  reviewBookRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  reviewCover: { width: 44, height: 66, borderRadius: 7, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  reviewBookCopy: { flex: 1, minWidth: 0, gap: 2 },
  reviewBookTitle: { fontFamily: typography.editorial, fontSize: 18, lineHeight: 22 },
  reviewBookAuthor: { fontSize: 13 },
  reviewDurationPill: { alignItems: 'flex-end', flexShrink: 0, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 13, borderCurve: 'continuous', gap: 1 },
  reviewDurationValue: { fontFamily: typography.editorial, fontSize: 20, lineHeight: 24, fontVariant: ['tabular-nums'] },
  reviewDurationLabel: { fontSize: 11, fontWeight: '600' },
  reviewStageCard: { padding: 20 },
  reviewDetailsCard: { paddingHorizontal: 16, paddingBottom: 16, paddingTop: 6, gap: 10 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  nameInput: { flex: 1, minWidth: 0, height: 50 },
  nameEditing: { fontSize: 17, paddingHorizontal: 10 },
  nameTitle: { fontFamily: typography.editorial, fontSize: 21, padding: 0 },
  editName: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 44, minWidth: 44, paddingHorizontal: 11, borderRadius: 22 },
  editLabel: { fontSize: 14, fontWeight: '600' },
  fieldLabel: { fontSize: 15, fontWeight: '600' },
  impressionLabel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4, marginTop: 4 },
  reviewDescriptionInput: { height: 84, borderLeftWidth: 2, paddingLeft: 12, paddingVertical: 2, fontSize: 16, lineHeight: 23 },
  characterCount: { fontSize: 13, fontVariant: ['tabular-nums'] },
  keyboardBar: { alignItems: 'flex-end', borderTopWidth: StyleSheet.hairlineWidth },
  dismissKeyboard: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 18, gap: 6 },
  reviewFooter: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 8 },
  disabled: controls.buttonDisabled,
  pressed: controls.buttonPressed,
}));
