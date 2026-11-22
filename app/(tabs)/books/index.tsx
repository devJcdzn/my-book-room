import { selectTourBook, TourHint, tourTargetStyle, useTourStep } from '@/src/components/onboarding-tour';
import { TOUR } from '@/src/utils/onboarding';
import { AppTextInput } from '@/src/components/app-text-input';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, Stack, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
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

import { useBookCoverUri } from '@/src/components/use-book-cover-uri';
import { BookCover } from '@/src/components/book-cover';
import { BookshelfPlank } from '@/src/components/bookshelf-plank';
import { ShareLibraryModal } from '@/src/components/books/share-library-modal';
import { ShelfProp } from '@/src/components/books/shelf-props';
import { LibrarySheet } from '@/src/components/library-sheet';
import { LibraryWallpaper } from '@/src/components/library-wallpaper';
import { useLibraryAppearance } from '@/src/hooks/use-library-appearance';
import { buildShelfRowItems, type ShelfRowItem } from '@/src/services/shelf-order';
import { resolveAmbience } from '@/src/types/ambience';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, colors, darkTheme, radii, typography } from '@/src/theme';
import { SHELF_PROP_DIMENSIONS, type LibraryPaletteTokens, type ShelfPropId } from '@/src/library-palette';
import { bookThickness } from '@/src/types/book-artwork';
import type { Book } from '@/src/types/book';

type ShelfTab = 'want-to-read' | 'reading' | 'completed';
type ActiveLibrarySheet =
  | { type: 'add-book'; shelfId: string; status: ShelfTab }
  | { type: 'edit-shelf'; shelves: { id: string; status: ShelfTab }[]; index: number; name: string; bookCount: number }
  | null;
type ShelfRow = { id: string; shelves: { id: string; status: ShelfTab }[]; index: number; name: string };
type DraggingItem =
  | { kind: 'book'; key: string; book: Book; sourceRowIndex: number; width: number; height: number }
  | { kind: 'prop'; key: string; propId: ShelfPropId; sourceRowIndex: number; width: number; height: number };
type DropPreview = { rowIndex: number; slotIndex: number };
type RowRect = { x: number; y: number; width: number; height: number };
type SlotRect = { x: number; width: number; height: number };

const DRAG_HOLD_MS = 950;

const SPRING_LAYOUT = LinearTransition.springify()
  .damping(22)
  .stiffness(240)
  .reduceMotion(ReduceMotion.System);

export default function BooksScreen() {
  const insets = useSafeAreaInsets();
  const books = useLibraryStore((state) => state.books);
  const activeBookId = useLibraryStore((state) => state.activeBookId);
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);
  const wantToReadShelves = useLibraryStore((state) => state.wantToReadShelves);
  const readingShelves = useLibraryStore((state) => state.readingShelves);
  const completedShelves = useLibraryStore((state) => state.completedShelves);
  const shelfNames = useLibraryStore((state) => state.shelfNames);
  const propPlacements = useLibraryStore((state) => state.libraryPropPlacements);
  const toggleLibraryLights = useLibraryStore((state) => state.toggleLibraryLights);
  const addLibraryShelf = useLibraryStore((state) => state.addLibraryShelf);
  const renameLibraryShelf = useLibraryStore((state) => state.renameLibraryShelf);
  const removeLibraryShelf = useLibraryStore((state) => state.removeLibraryShelf);
  const reorderLibraryBook = useLibraryStore((state) => state.reorderLibraryBook);
  const moveLibraryShelfProp = useLibraryStore((state) => state.moveLibraryShelfProp);

  const isNight = resolveAmbience(ambienceMode) === 'night';
  const {
    palette,
    isDarkSurface,
    sceneAmbience,
    lightsOn,
    fairyLightsActive,
    shelfProps,
  } = useLibraryAppearance();
  const [activeSheet, setActiveSheet] = useState<ActiveLibrarySheet>(null);
  const [shareVisible, setShareVisible] = useState(false);
  const [shelfNameFocused, setShelfNameFocused] = useState(false);
  const [shelfNameDraft, setShelfNameDraft] = useState('');
  const [highlight, setHighlight] = useState<string>();
  const [propReactions, setPropReactions] = useState<Partial<Record<ShelfPropId, number>>>({});
  const [dragging, setDragging] = useState<DraggingItem | null>(null);
  const [dropPreview, setDropPreview] = useState<DropPreview | null>(null);
  const [viewportSignal, setViewportSignal] = useState('0');
  const verticalBucket = useRef(0);
  const horizontalBucket = useRef('');

  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const lastItemTapAtRef = useRef(0);
  const highlightRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    highlightRef.current = highlight;
  }, [highlight]);
  const screenRef = useRef<View>(null);
  const screenOriginRef = useRef({ x: 0, y: 0 });
  const rowViewRefs = useRef<Record<number, View | null>>({});
  const rowRectsRef = useRef<Record<number, RowRect>>({});
  const rowScrollXRef = useRef<Record<number, number>>({});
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

  const shelfRows: ShelfRow[] = useMemo(() => Array.from({
    length: Math.max(readingShelves.length, completedShelves.length, wantToReadShelves.length),
  }, (_, index) => {
    const shelves: ShelfRow['shelves'] = [];
    if (readingShelves[index]) shelves.push({ id: readingShelves[index], status: 'reading' });
    if (completedShelves[index]) shelves.push({ id: completedShelves[index], status: 'completed' });
    if (wantToReadShelves[index]) shelves.push({ id: wantToReadShelves[index], status: 'want-to-read' });
    return {
      id: shelves[0].id,
      shelves,
      index,
      name: shelves.map(({ id }) => shelfNames[id]).find(Boolean) || `Prateleira ${index + 1}`,
    };
  }), [readingShelves, completedShelves, wantToReadShelves, shelfNames]);

  const rowItemsByIndex = useMemo(() => shelfRows.map((row, index) => {
    const shelfBooks = books.filter((book) => row.shelves.some((shelf) => shelf.id === book.shelfId));
    return buildShelfRowItems({
      rowIndex: index,
      rowCount: shelfRows.length,
      shelfBooks,
      shelfProps,
      propPlacements,
    });
  }), [shelfRows, books, shelfProps, propPlacements]);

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
    const width = measured?.width ?? propFallback?.width ?? 62;
    const height = measured?.height ?? propFallback?.height ?? 184;
    const item: DraggingItem = { ...baseItem, sourceRowIndex, width, height };

    const sourceItems = rowItemsRef.current[sourceRowIndex] ?? [];
    const currentIndex = Math.max(0, sourceItems.findIndex((entry) => entry.key === item.key));
    const initialPreview: DropPreview = { rowIndex: sourceRowIndex, slotIndex: currentIndex };

    draggingRef.current = item;
    dropPreviewRef.current = initialPreview;

    dragX.set(absoluteX - screenOriginRef.current.x);
    dragY.set(absoluteY - screenOriginRef.current.y);
    dragScale.set(withSpring(1.09, { damping: 16, stiffness: 260, reduceMotion: ReduceMotion.System }));
    dragRotate.set(withSpring(2.8, { damping: 16, stiffness: 260, reduceMotion: ReduceMotion.System }));

    setHighlight(undefined);
    setDragging(item);
    setDropPreview(initialPreview);

    if (process.env.EXPO_OS === 'ios') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined);
    }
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

    const rowRect = rects[targetRowIndex];
    const items = rowItemsRef.current[targetRowIndex] ?? [];
    const scrollX = rowScrollXRef.current[targetRowIndex] ?? 0;
    const contentX = rowRect ? (absoluteX - rowRect.x) + scrollX : absoluteX + scrollX;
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
    if (process.env.EXPO_OS === 'ios') {
      void Haptics.selectionAsync().catch(() => undefined);
    }
  }, [dragX, dragY]);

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

    dragScale.set(withSpring(1, { damping: 22, stiffness: 300, reduceMotion: ReduceMotion.System }));
    dragRotate.set(withSpring(0, { damping: 22, stiffness: 300, reduceMotion: ReduceMotion.System }));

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
    settlingTimeoutRef.current = setTimeout(finish, 180);

    if (dropGapRef.current) {
      dropGapRef.current.measureInWindow((gx, gy, gw, gh) => {
        if (settled) return;
        if (gw > 0 && gh > 0) {
          const destX = gx - screenOriginRef.current.x + gw * 0.5;
          const destY = gy - screenOriginRef.current.y + gh * 0.62;
          dragX.set(withSpring(destX, { damping: 24, stiffness: 320, reduceMotion: ReduceMotion.System }));
          dragY.set(withSpring(destY, { damping: 24, stiffness: 320, reduceMotion: ReduceMotion.System }));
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
  const openBook = useCallback((book: Book) => {
    cancelDrag();
    setHighlight(undefined);
    if (guidedLibrary) {
      useLibraryStore.getState().setOnboardingStep(TOUR.library);
      if (selectTourBook(book.id)) return;
    }
    if (process.env.EXPO_OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.navigate({ pathname: '/book-progress', params: { bookId: book.id } });
  }, [cancelDrag, guidedLibrary]);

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
    lastItemTapAtRef.current = Date.now();
    if (draggingRef.current) return;
    const entry = rowItemsRef.current[rowIndex]?.find((item) => item.key === key);
    if (!entry) return;
    if (entry.kind === 'book') {
      if (highlightRef.current === entry.book.id) {
        setHighlight(undefined);
        openBook(entry.book);
      } else {
        setHighlight(entry.book.id);
        void Haptics.selectionAsync().catch(() => undefined);
      }
    } else {
      if (entry.propId === 'candle' || entry.propId === 'lamp') {
        toggleLibraryLights();
      } else {
        setPropReactions((prev) => ({ ...prev, [entry.propId]: (prev[entry.propId] ?? 0) + 1 }));
      }
      void Haptics.selectionAsync().catch(() => undefined);
    }
  }, [openBook, toggleLibraryLights]);

  const closeSheet = () => setActiveSheet(null);
  const openShelfSheet = (row: ShelfRow, bookCount: number) => {
    setShelfNameFocused(false);
    setShelfNameDraft(row.name);
    setActiveSheet({ type: 'edit-shelf', shelves: row.shelves, index: row.index, name: row.name, bookCount });
  };
  const saveShelfName = () => {
    if (activeSheet?.type !== 'edit-shelf' || !shelfNameDraft.trim()) return;
    activeSheet.shelves.forEach(({ id }) => renameLibraryShelf(id, shelfNameDraft));
    closeSheet();
  };
  const deleteShelf = () => {
    if (activeSheet?.type !== 'edit-shelf' || activeSheet.index === 0 || activeSheet.bookCount > 0) return;
    const removed = activeSheet.shelves.every(({ id, status }) => removeLibraryShelf(status, id));
    if (removed) closeSheet();
  };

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
          if (verticalBucket.current !== bucket) { verticalBucket.current = bucket; setViewportSignal(`${bucket}:${horizontalBucket.current}`); }
        }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 12) + 96 }, process.env.EXPO_OS !== 'ios' && { paddingTop: insets.top + 14 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onTouchStart={({ nativeEvent }) => {
          touchStart.current = nativeEvent.touches.length === 1 ? { x: nativeEvent.pageX, y: nativeEvent.pageY } : null;
        }}
        onTouchEnd={({ nativeEvent }) => {
          const start = touchStart.current;
          touchStart.current = null;
          if (Date.now() - lastItemTapAtRef.current < 160) return;
          if (start && Math.hypot(nativeEvent.pageX - start.x, nativeEvent.pageY - start.y) < 8) setHighlight(undefined);
        }}
        onTouchCancel={() => { touchStart.current = null; }}
        onScrollBeginDrag={() => { touchStart.current = null; }}
        style={styles.scroll}
      >
        <View style={styles.header}>
          <View style={styles.headerGroup}>
            <Pressable accessibilityRole="button" accessibilityLabel="Buscar livros no catálogo" onPress={guidedLibrary ? openTourCatalog : () => router.navigate('/books/catalog')} style={({ pressed }) => [styles.headerButton, { backgroundColor: palette.surface, borderColor: palette.border }, guidedLibrary && tourTargetStyle(isDarkSurface), pressed && styles.pressed]}>
              <Ionicons name="search-outline" size={20} color={palette.accent} />
            </Pressable>
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: lightsOn }}
              accessibilityLabel={lightsOn ? 'Apagar luzes da biblioteca' : 'Acender luzes da biblioteca'}
              onPress={() => {
                if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                toggleLibraryLights();
              }}
              style={({ pressed }) => [
                styles.headerButton,
                {
                  backgroundColor: lightsOn ? (isDarkSurface ? '#3B2F20' : '#FFF4DC') : palette.surface,
                  borderColor: lightsOn ? (isDarkSurface ? '#87683B' : '#DFC38D') : palette.border,
                },
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name={lightsOn ? 'bulb' : 'bulb-outline'}
                size={20}
                color={lightsOn ? (isDarkSurface ? '#FFD685' : '#9E6816') : palette.mutedText}
              />
            </Pressable>
          </View>
          <Text accessibilityRole="header" adjustsFontSizeToFit numberOfLines={1} style={[styles.headerTitle, { color: palette.text }]}>Biblioteca</Text>
          <View style={styles.headerGroup}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Compartilhar biblioteca"
              onPress={() => {
                if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                setShareVisible(true);
              }}
              style={({ pressed }) => [styles.headerButton, { backgroundColor: palette.surface, borderColor: palette.border }, pressed && styles.pressed]}
            >
              <Ionicons name="share-outline" size={20} color={palette.accent} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Personalizar aparência da biblioteca" onPress={() => router.navigate('/books/appearance')} style={({ pressed }) => [styles.headerButton, { backgroundColor: palette.surface, borderColor: palette.border }, pressed && styles.pressed]}>
              <Ionicons name="color-palette-outline" size={20} color={palette.accent} />
            </Pressable>
          </View>
        </View>
        {guidedLibrary && <TourHint night={isDarkSurface}
          text="Escolha um livro da prateleira ou adicione um novo pelo catálogo. Você também pode escanear a capa."
          action="Adicionar livro" onAction={openTourCatalog} onSkipStep={() => {
            const existing = books.find(book => book.id === activeBookId) ?? books.find(book => book.status === 'reading');
            if (selectTourBook(existing?.id)) return;
            useLibraryStore.getState().setOnboardingStep(TOUR.goal);
            router.replace('/onboarding');
          }} />}
        <Shelf
          highlight={highlight}
          emptyState={!shelfRows.length ? (
            <BookSlot color={palette.accent} label="Adicionar livro" onPress={guidedLibrary ? openTourCatalog : () => router.navigate('/books/catalog')} />
          ) : null}
          bookCount={books.length}
          viewportSignal={viewportSignal}
          shelfRows={shelfRows}
          rowItemsByIndex={rowItemsByIndex}
          addableShelfIds={readingShelves}
          isActive={(book) => book.id === activeBookId}
          isNight={isDarkSurface}
          lightsOn={lightsOn}
          fairyLightsActive={fairyLightsActive}
          dragging={dragging}
          dropPreview={dropPreview}
          onRegisterRowView={(index, node) => { rowViewRefs.current[index] = node; }}
          onRegisterDropGap={(node) => { dropGapRef.current = node; }}
          onRowScroll={(index, x) => {
            rowScrollXRef.current[index] = x;
            const bucket = `${index}:${Math.floor(x / 48)}`;
            if (horizontalBucket.current !== bucket) { horizontalBucket.current = bucket; setViewportSignal(`${verticalBucket.current}:${bucket}`); }
          }}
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
          onEditShelf={openShelfSheet}
          onAddBook={(shelfId) => guidedLibrary ? openTourCatalog() : setActiveSheet({ type: 'add-book', shelfId, status: 'reading' })}
          onAddShelf={() => addLibraryShelf('reading')}
        />
      </ScrollView>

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
                active={false}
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
        hasForm={activeSheet?.type === 'edit-shelf'}
        backgroundColor={palette.surface}
        mutedColor={palette.mutedText}
        onClose={closeSheet}
        textColor={palette.text}
        title={activeSheet?.type === 'edit-shelf' ? 'Editar prateleira' : 'Adicionar livro'}
        visible={activeSheet !== null}
      >
        {activeSheet?.type === 'add-book' ? (
          <View style={styles.addBookInset}>
            <View style={[styles.addBookOptions, { borderColor: palette.border }]}>
              <SheetAction
                icon="search-outline"
                isNight={isDarkSurface}
                palette={palette}
                title="Buscar no catálogo"
                onPress={() => {
                  const { shelfId, status } = activeSheet;
                  closeSheet();
                  router.navigate({ pathname: '/books/catalog', params: { shelfId, status } });
                }}
              />
              <View style={[styles.addBookDivider, { backgroundColor: palette.border }]} />
              <SheetAction icon="scan-outline" isNight={isDarkSurface} palette={palette} title="Cadastrar ou escanear"
                onPress={() => {
                  const { shelfId, status } = activeSheet;
                  closeSheet();
                  router.navigate({ pathname: '/book-scanner', params: { shelfId, status } });
                }} />
            </View>
          </View>
        ) : activeSheet?.type === 'edit-shelf' ? (
          <View style={styles.sheetOptions}>
            <Text style={[styles.sheetActionTitle, { color: palette.text }]}>Nome</Text>
            <AppTextInput
              accessibilityLabel="Nome da prateleira"
              onFocus={() => setShelfNameFocused(true)}
              onBlur={() => setShelfNameFocused(false)}
              keyboardAppearance={isNight ? 'dark' : 'light'}
              selectionColor={isNight ? darkTheme.selectionText : colors.sageDark}
              maxLength={40}
              onChangeText={setShelfNameDraft}
              onSubmitEditing={saveShelfName}
              placeholder="Nome da prateleira"
              placeholderTextColor={palette.mutedText}
              returnKeyType="done"
              style={[styles.shelfNameInput, { backgroundColor: palette.mutedSurface, borderColor: shelfNameFocused ? (isNight ? darkTheme.selectionText : colors.sageDark) : palette.border, color: palette.text }]}
              value={shelfNameDraft}
            />
            <Pressable
              accessibilityRole="button"
              disabled={!shelfNameDraft.trim() || shelfNameDraft.trim() === activeSheet.name}
              onPress={saveShelfName}
              style={({ pressed }) => [styles.saveShelfButton, { backgroundColor: isNight ? darkTheme.primary : colors.ink }, (!shelfNameDraft.trim() || shelfNameDraft.trim() === activeSheet.name) && styles.disabled, pressed && styles.pressed]}
            >
              <Text style={[styles.saveShelfText, { color: isNight ? darkTheme.actionText : colors.paper }]}>Salvar</Text>
            </Pressable>
            <View style={[styles.sheetSeparator, { backgroundColor: palette.border }]} />
            <Pressable
              accessibilityRole="button"
              disabled={activeSheet.index === 0 || activeSheet.bookCount > 0}
              accessibilityLabel="Excluir prateleira"
              onPress={deleteShelf}
              style={({ pressed }) => [styles.deleteShelfButton, { borderColor: palette.border }, (activeSheet.index === 0 || activeSheet.bookCount > 0) && styles.disabled, pressed && styles.pressed]}
            >
              <Ionicons color={activeSheet.index === 0 || activeSheet.bookCount > 0 ? palette.mutedText : (isNight ? darkTheme.danger : colors.danger)} name="trash-outline" size={19} />
              <Text style={[styles.deleteShelfText, { color: activeSheet.index === 0 || activeSheet.bookCount > 0 ? palette.mutedText : (isNight ? darkTheme.danger : colors.danger) }]}>Excluir</Text>
            </Pressable>
            {activeSheet.index === 0 || activeSheet.bookCount > 0 ? (
              <Text style={[styles.shelfHelpText, { color: palette.mutedText }]}>
                {activeSheet.index === 0 ? 'A primeira prateleira é fixa.' : 'Esvazie a prateleira para excluir.'}
              </Text>
            ) : null}
          </View>
        ) : null}
      </LibrarySheet>
    </View>
  );
}

function SheetAction({
  icon,
  isNight,
  onPress,
  palette,
  title,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  isNight: boolean;
  onPress: () => void;
  palette: LibraryPaletteTokens;
  title: string;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.sheetAction, { backgroundColor: palette.mutedSurface }, pressed && styles.pressed]}>
      <View style={[styles.sheetActionIcon, { backgroundColor: isNight ? darkTheme.selection : colors.sageSoft }]}>
        <Ionicons color={isNight ? darkTheme.selectionText : colors.sageDark} name={icon} size={21} accessible={false} />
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
  addableShelfIds,
  highlight,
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
  onRowScroll,
  onSlotLayout,
  onBeginDrag,
  onUpdateDrag,
  onEndDrag,
  propReactions,
  onTapItem,
  palette,
  onEditShelf,
  onAddBook,
  onAddShelf,
}: {
  viewportSignal: string;
  addableShelfIds: string[];
  highlight?: string;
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
  onRowScroll: (index: number, scrollX: number) => void;
  onSlotLayout: (rowIndex: number, key: string, rect: SlotRect) => void;
  onBeginDrag: (rowIndex: number, key: string, absoluteX: number, absoluteY: number) => void;
  onUpdateDrag: (absoluteX: number, absoluteY: number) => void;
  onEndDrag: () => void;
  propReactions: Partial<Record<ShelfPropId, number>>;
  onTapItem: (rowIndex: number, key: string) => void;
  palette: LibraryPaletteTokens;
  onAddBook: (shelfId: string) => void;
  onAddShelf: () => void;
  onEditShelf: (row: ShelfRow, bookCount: number) => void;
}) {
  const { fontScale } = useWindowDimensions();
  const draggingKey = dragging?.key ?? null;

  return (
    <View style={styles.shelfSection}>
      {!shelfRows.length && emptyState ? <View style={styles.emptyBookRow}>{emptyState}</View> : null}
      {shelfRows.map((row, index) => {
        const addableShelf = row.shelves.find(({ id }) => addableShelfIds.includes(id));
        const items = rowItemsByIndex[index] ?? [];
        const shelfBooks = items.filter((entry): entry is Extract<ShelfRowItem, { kind: 'book' }> => entry.kind === 'book');
        const selected = shelfBooks.find((entry) => entry.book.id === highlight)?.book;
        const lastBookId = shelfBooks.length > 1 ? shelfBooks[shelfBooks.length - 1].book.id : undefined;

        const isDropTargetRow = Boolean(dragging && dropPreview?.rowIndex === index);
        const dropSlotIndex = isDropTargetRow ? dropPreview!.slotIndex : -1;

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
              layout={SPRING_LAYOUT}
              entering={FadeIn.duration(120).reduceMotion(ReduceMotion.System)}
              style={[
                styles.dropGap,
                {
                  width: Math.max(36, dragging.width),
                  height: Math.min(spineHeight, Math.max(48, dragging.height)),
                  borderColor: palette.accent,
                  backgroundColor: isNight ? 'rgba(255, 244, 224, 0.07)' : 'rgba(50, 37, 31, 0.05)',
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
            const isHighlighted = highlight === item.book.id;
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
                  active={isHighlighted && !isBeingDragged}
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
            <View style={styles.shelfHeading}>
              <Pressable
                accessibilityLabel={`Editar ${row.name}`}
                accessibilityRole="button"
                onPress={() => onEditShelf(row, shelfBooks.length)}
                style={({ pressed }) => [styles.shelfTitleButton, pressed && styles.pressed]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.shelfLabel,
                    { color: isDropTargetRow ? palette.accent : palette.text },
                  ]}
                >
                  {row.name}
                </Text>
                <Ionicons color={isDropTargetRow ? palette.accent : palette.mutedText} name="create-outline" size={14} />
              </Pressable>
            </View>
            <ScrollView
              horizontal
              scrollEnabled={!draggingKey}
              scrollEventThrottle={16}
              onScroll={(event) => onRowScroll(index, event.nativeEvent.contentOffset.x)}
              style={styles.bookRowViewport}
              contentContainerStyle={styles.bookRow}
              showsHorizontalScrollIndicator={false}
            >
              {rowNodes}
              {addableShelf ? (
                <Animated.View layout={SPRING_LAYOUT}>
                  <BookSlot color={palette.accent} label={`Adicionar livro à ${row.name}`} onPress={() => onAddBook(addableShelf.id)} />
                </Animated.View>
              ) : index === 0 ? emptyState : null}
            </ScrollView>
            <View style={[styles.shelfBoard, isDropTargetRow && styles.shelfBoardReceiving]}>
              <BookshelfPlank
                isNight={isNight}
                showFairyLights={fairyLightsActive}
                lightsOn={lightsOn}
                size="regular"
              />
            </View>
            <View style={{ height: 40 * fontScale }}>
              {selected && !draggingKey ? (
                <Animated.View
                  key={selected.id}
                  accessibilityLiveRegion="polite"
                  style={styles.highlightLabel}
                  entering={FadeIn.duration(140).reduceMotion(ReduceMotion.System)}
                  exiting={FadeOut.duration(150).reduceMotion(ReduceMotion.System)}
                >
                  <Text numberOfLines={1} style={[styles.shelfLabel, { color: palette.text }]}>{selected.title}</Text>
                  <Text numberOfLines={1} style={{ color: palette.mutedText }}>{selected.author}</Text>
                </Animated.View>
              ) : null}
            </View>
          </View>
        );
      })}
      <View style={styles.shelfFooter}>
        <Pressable accessibilityRole="button" onPress={onAddShelf} style={({ pressed }) => [styles.addShelfButton, { borderColor: palette.border }, pressed && styles.pressed]}>
          <Ionicons color={palette.accent} name="add-circle-outline" size={21} />
          <Text style={[styles.addShelfText, { color: palette.text }]}>Adicionar prateleira</Text>
        </Pressable>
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
        holdScale.set(withTiming(0.96, { duration: 180, reduceMotion: ReduceMotion.System }));
      })
      .onStart((event) => {
        holdScale.set(1);
        onBeginDrag(rowIndex, itemKey, event.absoluteX, event.absoluteY);
      })
      .onUpdate((event) => {
        onUpdateDrag(event.absoluteX, event.absoluteY);
      })
      .onFinalize(() => {
        holdScale.set(withSpring(1, { damping: 20, stiffness: 260, reduceMotion: ReduceMotion.System }));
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
        layout={isBeingDragged ? undefined : SPRING_LAYOUT}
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
        {children}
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

const bookHeight = 184;
const spineHeight = 194;

function ShelfBookFace({ book, active, lean, label }: {
  book: Book; active: boolean; lean: number; label: string;
}) {
  const spine = useBookCoverUri(book, 'spine');
  const [loaded, setLoaded] = useState<{ uri: string; width: number; height: number }>();
  const size = loaded?.uri === spine ? loaded : undefined;
  const showingSpine = Boolean(spine && book.shelfFace !== 'cover');
  const aspect = size ? size.width / size.height : bookThickness(book.totalPages);
  const naturalWidth = spineHeight * aspect;
  const spineWidth = Math.min(78, naturalWidth);
  const restingLean = showingSpine ? lean : 0;
  const animation = useAnimatedStyle(() => ({
    transform: [
      { translateY: withSpring(active ? -14 : 0, { damping: 20, overshootClamping: true, reduceMotion: ReduceMotion.System }) },
      { scale: withSpring(active ? 1.03 : 1, { damping: 20, overshootClamping: true, reduceMotion: ReduceMotion.System }) },
      { rotate: withSpring(`${active ? 0 : restingLean}deg`, { damping: 20, overshootClamping: true, reduceMotion: ReduceMotion.System }) },
    ],
  }));
  const contactShadow = useAnimatedStyle(() => ({
    opacity: withSpring(active ? 0.08 : 0.2, { damping: 20, overshootClamping: true, reduceMotion: ReduceMotion.System }),
    transform: [{ scaleX: withSpring(active ? 0.72 : 1, { damping: 20, overshootClamping: true, reduceMotion: ReduceMotion.System }) }],
  }));
  return (
    <View
      accessible
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityHint={active ? 'Abre os detalhes do livro' : 'Destaca o livro e mostra o título'}
      style={[styles.bookButton, restingLean !== 0 && styles.leaningBook]}
    >
      <Animated.View pointerEvents="none" style={[styles.bookContact, contactShadow]} />
      <Animated.View style={[styles.bookDepth, animation]}>
        <View pointerEvents="none" style={[styles.bookSide, showingSpine && styles.spineSide,
          { backgroundColor: book.dominantCoverColor ?? book.coverColor }]}>
          <View style={styles.bookSideShade} />
        </View>
        {showingSpine && spine ? (
          <Image source={spine} recyclingKey={spine} contentFit="contain" contentPosition={{ top: '100%', left: '50%' }}
            onLoad={({ source }) => {
              if (source.width > 0 && source.height > 0) setLoaded({ uri: spine, width: source.width, height: source.height });
            }}
            style={[styles.shelfSpine, { width: spineWidth, height: spineHeight }]} />
        ) : (
          <BookCover color={book.coverColor} coverUrl={book.coverUrl} artwork={book.artwork} style={styles.cover}>
            {!book.coverUrl && <Text numberOfLines={4} style={styles.coverTitle}>{book.title}</Text>}
          </BookCover>
        )}
        <View pointerEvents="none" style={[styles.bookRim, showingSpine && styles.spineRim]} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.cream },
  scroll: { flex: 1 },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingTop: 14, paddingBottom: 24, gap: 16 },
  header: { minHeight: 48, marginHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  headerGroup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerTitle: { flex: 1, textAlign: 'center', fontFamily: typography.editorial, fontSize: 28, lineHeight: 36 },
  headerButton: { ...controls.iconButton, width: 42, height: 42, borderRadius: 21, borderWidth: 1 },
  shelfSection: { gap: 16 },
  shelfFooter: { alignItems: 'center', gap: 10 },
  singleShelf: { marginHorizontal: 12 },
  shelfHeading: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, marginBottom: -8, zIndex: 3 },
  shelfTitleButton: { flexShrink: 1, minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 2 },
  shelfLabel: { fontSize: 14, fontWeight: '600', flexShrink: 1, letterSpacing: 0.1 },
  highlightLabel: { position: 'absolute', top: 3, left: 0, right: 0, alignItems: 'center', gap: 1, paddingHorizontal: 12 },
  bookRowViewport: { height: spineHeight + 16, zIndex: 2 },
  shelfBoard: { marginTop: -5, zIndex: 1 },
  shelfBoardReceiving: { transform: [{ scaleX: 1.006 }] },
  bookRow: { height: '100%', alignItems: 'flex-end', gap: 6, paddingHorizontal: 14 },
  shelfPropSlot: { alignSelf: 'flex-end', justifyContent: 'flex-end', marginHorizontal: 2 },
  draggedSourceHidden: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    opacity: 0.01,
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
  emptyBookSlot: { width: 122, justifyContent: 'center', borderWidth: 1, borderStyle: 'dashed', borderRadius: radii.small, borderCurve: 'continuous' },
  bookButton: { minHeight: bookHeight, alignItems: 'center', justifyContent: 'flex-end' },
  leaningBook: { marginLeft: 6 },
  bookDepth: { transformOrigin: 'center bottom', boxShadow: '2px 3px 5px rgba(35, 24, 17, 0.20)' },
  bookContact: { position: 'absolute', left: 1, right: -3, bottom: 0, height: 3, borderRadius: 3, backgroundColor: '#39291D' },
  bookSide: { position: 'absolute', top: 2, bottom: 0, right: -2, width: 4, borderRadius: 2, overflow: 'hidden' },
  spineSide: { right: -1, width: 3 },
  bookSideShade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(25, 17, 12, 0.36)' },
  bookRim: { ...StyleSheet.absoluteFill, borderRadius: 5, borderLeftWidth: 2, borderTopWidth: StyleSheet.hairlineWidth,
    borderRightWidth: 2, borderBottomWidth: StyleSheet.hairlineWidth, borderLeftColor: 'rgba(30, 20, 15, 0.22)',
    borderRightColor: 'rgba(30, 20, 15, 0.24)', borderBottomColor: 'rgba(30, 20, 15, 0.25)', borderTopColor: 'rgba(255, 255, 255, 0.34)' },
  spineRim: { borderRadius: 2, borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth },
  shelfSpine: { borderRadius: 2 },
  cover: { width: 122, height: bookHeight, borderRadius: 5, borderCurve: 'continuous', justifyContent: 'center', padding: 8 },
  coverTitle: { color: colors.ink, backgroundColor: colors.paper, borderRadius: 4, overflow: 'hidden', padding: 5, fontFamily: typography.editorial, fontSize: 13, textAlign: 'center' },
  addShelfButton: { ...controls.button, alignSelf: 'stretch', marginHorizontal: 18, borderWidth: 1, borderStyle: 'dashed', flexDirection: 'row', gap: 8 },
  addShelfText: { ...controls.buttonText },
  bookCount: { textAlign: 'center', fontSize: 12 },
  sheetOptions: { gap: 10, paddingTop: 10, paddingBottom: 8 },
  addBookInset: { paddingTop: 10, paddingBottom: 4 },
  addBookOptions: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radii.large, borderCurve: 'continuous', overflow: 'hidden' },
  addBookDivider: { height: StyleSheet.hairlineWidth, marginLeft: 64 },
  sheetAction: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 8 },
  sheetActionIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  sheetActionCopy: { flex: 1, gap: 3 },
  sheetActionTitle: { fontSize: 14, fontWeight: '600' },
  shelfNameInput: { ...controls.input, borderRadius: radii.medium, borderCurve: 'continuous' },
  saveShelfButton: { ...controls.button },
  saveShelfText: { ...controls.buttonText, color: '#FFFFFF' },
  sheetSeparator: { height: StyleSheet.hairlineWidth, marginVertical: 2 },
  deleteShelfButton: { ...controls.button, minHeight: 44, flexDirection: 'row', gap: 8, borderWidth: StyleSheet.hairlineWidth },
  deleteShelfText: { ...controls.buttonText },
  shelfHelpText: { fontSize: 12, lineHeight: 17, textAlign: 'center' },
  disabled: controls.buttonDisabled,
  pressed: controls.buttonPressed,
});
