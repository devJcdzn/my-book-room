import { TourHint, TourSpotlight, tourTargetStyle, useTourStep } from '@/src/components/onboarding-tour';
import { TOUR } from '@/src/utils/onboarding';
import { ReadingGoalSummary } from '@/src/components/reading-goal-summary';
import { RoomReadingSession } from '@/src/components/room/room-reading-session';
import { trackEvent } from '@/src/services/analytics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import * as StoreReview from 'expo-store-review';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeOut, ReduceMotion } from 'react-native-reanimated';

import { BookCover } from '@/src/components/book-cover';
import { LibrarySheet } from '@/src/components/library-sheet';
import { IsometricScene, resolveAmbience } from '@/src/components/room/isometric-skia-scene';
import { RoomLoading, type RoomLoadingPhase } from '@/src/components/room/room-loading';
import { ShareRoomModal } from '@/src/components/room/share-room-modal';
import { refreshRoomWidget } from '@/src/services/home-widgets';
import { captureRoomSnapshot } from '@/src/services/room-snapshot-service';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, darkTheme, radii } from '@/src/theme';
import type { Book } from '@/src/types/book';
import { isSunsetAmbience } from '@/src/types/ambience';

const tapFeedback = () => {
  if (process.env.EXPO_OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

const reviewPromptKey = 'nookly_review_prompted';

export default function RoomScreen() {
  const { posterBookId, unlockedCollection, openShare } = useLocalSearchParams<{
    posterBookId?: string;
    unlockedCollection?: string;
    openShare?: string;
  }>();
  const clearUnlockTarget = useCallback(() => router.setParams({ posterBookId: undefined, unlockedCollection: undefined }), []);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [readingCelebration, setReadingCelebration] = useState(0);
  const [isCustomizing, setIsCustomizing] = useState(false);
  const [isCanvasReady, setIsCanvasReady] = useState(false);
  const [isFurnitureReady, setIsFurnitureReady] = useState(false);
  const [isSceneReady, setIsSceneReady] = useState(false);
  const [showLoading, setShowLoading] = useState(true);
  const [isLoadingSlow, setIsLoadingSlow] = useState(false);
  const [sceneVersion, setSceneVersion] = useState(0);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [readingAction, setReadingAction] = useState<'read' | 'register'>();
  const pendingReading = useRef<{ action: 'read' | 'register'; bookId: string } | null>(null);
  const handledShareToken = useRef<string | undefined>(undefined);
  useFocusEffect(useCallback(() => {
    let raf1: number | undefined;
    let raf2: number | undefined;
    if (openShare && handledShareToken.current !== openShare) {
      handledShareToken.current = openShare;
      router.setParams({ openShare: undefined });
      // Wait two frames so the tab's native GL/Skia surface is fully attached to the window.
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setIsShareModalOpen(true));
      });
    }
    return () => {
      if (raf1 !== undefined) cancelAnimationFrame(raf1);
      if (raf2 !== undefined) cancelAnimationFrame(raf2);
      pendingReading.current = null;
      setReadingAction(undefined);
    };
  }, [openShare]));
  const [readingDockTop, setReadingDockTop] = useState<number | null>(null);
  const books = useLibraryStore((state) => state.books);
  const deskBookIds = useLibraryStore((state) => state.deskBookIds);
  const activeBookId = useLibraryStore((state) => state.activeBookId);
  const activeTimer = useLibraryStore((state) => state.activeReadingTimer);
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);
  useEffect(() => useLibraryStore.subscribe((next, previous) => {
    const timerId = previous.activeReadingTimer?.id;
    if (timerId && !next.activeReadingTimer && next.readingSessions.some(session => session.id === timerId)) {
      setReadingCelebration(value => value + 1);
    }
  }), []);
  const readingSessions = useLibraryStore((state) => state.readingSessions);
  const hasHydrated = useLibraryStore((state) => state._hasHydrated);
  const previousSessionCount = useRef<number | null>(null);
  const reviewPromptPending = useRef(false);
  const reviewRequestInProgress = useRef(false);

  useEffect(() => {
    if (!hasHydrated) return;
    if (previousSessionCount.current === null) {
      previousSessionCount.current = readingSessions.length;
      return;
    }
    if (previousSessionCount.current < 3 && readingSessions.length >= 3) {
      reviewPromptPending.current = true;
    }
    previousSessionCount.current = readingSessions.length;
  }, [hasHydrated, readingSessions.length]);

  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'ios' || !reviewPromptPending.current || readingSessions.length < 3 || reviewRequestInProgress.current) return;
    let active = true;
    reviewRequestInProgress.current = true;

    void (async () => {
      try {
        if (await AsyncStorage.getItem(reviewPromptKey)) {
          reviewPromptPending.current = false;
          return;
        }
        if (!await StoreReview.isAvailableAsync() || !active) return;
        await AsyncStorage.setItem(reviewPromptKey, 'true');
        if (!active) {
          await AsyncStorage.removeItem(reviewPromptKey);
          return;
        }
        reviewPromptPending.current = false;
        await StoreReview.requestReview();
      } catch {
        // Apple's native review prompt may be unavailable or suppressed.
      } finally {
        reviewRequestInProgress.current = false;
      }
    })();

    return () => {
      active = false;
    };
  }, [readingSessions.length]));

  const resolvedAmbience = resolveAmbience(ambienceMode);
  const backdrop = resolvedAmbience === 'night' ? darkTheme.bg
    : isSunsetAmbience(ambienceMode) ? colors.sunsetBackdrop : colors.softFill;
  const updateDockBounds = (event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.y;
    setReadingDockTop(current => current === next ? current : next);
  };
  const roomFitBounds = readingDockTop !== null
    ? { top: insets.top + 69, bottom: readingDockTop - 12 }
    : undefined;

  useEffect(() => {
    if (isSceneReady) return;
    const timer = setTimeout(() => { setIsLoadingSlow(true); setShowLoading(true); }, 12000);
    return () => clearTimeout(timer);
  }, [isSceneReady, sceneVersion]);

  const retryScene = () => {
    setIsFurnitureReady(false);
    setIsSceneReady(false);
    setShowLoading(true);
    setIsLoadingSlow(false);
    setSceneVersion((version) => version + 1);
  };

  const handleSurfaceRecovery = useCallback(() => {
    setIsSceneReady(false);
    setIsLoadingSlow(false);
    setShowLoading(true);
  }, []);

  const handleSceneError = () => {
    setIsSceneReady(false);
    setShowLoading(true);
    setIsLoadingSlow(true);
  };

  const handleOpenShare = () => {
    tapFeedback();
    setIsShareModalOpen(true);
  };

  const loadingPhase: RoomLoadingPhase = !isCanvasReady
    ? 'library'
    : !isFurnitureReady
      ? 'furniture'
      : 'lighting';

  const tourStep = useTourStep();
  const startTourReading = () => {
    const store = useLibraryStore.getState();
    if (store.activeBookId) store.startReadingTimer(store.activeBookId);
  };
  const activeBook = books.find((book) => book.id === activeBookId && book.status === 'reading');
  const deskBooks = deskBookIds
    .map((bookId) => books.find((book) => book.id === bookId && book.status === 'reading'))
    .filter((book): book is Book => Boolean(book));
  const referenceBook = books.find((book) => book.id === activeTimer?.bookId) ?? activeBook ?? deskBooks[0];
  const dockAvailableWidth = width - insets.left - insets.right - 32;
  const dockWidth = Math.min(dockAvailableWidth, 344);

  const dockTextColor = resolvedAmbience === 'night' ? darkTheme.text : colors.ink;
  const dockNight = resolvedAmbience === 'night';
  const dockLine = dockNight ? darkTheme.border : colors.line;
  const dockAccent = dockNight ? darkTheme.selectionText : colors.sageDark;
  const dockMuted = dockNight ? darkTheme.textMuted : colors.muted;
  const dockSelection = dockNight ? darkTheme.selection : colors.sageSoft;
  const selectableBooks = readingAction === 'read' && activeTimer && referenceBook
    ? [referenceBook]
    : deskBooks;
  const selectReadingBook = (bookId: string) => {
    if (!readingAction || pendingReading.current) return;
    tapFeedback();
    pendingReading.current = { action: readingAction, bookId };
    setReadingAction(undefined);
  };

  const openSelectedReading = () => {
    const selection = pendingReading.current;
    pendingReading.current = null;
    if (!selection) return;
    const { action, bookId } = selection;
    if (action === 'register') {
      trackEvent('reading_action_used', { action: 'register', surface: 'desk' });
      router.push({ pathname: '/reading-log', params: { bookId } });
    } else {
      const store = useLibraryStore.getState();
      const resuming = store.activeReadingTimer?.bookId === bookId;
      if (resuming || store.startReadingTimer(bookId)) {
        trackEvent('reading_action_used', { action: resuming ? 'resume' : 'read', surface: 'desk' });
        if (store.activeReadingTimer?.phase === 'paused') store.resumeReadingTimer();
      }
    }
  };

  const openProgress = (bookId: string) => {
    if (useLibraryStore.getState().activeReadingTimer) return;
    tapFeedback();
    router.navigate({ pathname: '/book-progress', params: { bookId } });
  };

  const openLibrary = () => {
    tapFeedback();
    if (tourStep === TOUR.room) useLibraryStore.getState().setOnboardingStep(TOUR.library);
    router.navigate('/(tabs)/books');
  };

  return (
    <View style={[styles.screen, { backgroundColor: backdrop }]}>
      <IsometricScene
        retryVersion={sceneVersion}
        posterBookId={posterBookId}
        unlockedCollection={unlockedCollection}
        onUnlockTargetHandled={clearUnlockTarget}
        readingCelebration={readingCelebration}
        isPro={false}
        isCustomizing={isCustomizing}
        fitBounds={roomFitBounds}
        onCanvasReady={() => setIsCanvasReady(true)}
        onCustomizingChange={setIsCustomizing}
        onFurnitureReady={() => setIsFurnitureReady(true)}
        onOpenBook={openProgress}
        onSceneError={handleSceneError}
        onSurfaceRecovery={handleSurfaceRecovery}
        onSceneReady={() => {
          setIsSceneReady(true);
          refreshRoomWidget();
          setShowLoading(false);
        }}
        onOpenLibrary={openLibrary}
        onShare={handleOpenShare}
        onOpenInsights={() => router.push('/reading-insights')}
      />

      {showLoading ? (
        <Animated.View
          exiting={FadeOut.duration(420).reduceMotion(ReduceMotion.System)}
          pointerEvents="auto"
          style={[
            StyleSheet.absoluteFill,
            styles.loadingContainer,
          ]}
        >
          <RoomLoading
            ambience={resolvedAmbience}
            isSlow={isLoadingSlow && !isSceneReady}
            onRetry={retryScene}
            phase={loadingPhase}
          />
        </Animated.View>
      ) : null}

      {!isCustomizing && !activeTimer ? (
        <View
          onLayout={updateDockBounds}
          style={[styles.recentReadingDockWrap, { left: insets.left + 16, right: insets.right + 16, bottom: Math.max(insets.bottom, 12) + 84 }]}
        >
          {!showLoading && tourStep !== undefined && tourStep < TOUR.goal && (
            <View style={{ width: dockWidth, marginBottom: 10 }}>
              <TourHint
                night={dockNight}
                title={tourStep >= TOUR.start && activeBook ? 'Inicie sua primeira sessão' : 'Sua sala de leitura'}
                text={tourStep >= TOUR.start && activeBook
                  ? 'Seu livro já está na mesa. Toque em ▶ abaixo ou no botão para iniciar o cronômetro.'
                  : 'Aqui ficam os livros da sua mesa e suas sessões. Primeiro, escolha um livro na estante.'}
                action={tourStep >= TOUR.start && activeBook ? 'Iniciar leitura' : 'Abrir estante'}
                onSkipStep={tourStep >= TOUR.start && activeBook ? () => {
                  useLibraryStore.getState().setOnboardingStep(TOUR.goal);
                  router.replace('/onboarding');
                } : openLibrary}
                onAction={tourStep >= TOUR.start && activeBook ? startTourReading : () => {
                  useLibraryStore.getState().setOnboardingStep(TOUR.library);
                  openLibrary();
                }}
              />
            </View>
          )}
          <View style={[styles.recentReadingDock, { width: dockWidth, backgroundColor: dockNight ? darkTheme.surface : colors.paper, borderColor: dockLine }]}>
            {!showLoading && <ReadingGoalSummary night={dockNight} compact />}
            <View style={[styles.resumeBar, !showLoading && styles.resumeBarBelowGoals]}>
              {referenceBook ? (
                <>
                  <Pressable accessibilityRole="button" accessibilityHint="Abre os detalhes do livro"
                    onPress={() => openProgress(referenceBook.id)}
                    style={({ pressed }) => [styles.resumeBook, pressed && styles.pressed]}>
                    <BookCover bookId={referenceBook.id} color={referenceBook.coverColor} coverUrl={referenceBook.coverUrl} artwork={referenceBook.artwork} style={styles.dockCover} />
                    <View style={styles.bookCopy}>
                      <Text numberOfLines={2} style={[styles.resumeTitle, { color: dockTextColor }]}>{referenceBook.title}</Text>
                      <Text numberOfLines={1} style={[styles.resumeAuthor, { color: dockMuted }]}>{referenceBook.author}</Text>
                    </View>
                  </Pressable>
                  <View style={styles.resumeActions}>
                    <TourSpotlight active={tourStep !== undefined && tourStep >= TOUR.start && tourStep < TOUR.goal} night={dockNight}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={activeTimer ? 'Retomar sessão' : 'Ler'}
                        onPress={tourStep !== undefined && tourStep >= TOUR.start ? startTourReading : () => setReadingAction('read')}
                        style={({ pressed }) => [styles.resumeAction, { backgroundColor: dockNight ? darkTheme.primary : dockSelection }, tourStep !== undefined && tourStep >= TOUR.start && tourTargetStyle(dockNight), pressed && styles.pressed]}
                      >
                        <Ionicons name="play" color={dockNight ? darkTheme.actionText : dockAccent} size={16} accessible={false} />
                      </Pressable>
                    </TourSpotlight>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Registrar leitura"
                      onPress={() => setReadingAction('register')}
                      style={({ pressed }) => [styles.resumeAction, pressed && { backgroundColor: dockSelection }]}
                    >
                      <Ionicons name="reader-outline" color={dockTextColor} size={18} accessible={false} />
                    </Pressable>
                  </View>
                </>
              ) : <Pressable accessibilityRole="button" onPress={openLibrary} style={styles.emptyDeskAction}>
                <Text style={{ color: dockAccent }}>Abrir biblioteca</Text>
              </Pressable>}
            </View>
          </View>
        </View>
      ) : null}

      {activeTimer && <RoomReadingSession key={activeTimer.id} timer={activeTimer} isNight={dockNight}
        top={insets.top + 12} bottom={Math.max(insets.bottom, 12) + 8} />}

      <LibrarySheet visible={readingAction !== undefined} onDismiss={openSelectedReading}
        title={readingAction === 'register' ? 'Registrar leitura' : activeTimer ? 'Retomar sessão' : 'Iniciar leitura'}
        onClose={() => setReadingAction(undefined)}
        backgroundColor={dockNight ? darkTheme.surface : colors.paper}
        textColor={dockTextColor} mutedColor={dockMuted}>
        <View style={styles.bookChoices}>
          {selectableBooks.map(book => {
            const isCurrent = book.id === referenceBook?.id;
            return (
              <Pressable key={book.id} accessibilityRole="button"
                accessibilityLabel={isCurrent ? `${book.title}, livro atual` : book.title}
                onPress={() => selectReadingBook(book.id)}
                style={({ pressed }) => [styles.bookOption, pressed && styles.pressed]}>
                <View style={[styles.choiceFrame, isCurrent && { borderColor: dockAccent, backgroundColor: dockSelection }]}>
                  <BookCover bookId={book.id} color={book.coverColor} coverUrl={book.coverUrl} artwork={book.artwork} style={styles.choiceCover} />
                </View>
                <Text numberOfLines={2} style={[styles.choiceTitle, { color: isCurrent ? dockAccent : dockTextColor }]}>
                  {book.title}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {selectableBooks.length === 0 && (
          <Pressable accessibilityRole="button" style={styles.emptyDeskAction} onPress={() => {
            setReadingAction(undefined);
            openLibrary();
          }}>
            <Text style={{ color: dockAccent }}>Abrir biblioteca</Text>
          </Pressable>
        )}
      </LibrarySheet>

      <ShareRoomModal
        sceneReady={isSceneReady}
        onCaptureSnapshot={captureRoomSnapshot}
        onClose={() => setIsShareModalOpen(false)}
        visible={isShareModalOpen}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  emptyDeskAction: { flex: 1, minHeight: 44, justifyContent: 'center' },
  resumeBar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  resumeBook: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  bookCopy: { flex: 1, minWidth: 0, gap: 3 },
  bookChoices: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start', gap: 10, paddingTop: 14, paddingBottom: 16 },
  bookOption: { flex: 1, maxWidth: 104, minWidth: 0, gap: 7 },
  choiceFrame: { padding: 3, borderWidth: 1, borderColor: 'transparent', borderRadius: 10 },
  choiceCover: { width: '100%', aspectRatio: 2 / 3, borderRadius: 6, overflow: 'hidden' },
  choiceTitle: { fontSize: 13, fontWeight: '500', textAlign: 'center' },
  resumeTitle: { fontSize: 15, fontWeight: '600' },
  resumeAuthor: { fontSize: 12 },
  resumeActions: { flexDirection: 'row', gap: 4 },
  resumeAction: {
    width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radii.full,
  },
  screen: { flex: 1 },
  loadingContainer: { zIndex: 100 },
  recentReadingDockWrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    alignItems: 'center',
  },
  resumeBarBelowGoals: { marginTop: 6 },
  recentReadingDock: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  pressed: { opacity: 0.75 },
  dockCover: {
    width: 32,
    height: 46,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
});
