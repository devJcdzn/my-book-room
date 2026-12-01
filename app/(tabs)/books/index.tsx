import { selectTourBook, TourHint, TourSpotlight, tourTargetStyle, useTourStep } from '@/src/components/onboarding-tour';
import { TOUR } from '@/src/utils/onboarding';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, Stack, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import { showAlert, showMenu } from '@/src/components/app-dialog';
import { AppTextInput, formFieldStyles } from '@/src/components/app-text-input';
import { BookModelPreview } from '@/src/components/book-model-preview';
import { useBookCoverUri } from '@/src/components/use-book-cover-uri';
import { BookCover } from '@/src/components/book-cover';
import { BookshelfPlank } from '@/src/components/bookshelf-plank';
import { ShareLibraryModal } from '@/src/components/books/share-library-modal';
import { ShelfProp } from '@/src/components/books/shelf-props';
import { LibrarySheet } from '@/src/components/library-sheet';
import { LibraryWallpaper } from '@/src/components/library-wallpaper';
import { useLibraryAppearance } from '@/src/hooks/use-library-appearance';
import {
  buildAllShelfRows,
  computeRowOccupiedWidth,
  estimateShelfEntryWidth,
  SHELF_COVER_HEIGHT,
  SHELF_COVER_WIDTH,
  SHELF_ITEM_GAP,
  SHELF_MAX_SPINE_WIDTH,
  SHELF_MIN_SPINE_WIDTH,
  SHELF_SPINE_HEIGHT,
  type ShelfRowItem,
} from '@/src/services/shelf-order';
import {
  DEFAULT_LIBRARY_NAME,
  LIBRARY_NAME_MAX_LENGTH,
  useLibraryStore,
} from '@/src/store/library-store';
import { controls, colors, darkTheme, radii, typography } from '@/src/theme';
import {
  getLibrarySheetContrast,
  SHELF_PROP_DIMENSIONS,
  SHELF_PROP_SLOT_WIDTH,
  type LibraryPaletteTokens,
  type ShelfPropId,
} from '@/src/library-palette';
import { bookThickness } from '@/src/types/book-artwork';
import type { Book } from '@/src/types/book';

type ShelfTab = 'want-to-read' | 'reading' | 'completed';
type ActiveLibrarySheet =
  | { type: 'add-book'; shelfId?: string; status: ShelfTab }
  | { type: 'rename-library' }
  | null;
type ShelfRow = { id: string; shelves: { id: string; status: ShelfTab }[]; index: number; addableShelfId?: string };
type DraggingItem =
  | { kind: 'book'; key: string; book: Book; sourceRowIndex: number; width: number; height: number }
  | { kind: 'prop'; key: string; propId: ShelfPropId; sourceRowIndex: number; width: number; height: number };
type DropPreview = { rowIndex: number; slotIndex: number };
type RowRect = { x: number; y: number; width: number; height: number };
type SlotRect = { x: number; width: number; height: number };

const DRAG_HOLD_MS = 260;

const SMOOTH_EASE = Easing.out(Easing.cubic);
const SHELF_LAYOUT = LinearTransition.duration(210)
  .easing(SMOOTH_EASE)
  .reduceMotion(ReduceMotion.System);
const spineAspectCache = new Map<string, number>();

export default function BooksScreen() {
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const shelfInnerWidth = Math.max(268, Math.min(windowWidth, 680) - 52);
  const books = useLibraryStore((state) => state.books);
  const activeBookId = useLibraryStore((state) => state.activeBookId);
  const wantToReadShelves = useLibraryStore((state) => state.wantToReadShelves);
  const readingShelves = useLibraryStore((state) => state.readingShelves);
  const completedShelves = useLibraryStore((state) => state.completedShelves);
  const propPlacements = useLibraryStore((state) => state.libraryPropPlacements);
  const libraryName = useLibraryStore((state) => state.libraryName);
  const setLibraryName = useLibraryStore((state) => state.setLibraryName);
  const toggleLibraryLights = useLibraryStore((state) => state.toggleLibraryLights);
  const reorderLibraryBook = useLibraryStore((state) => state.reorderLibraryBook);
  const moveLibraryShelfProp = useLibraryStore((state) => state.moveLibraryShelfProp);

  const {
    palette,
    isDarkSurface,
    sceneAmbience,
    lightsOn,
    fairyLightsActive,
    shelfProps,
  } = useLibraryAppearance();
  const sheetContrast = useMemo(() => getLibrarySheetContrast(palette), [palette]);
  const [activeSheet, setActiveSheet] = useState<ActiveLibrarySheet>(null);
  const [shareVisible, setShareVisible] = useState(false);
  const [previewBookId, setPreviewBookId] = useState<string | null>(null);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [propReactions, setPropReactions] = useState<Partial<Record<ShelfPropId, number>>>({});
  const [dragging, setDragging] = useState<DraggingItem | null>(null);
  const [dropPreview, setDropPreview] = useState<DropPreview | null>(null);
  const [viewportSignal, setViewportSignal] = useState('0');
  const verticalBucket = useRef(0);

  const displayLibraryName = libraryName || DEFAULT_LIBRARY_NAME;
  const screenRef = useRef<View>(null);
  const screenOriginRef = useRef({ x: 0, y: 0 });
  const rowViewRefs = useRef<Record<number, View | null>>({});
  const rowRectsRef = useRef<Record<number, RowRect>>({});
  const slotLayoutsRef = useRef<Record<number, Map<string, SlotRect>>>({});
  const dropGapRef = useRef<View | null>(null);
  const draggingRef = useRef<DraggingItem | null>(null);
  const dropPreviewRef = useRef<DropPreview | null>(null);
  const settlingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);
  const dragScale = useSharedValue(1);
  const dragRotate = useSharedValue(0);

  const cancelDrag = useCallback(() => {
    if (settlingTimeoutRef.current) {
      clearTimeout(settlingTimeoutRef.current);
      settlingTimeoutRef.current = null;
    }
    draggingRef.current = null;
    dropPreviewRef.current = null;
    dragScale.set(1);
    dragRotate.set(0);
    setDragging(null);
    setDropPreview(null);
  }, [dragRotate, dragScale]);

  useFocusEffect(useCallback(() => () => {
    cancelDrag();
  }, [cancelDrag]));

  useEffect(() => () => {
    if (settlingTimeoutRef.current) clearTimeout(settlingTimeoutRef.current);
  }, []);

  const shelfRows: ShelfRow[] = useMemo(() => {
    const baseCount = Math.max(1, readingShelves.length, completedShelves.length, wantToReadShelves.length);
    let highestRowWithBooks = -1;
    for (let i = 0; i < baseCount; i += 1) {
      const rowShelfIds = new Set(
        [readingShelves[i], completedShelves[i], wantToReadShelves[i]].filter(Boolean),
      );
      if (books.some((book) => Boolean(book.shelfId) && rowShelfIds.has(book.shelfId!))) {
        highestRowWithBooks = i;
      }
    }
    // Always display exactly 1 empty shelf row after the last shelf populated with at least one book
    const totalRows = Math.max(1, highestRowWithBooks + 2);
    return Array.from({ length: totalRows }, (_, index) => {
      const shelves: ShelfRow['shelves'] = [];
      if (readingShelves[index]) shelves.push({ id: readingShelves[index], status: 'reading' });
      if (completedShelves[index]) shelves.push({ id: completedShelves[index], status: 'completed' });
      if (wantToReadShelves[index]) shelves.push({ id: wantToReadShelves[index], status: 'want-to-read' });
      return {
        id: shelves[0]?.id ?? `trailing-empty-shelf-${index}`,
        shelves,
        index,
        addableShelfId: readingShelves[index],
      };
    });
  }, [readingShelves, completedShelves, wantToReadShelves, books]);

  const previewBook = useMemo(
    () => (previewBookId ? books.find((book) => book.id === previewBookId) : undefined),
    [books, previewBookId],
  );

  const rowItemsByIndex = useMemo(() => {
    const shelvesByRow = shelfRows.map((row) =>
      books.filter((book) => row.shelves.some((shelf) => shelf.id === book.shelfId)),
    );
    return buildAllShelfRows({
      shelvesByRow,
      shelfProps,
      propPlacements,
      maxRowWidth: shelfInnerWidth,
    });
  }, [shelfRows, books, shelfProps, propPlacements, shelfInnerWidth]);

  const rowItemsRef = useRef(rowItemsByIndex);
  useEffect(() => {
    rowItemsRef.current = rowItemsByIndex;
  }, [rowItemsByIndex]);

  const measureGeometry = useCallback(() => {
    screenRef.current?.measureInWindow((x, y) => {
      screenOriginRef.current = { x, y };
    });
    shelfRows.forEach((_, idx) => {
      rowViewRefs.current[idx]?.measureInWindow((x, y, width, height) => {
        if (width > 0 && height > 0) {
          rowRectsRef.current[idx] = { x, y, width, height };
        }
      });
    });
  }, [shelfRows]);

  const beginDrag = useCallback((
    baseItem: { kind: 'book'; key: string; book: Book } | { kind: 'prop'; key: string; propId: ShelfPropId },
    sourceRowIndex: number,
    absoluteX: number,
    absoluteY: number,
  ) => {
    if (settlingTimeoutRef.current) {
      clearTimeout(settlingTimeoutRef.current);
      settlingTimeoutRef.current = null;
    }
    measureGeometry();

    const measured = slotLayoutsRef.current[sourceRowIndex]?.get(baseItem.key);
    const propFallback = baseItem.kind === 'prop' ? SHELF_PROP_DIMENSIONS[baseItem.propId] : undefined;
    const width = measured?.width ?? (baseItem.kind === 'prop' ? SHELF_PROP_SLOT_WIDTH : propFallback?.width ?? 62);
    const height = measured?.height ?? propFallback?.height ?? SHELF_COVER_HEIGHT;
    const item: DraggingItem = { ...baseItem, sourceRowIndex, width, height };

    const sourceItems = rowItemsRef.current[sourceRowIndex] ?? [];
    const currentIndex = Math.max(0, sourceItems.findIndex((entry) => entry.key === item.key));
    const initialPreview: DropPreview = { rowIndex: sourceRowIndex, slotIndex: currentIndex };

    draggingRef.current = item;
    dropPreviewRef.current = initialPreview;

    dragX.set(absoluteX - screenOriginRef.current.x);
    dragY.set(absoluteY - screenOriginRef.current.y);
    dragScale.set(withTiming(1.04, { duration: 150, easing: SMOOTH_EASE, reduceMotion: ReduceMotion.System }));
    dragRotate.set(withTiming(1.2, { duration: 150, easing: SMOOTH_EASE, reduceMotion: ReduceMotion.System }));

    setDragging(item);
    setDropPreview(initialPreview);

    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
  }, [dragRotate, dragScale, dragX, dragY, measureGeometry]);

  const updateDrag = useCallback((absoluteX: number, absoluteY: number) => {
    const active = draggingRef.current;
    if (!active) return;

    dragX.set(absoluteX - screenOriginRef.current.x);
    dragY.set(absoluteY - screenOriginRef.current.y);

    const rects = rowRectsRef.current;
    const rowCount = rowItemsRef.current.length;
    if (rowCount === 0) return;

    let targetRowIndex = active.sourceRowIndex;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < rowCount; i += 1) {
      const rect = rects[i];
      if (!rect) continue;
      if (absoluteY >= rect.y - 12 && absoluteY <= rect.y + rect.height + 12) {
        targetRowIndex = i;
        bestDist = 0;
        break;
      }
      const center = rect.y + rect.height * 0.5;
      const dist = Math.abs(absoluteY - center);
      if (dist < bestDist) {
        bestDist = dist;
        targetRowIndex = i;
      }
    }

    if (targetRowIndex !== active.sourceRowIndex) {
      const candidateItems = rowItemsRef.current[targetRowIndex] ?? [];
      const candidateOther = candidateItems.filter((entry) => entry.key !== active.key);
      const occupied = computeRowOccupiedWidth(candidateOther, SHELF_ITEM_GAP, spineAspectCache);
      const activeWidth = active.kind === 'prop'
        ? SHELF_PROP_SLOT_WIDTH
        : estimateShelfEntryWidth({ kind: 'book', key: active.key, book: active.book });
      const required = occupied + (candidateOther.length > 0 ? SHELF_ITEM_GAP : 0) + activeWidth;
      if (required > shelfInnerWidth) {
        targetRowIndex = active.sourceRowIndex;
      }
    }

    const rowRect = rects[targetRowIndex];
    const items = rowItemsRef.current[targetRowIndex] ?? [];
    const contentX = rowRect ? absoluteX - rowRect.x - 14 : absoluteX;
    const slotMap = slotLayoutsRef.current[targetRowIndex];

    const otherItems = items.filter((entry) => entry.key !== active.key);
    let targetSlotIndex = otherItems.length;
    for (let i = 0; i < otherItems.length; i += 1) {
      const layout = slotMap?.get(otherItems[i].key);
      if (layout && contentX < layout.x + layout.width * 0.5) {
        targetSlotIndex = i;
        break;
      }
    }

    const prev = dropPreviewRef.current;
    if (prev && prev.rowIndex === targetRowIndex && prev.slotIndex === targetSlotIndex) return;

    const nextPreview: DropPreview = { rowIndex: targetRowIndex, slotIndex: targetSlotIndex };
    dropPreviewRef.current = nextPreview;
    setDropPreview(nextPreview);
    void Haptics.selectionAsync().catch(() => undefined);
  }, [dragX, dragY, shelfInnerWidth]);

  const commitDrop = useCallback((active: DraggingItem, target: DropPreview | null) => {
    if (target) {
      const { rowIndex: targetRowIndex, slotIndex: targetSlotIndex } = target;
      const items = rowItemsRef.current[targetRowIndex] ?? [];
      const otherItems = items.filter((entry) => entry.key !== active.key);

      if (active.kind === 'prop') {
        moveLibraryShelfProp(active.propId, targetRowIndex, targetSlotIndex);
      } else {
        let targetBookIndex = 0;
        for (let i = 0; i < targetSlotIndex && i < otherItems.length; i += 1) {
          if (otherItems[i].kind === 'book') targetBookIndex += 1;
        }
        reorderLibraryBook(active.book.id, targetRowIndex, targetBookIndex);

        otherItems.forEach((entry, idx) => {
          if (entry.kind !== 'prop') return;
          if (idx < targetSlotIndex && entry.placement.position > targetBookIndex) {
            moveLibraryShelfProp(entry.propId, targetRowIndex, targetBookIndex);
          } else if (idx >= targetSlotIndex && entry.placement.position <= targetBookIndex) {
            moveLibraryShelfProp(entry.propId, targetRowIndex, targetBookIndex + 1);
          }
        });
      }
    }

    draggingRef.current = null;
    dropPreviewRef.current = null;
    setDragging(null);
    setDropPreview(null);
    if (process.env.EXPO_OS === 'ios') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    }
  }, [moveLibraryShelfProp, reorderLibraryBook]);

  const endDrag = useCallback(() => {
    const active = draggingRef.current;
    if (!active) return;
    const target = dropPreviewRef.current;
    // Prevent duplicate calls while settling
    draggingRef.current = null;

    dragScale.set(withTiming(1, { duration: 155, easing: SMOOTH_EASE, reduceMotion: ReduceMotion.System }));
    dragRotate.set(withTiming(0, { duration: 155, easing: SMOOTH_EASE, reduceMotion: ReduceMotion.System }));

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (settlingTimeoutRef.current) {
        clearTimeout(settlingTimeoutRef.current);
        settlingTimeoutRef.current = null;
      }
      commitDrop(active, target);
    };

    // Always arm an unconditional fallback timer so drag can never freeze even if measureInWindow skips
    settlingTimeoutRef.current = setTimeout(finish, 165);

    if (dropGapRef.current) {
      dropGapRef.current.measureInWindow((gx, gy, gw, gh) => {
        if (settled) return;
        if (gw > 0 && gh > 0) {
          const destX = gx - screenOriginRef.current.x + gw * 0.5;
          const destY = (gy + gh) - screenOriginRef.current.y - Math.round(active.height * 0.38);
          dragX.set(withTiming(destX, { duration: 155, easing: SMOOTH_EASE, reduceMotion: ReduceMotion.System }));
          dragY.set(withTiming(destY, { duration: 155, easing: SMOOTH_EASE, reduceMotion: ReduceMotion.System }));
        }
      });
    }
  }, [commitDrop, dragRotate, dragScale, dragX, dragY]);

  const floatingOverlayStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: dragX.value },
      { translateY: dragY.value },
      { scale: dragScale.value },
      { rotate: `${dragRotate.value}deg` },
    ],
  }));

  const tourStep = useTourStep();
  const guidedLibrary = tourStep === TOUR.room || tourStep === TOUR.library;
  const openTourCatalog = () => {
    useLibraryStore.getState().setOnboardingStep(TOUR.library);
    router.navigate({ pathname: '/books/catalog', params: { from: 'onboarding' } });
  };
  const closePreviewImmediately = useCallback(() => {
    setPreviewVisible(false);
    setPreviewBookId(null);
  }, []);

  const startReadingFromPreview = useCallback((book: Book) => {
    const store = useLibraryStore.getState();
    const activeTimer = store.activeReadingTimer;
    if (activeTimer && activeTimer.bookId === book.id) {
      if (activeTimer.phase === 'paused') {
        store.resumeReadingTimer();
      }
      closePreviewImmediately();
      router.navigate('/(tabs)');
      return;
    }
    if (activeTimer && activeTimer.bookId !== book.id) {
      closePreviewImmediately();
      requestAnimationFrame(() => {
        showAlert(
          'Leitura em andamento',
          'Finalize ou pause a sessão atual na sala antes de iniciar outro livro.',
        );
      });
      return;
    }
    if (book.status === 'completed') {
      store.reopenBook(book.id);
    }
    const onDesk = store.deskBookIds.includes(book.id) || store.selectActiveBook(book.id);
    if (!onDesk) {
      closePreviewImmediately();
      requestAnimationFrame(() => {
        showAlert(
          'Mesa cheia',
          'A mesa comporta até três livros. Remova um livro da mesa antes de colocar outro.',
        );
      });
      return;
    }
    store.startReadingTimer(book.id);
    closePreviewImmediately();
    router.navigate('/(tabs)');
  }, [closePreviewImmediately]);

  const openRenameSheet = useCallback(() => {
    setRenameDraft(libraryName || DEFAULT_LIBRARY_NAME);
    setActiveSheet({ type: 'rename-library' });
  }, [libraryName]);

  const saveLibraryName = useCallback(() => {
    setLibraryName(renameDraft);
    setActiveSheet(null);
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
  }, [renameDraft, setLibraryName]);

  const openLibraryTitleMenu = useCallback(() => {
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
    showMenu(displayLibraryName, [
      { text: 'Renomear', onPress: openRenameSheet },
    ]);
  }, [displayLibraryName, openRenameSheet]);

  const beginDragByKey = useCallback((rowIndex: number, key: string, absoluteX: number, absoluteY: number) => {
    const entry = rowItemsRef.current[rowIndex]?.find((item) => item.key === key);
    if (!entry) return;
    if (entry.kind === 'book') {
      beginDrag({ kind: 'book', key: entry.key, book: entry.book }, rowIndex, absoluteX, absoluteY);
    } else {
      beginDrag({ kind: 'prop', key: entry.key, propId: entry.propId }, rowIndex, absoluteX, absoluteY);
    }
  }, [beginDrag]);

  const tapItemByKey = useCallback((rowIndex: number, key: string) => {
    if (draggingRef.current) return;
    const entry = rowItemsRef.current[rowIndex]?.find((item) => item.key === key);
    if (!entry) return;
    if (entry.kind === 'book') {
      cancelDrag();
      if (guidedLibrary) {
        useLibraryStore.getState().setOnboardingStep(TOUR.library);
        if (selectTourBook(entry.book.id)) return;
      }
      void Haptics.selectionAsync().catch(() => undefined);
      setPreviewBookId(entry.book.id);
      setPreviewVisible(true);
    } else {
      if (entry.propId === 'candle' || entry.propId === 'lamp') {
        toggleLibraryLights();
      } else {
        setPropReactions((prev) => ({ ...prev, [entry.propId]: (prev[entry.propId] ?? 0) + 1 }));
      }
      void Haptics.selectionAsync().catch(() => undefined);
    }
  }, [cancelDrag, guidedLibrary, toggleLibraryLights]);

  const closeSheet = () => setActiveSheet(null);

  return (
    <View ref={screenRef} collapsable={false} style={[styles.screen, { backgroundColor: palette.background }]}>
      <Stack.Screen options={{
        headerShown: false,
        contentStyle: { backgroundColor: palette.background },
      }} />
      <StatusBar style={isDarkSurface ? 'light' : 'dark'} />
      <LibraryWallpaper ambience={sceneAmbience} isDarkSurface={isDarkSurface} lightsOn={lightsOn} fairyLights={fairyLightsActive} />
      <ScrollView
        scrollEnabled={!dragging}
        scrollEventThrottle={100}
        onScroll={({ nativeEvent }) => {
          const bucket = Math.floor(nativeEvent.contentOffset.y / 48);
          if (verticalBucket.current !== bucket) { verticalBucket.current = bucket; setViewportSignal(String(bucket)); }
        }}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 12) + 96 },
          process.env.EXPO_OS !== 'ios' && { paddingTop: insets.top + 14 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        style={styles.scroll}
      >
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${displayLibraryName}, opções da biblioteca`}
            accessibilityHint="Abre opções para renomear a biblioteca"
            onPress={openLibraryTitleMenu}
            style={({ pressed }) => [styles.headerTitleButton, pressed && styles.pressed]}
          >
            <Text
              accessibilityRole="header"
              ellipsizeMode="tail"
              numberOfLines={1}
              style={[styles.headerTitle, { color: palette.text }]}
            >
              {displayLibraryName}
            </Text>
            <Ionicons
              name="chevron-down"
              size={18}
              color={palette.mutedText}
              style={styles.headerTitleChevron}
              accessible={false}
            />
          </Pressable>
          <View style={[styles.controlGroup, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <TourSpotlight active={guidedLibrary} night={isDarkSurface}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Adicionar livro"
                onPress={guidedLibrary ? openTourCatalog : () => setActiveSheet({ type: 'add-book', status: 'reading' })}
                style={[styles.control, guidedLibrary && tourTargetStyle(isDarkSurface)]}
              >
                {({ pressed }) => (
                  <View style={[styles.controlGlyph, pressed && { backgroundColor: isDarkSurface ? darkTheme.selection : colors.sageSoft }]}>
                    <Ionicons name="add" size={21} color={palette.accent} accessible={false} />
                  </View>
                )}
              </Pressable>
            </TourSpotlight>
            <View style={[styles.controlDivider, { backgroundColor: palette.border }]} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Compartilhar biblioteca"
              onPress={() => {
                if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                setShareVisible(true);
              }}
              style={styles.control}
            >
              {({ pressed }) => (
                <View style={[styles.controlGlyph, pressed && { backgroundColor: isDarkSurface ? darkTheme.selection : colors.sageSoft }]}>
                  <Ionicons name="share-outline" size={19} color={palette.text} accessible={false} />
                </View>
              )}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Personalizar aparência da biblioteca"
              onPress={() => router.navigate('/books/appearance')}
              style={styles.control}
            >
              {({ pressed }) => (
                <View style={[styles.controlGlyph, pressed && { backgroundColor: isDarkSurface ? darkTheme.selection : colors.sageSoft }]}>
                  <Ionicons name="color-palette-outline" size={19} color={palette.text} accessible={false} />
                </View>
              )}
            </Pressable>
          </View>
        </View>
        {guidedLibrary ? (
          <View style={styles.tourHintInset}>
            <TourHint
              night={isDarkSurface}
              title={books.length > 0 ? 'Escolha um livro para a mesa' : 'Adicione seu primeiro livro'}
              text={books.length > 0
                ? 'Toque em qualquer livro da estante para levar à mesa, ou adicione um novo título no botão +.'
                : 'Toque no + para buscar um livro no catálogo ou escanear a capa de um livro físico.'}
              action={books.length > 0 ? 'Adicionar livro' : 'Buscar no catálogo'}
              onAction={openTourCatalog}
              onSkipStep={() => {
                const existing = books.find(book => book.id === activeBookId) ?? books.find(book => book.status === 'reading');
                if (selectTourBook(existing?.id)) return;
                useLibraryStore.getState().setOnboardingStep(TOUR.goal);
                router.replace('/onboarding');
              }}
            />
          </View>
        ) : null}
        <Shelf
          emptyState={!shelfRows.length ? (
            <BookSlot color={palette.accent} label="Adicionar livro" onPress={guidedLibrary ? openTourCatalog : () => router.navigate('/books/catalog')} />
          ) : null}
          bookCount={books.length}
          viewportSignal={viewportSignal}
          shelfInnerWidth={shelfInnerWidth}
          shelfRows={shelfRows}
          rowItemsByIndex={rowItemsByIndex}
          isActive={(book) => book.id === activeBookId}
          isNight={isDarkSurface}
          lightsOn={lightsOn}
          fairyLightsActive={fairyLightsActive}
          dragging={dragging}
          dropPreview={dropPreview}
          onRegisterRowView={(index, node) => { rowViewRefs.current[index] = node; }}
          onRegisterDropGap={(node) => { dropGapRef.current = node; }}
          onSlotLayout={(rowIndex, key, rect) => {
            let map = slotLayoutsRef.current[rowIndex];
            if (!map) {
              map = new Map();
              slotLayoutsRef.current[rowIndex] = map;
            }
            map.set(key, rect);
          }}
          onBeginDrag={beginDragByKey}
          onUpdateDrag={updateDrag}
          onEndDrag={endDrag}
          propReactions={propReactions}
          onTapItem={tapItemByKey}
          palette={palette}
          onAddBook={(shelfId) => guidedLibrary ? openTourCatalog() : setActiveSheet({ type: 'add-book', shelfId, status: 'reading' })}
        />
      </ScrollView>

      {/* Floating ambient lights toggle at bottom-right */}
      {!dragging ? (
        <Animated.View
          entering={FadeIn.duration(160).reduceMotion(ReduceMotion.System)}
          exiting={FadeOut.duration(120).reduceMotion(ReduceMotion.System)}
          style={[
            styles.lightsFabWrap,
            { bottom: Math.max(insets.bottom, 12) + 84 },
          ]}
        >
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: lightsOn }}
            accessibilityLabel={lightsOn ? 'Apagar luzes da biblioteca' : 'Acender luzes da biblioteca'}
            onPress={() => {
              if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
              toggleLibraryLights();
            }}
            style={({ pressed }) => [
              styles.lightsFab,
              {
                backgroundColor: lightsOn ? (isDarkSurface ? '#3B2F20' : '#FFF4DC') : palette.surface,
                borderColor: lightsOn ? (isDarkSurface ? '#87683B' : '#DFC38D') : palette.border,
              },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              name={lightsOn ? 'bulb' : 'bulb-outline'}
              size={22}
              color={lightsOn ? (isDarkSurface ? '#FFD685' : '#9E6816') : palette.mutedText}
            />
          </Pressable>
        </Animated.View>
      ) : null}

      {/* Interactive 3D Book Viewer with quick-action dock */}
      {previewBook && previewVisible ? (
        <BookModelPreview
          book={previewBook}
          visible={previewVisible}
          onClose={closePreviewImmediately}
          footer={(
            <PreviewActionDock
              onOpenBook={() => {
                const target = previewBook;
                if (process.env.EXPO_OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                closePreviewImmediately();
                router.navigate({ pathname: '/book-progress', params: { bookId: target.id } });
              }}
              onStartReading={() => {
                const target = previewBook;
                if (process.env.EXPO_OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                startReadingFromPreview(target);
              }}
              onScan={() => {
                const target = previewBook;
                if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                closePreviewImmediately();
                router.navigate({ pathname: '/book-scanner', params: { bookId: target.id } });
              }}
            />
          )}
        />
      ) : null}

      {/* Subtle editorial status pill while reorganizing */}
      {dragging ? (
        <Animated.View
          pointerEvents="none"
          entering={FadeIn.duration(160).reduceMotion(ReduceMotion.System)}
          exiting={FadeOut.duration(140).reduceMotion(ReduceMotion.System)}
          style={[
            styles.dragModeBanner,
            {
              top: (process.env.EXPO_OS === 'ios' ? 14 : insets.top + 14),
              backgroundColor: palette.surface,
              borderColor: palette.border,
            },
          ]}
        >
          <Ionicons name="move-outline" size={15} color={palette.accent} accessible={false} />
          <Text style={[styles.dragModeText, { color: palette.text }]}>
            Arraste para reposicionar
          </Text>
        </Animated.View>
      ) : null}

      {/* Smooth floating drag overlay anchored cleanly under the finger */}
      {dragging ? (
        <Animated.View pointerEvents="none" style={[styles.dragOverlay, floatingOverlayStyle]}>
          <View
            style={[
              styles.dragOverlayInner,
              {
                marginLeft: -Math.round(dragging.width * 0.5),
                marginTop: -Math.round(dragging.height * 0.62),
              },
            ]}
          >
            {dragging.kind === 'book' ? (
              <ShelfBookFace
                book={dragging.book}
                lean={0}
                label={dragging.book.title}
              />
            ) : (
              <ShelfProp propId={dragging.propId} size="regular" lightsOn={lightsOn} animated={false} disableInternalPress />
            )}
          </View>
        </Animated.View>
      ) : null}

      <ShareLibraryModal visible={shareVisible} onClose={() => setShareVisible(false)} />
      <LibrarySheet
        backgroundColor={palette.surface}
        borderColor={palette.border}
        hasForm={activeSheet?.type === 'rename-library'}
        mutedColor={palette.mutedText}
        onClose={closeSheet}
        textColor={palette.text}
        title={activeSheet?.type === 'rename-library' ? 'Renomear biblioteca' : 'Adicionar livro'}
        visible={activeSheet !== null}
      >
        {activeSheet?.type === 'add-book' ? (
          <View style={styles.addBookInset}>
            <View style={[styles.addBookOptions, { borderColor: palette.border }]}>
              <SheetAction
                icon="search-outline"
                iconChipBg={sheetContrast.iconChipBg}
                palette={palette}
                title="Buscar no catálogo"
                onPress={() => {
                  const { shelfId, status } = activeSheet;
                  closeSheet();
                  router.navigate({ pathname: '/books/catalog', params: { ...(shelfId ? { shelfId } : {}), status } });
                }}
              />
              <View style={[styles.addBookDivider, { backgroundColor: palette.border }]} />
              <SheetAction
                icon="scan-outline"
                iconChipBg={sheetContrast.iconChipBg}
                palette={palette}
                title="Cadastrar ou escanear"
                onPress={() => {
                  const { shelfId, status } = activeSheet;
                  closeSheet();
                  router.navigate({ pathname: '/book-scanner', params: { ...(shelfId ? { shelfId } : {}), status } });
                }}
              />
            </View>
          </View>
        ) : activeSheet?.type === 'rename-library' ? (
          <View style={styles.renameForm}>
            <AppTextInput
              accessibilityLabel="Nome da biblioteca"
              autoFocus
              clearButtonMode="while-editing"
              keyboardAppearance={isDarkSurface ? 'dark' : 'light'}
              maxLength={LIBRARY_NAME_MAX_LENGTH}
              onChangeText={setRenameDraft}
              onSubmitEditing={saveLibraryName}
              placeholder={DEFAULT_LIBRARY_NAME}
              placeholderTextColor={palette.mutedText}
              returnKeyType="done"
              selectionColor={palette.accent}
              selectTextOnFocus
              style={[
                formFieldStyles.field,
                isDarkSurface && formFieldStyles.night,
                styles.renameInput,
                { borderColor: palette.border, backgroundColor: sheetContrast.inputBg, color: palette.text },
              ]}
              value={renameDraft}
            />
            <View style={styles.renameActions}>
              {libraryName ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setLibraryName('');
                    setActiveSheet(null);
                    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                  }}
                  style={({ pressed }) => [
                    styles.renameSecondaryButton,
                    { borderColor: palette.border, backgroundColor: sheetContrast.secondaryBg },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={[styles.renameSecondaryLabel, { color: sheetContrast.secondaryText }]}>Restaurar padrão</Text>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                onPress={saveLibraryName}
                style={({ pressed }) => [
                  styles.renamePrimaryButton,
                  { backgroundColor: palette.accent },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.renamePrimaryLabel, { color: sheetContrast.onAccent }]}>Salvar</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </LibrarySheet>
    </View>
  );
}

function PreviewActionDock({
  onOpenBook,
  onStartReading,
  onScan,
}: {
  onOpenBook: () => void;
  onStartReading: () => void;
  onScan: () => void;
}) {
  return (
    <View style={styles.previewDock}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ir para o livro"
        onPress={onOpenBook}
        style={({ pressed }) => [styles.previewDockButton, pressed && styles.pressed]}
      >
        <Ionicons name="book-outline" size={20} color="#F5EFE4" accessible={false} />
        <Text numberOfLines={1} style={styles.previewDockLabel}>Ir para o livro</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Iniciar leitura"
        onPress={onStartReading}
        style={({ pressed }) => [styles.previewDockButton, styles.previewDockPrimaryButton, pressed && styles.pressed]}
      >
        <Ionicons name="play" size={19} color="#1C1714" accessible={false} />
        <Text numberOfLines={1} style={[styles.previewDockLabel, styles.previewDockPrimaryLabel]}>Iniciar leitura</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Escanear"
        onPress={onScan}
        style={({ pressed }) => [styles.previewDockButton, pressed && styles.pressed]}
      >
        <Ionicons name="scan-outline" size={20} color="#F5EFE4" accessible={false} />
        <Text numberOfLines={1} style={styles.previewDockLabel}>Escanear</Text>
      </Pressable>
    </View>
  );
}

function SheetAction({
  icon,
  iconChipBg,
  onPress,
  palette,
  title,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  iconChipBg: string;
  onPress: () => void;
  palette: LibraryPaletteTokens;
  title: string;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.sheetAction, { backgroundColor: palette.mutedSurface }, pressed && styles.pressed]}>
      <View style={[styles.sheetActionIcon, { backgroundColor: iconChipBg }]}>
        <Ionicons color={palette.accent} name={icon} size={21} accessible={false} />
      </View>
      <View style={styles.sheetActionCopy}>
        <Text style={[styles.sheetActionTitle, { color: palette.text }]}>{title}</Text>
      </View>
      <Ionicons color={palette.mutedText} name="chevron-forward" size={18} accessible={false} />
    </Pressable>
  );
}

function Shelf({
  viewportSignal,
  shelfInnerWidth,
  emptyState,
  bookCount,
  shelfRows,
  rowItemsByIndex,
  isActive,
  isNight,
  lightsOn,
  fairyLightsActive,
  dragging,
  dropPreview,
  onRegisterRowView,
  onRegisterDropGap,
  onSlotLayout,
  onBeginDrag,
  onUpdateDrag,
  onEndDrag,
  propReactions,
  onTapItem,
  palette,
  onAddBook,
}: {
  viewportSignal: string;
  shelfInnerWidth: number;
  emptyState: ReactNode;
  bookCount: number;
  shelfRows: ShelfRow[];
  rowItemsByIndex: ShelfRowItem[][];
  isActive: (book: Book) => boolean;
  isNight: boolean;
  lightsOn: boolean;
  fairyLightsActive: boolean;
  dragging: DraggingItem | null;
  dropPreview: DropPreview | null;
  onRegisterRowView: (index: number, node: View | null) => void;
  onRegisterDropGap: (node: View | null) => void;
  onSlotLayout: (rowIndex: number, key: string, rect: SlotRect) => void;
  onBeginDrag: (rowIndex: number, key: string, absoluteX: number, absoluteY: number) => void;
  onUpdateDrag: (absoluteX: number, absoluteY: number) => void;
  onEndDrag: () => void;
  propReactions: Partial<Record<ShelfPropId, number>>;
  onTapItem: (rowIndex: number, key: string) => void;
  palette: LibraryPaletteTokens;
  onAddBook: (shelfId?: string) => void;
}) {
  const draggingKey = dragging?.key ?? null;

  return (
    <View style={styles.shelfSection}>
      {!shelfRows.length && emptyState ? <View style={styles.emptyBookRow}>{emptyState}</View> : null}
      {shelfRows.map((row, index) => {
        const items = rowItemsByIndex[index] ?? [];
        const shelfBooks = items.filter((entry): entry is Extract<ShelfRowItem, { kind: 'book' }> => entry.kind === 'book');
        const lastBookId = shelfBooks.length > 1 ? shelfBooks[shelfBooks.length - 1].book.id : undefined;

        const isDropTargetRow = Boolean(dragging && dropPreview?.rowIndex === index);
        const dropSlotIndex = isDropTargetRow ? dropPreview!.slotIndex : -1;

        const rowOccupiedWidth = computeRowOccupiedWidth(items, SHELF_ITEM_GAP, spineAspectCache);
        const addSlotSpace = (items.length > 0 ? SHELF_ITEM_GAP : 0) + SHELF_COVER_WIDTH;
        const showInlineBookSlot = !draggingKey && (rowOccupiedWidth + addSlotSpace <= shelfInnerWidth);

        // Build visible sequence keeping the dragged item mounted in its source row (hidden/absolute)
        // so its GestureDetector never unmounts mid-drag, while inserting a smooth animated DropGap at dropSlotIndex.
        let visibleCounter = 0;
        const rowNodes: ReactNode[] = [];

        const renderDropGap = () => {
          if (!dragging || !isDropTargetRow) return null;
          return (
            <Animated.View
              key={`drop-gap-${index}`}
              ref={onRegisterDropGap}
              collapsable={false}
              layout={SHELF_LAYOUT}
              entering={FadeIn.duration(110).reduceMotion(ReduceMotion.System)}
              style={[
                styles.dropGap,
                {
                  width: Math.max(26, dragging.width),
                  height: Math.min(spineHeight, Math.max(36, dragging.height)),
                  borderColor: palette.accent,
                  backgroundColor: isNight ? 'rgba(255, 244, 224, 0.06)' : 'rgba(50, 37, 31, 0.04)',
                },
              ]}
            />
          );
        };

        for (const item of items) {
          const isBeingDragged = draggingKey === item.key;

          if (!isBeingDragged && isDropTargetRow && visibleCounter === dropSlotIndex) {
            rowNodes.push(renderDropGap());
          }

          if (item.kind === 'book') {
            rowNodes.push(
              <DraggableShelfSlot
                key={item.key}
                rowIndex={index}
                itemKey={item.key}
                dragDelayMs={DRAG_HOLD_MS}
                isBeingDragged={isBeingDragged}
                dimmed={Boolean(draggingKey && !isBeingDragged)}
                onLayoutSlot={onSlotLayout}
                onTap={onTapItem}
                onBeginDrag={onBeginDrag}
                onUpdateDrag={onUpdateDrag}
                onEndDrag={onEndDrag}
              >
                <ShelfBookFace
                  book={item.book}
                  lean={item.book.id === lastBookId && !draggingKey ? -3 : 0}
                  label={`${item.book.title}, ${item.book.author}${isActive(item.book) ? ', na mesa' : ''}`}
                />
              </DraggableShelfSlot>,
            );
          } else {
            rowNodes.push(
              <DraggableShelfSlot
                key={item.key}
                rowIndex={index}
                itemKey={item.key}
                dragDelayMs={DRAG_HOLD_MS}
                isBeingDragged={isBeingDragged}
                dimmed={Boolean(draggingKey && !isBeingDragged)}
                onLayoutSlot={onSlotLayout}
                onTap={onTapItem}
                onBeginDrag={onBeginDrag}
                onUpdateDrag={onUpdateDrag}
                onEndDrag={onEndDrag}
                style={styles.shelfPropSlot}
              >
                <ShelfProp
                  propId={item.propId}
                  viewportSignal={viewportSignal}
                  size="regular"
                  lightsOn={lightsOn}
                  disableInternalPress
                  reactionTrigger={propReactions[item.propId] ?? 0}
                />
              </DraggableShelfSlot>,
            );
          }

          if (!isBeingDragged) {
            visibleCounter += 1;
          }
        }

        if (isDropTargetRow && dropSlotIndex >= visibleCounter) {
          rowNodes.push(renderDropGap());
        }

        return (
          <View
            key={row.id}
            ref={(node) => onRegisterRowView(index, node)}
            collapsable={false}
            style={styles.singleShelf}
          >
            <View style={styles.bookRowViewport}>
              <View style={styles.bookRow}>
                {rowNodes}
                {showInlineBookSlot ? (
                  <Animated.View layout={draggingKey ? SHELF_LAYOUT : undefined}>
                    <BookSlot color={palette.accent} label="Adicionar livro à prateleira" onPress={() => onAddBook(row.addableShelfId)} />
                  </Animated.View>
                ) : index === 0 && items.length === 0 ? emptyState : null}
              </View>
            </View>
            <View style={[styles.shelfBoard, isDropTargetRow && styles.shelfBoardReceiving]}>
              <BookshelfPlank
                isNight={isNight}
                showFairyLights={fairyLightsActive}
                lightsOn={lightsOn}
                size="regular"
              />
            </View>
          </View>
        );
      })}
      <View style={styles.shelfFooter}>
        <Text style={[styles.bookCount, { color: palette.mutedText }]}>{bookCount} {bookCount === 1 ? 'livro' : 'livros'}</Text>
      </View>
    </View>
  );
}

function DraggableShelfSlot({
  children,
  rowIndex,
  itemKey,
  dragDelayMs,
  isBeingDragged,
  dimmed,
  onLayoutSlot,
  onTap,
  onBeginDrag,
  onUpdateDrag,
  onEndDrag,
  style,
}: {
  children: ReactNode;
  rowIndex: number;
  itemKey: string;
  dragDelayMs: number;
  isBeingDragged: boolean;
  dimmed?: boolean;
  onLayoutSlot: (rowIndex: number, key: string, rect: SlotRect) => void;
  onTap: (rowIndex: number, key: string) => void;
  onBeginDrag: (rowIndex: number, key: string, absoluteX: number, absoluteY: number) => void;
  onUpdateDrag: (absoluteX: number, absoluteY: number) => void;
  onEndDrag: () => void;
  style?: ComponentProps<typeof View>['style'];
}) {
  const holdScale = useSharedValue(1);

  const gesture = useMemo(() => {
    const pan = Gesture.Pan()
      .maxPointers(1)
      .activateAfterLongPress(dragDelayMs)
      .shouldCancelWhenOutside(false)
      .runOnJS(true)
      .onBegin(() => {
        holdScale.set(withTiming(0.97, { duration: 160, easing: SMOOTH_EASE, reduceMotion: ReduceMotion.System }));
      })
      .onStart((event) => {
        holdScale.set(1);
        onBeginDrag(rowIndex, itemKey, event.absoluteX, event.absoluteY);
      })
      .onUpdate((event) => {
        onUpdateDrag(event.absoluteX, event.absoluteY);
      })
      .onFinalize(() => {
        holdScale.set(withTiming(1, { duration: 140, easing: SMOOTH_EASE, reduceMotion: ReduceMotion.System }));
        onEndDrag();
      });

    const tap = Gesture.Tap()
      .maxDuration(350)
      .maxDistance(10)
      .runOnJS(true)
      .onEnd(() => {
        holdScale.set(1);
        onTap(rowIndex, itemKey);
      });

    return Gesture.Race(pan, tap);
  }, [dragDelayMs, rowIndex, itemKey, holdScale, onBeginDrag, onUpdateDrag, onEndDrag, onTap]);

  const holdStyle = useAnimatedStyle(() => ({
    transform: [{ scale: holdScale.value }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        collapsable={false}
        layout={dimmed ? SHELF_LAYOUT : undefined}
        onLayout={(event) => {
          if (isBeingDragged) return;
          const { x, width, height } = event.nativeEvent.layout;
          if (width > 0 && height > 0) onLayoutSlot(rowIndex, itemKey, { x, width, height });
        }}
        style={[
          style,
          holdStyle,
          dimmed && styles.dimmedWhileDragging,
          isBeingDragged && styles.draggedSourceHidden,
        ]}
      >
        {isBeingDragged ? null : children}
      </Animated.View>
    </GestureDetector>
  );
}

function BookSlot({ color, label, onPress }: {
  color: string; label: string; onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [styles.bookButton, styles.emptyBookSlot, { borderColor: color }, pressed && styles.pressed]}>
      <Ionicons name="add" color={color} size={26} accessible={false} />
    </Pressable>
  );
}

const bookHeight = SHELF_COVER_HEIGHT;
const spineHeight = SHELF_SPINE_HEIGHT;

function ShelfBookFace({ book, lean, label }: {
  book: Book; lean: number; label: string;
}) {
  const spine = useBookCoverUri(book, 'spine');
  const [loaded, setLoaded] = useState<{ uri: string; aspect: number }>();
  const cachedAspect = spine ? spineAspectCache.get(spine) : undefined;
  const showingSpine = Boolean(spine && book.shelfFace !== 'cover');
  const aspect = (spine && loaded?.uri === spine ? loaded.aspect : undefined) ?? cachedAspect ?? bookThickness(book.totalPages);
  const naturalWidth = spineHeight * aspect;
  // Boost readability of very thin spines while preserving natural proportions for medium/thick spines
  const spineWidth = Math.max(SHELF_MIN_SPINE_WIDTH, Math.min(SHELF_MAX_SPINE_WIDTH, Math.round(naturalWidth)));
  const restingLean = showingSpine ? lean : 0;
  return (
    <View
      accessible
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityHint="Abre a visualização 3D do livro"
      style={[styles.bookButton, restingLean !== 0 && styles.leaningBook]}
    >
      <View pointerEvents="none" style={styles.bookContact} />
      <View style={[styles.bookDepth, restingLean !== 0 && { transform: [{ rotate: `${restingLean}deg` }] }]}>
        <View pointerEvents="none" style={[styles.bookSide, showingSpine && styles.spineSide,
          { backgroundColor: book.dominantCoverColor ?? book.coverColor }]}>
          <View style={styles.bookSideShade} />
        </View>
        {showingSpine && spine ? (
          <Image
            source={spine}
            recyclingKey={spine}
            cachePolicy="memory-disk"
            contentFit="fill"
            transition={0}
            onLoad={({ source }) => {
              if (source.width > 0 && source.height > 0) {
                const ratio = source.width / source.height;
                spineAspectCache.set(spine, ratio);
                setLoaded({ uri: spine, aspect: ratio });
              }
            }}
            style={[styles.shelfSpine, { width: spineWidth, height: spineHeight }]}
          />
        ) : (
          <BookCover instant color={book.coverColor} coverUrl={book.coverUrl} artwork={book.artwork} style={styles.cover}>
            {!book.coverUrl && <Text numberOfLines={4} style={styles.coverTitle}>{book.title}</Text>}
          </BookCover>
        )}
        <View pointerEvents="none" style={[styles.bookRim, showingSpine && styles.spineRim]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.cream },
  scroll: { flex: 1 },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingTop: 18, paddingBottom: 24, gap: 18 },
  header: { minHeight: 52, marginHorizontal: 18, paddingVertical: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headerTitleButton: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 4 },
  headerTitle: { flexShrink: 1, textAlign: 'left', fontFamily: typography.editorial, fontSize: 30, lineHeight: 38 },
  headerTitleChevron: { marginTop: 4 },
  tourHintInset: { marginHorizontal: 18 },
  controlGroup: { flexDirection: 'row', alignItems: 'center', borderRadius: radii.full, borderWidth: StyleSheet.hairlineWidth },
  controlDivider: { width: StyleSheet.hairlineWidth, height: 20, alignSelf: 'center' },
  control: { width: 44, height: 44, borderRadius: radii.full, alignItems: 'center', justifyContent: 'center' },
  controlGlyph: { width: 32, height: 32, borderRadius: radii.full, alignItems: 'center', justifyContent: 'center' },
  lightsFabWrap: {
    position: 'absolute',
    right: 20,
    zIndex: 40,
  },
  lightsFab: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 6px 16px rgba(10, 8, 6, 0.22)',
  },
  shelfSection: { gap: 6 },
  shelfFooter: { alignItems: 'center', gap: 10, marginTop: 8 },
  singleShelf: { marginHorizontal: 12 },
  bookRowViewport: { height: spineHeight + 14, zIndex: 2, overflow: 'hidden' },
  shelfBoard: { marginTop: -5, zIndex: 1 },
  shelfBoardReceiving: { transform: [{ scaleX: 1.006 }] },
  bookRow: { height: '100%', flexDirection: 'row', alignItems: 'flex-end', gap: SHELF_ITEM_GAP, paddingHorizontal: 14 },
  shelfPropSlot: {
    width: SHELF_PROP_SLOT_WIDTH,
    alignItems: 'center',
    alignSelf: 'flex-end',
    justifyContent: 'flex-end',
  },
  previewDock: {
    width: '100%',
    maxWidth: 420,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 6,
    borderRadius: 24,
    borderCurve: 'continuous',
    backgroundColor: '#1F1B18',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(245, 239, 228, 0.16)',
    boxShadow: '0px 10px 26px rgba(0, 0, 0, 0.45)',
  },
  previewDockButton: {
    flex: 1,
    minHeight: 54,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 18,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#2D2723',
  },
  previewDockPrimaryButton: {
    backgroundColor: '#F5EFE4',
  },
  previewDockLabel: {
    color: '#F5EFE4',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  previewDockPrimaryLabel: {
    color: '#1C1714',
  },
  renameForm: {
    paddingTop: 10,
    paddingBottom: 4,
    gap: 14,
  },
  renameInput: {
    fontSize: 16,
  },
  renameActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
  },
  renameSecondaryButton: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  renameSecondaryLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  renamePrimaryButton: {
    minHeight: 44,
    minWidth: 104,
    paddingHorizontal: 20,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  renamePrimaryLabel: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '600',
  },
  draggedSourceHidden: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    width: 1,
    height: 1,
    overflow: 'hidden',
  },
  dimmedWhileDragging: {
    opacity: 0.82,
  },
  dragModeBanner: {
    position: 'absolute',
    alignSelf: 'center',
    zIndex: 45,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    boxShadow: '0px 8px 20px rgba(10, 8, 6, 0.24)',
  },
  dragModeText: {
    fontSize: 13,
    fontWeight: '600',
  },
  dropGap: {
    borderRadius: radii.small,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignSelf: 'flex-end',
  },
  dragOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 50,
  },
  dragOverlayInner: {
    boxShadow: '0px 18px 34px rgba(12, 8, 5, 0.42)',
  },
  emptyBookRow: { minHeight: 148, justifyContent: 'flex-end', alignItems: 'flex-start', paddingHorizontal: 14 },
  emptyBookSlot: { width: SHELF_COVER_WIDTH, height: bookHeight, justifyContent: 'center', borderWidth: 1, borderStyle: 'dashed', borderRadius: radii.small, borderCurve: 'continuous' },
  bookButton: { minHeight: bookHeight, alignItems: 'center', justifyContent: 'flex-end' },
  leaningBook: { marginLeft: 4 },
  bookDepth: { transformOrigin: 'center bottom', boxShadow: '2px 3px 5px rgba(35, 24, 17, 0.20)' },
  bookContact: { position: 'absolute', left: 1, right: -3, bottom: 0, height: 3, borderRadius: 3, backgroundColor: '#39291D', opacity: 0.2 },
  bookSide: { position: 'absolute', top: 2, bottom: 0, right: -2, width: 4, borderRadius: 2, overflow: 'hidden' },
  spineSide: { right: -1, width: 3 },
  bookSideShade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(25, 17, 12, 0.36)' },
  bookRim: { ...StyleSheet.absoluteFill, borderRadius: 5, borderLeftWidth: 2, borderTopWidth: StyleSheet.hairlineWidth,
    borderRightWidth: 2, borderBottomWidth: StyleSheet.hairlineWidth, borderLeftColor: 'rgba(30, 20, 15, 0.22)',
    borderRightColor: 'rgba(30, 20, 15, 0.24)', borderBottomColor: 'rgba(30, 20, 15, 0.25)', borderTopColor: 'rgba(255, 255, 255, 0.34)' },
  spineRim: { borderRadius: 2, borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth },
  shelfSpine: { borderRadius: 2 },
  cover: { width: SHELF_COVER_WIDTH, height: bookHeight, borderRadius: 5, borderCurve: 'continuous', justifyContent: 'center', padding: 8 },
  coverTitle: { color: colors.ink, backgroundColor: colors.paper, borderRadius: 4, overflow: 'hidden', padding: 5, fontFamily: typography.editorial, fontSize: 12, textAlign: 'center' },
  bookCount: { textAlign: 'center', fontSize: 12 },
  addBookInset: { paddingTop: 10, paddingBottom: 4 },
  addBookOptions: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radii.large, borderCurve: 'continuous', overflow: 'hidden' },
  addBookDivider: { height: StyleSheet.hairlineWidth, marginLeft: 64 },
  sheetAction: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 8 },
  sheetActionIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  sheetActionCopy: { flex: 1, gap: 3 },
  sheetActionTitle: { fontSize: 14, fontWeight: '600' },
  pressed: controls.buttonPressed,
});
