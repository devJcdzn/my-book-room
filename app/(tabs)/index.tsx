import type { NavigationProp } from 'expo-router/react-navigation';
import { DiscoveryTip, TourHint, TourSpotlight, tourTargetStyle, useTourStep } from '@/src/components/onboarding-tour';
import { TOUR } from '@/src/utils/onboarding';
import { ReadingGoalRing } from '@/src/components/reading-goal-summary';
import { RoomReadingSession } from '@/src/components/room/room-reading-session';
import { trackEvent } from '@/src/services/analytics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import * as StoreReview from 'expo-store-review';
import { router, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown, FadeOut, ReduceMotion } from 'react-native-reanimated';

import { BookCover } from '@/src/components/book-cover';
import { LibrarySheet } from '@/src/components/library-sheet';
import { IsometricScene } from '@/src/components/room/isometric-skia-scene';
import { RoomLoading, type RoomLoadingPhase } from '@/src/components/room/room-loading';
import { ShareRoomModal } from '@/src/components/room/share-room-modal';
import { refreshRoomWidget } from '@/src/services/home-widgets';
import { captureRoomSnapshot } from '@/src/services/room-snapshot-service';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, radii, typography } from '@/src/theme';
import type { Book } from '@/src/types/book';
import { gardenInk, gardenPalettes } from '@/src/components/room/garden-palette';
import { useRoomPhase } from '@/src/hooks/use-room-phase';

const tapFeedback = () => {
  if (process.env.EXPO_OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

const reviewPromptKey = 'nookly_review_prompted';

type RoomParams = {
  posterBookId?: string;
  unlockedCollection?: string;
  openShare?: string;
};

export default function RoomScreen() {
  const navigation = useNavigation<NavigationProp<{ Room: RoomParams }>>();
  const { posterBookId, unlockedCollection, openShare } = useLocalSearchParams<RoomParams>();
  const clearUnlockTarget = useCallback(() => navigation.setParams({ posterBookId: undefined, unlockedCollection: undefined }), [navigation]);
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
      navigation.setParams({ openShare: undefined });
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
  }, [openShare, navigation]));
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

  const phase = useRoomPhase(ambienceMode);
  const garden = gardenPalettes[phase];
  const backdrop = garden.edge;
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
  const activeBook = books.find((book) => book.id === activeBookId && book.status === 'reading');
  const deskBooks = deskBookIds
    .map((bookId) => books.find((book) => book.id === bookId && book.status === 'reading'))
    .filter((book): book is Book => Boolean(book));
  const referenceBook = books.find((book) => book.id === activeTimer?.bookId) ?? activeBook ?? deskBooks[0]
    ?? books.find(book => book.status === 'reading')
    ?? books.find(book => book.status === 'want-to-read');
  const dockAvailableWidth = width - insets.left - insets.right - 32;
  const dockWidth = Math.min(dockAvailableWidth, 420);

  const dockTextColor = gardenInk.text;
  const dockNight = phase === 'night';
  const dockLine = garden.line;
  const dockAccent = garden.accent;
  const dockMuted = gardenInk.muted;
  const dockSelection = garden.raised;
  const selectableBooks = deskBooks.length ? deskBooks : referenceBook ? [referenceBook] : [];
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
    runReadingAction(selection.action, selection.bookId);
  };

  const requestReading = (action: 'read' | 'register') => {
    if (selectableBooks.length === 1) runReadingAction(action, selectableBooks[0].id);
    else setReadingAction(action);
  };

  const runReadingAction = (action: 'read' | 'register', bookId: string) => {
    const store = useLibraryStore.getState();
    if (!store.deskBookIds.includes(bookId) && !store.selectActiveBook(bookId)) return;
    if (store.books.find(book => book.id === bookId)?.totalPages === 0) {
      router.push({ pathname: '/book-progress', params: { bookId, pagesFor: action } });
      return;
    }
    if (action === 'register') {
      trackEvent('reading_action_used', { action: 'register', surface: 'desk' });
      router.push({ pathname: '/reading-log', params: { bookId } });
    } else {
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
            ambience={phase}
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
                title={tourStep >= TOUR.start && activeBook ? 'Seu livro está na mesa' : 'Sua sala de leitura'}
                text={tourStep >= TOUR.start && activeBook
                  ? 'Use o cronômetro enquanto lê ou registre as páginas que já leu hoje.'
                  : 'Aqui ficam os livros da sua mesa e suas sessões. Primeiro, escolha um livro na estante.'}
                action={tourStep >= TOUR.start && activeBook ? 'Iniciar leitura' : 'Abrir estante'}
                skipLabel={tourStep >= TOUR.start && activeBook ? 'Já li hoje' : 'Depois'}
                onSkipStep={tourStep >= TOUR.start && activeBook
                  ? () => runReadingAction('register', activeBook.id)
                  : () => useLibraryStore.getState().setOnboardingStep(TOUR.goal)}
                onAction={tourStep >= TOUR.start && activeBook ? () => runReadingAction('read', activeBook.id) : () => {
                  useLibraryStore.getState().setOnboardingStep(TOUR.library);
                  openLibrary();
                }}
              />
            </View>
          )}
        {!showLoading && <DiscoveryTip area="room" night={dockNight}>Decore a sala com as coleções. Em Insights, acompanhe seu ritmo e veja quanto falta para terminar cada livro.</DiscoveryTip>}
          <View style={[styles.recentReadingDock, { width: dockWidth, backgroundColor: garden.surface, borderColor: dockLine }]}>
            <View style={styles.resumeBar}>
              {referenceBook ? (
                <>
                  <Pressable accessibilityRole="button" accessibilityHint="Abre os detalhes do livro"
                    onPress={() => openProgress(referenceBook.id)}
                    style={({ pressed }) => [styles.resumeBook, pressed && styles.pressed]}>
                    <Animated.View key={referenceBook.id} style={styles.coverLift}
                      entering={tourStep === TOUR.start ? FadeInDown.duration(260).reduceMotion(ReduceMotion.System) : undefined}>
                      <BookCover bookId={referenceBook.id} color={referenceBook.coverColor} coverUrl={referenceBook.coverUrl} artwork={referenceBook.artwork} style={styles.dockCover}>
                        <View style={styles.spine} />
                        <Text numberOfLines={3} style={styles.coverLabel}>{referenceBook.title}</Text>
                      </BookCover>
                    </Animated.View>
                    <View style={styles.bookCopy}>
                      <Text numberOfLines={2} style={[styles.resumeTitle, { color: dockTextColor }]}>{referenceBook.title}</Text>
                      <Text numberOfLines={1} style={[styles.resumeAuthor, { color: dockMuted }]}>{referenceBook.author}</Text>
                      <Text numberOfLines={1} style={[styles.page, { color: dockAccent }]}>
                        {referenceBook.currentPage > 0
                          ? `Pág. ${referenceBook.currentPage}${referenceBook.totalPages ? ` de ${referenceBook.totalPages}` : ''}`
                          : referenceBook.totalPages ? `${referenceBook.totalPages} páginas` : 'Primeira leitura'}
                      </Text>
                    </View>
                  </Pressable>
                  <View style={styles.resumeActionsCluster}>
                    <TourSpotlight active={tourStep !== undefined && tourStep >= TOUR.start && tourStep < TOUR.goal} night={dockNight}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={activeTimer ? 'Retomar sessão' : 'Iniciar leitura'}
                        onPress={() => requestReading('read')}
                        style={({ pressed }) => [styles.resumeActionPill, { backgroundColor: gardenInk.play }, tourStep !== undefined && tourStep >= TOUR.start && tourTargetStyle(dockNight), pressed && styles.pressed]}
                      >
                        <Ionicons name="play" color={garden.surface} size={13} style={styles.playIcon} accessible={false} />
                        <Text style={[styles.resumeActionLabel, { color: garden.surface }]}>Ler</Text>
                      </Pressable>
                    </TourSpotlight>
                    <View style={styles.resumeUtilities}>
                      {!showLoading ? <ReadingGoalRing night size={36} /> : <View style={styles.utilitySpacer} />}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Registrar leitura"
                        hitSlop={4}
                        onPress={() => requestReading('register')}
                        style={({ pressed }) => [
                          styles.utilityAction,
                          { backgroundColor: garden.raised },
                          pressed && { backgroundColor: dockSelection },
                        ]}
                      >
                        <Ionicons name="reader-outline" color={dockTextColor} size={16} accessible={false} />
                      </Pressable>
                    </View>
                  </View>
                </>
              ) : (
                <>
                  <Pressable accessibilityRole="button" onPress={books.length ? openLibrary : () => router.push('/books/catalog')} style={styles.emptyDeskAction}>
                    <Text style={[styles.resumeTitle, { color: dockAccent }]}>{books.length ? 'Escolher próxima leitura' : 'Adicionar meu primeiro livro'}</Text>
                  </Pressable>
                  {!showLoading ? <ReadingGoalRing night size={36} /> : null}
                </>
              )}
            </View>
          </View>
        </View>
      ) : null}

      {activeTimer && <RoomReadingSession key={activeTimer.id} timer={activeTimer} onLayout={updateDockBounds}
        top={insets.top + 12} bottom={Math.max(insets.bottom, 12) + 8} />}

      <LibrarySheet visible={readingAction !== undefined} onDismiss={openSelectedReading}
        title={readingAction === 'register' ? 'Registrar leitura' : activeTimer ? 'Retomar sessão' : 'Iniciar leitura'}
        onClose={() => setReadingAction(undefined)}
        backgroundColor={garden.surface}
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
  resumeBar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  resumeBook: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 11 },
  bookCopy: { flex: 1, minWidth: 0, gap: 2 },
  bookChoices: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start', gap: 10, paddingTop: 14, paddingBottom: 16 },
  bookOption: { flex: 1, maxWidth: 104, minWidth: 0, gap: 7 },
  choiceFrame: { padding: 3, borderWidth: 1, borderColor: 'transparent', borderRadius: 10 },
  choiceCover: { width: '100%', aspectRatio: 2 / 3, borderRadius: 6, overflow: 'hidden' },
  choiceTitle: { fontSize: 13, fontWeight: '500', textAlign: 'center' },
  resumeTitle: { fontFamily: typography.editorial, fontSize: 17.5, lineHeight: 22 },
  page: { fontSize: 12, fontWeight: '600', marginTop: 1 },
  coverLift: { transform: [{ rotate: '-3deg' }], shadowColor: colors.ink, shadowOpacity: 0.2, shadowRadius: 4, shadowOffset: { width: 1, height: 3 } },
  resumeAuthor: { fontSize: 12 },
  resumeActionsCluster: { width: 80, alignItems: 'stretch', gap: 7 },
  resumeActionPill: {
    width: 80, height: 34, borderRadius: radii.full, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5,
  },
  resumeActionLabel: { fontSize: 13, fontWeight: '600' },
  resumeUtilities: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  utilitySpacer: { width: 36, height: 36 },
  utilityAction: {
    width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radii.full,
  },
  playIcon: { marginLeft: 1 },
  screen: { flex: 1 },
  loadingContainer: { zIndex: 100 },
  recentReadingDockWrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    alignItems: 'center',
  },
  recentReadingDock: {
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  pressed: { opacity: 0.75 },
  spine: { position: 'absolute', left: 4, top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(0,0,0,0.22)' },
  coverLabel: { width: '82%', paddingVertical: 4, paddingHorizontal: 1, borderRadius: 2, textAlign: 'center', fontFamily: typography.editorial, fontSize: 8, color: colors.ink, backgroundColor: colors.paper },
  dockCover: {
    width: 46,
    height: 68,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
});
