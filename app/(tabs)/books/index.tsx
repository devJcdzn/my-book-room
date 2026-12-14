import { surfaceTheme } from '@/src/components/area-theme';
import { AppThemeContext } from '@/src/app-theme';
import { postStart } from '@/src/services/community';
import { DiscoveryTip, selectTourBook, TourHint, TourSpotlight, tourTargetStyle, useTourStep } from '@/src/components/onboarding-tour';
import { TOUR } from '@/src/utils/onboarding';
import Ionicons from '@expo/vector-icons/Ionicons';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, Stack, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { type NavigationProp, useIsFocused } from 'expo-router/react-navigation';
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
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BackHandler,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type BoxShadowValue,
} from 'react-native';

import { MenuView } from '@expo/ui/community/menu';
import { showAlert } from '@/src/components/app-dialog';
import { AppTextInput, useFormFieldStyles } from '@/src/components/app-text-input';
import { PrimaryButton } from '@/src/components/primary-button';
import { TactileCard } from '@/src/components/tactile-card';
import { BookModelPreview } from '@/src/components/book-model-preview';
import type { PreviewLighting } from '@/src/utils/book-details-palette';
import { useBookCoverUri } from '@/src/components/use-book-cover-uri';
import { BookCover } from '@/src/components/book-cover';
import { BookshelfPlank } from '@/src/components/bookshelf-plank';
import { ShareLibraryModal } from '@/src/components/books/share-library-modal';
import { LightPullCord } from '@/src/components/books/light-pull-cord';
import { ShelfProp } from '@/src/components/books/shelf-props';
import { LibrarySheet } from '@/src/components/library-sheet';
import { LibraryWallpaper } from '@/src/components/library-wallpaper';
import { AppearanceDock } from '@/src/components/books/appearance-dock';
import { useAppearanceEditor, useLibraryAppearance, type ResolvedLibraryAppearance } from '@/src/hooks/use-library-appearance';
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
  arrangeShelves, collectionShelves, mainLibraryBooks, saveCollection,
  type ShelfEdits,
  DEFAULT_LIBRARY_NAME,
  LIBRARY_NAME_MAX_LENGTH,
  useLibraryStore,
} from '@/src/store/library-store';
import { controls, colors, darkTheme, radii, typography } from '@/src/theme';
import {
  getLibrarySheetContrast,
  SHELF_PROP_DIMENSIONS,
  shelfPropSlotWidth,
  type LibraryPaletteTokens,
  shelfPropHang,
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

type BooksParams = { editAppearance?: string };

export default function BooksScreen() {
  const appearance = useLibraryAppearance();
  const theme = useMemo(() => surfaceTheme(appearance.palette), [appearance.palette]);
  return (
    <AppThemeContext.Provider value={theme}>
      <Bookshelf appearance={appearance} />
    </AppThemeContext.Provider>
  );
}

function Bookshelf({ appearance }: { appearance: ResolvedLibraryAppearance }) {
  const formFieldStyles = useFormFieldStyles();
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const shelfInnerWidth = Math.max(268, Math.min(windowWidth, 680) - 52);
  const storedBooks = useLibraryStore(state => state.books);
  const activeBookId = useLibraryStore(state => state.activeBookId);
  const reading = useLibraryStore(state => state.readingShelves);
  const completed = useLibraryStore(state => state.completedShelves);
  const collection = useAppearanceEditor(state => state.collection);
  const saved = useLibraryStore(state => collection && state.collections?.[collection]);
  const storedPlacements = useLibraryStore(state => state.libraryPropPlacements);
  // Replay pending moves against current books so a background sync cannot be overwritten by a stale snapshot.
  const [edits, setEdits] = useState<ShelfEdits>();
  const propPlacements = edits?.placements ?? saved?.placements ?? storedPlacements;
  const layout = useMemo(() => arrangeShelves(
    collection
      ? collectionShelves(collection, storedBooks, saved?.rows)
      : { books: mainLibraryBooks(storedBooks), readingShelves: reading, completedShelves: completed, wantToReadShelves: [] },
    edits?.moves ?? [],
  ), [collection, saved?.rows, storedBooks, reading, completed, edits?.moves]);
  const { books, wantToReadShelves, readingShelves, completedShelves } = layout;
  const libraryName = useLibraryStore((state) => state.libraryName);
  const setLibraryName = useLibraryStore((state) => state.setLibraryName);

  const reorderLibraryBook = useLibraryStore((state) => state.reorderLibraryBook);
  const moveLibraryShelfProp = useLibraryStore((state) => state.moveLibraryShelfProp);

  const toggleLibraryLights = useCallback(() => {
    if (collection) saveCollection(collection, { ...appearance, lightsOn: !appearance.lightsOn });
    else useLibraryStore.getState().toggleLibraryLights();
  }, [collection, appearance]);
  const editing = useAppearanceEditor(state => !!state.draft);
  const navigation = useNavigation<NavigationProp<{ Books: BooksParams }>>();
  const { editAppearance } = useLocalSearchParams<BooksParams>();
  const startEditing = useCallback(() => useAppearanceEditor.setState({ draft: appearance }), [appearance]);
  const closeEditor = useCallback(() => {
    setEdits(undefined);
    useAppearanceEditor.setState({ draft: null });
  }, []);
  useEffect(() => {
    if (focused && editAppearance === '1') {
      navigation.setParams({ editAppearance: undefined });
      startEditing();
    }
  }, [focused, editAppearance, startEditing, navigation]);
  useFocusEffect(useCallback(() => {
    if (!editing) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      closeEditor();
      return true;
    });
    return () => listener.remove();
  }, [editing, closeEditor]));
  const {
    palette,
    isDarkSurface,
    sceneAmbience,
    lightsOn,
    fairyLightsActive,
    hasActivatableLights,
    shelfProps,
  } = appearance;
  const sheetContrast = useMemo(() => getLibrarySheetContrast(palette), [palette]);
  const [activeSheet, setActiveSheet] = useState<ActiveLibrarySheet>(null);
  const [shareVisible, setShareVisible] = useState(false);
  const [previewBookId, setPreviewBookId] = useState<string | null>(null);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [candleLit, setCandleLit] = useState(true);
  const [propReactions, setPropReactions] = useState<Partial<Record<ShelfPropId, number>>>({});
  const [dragging, setDragging] = useState<DraggingItem | null>(null);
  const [dropPreview, setDropPreview] = useState<DropPreview | null>(null);
  const [viewportSignal, setViewportSignal] = useState('0');
  const verticalBucket = useRef(0);

  const mainName = libraryName || DEFAULT_LIBRARY_NAME;
  const displayLibraryName = collection === 'favorites' ? 'Favoritos' : collection ? 'Quero ler' : mainName;
  const addStatus = collection === 'want-to-read' ? collection : 'reading';
  const screenRef = useRef<View>(null);
  const shelfScroll = useRef<ScrollView>(null);
  const viewport = useRef({ y: 0, height: 0, content: 0, offset: 0 });
  const pointer = useRef({ x: 0, y: 0 });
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
    closeEditor();
  }, [cancelDrag, closeEditor]));

  useEffect(() => () => {
    if (settlingTimeoutRef.current) clearTimeout(settlingTimeoutRef.current);
  }, []);

  const booksByRow = useMemo(() => {
    const rowForShelf = new Map<string, number>();
    for (const shelves of [readingShelves, completedShelves, wantToReadShelves]) {
      shelves.forEach((id, index) => rowForShelf.set(id, index));
    }
    const rows: Book[][] = [];
    for (const book of books) {
      const index = book.shelfId ? rowForShelf.get(book.shelfId) : undefined;
      if (index !== undefined) (rows[index] ??= []).push(book);
    }
    return rows;
  }, [books, readingShelves, completedShelves, wantToReadShelves]);

  const shelfRows: ShelfRow[] = useMemo(() => {
    const baseCount = Math.max(1, readingShelves.length, completedShelves.length, wantToReadShelves.length);
    // Always display exactly 1 empty shelf row after the last shelf populated with at least one book
    const lastDecorated = Math.max(-1, ...shelfProps.map(id => propPlacements[id]?.shelfIndex ?? -1));
    const totalRows = Math.max(1, booksByRow.length + 1, Math.min(lastDecorated, baseCount) + 1, editing ? 2 : 1);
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
  }, [readingShelves, completedShelves, wantToReadShelves, booksByRow, editing, shelfProps, propPlacements]);

  const previewBook = useMemo(
    () => (previewBookId ? books.find((book) => book.id === previewBookId) : undefined),
    [books, previewBookId],
  );

  const rowItemsByIndex = useMemo(() => {
    const shelvesByRow = shelfRows.map(row => booksByRow[row.index] ?? []);
    return buildAllShelfRows({
      shelvesByRow,
      shelfProps,
      propPlacements,
      maxRowWidth: shelfInnerWidth,
    });
  }, [shelfRows, booksByRow, shelfProps, propPlacements, shelfInnerWidth]);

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
    pointer.current = { x: absoluteX, y: absoluteY };

    const measured = slotLayoutsRef.current[sourceRowIndex]?.get(baseItem.key);
    const propFallback = baseItem.kind === 'prop' ? SHELF_PROP_DIMENSIONS[baseItem.propId] : undefined;
    const width = measured?.width ?? (baseItem.kind === 'prop' ? shelfPropSlotWidth(baseItem.propId) : propFallback?.width ?? 62);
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

    pointer.current = { x: absoluteX, y: absoluteY };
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
        ? shelfPropSlotWidth(active.propId)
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

  useEffect(() => {
    if (!editing || !dragging) return;
    const timer = setInterval(() => {
      if (!draggingRef.current) return;
      const { offset, content, height, y } = viewport.current;
      const localY = pointer.current.y - screenOriginRef.current.y - y;
      const speed = localY < 44 ? -8 : localY > height - 44 ? 8 : 0;
      if (!speed || content <= height) return;
      const next = Math.min(content - height, Math.max(0, offset + speed));
      if (next !== offset) shelfScroll.current?.scrollTo({ y: next, animated: false });
    }, 16);
    return () => clearInterval(timer);
  }, [editing, dragging]);

  const commitDrop = useCallback((active: DraggingItem, target: DropPreview | null) => {
    if (target) {
      const { rowIndex: targetRowIndex, slotIndex: targetSlotIndex } = target;
      const items = rowItemsRef.current[targetRowIndex] ?? [];
      const otherItems = items.filter((entry) => entry.key !== active.key);

      if (editing || collection) {
        const placements = { ...propPlacements };
        const destination = [...otherItems];
        const source = rowItemsRef.current[active.sourceRowIndex];
        const moved = source.find(item => item.key === active.key);
        if (moved) {
          destination.splice(targetSlotIndex, 0, moved);
          const remember = (row: ShelfRowItem[], shelfIndex: number) => {
            row.forEach((item, position) => {
              if (item.kind === 'prop') placements[item.propId] = { shelfIndex, position };
            });
          };
          remember(source.filter(item => item.key !== active.key), active.sourceRowIndex);
          remember(destination, targetRowIndex);
          const moves = edits?.moves ?? [];
          const index = otherItems.slice(0, targetSlotIndex).filter(item => item.kind === 'book').length;
          const next = { placements, moves: active.kind === 'book'
            ? [...moves, { bookId: active.book.id, row: targetRowIndex, index }] : moves };
          if (editing) setEdits(next);
          else if (collection) saveCollection(collection, appearance, next);
        }
      } else if (active.kind === 'prop') {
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
  }, [collection, appearance, editing, edits, propPlacements, moveLibraryShelfProp, reorderLibraryBook]);

  const endDrag = useCallback((success: boolean) => {
    const active = draggingRef.current;
    if (!active) return;
    if (!success) return cancelDrag();
    const target = dropPreviewRef.current;
    if (editing) {
      commitDrop(active, target);
      const row = target && rowRectsRef.current[target.rowIndex];
      if (row) {
        const { y, height, offset } = viewport.current;
        const top = row.y - screenOriginRef.current.y - y;
        const delta = top < 0 ? top : Math.max(0, top + row.height - height);
        if (delta) requestAnimationFrame(() => shelfScroll.current?.scrollTo({ y: Math.max(0, offset + delta) }));
      }
      dragScale.set(1);
      dragRotate.set(0);
      return;
    }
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
  }, [editing, cancelDrag, commitDrop, dragRotate, dragScale, dragX, dragY]);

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
    setActiveSheet({ type: 'add-book', status: addStatus });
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
    if (!book.totalPages) {
      closePreviewImmediately();
      router.push({ pathname: '/book-progress', params: { bookId: book.id, pagesFor: 'read' } });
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
    if (editing || draggingRef.current) return;
    const entry = rowItemsRef.current[rowIndex]?.find((item) => item.key === key);
    if (!entry) return;
    if (entry.kind === 'book') {
      cancelDrag();
      if (guidedLibrary && entry.book.status === 'reading') {
        useLibraryStore.getState().setOnboardingStep(TOUR.library);
        if (selectTourBook(entry.book.id)) return;
      }
      void Haptics.selectionAsync().catch(() => undefined);
      setPreviewBookId(entry.book.id);
      setPreviewVisible(true);
    } else {
      if (entry.propId === 'candle') {
        setCandleLit((prev) => !prev);
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
      } else if (entry.propId === 'lamp') {
        toggleLibraryLights();
        void Haptics.selectionAsync().catch(() => undefined);
      } else {
        setPropReactions((prev) => ({ ...prev, [entry.propId]: (prev[entry.propId] ?? 0) + 1 }));
        void Haptics.selectionAsync().catch(() => undefined);
      }
    }
  }, [editing, cancelDrag, guidedLibrary, toggleLibraryLights]);

  const closeSheet = () => setActiveSheet(null);

  const surfaceTactileShadow = useCallback(
    (pressed: boolean): BoxShadowValue[] => [
      {
        offsetX: 0,
        offsetY: 1,
        blurRadius: 0,
        color: isDarkSurface ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.58)',
        inset: true,
      },
      {
        offsetX: 0,
        offsetY: pressed ? -0.5 : -2,
        blurRadius: 0,
        color: isDarkSurface ? 'rgba(0, 0, 0, 0.36)' : 'rgba(50, 37, 31, 0.14)',
        inset: true,
      },
      {
        offsetX: 0,
        offsetY: pressed ? 1 : 3,
        blurRadius: pressed ? 4 : 8,
        color: isDarkSurface ? 'rgba(0, 0, 0, 0.22)' : 'rgba(32, 20, 14, 0.06)',
      },
    ],
    [isDarkSurface],
  );

  const accentTactileShadow = useCallback(
    (pressed: boolean, lift = 8): BoxShadowValue[] => [
      {
        offsetX: 0,
        offsetY: 1,
        blurRadius: 0,
        color: 'rgba(255, 255, 255, 0.24)',
        inset: true,
      },
      {
        offsetX: 0,
        offsetY: pressed ? -0.5 : -2.5,
        blurRadius: 0,
        color: 'rgba(0, 0, 0, 0.28)',
        inset: true,
      },
      {
        offsetX: 0,
        offsetY: pressed ? Math.max(2, lift / 2) : lift,
        blurRadius: lift * 2.4,
        color: 'rgba(10, 8, 6, 0.26)',
      },
    ],
    [],
  );

  return (
    <View ref={screenRef} collapsable={false} style={[styles.screen, { backgroundColor: palette.background }]}>
      <Stack.Screen options={{
        headerShown: false,
        contentStyle: { backgroundColor: palette.background },
      }} />
      {focused && <StatusBar style={isDarkSurface ? 'light' : 'dark'} />}
      <LibraryWallpaper effectId={appearance.wallpaperId} ambience={sceneAmbience} isDarkSurface={isDarkSurface} lightsOn={lightsOn} fairyLights={fairyLightsActive} />
      {editing && (
        <View style={styles.editorHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Descartar alterações"
            onPress={closeEditor}
            style={({ pressed }) => [
              styles.headerActionButton,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
                boxShadow: surfaceTactileShadow(pressed),
              },
              pressed && styles.tactilePressed,
            ]}
          >
            <Ionicons name="close" size={21} color={palette.text} accessible={false} />
          </Pressable>
          <View style={styles.editorTitleWrap}>
            <Text accessibilityRole="header" style={[styles.editorTitle, { color: palette.text }]}>
              Aparência
            </Text>
            <View style={styles.editorOrnament} accessible={false}>
              <View style={[styles.editorOrnamentLine, { backgroundColor: palette.border }]} />
              <View style={[styles.editorOrnamentDot, { backgroundColor: palette.accent }]} />
              <View style={[styles.editorOrnamentLine, { backgroundColor: palette.border }]} />
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={!!dragging}
            accessibilityLabel="Salvar aparência"
            onPress={() => {
              if (collection) saveCollection(collection, appearance, edits);
              else useLibraryStore.getState().saveLibraryAppearance(appearance, edits);
              closeEditor();
            }}
            style={({ pressed }) => [
              styles.headerActionButton,
              {
                backgroundColor: palette.accent,
                borderColor: 'rgba(255, 255, 255, 0.16)',
                boxShadow: accentTactileShadow(pressed, 4),
              },
              pressed && styles.tactilePressed,
            ]}
          >
            <Ionicons name="checkmark" size={21} color={sheetContrast.onAccent} accessible={false} />
          </Pressable>
        </View>
      )}
      <ScrollView
        ref={shelfScroll}
        scrollEnabled={!dragging}
        onLayout={({ nativeEvent: { layout } }) => {
          viewport.current.y = layout.y;
          viewport.current.height = layout.height;
        }}
        onContentSizeChange={(_, height) => { viewport.current.content = height; }}
        scrollEventThrottle={editing ? 16 : 100}
        onScroll={({ nativeEvent }) => {
          const delta = nativeEvent.contentOffset.y - viewport.current.offset;
          viewport.current.offset = nativeEvent.contentOffset.y;
          if (editing && draggingRef.current && delta) {
            for (const rect of Object.values(rowRectsRef.current)) rect.y -= delta;
            updateDrag(pointer.current.x, pointer.current.y);
          }
          const bucket = Math.floor(nativeEvent.contentOffset.y / 48);
          if (verticalBucket.current !== bucket) { verticalBucket.current = bucket; setViewportSignal(String(bucket)); }
        }}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: editing ? 18 : Math.max(insets.bottom, 12) + 96 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        style={styles.scroll}
      >
        {!editing && <View style={styles.header}>
          <MenuView
            colorScheme={isDarkSurface ? 'dark' : 'light'}
            actions={[
              { id: 'main', title: mainName, state: !collection ? 'on' : 'off',
                image: process.env.EXPO_OS === 'android' ? require('@/assets/menu/books.xml') : 'books.vertical' },
              { id: 'favorites', title: 'Favoritos', state: collection === 'favorites' ? 'on' : 'off',
                image: process.env.EXPO_OS === 'android' ? require('@/assets/menu/heart.xml') : 'heart' },
              { id: 'want-to-read', title: 'Quero ler', state: collection === 'want-to-read' ? 'on' : 'off',
                image: process.env.EXPO_OS === 'android' ? require('@/assets/menu/bookmark.xml') : 'bookmark' },
              ...(collection ? [] : [{ id: 'rename', title: 'Renomear',
                image: process.env.EXPO_OS === 'android' ? require('@/assets/menu/edit.xml') : 'pencil' }]),
            ]}
            onPressAction={({ nativeEvent }) => {
              const id = nativeEvent.event;
              if (id === 'rename') return openRenameSheet();
              if (id !== 'favorites' && id !== 'want-to-read' && id !== 'main') return;
              const next = id === 'main' ? undefined : id;
              if (next === collection) return;
              if (next && !useLibraryStore.getState().collections?.[next]) saveCollection(next);
              shelfScroll.current?.scrollTo({ y: 0, animated: false });
              useAppearanceEditor.setState({ collection: next });
            }}
          >
            <View accessible accessibilityRole="button" accessibilityLabel={`${displayLibraryName}, opções da biblioteca`}
              style={[styles.headerTitleButton, { maxWidth: Math.min(windowWidth, 680) - (hasActivatableLights ? 176 : 140) }]}>
              <Text numberOfLines={1} style={[styles.headerTitle, { color: palette.text }]}>{displayLibraryName}</Text>
              <View style={[styles.headerTitleBadge, { backgroundColor: sheetContrast.iconChipBg }]}>
                <Ionicons name="chevron-down" size={14} color={palette.text} accessible={false} />
              </View>
            </View>
          </MenuView>
          <View
            style={[
              styles.headerActions,
              hasActivatableLights && styles.controlGroupWithCord,
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Compartilhar biblioteca"
              onPress={() => {
                if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                setShareVisible(true);
              }}
              style={({ pressed }) => [
                styles.headerActionButton,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                  boxShadow: surfaceTactileShadow(pressed),
                },
                pressed && styles.tactilePressed,
              ]}
            >
              <Ionicons name="share-outline" size={19} color={palette.text} accessible={false} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Personalizar aparência da biblioteca"
              onPress={startEditing}
              style={({ pressed }) => [
                styles.headerActionButton,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                  boxShadow: surfaceTactileShadow(pressed),
                },
                pressed && styles.tactilePressed,
              ]}
            >
              <Ionicons name="color-palette-outline" size={19} color={palette.text} accessible={false} />
            </Pressable>
          </View>
        </View>}
        {!editing && guidedLibrary ? (
          <View style={styles.tourHintInset}>
            <TourHint
              night={isDarkSurface}
              title={collection === 'want-to-read' ? 'Sua próxima leitura' : 'Qual livro está com você?'}
              text={collection === 'want-to-read' ? 'Adicione um livro para guardar na estante Quero ler.' : books.some(book => book.status === 'reading') ? 'Toque na capa de um livro em leitura para levá-lo à mesa.' : 'Busque pelo título, escaneie ou importe seus livros. Para guardar uma próxima leitura, escolha “Quero ler” no menu da estante.'}
              action="Adicionar livro"
              onAction={openTourCatalog}
              skipLabel="Depois"
              onSkipStep={() => {
                useLibraryStore.getState().setOnboardingStep(TOUR.goal);
                router.replace('/onboarding');
              }}
            />
          </View>
        ) : null}
        {!editing && !guidedLibrary && <DiscoveryTip area="books" night={isDarkSurface}>Toque em uma capa para girar o livro em 3D. Em Aparência, arraste livros e enfeites. Favoritos e Quero ler têm estantes próprias no menu.</DiscoveryTip>}
        <Shelf
          appearance={appearance}
          editing={editing}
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
          candleLit={candleLit}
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
          onAddBook={collection === 'favorites' ? undefined : (shelfId) => {
            if (guidedLibrary) openTourCatalog();
            else setActiveSheet({ type: 'add-book', shelfId: collection ? undefined : shelfId, status: addStatus });
          }}
        />
      </ScrollView>

      {/* Vintage pull-cord lamp switch (only on themes/setups with activatable lights) */}
      {!editing && !dragging && hasActivatableLights ? (
        <LightPullCord
          lightsOn={lightsOn}
          isDarkSurface={isDarkSurface}
          restLength={64}
          onToggle={toggleLibraryLights}
        />
      ) : null}

      {/* Appearance editor dock OR floating Add Book CTA at bottom-right */}
      {editing && <AppearanceDock appearance={appearance} dragging={!!dragging} />}
      {!editing && !dragging && collection !== 'favorites' ? (
        <Animated.View
          entering={FadeIn.duration(160).reduceMotion(ReduceMotion.System)}
          exiting={FadeOut.duration(120).reduceMotion(ReduceMotion.System)}
          style={[
            styles.addBookFabWrap,
            { bottom: Math.max(insets.bottom, 12) + 84 },
          ]}
        >
          <TourSpotlight active={guidedLibrary} night={isDarkSurface}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Adicionar livro"
              onPress={() => {
                if (process.env.EXPO_OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                if (guidedLibrary) openTourCatalog();
                else setActiveSheet({ type: 'add-book', status: addStatus });
              }}
              style={({ pressed }) => [
                styles.addBookFab,
                {
                  backgroundColor: palette.accent,
                  borderColor: 'rgba(255, 255, 255, 0.16)',
                  boxShadow: accentTactileShadow(pressed, 8),
                },
                guidedLibrary && tourTargetStyle(isDarkSurface),
                pressed && styles.fabPressed,
              ]}
            >
              <Ionicons
                name="add"
                size={26}
                color={sheetContrast.onAccent}
                accessible={false}
              />
            </Pressable>
          </TourSpotlight>
        </Animated.View>
      ) : null}

      {/* Interactive 3D Book Viewer with quick-action dock */}
      {previewBook && previewVisible ? (
        <BookModelPreview
          book={previewBook}
          visible={previewVisible}
          onClose={closePreviewImmediately}
          footer={(lighting) => (
            <View style={{ width: '100%', maxWidth: 420, alignItems: 'center', gap: 8 }}>
              <PreviewActionDock
                lighting={lighting}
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
                  const started = useLibraryStore.getState().books.find(b => b.id === target.id);
                  if (target.status !== 'reading' && started?.status === 'reading') void postStart(started);
                }}
                onScan={() => {
                  const target = previewBook;
                  if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                  closePreviewImmediately();
                  router.navigate({ pathname: '/book-scanner', params: { bookId: target.id } });
                }}
              />
            </View>
          )}
        />
      ) : null}

      {/* Subtle editorial status pill while reorganizing */}
      {dragging && !editing ? (
        <Animated.View
          pointerEvents="none"
          entering={FadeIn.duration(160).reduceMotion(ReduceMotion.System)}
          exiting={FadeOut.duration(140).reduceMotion(ReduceMotion.System)}
          style={[
            styles.dragModeBanner,
            {
              top: 14,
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
              <ShelfProp propId={dragging.propId} size="regular" lightsOn={lightsOn} candleLit={candleLit} animated={false} disableInternalPress />
            )}
          </View>
        </Animated.View>
      ) : null}

      <ShareLibraryModal
        key={collection ?? 'main'}
        activeCollection={collection}
        layout={layout}
        placements={propPlacements}
        visible={shareVisible}
        onClose={() => setShareVisible(false)}
      />
      <LibrarySheet
        backgroundColor={isDarkSurface ? palette.background : palette.mutedSurface}
        borderColor={palette.border}
        hasForm={activeSheet?.type === 'rename-library'}
        mutedColor={palette.mutedText}
        onClose={closeSheet}
        textColor={palette.text}
        title={activeSheet?.type === 'rename-library' ? 'Renomear biblioteca' : 'Adicionar livro'}
        visible={activeSheet !== null}
      >
        {activeSheet?.type === 'add-book' ? (
          <View style={styles.addBookOptions}>
            <SheetAction
              icon="search-outline"
              iconChipBg={sheetContrast.iconChipBg}
              isNight={isDarkSurface}
              palette={palette}
              subtitle="Encontre por título, autor ou ISBN"
              title="Buscar no catálogo"
              onPress={() => {
                const { shelfId, status } = activeSheet;
                closeSheet();
                router.navigate({ pathname: '/books/catalog', params: { ...(shelfId ? { shelfId } : {}), status, from: guidedLibrary ? 'onboarding' : undefined } });
              }}
            />
            <SheetAction
              icon="scan-outline"
              iconChipBg={sheetContrast.iconChipBg}
              isNight={isDarkSurface}
              palette={palette}
              subtitle="Código de barras, capa física ou manual"
              title="Escanear ou cadastrar"
              onPress={() => {
                const { shelfId, status } = activeSheet;
                closeSheet();
                router.navigate({ pathname: '/book-scanner', params: { ...(shelfId ? { shelfId } : {}), status, from: guidedLibrary ? 'onboarding' : undefined } });
              }}
            />
            <SheetAction
              icon="download-outline"
              iconChipBg={sheetContrast.iconChipBg}
              isNight={isDarkSurface}
              palette={palette}
              subtitle="Kindle, Skoob ou arquivo CSV"
              title="Importar biblioteca"
              onPress={() => {
                closeSheet();
                router.push('/library-import');
              }}
            />
          </View>
        ) : activeSheet?.type === 'rename-library' ? (
          <View style={styles.renameForm}>
            <TactileCard
              compact
              isNight={isDarkSurface}
              backgroundColor={palette.surface}
              borderColor={palette.border}
              radius={18}
              style={styles.renameCard}
            >
              <View style={styles.renameCardHeader}>
                <Text style={[styles.renameCardLabel, { color: palette.mutedText }]}>
                  Nome da estante
                </Text>
                {renameDraft.length >= 16 ? (
                  <Text style={[styles.renameCardCount, { color: palette.mutedText }]}>
                    {renameDraft.length}/{LIBRARY_NAME_MAX_LENGTH}
                  </Text>
                ) : null}
              </View>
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
            </TactileCard>
            <View style={styles.renameActions}>
              {libraryName ? (
                <PrimaryButton
                  tone="secondary"
                  isNight={isDarkSurface}
                  label="Restaurar padrão"
                  onPress={() => {
                    setLibraryName('');
                    setActiveSheet(null);
                    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                  }}
                  style={styles.renameActionFlex}
                />
              ) : null}
              <PrimaryButton
                isNight={isDarkSurface}
                backgroundColor={palette.accent}
                textColor={sheetContrast.onAccent}
                label="Salvar"
                onPress={saveLibraryName}
                style={styles.renameActionFlex}
              />
            </View>
          </View>
        ) : null}
      </LibrarySheet>
    </View>
  );
}

const HAS_LIQUID_GLASS = Platform.OS === 'ios' && isLiquidGlassAvailable();

function PreviewActionDock({
  lighting,
  onOpenBook,
  onStartReading,
  onScan,
}: {
  lighting: PreviewLighting;
  onOpenBook: () => void;
  onStartReading: () => void;
  onScan: () => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 360 || fontScale > 1.15;
  const dockButtons = (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ir para o livro"
        onPress={onOpenBook}
        style={({ pressed }) => [styles.previewDockButton, pressed && styles.pressed]}
      >
        <Ionicons name="book-outline" size={19} color={lighting.text} accessible={false} />
        <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.previewDockLabel, { color: lighting.mutedText }]}>
          Detalhes
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Iniciar leitura"
        onPress={onStartReading}
        style={({ pressed }) => [
          styles.previewDockButton,
          styles.previewDockPrimaryButton,
          { backgroundColor: lighting.primaryBg },
          compact && { flexDirection: 'column', gap: 3 },
          pressed && styles.pressed,
        ]}
      >
        <Ionicons name="play" size={16} color={lighting.primaryText} accessible={false} />
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[
            styles.previewDockLabel,
            styles.previewDockPrimaryLabel,
            { color: lighting.primaryText },
            compact && { fontSize: 13 },
          ]}
        >
          Ler agora
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Escanear"
        onPress={onScan}
        style={({ pressed }) => [styles.previewDockButton, pressed && styles.pressed]}
      >
        <Ionicons name="scan-outline" size={19} color={lighting.text} accessible={false} />
        <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.previewDockLabel, { color: lighting.mutedText }]}>
          Escanear
        </Text>
      </Pressable>
    </>
  );

  if (HAS_LIQUID_GLASS) {
    return (
      <GlassView
        glassEffectStyle="regular"
        tintColor={lighting.dockGlassTint}
        colorScheme="dark"
        style={[styles.previewDock, styles.previewDockGlass, { borderColor: lighting.dockBorder }]}
      >
        {dockButtons}
      </GlassView>
    );
  }

  return (
    <View
      style={[
        styles.previewDock,
        { backgroundColor: lighting.dockSurface, borderColor: lighting.dockBorder },
      ]}
    >
      {dockButtons}
    </View>
  );
}

function SheetAction({
  icon,
  iconChipBg,
  isNight,
  onPress,
  palette,
  subtitle,
  title,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  iconChipBg: string;
  isNight: boolean;
  onPress: () => void;
  palette: LibraryPaletteTokens;
  subtitle: string;
  title: string;
}) {
  return (
    <TactileCard
      compact
      isNight={isNight}
      backgroundColor={palette.surface}
      borderColor={palette.border}
      radius={18}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${subtitle}`}
        onPress={() => {
          if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
          onPress();
        }}
        style={({ pressed }) => [styles.sheetAction, pressed && styles.pressed]}
      >
        <View style={[styles.sheetActionIcon, { backgroundColor: iconChipBg }]}>
          <Ionicons color={palette.accent} name={icon} size={21} accessible={false} />
        </View>
        <View style={styles.sheetActionCopy}>
          <Text style={[styles.sheetActionTitle, { color: palette.text }]}>{title}</Text>
          <Text style={[styles.sheetActionSubtitle, { color: palette.mutedText }]}>{subtitle}</Text>
        </View>
        <Ionicons color={palette.mutedText} name="chevron-forward" size={17} accessible={false} />
      </Pressable>
    </TactileCard>
  );
}

export function Shelf({
  appearance,
  editing,
  viewportSignal,
  shelfInnerWidth,
  emptyState,
  bookCount,
  shelfRows,
  rowItemsByIndex,
  isActive,
  isNight,
  lightsOn,
  candleLit = true,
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
  appearance: Pick<ResolvedLibraryAppearance, 'lightingMode' | 'adaptMode' | 'sceneAmbience'> & {
    backgroundId: string;
    shelfStyleId: string;
  };
  editing: boolean;
  viewportSignal: string;
  shelfInnerWidth: number;
  emptyState: ReactNode;
  bookCount: number;
  shelfRows: ShelfRow[];
  rowItemsByIndex: ShelfRowItem[][];
  isActive: (book: Book) => boolean;
  isNight: boolean;
  lightsOn: boolean;
  candleLit?: boolean;
  fairyLightsActive: boolean;
  dragging: DraggingItem | null;
  dropPreview: DropPreview | null;
  onRegisterRowView?: (index: number, node: View | null) => void;
  onRegisterDropGap?: (node: View | null) => void;
  onSlotLayout?: (rowIndex: number, key: string, rect: SlotRect) => void;
  onBeginDrag?: (rowIndex: number, key: string, absoluteX: number, absoluteY: number) => void;
  onUpdateDrag?: (absoluteX: number, absoluteY: number) => void;
  onEndDrag?: (success: boolean) => void;
  propReactions: Partial<Record<ShelfPropId, number>>;
  onTapItem: (rowIndex: number, key: string) => void;
  palette: LibraryPaletteTokens;
  onAddBook?: (shelfId?: string) => void;
}) {
  const draggingKey = dragging?.key ?? null;
  const addSlotRow = onAddBook && !editing && !draggingKey
    ? shelfRows.findIndex((_, index) => {
        const items = rowItemsByIndex[index] ?? [];
        const occupied = computeRowOccupiedWidth(items, SHELF_ITEM_GAP, spineAspectCache);
        return occupied + (items.length ? SHELF_ITEM_GAP : 0) + SHELF_COVER_WIDTH <= shelfInnerWidth;
      })
    : -1;


  return (
    <View style={styles.shelfSection}>
      {!shelfRows.length && emptyState ? <View style={styles.emptyBookRow}>{emptyState}</View> : null}
      {shelfRows.map((row, index) => {
        const items = rowItemsByIndex[index] ?? [];
        const shelfBooks = items.filter((entry): entry is Extract<ShelfRowItem, { kind: 'book' }> => entry.kind === 'book');
        const lastBookId = shelfBooks.length > 1 ? shelfBooks[shelfBooks.length - 1].book.id : undefined;

        const isDropTargetRow = Boolean(dragging && dropPreview?.rowIndex === index);
        const dropSlotIndex = isDropTargetRow ? dropPreview!.slotIndex : -1;

        const hangingHeight = Math.max(0, ...items.map(item => item.kind === 'prop' ? shelfPropHang(item.propId) : 0));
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
                dragDelayMs={editing ? 110 : DRAG_HOLD_MS}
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
                dragDelayMs={editing ? 110 : DRAG_HOLD_MS}
                isBeingDragged={isBeingDragged}
                dimmed={Boolean(draggingKey && !isBeingDragged)}
                onLayoutSlot={onSlotLayout}
                onTap={onTapItem}
                onBeginDrag={onBeginDrag}
                onUpdateDrag={onUpdateDrag}
                onEndDrag={onEndDrag}
                style={[styles.shelfPropSlot, { top: shelfPropHang(item.propId), width: shelfPropSlotWidth(item.propId) }]}
              >
                <ShelfProp
                  propId={item.propId}
                  viewportSignal={viewportSignal}
                  size="regular"
                  lightsOn={lightsOn}
                  candleLit={candleLit}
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
            key={editing ? index : row.id}
            ref={(node) => onRegisterRowView?.(index, node)}
            collapsable={false}
            style={styles.singleShelf}
          >
            <View style={[styles.bookRowViewport, { height: spineHeight + 14 + hangingHeight }]}>
              <View style={[styles.bookRow, { paddingBottom: hangingHeight }]}>
                {rowNodes}
                {index === addSlotRow ? (
                  <Animated.View layout={draggingKey ? SHELF_LAYOUT : undefined}>
                    <BookSlot color={palette.accent} label="Adicionar livro à prateleira" onPress={() => onAddBook?.(row.addableShelfId)} />
                  </Animated.View>
                ) : index === 0 && items.length === 0 ? emptyState : null}
              </View>
            </View>
            <View style={[styles.shelfBoard, { marginTop: -5 - hangingHeight }, isDropTargetRow && styles.shelfBoardReceiving]}>
              <BookshelfPlank
                backgroundId={appearance.backgroundId}
                shelfStyleId={appearance.shelfStyleId}
                lightingMode={appearance.lightingMode}
                adaptMode={appearance.adaptMode}
                ambience={appearance.sceneAmbience}
                isNight={isNight}
                showFairyLights={fairyLightsActive}
                lightsOn={lightsOn}
                size="regular"
              />
            </View>
          </View>
        );
      })}
      {!editing && <View style={styles.shelfFooter}>
        <Text style={[styles.bookCount, { color: palette.mutedText }]}>{bookCount} {bookCount === 1 ? 'livro' : 'livros'}</Text>
      </View>}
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
  onLayoutSlot?: (rowIndex: number, key: string, rect: SlotRect) => void;
  onTap: (rowIndex: number, key: string) => void;
  onBeginDrag?: (rowIndex: number, key: string, absoluteX: number, absoluteY: number) => void;
  onUpdateDrag?: (absoluteX: number, absoluteY: number) => void;
  onEndDrag?: (success: boolean) => void;
  style?: ComponentProps<typeof View>['style'];
}) {
  const holdScale = useSharedValue(1);

  const gesture = useMemo(() => {
    const pan = Gesture.Pan()
      .enabled(Boolean(onBeginDrag))
      .maxPointers(1)
      .activateAfterLongPress(dragDelayMs)
      .shouldCancelWhenOutside(false)
      .runOnJS(true)
      .onBegin(() => {
        holdScale.set(withTiming(0.97, { duration: 160, easing: SMOOTH_EASE, reduceMotion: ReduceMotion.System }));
      })
      .onStart((event) => {
        holdScale.set(1);
        onBeginDrag?.(rowIndex, itemKey, event.absoluteX, event.absoluteY);
      })
      .onUpdate((event) => {
        onUpdateDrag?.(event.absoluteX, event.absoluteY);
      })
      .onFinalize((_, success) => {
        holdScale.set(withTiming(1, { duration: 140, easing: SMOOTH_EASE, reduceMotion: ReduceMotion.System }));
        onEndDrag?.(success);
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
          if (width > 0 && height > 0) onLayoutSlot?.(rowIndex, itemKey, { x, width, height });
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

const ShelfBookFace = memo(function ShelfBookFace({ book, lean, label }: {
  book: Book; lean: number; label: string;
}) {
  const spine = useBookCoverUri(book.shelfFace === 'cover' ? undefined : book, 'spine');
  const [loaded, setLoaded] = useState<{ uri: string; aspect: number }>();
  const cachedAspect = spine ? spineAspectCache.get(spine) : undefined;
  const showingSpine = Boolean(spine);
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
          <BookCover instant isbn={book.isbn} color={book.coverColor} coverUrl={book.coverUrl} artwork={book.artwork} style={styles.cover}>
            <Text numberOfLines={4} style={styles.coverTitle}>{book.title}</Text>
          </BookCover>
        )}
        <View pointerEvents="none" style={[styles.bookRim, showingSpine && styles.spineRim]} />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.cream },
  scroll: { flex: 1 },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingTop: 18, paddingBottom: 24, gap: 18 },
  editorHeader: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  editorTitleWrap: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  editorTitle: {
    fontFamily: typography.editorial,
    fontSize: 24,
    lineHeight: 30,
    textAlign: 'center',
  },
  editorOrnament: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  editorOrnamentLine: {
    width: 18,
    height: StyleSheet.hairlineWidth,
  },
  editorOrnamentDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  header: { minHeight: 52, marginHorizontal: 18, paddingVertical: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headerTitleButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 4 },
  headerTitle: { flexShrink: 1, textAlign: 'left', fontFamily: typography.editorial, fontSize: 30, lineHeight: 38 },
  headerTitleBadge: { width: 24, height: 24, borderRadius: 8, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', marginTop: 3 },
  tourHintInset: { marginHorizontal: 18 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerActionButton: { width: 42, height: 42, borderRadius: 14, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  tactilePressed: { opacity: 0.88, transform: [{ translateY: 1 }] },
  fabPressed: { opacity: 0.9, transform: [{ translateY: 1.5 }] },
  controlGroupWithCord: {
    marginRight: 36,
  },
  addBookFabWrap: {
    position: 'absolute',
    right: 20,
    zIndex: 40,
    elevation: 8,
  },
  addBookFab: {
    width: 54,
    height: 54,
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
  },
  shelfSection: { gap: 6 },
  shelfFooter: { alignItems: 'center', gap: 10, marginTop: 8 },
  singleShelf: { marginHorizontal: 12 },
  bookRowViewport: { height: spineHeight + 14, zIndex: 2, overflow: 'visible' },
  shelfBoard: { marginTop: -5, zIndex: 1 },
  shelfBoardReceiving: { transform: [{ scaleX: 1.006 }] },
  bookRow: { height: '100%', flexDirection: 'row', alignItems: 'flex-end', gap: SHELF_ITEM_GAP, paddingHorizontal: 14 },
  shelfPropSlot: {
    alignItems: 'center',
    alignSelf: 'flex-end',
    justifyContent: 'flex-end',
  },
  previewDock: {
    width: '100%',
    maxWidth: 380,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 6,
    borderRadius: radii.full,
    backgroundColor: darkTheme.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: darkTheme.border,
  },
  previewDockGlass: {
    backgroundColor: 'transparent',
    overflow: 'hidden',
  },
  previewDockButton: {
    flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 3,
  },
  previewDockPrimaryButton: {
    flex: 1.4, flexDirection: 'row', gap: 6, borderRadius: radii.full, backgroundColor: colors.sageSoft,
  },
  previewDockLabel: { flexShrink: 1, maxWidth: '100%', color: colors.cream, fontSize: 11.5, fontWeight: '500' },
  previewDockPrimaryLabel: { color: colors.sageDark, fontSize: 14.5, fontWeight: '600' },
  renameForm: {
    paddingTop: 6,
    paddingBottom: 4,
    gap: 14,
  },
  renameCard: {
    padding: 14,
    gap: 10,
  },
  renameCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  renameCardLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  renameCardCount: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  renameInput: {
    fontSize: 16,
    minHeight: 46,
    borderRadius: 12,
  },
  renameActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  renameActionFlex: {
    flex: 1,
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
  addBookOptions: { paddingTop: 6, paddingBottom: 4, gap: 10 },
  sheetAction: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 14, paddingVertical: 12 },
  sheetActionIcon: { width: 44, height: 44, borderRadius: 14, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  sheetActionCopy: { flex: 1, gap: 2 },
  sheetActionTitle: { fontSize: 15.5, fontWeight: '600' },
  sheetActionSubtitle: { fontSize: 12.5, lineHeight: 17 },
  pressed: controls.buttonPressed,
});

export const libraryStyles = styles;
