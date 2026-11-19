import { selectTourBook, TourHint, tourTargetStyle, useTourStep } from '@/src/components/onboarding-tour';
import { TOUR } from '@/src/utils/onboarding';
import { AppTextInput } from '@/src/components/app-text-input';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import Animated, { FadeIn, FadeOut, ReduceMotion, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { useRef, useState, type ComponentProps, type ReactNode } from 'react';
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
import { LibrarySheet } from '@/src/components/library-sheet';
import { resolveAmbience } from '@/src/types/ambience';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, colors, darkTheme, radii, typography } from '@/src/theme';
import { getLibraryPalette } from '@/src/library-palette';
import { bookThickness } from '@/src/types/book-artwork';
import type { Book } from '@/src/types/book';

type ShelfTab = 'want-to-read' | 'reading' | 'completed';
type ActiveLibrarySheet =
  | { type: 'add-book'; shelfId: string; status: ShelfTab }
  | { type: 'edit-shelf'; shelves: { id: string; status: ShelfTab }[]; index: number; name: string; bookCount: number }
  | null;
type ShelfRow = { id: string; shelves: { id: string; status: ShelfTab }[]; index: number; name: string };

export default function BooksScreen() {
  const insets = useSafeAreaInsets();
  const books = useLibraryStore((state) => state.books);
  const activeBookId = useLibraryStore((state) => state.activeBookId);
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);
  const wantToReadShelves = useLibraryStore((state) => state.wantToReadShelves);
  const readingShelves = useLibraryStore((state) => state.readingShelves);
  const completedShelves = useLibraryStore((state) => state.completedShelves);
  const shelfNames = useLibraryStore((state) => state.shelfNames);
  const libraryBackgroundId = useLibraryStore((state) => state.libraryBackgroundId);
  const addLibraryShelf = useLibraryStore((state) => state.addLibraryShelf);
  const renameLibraryShelf = useLibraryStore((state) => state.renameLibraryShelf);
  const removeLibraryShelf = useLibraryStore((state) => state.removeLibraryShelf);
  const isNight = resolveAmbience(ambienceMode) === 'night';
  const palette = getLibraryPalette(libraryBackgroundId)[isNight ? 'dark' : 'light'];
  const [activeSheet, setActiveSheet] = useState<ActiveLibrarySheet>(null);
  const [shelfNameFocused, setShelfNameFocused] = useState(false);
  const [shelfNameDraft, setShelfNameDraft] = useState('');
  const [highlight, setHighlight] = useState<string>();
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const shelfRows: ShelfRow[] = Array.from({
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
  });

  const tourStep = useTourStep();
  const guidedLibrary = tourStep === TOUR.room || tourStep === TOUR.library;
  const openTourCatalog = () => {
    useLibraryStore.getState().setOnboardingStep(TOUR.library);
    router.navigate({ pathname: '/books/catalog', params: { from: 'onboarding' } });
  };
  const openBook = (book: Book) => {
    if (guidedLibrary) {
      useLibraryStore.getState().setOnboardingStep(TOUR.library);
      if (selectTourBook(book.id)) return;
    }
    if (process.env.EXPO_OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.navigate({ pathname: '/book-progress', params: { bookId: book.id } });
  };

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
    <>
      <Stack.Screen options={{
        headerShown: false,
        contentStyle: { backgroundColor: palette.background },
      }} />
      <ScrollView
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
          if (start && Math.hypot(nativeEvent.pageX - start.x, nativeEvent.pageY - start.y) < 8) setHighlight(undefined);
        }}
        onTouchCancel={() => { touchStart.current = null; }}
        onScrollBeginDrag={() => { touchStart.current = null; }}
        style={[styles.screen, { backgroundColor: palette.background }]}
      >
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Buscar livros no catálogo" onPress={guidedLibrary ? openTourCatalog : () => router.navigate('/books/catalog')} style={({ pressed }) => [styles.headerButton, { backgroundColor: palette.surface, borderColor: palette.border }, guidedLibrary && tourTargetStyle(isNight), pressed && styles.pressed]}>
            <Ionicons name="search-outline" size={22} color={isNight ? darkTheme.selectionText : colors.sageDark} />
          </Pressable>
          <Text accessibilityRole="header" adjustsFontSizeToFit numberOfLines={1} style={[styles.headerTitle, { color: palette.text }]}>Biblioteca</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Personalizar aparência da biblioteca" onPress={() => router.navigate('/books/appearance')} style={({ pressed }) => [styles.headerButton, { backgroundColor: palette.surface, borderColor: palette.border }, pressed && styles.pressed]}>
            <Ionicons name="color-palette-outline" size={22} color={isNight ? darkTheme.selectionText : colors.sageDark} />
          </Pressable>
        </View>
        {guidedLibrary && <TourHint night={isNight}
          text="Escolha um livro da prateleira ou adicione um novo pelo catálogo. Você também pode escanear a capa."
          action="Adicionar livro" onAction={openTourCatalog} onSkipStep={() => {
            const existing = books.find(book => book.id === activeBookId) ?? books.find(book => book.status === 'reading');
            if (selectTourBook(existing?.id)) return;
            useLibraryStore.getState().setOnboardingStep(TOUR.goal);
            router.replace('/onboarding');
          }} />}
        <Shelf
          highlight={highlight}
          setHighlight={setHighlight}
          emptyState={!shelfRows.length ? (
            <BookSlot isNight={isNight} label="Adicionar livro" onPress={guidedLibrary ? openTourCatalog : () => router.navigate('/books/catalog')} />
          ) : null}
          books={books}
          bookCount={books.length}
          shelfRows={shelfRows}
          addableShelfIds={readingShelves}
          isActive={(book) => book.id === activeBookId}
          isNight={isNight}
          palette={palette}
          onOpen={openBook}
          onEditShelf={openShelfSheet}
          onAddBook={(shelfId) => guidedLibrary ? openTourCatalog() : setActiveSheet({ type: 'add-book', shelfId, status: 'reading' })}
          onAddShelf={() => addLibraryShelf('reading')}
        />
      </ScrollView>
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
                isNight={isNight}
                palette={palette}
                title="Buscar no catálogo"
                onPress={() => {
                  const { shelfId, status } = activeSheet;
                  closeSheet();
                  router.navigate({ pathname: '/books/catalog', params: { shelfId, status } });
                }}
              />
              <View style={[styles.addBookDivider, { backgroundColor: palette.border }]} />
              <SheetAction icon="scan-outline" isNight={isNight} palette={palette} title="Cadastrar ou escanear"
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
    </>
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
  palette: ReturnType<typeof getLibraryPalette>['light'];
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
  addableShelfIds,
  highlight,
  setHighlight,
  emptyState,
  books,
  bookCount,
  shelfRows,
  isActive,
  isNight,
  palette,
  onOpen,
  onEditShelf,
  onAddBook,
  onAddShelf,
}: {
  addableShelfIds: string[];
  highlight?: string;
  setHighlight: (id?: string) => void;
  emptyState: ReactNode;
  books: Book[];
  bookCount: number;
  shelfRows: ShelfRow[];
  isActive: (book: Book) => boolean;
  isNight: boolean;
  palette: ReturnType<typeof getLibraryPalette>['light'];
  onOpen: (book: Book) => void;
  onAddBook: (shelfId: string) => void;
  onAddShelf: () => void;
  onEditShelf: (row: ShelfRow, bookCount: number) => void;
}) {
  const { fontScale } = useWindowDimensions();
  return (
    <View style={styles.shelfSection}>
      {!shelfRows.length && emptyState ? <View style={styles.emptyBookRow}>{emptyState}</View> : null}
      {shelfRows.map((row, index) => {
        const addableShelf = row.shelves.find(({ id }) => addableShelfIds.includes(id));
        const shelfBooks = books.filter((book) => row.shelves.some((shelf) => shelf.id === book.shelfId));
        const selected = shelfBooks.find(book => book.id === highlight);
        return (
          <View key={row.id} style={styles.singleShelf}>
            <View style={styles.shelfHeading}>
            <Pressable
              accessibilityLabel={`Editar ${row.name}`}
              accessibilityRole="button"
              onPress={() => onEditShelf(row, shelfBooks.length)}
              style={styles.shelfTitleButton}
            >
              <Text numberOfLines={1} style={[styles.shelfLabel, { color: palette.text }]}>{row.name}</Text>
              <Ionicons color={palette.mutedText} name="create-outline" size={15} />
            </Pressable>
              <Text style={[styles.shelfCount, { color: palette.mutedText }]}>{shelfBooks.length} {shelfBooks.length === 1 ? 'livro' : 'livros'}</Text>
            </View>
            <ScrollView horizontal style={styles.bookRowViewport} contentContainerStyle={styles.bookRow} showsHorizontalScrollIndicator={false}>
              {shelfBooks.map((book, bookIndex) => (
                <ShelfBookFace key={book.id} book={book} active={highlight === book.id}
                  lean={bookIndex > 0 && bookIndex === shelfBooks.length - 1 ? -3 : 0}
                  label={`${book.title}, ${book.author}${isActive(book) ? ', na mesa' : ''}`}
                  onPress={() => {
                    if (highlight === book.id) {
                      setHighlight(undefined);
                      onOpen(book);
                    } else {
                      setHighlight(book.id);
                      void Haptics.selectionAsync().catch(() => undefined);
                    }
                  }} />
              ))}
              {addableShelf ? (
                <BookSlot isNight={isNight} label={`Adicionar livro à ${row.name}`} onPress={() => onAddBook(addableShelf.id)} />
              ) : index === 0 ? emptyState : null}
            </ScrollView>
            <View style={styles.shelfBoard}>
              <Image source={require('@/assets/images/library-shelf.png')} contentFit="fill" style={[styles.shelfWood, isNight && { opacity: 0.72 }]} accessibilityIgnoresInvertColors />
            </View>
            <View style={{ height: 42 * fontScale }}>
            {selected && <Animated.View key={selected.id} accessibilityLiveRegion="polite" style={styles.highlightLabel}
              entering={FadeIn.duration(140).reduceMotion(ReduceMotion.System)}
              exiting={FadeOut.duration(150).reduceMotion(ReduceMotion.System)}>
              <Text numberOfLines={1} style={[styles.shelfLabel, { color: palette.text }]}>{selected.title}</Text>
              <Text numberOfLines={1} style={{ color: palette.mutedText }}>{selected.author}</Text>
            </Animated.View>}
            </View>
          </View>
        );
      })}
      <View style={styles.shelfFooter}>
        <Pressable accessibilityRole="button" onPress={onAddShelf} style={({ pressed }) => [styles.addShelfButton, { borderColor: palette.border }, pressed && styles.pressed]}>
          <Ionicons color={isNight ? darkTheme.selectionText : colors.ink} name="add-circle-outline" size={21} />
          <Text style={[styles.addShelfText, { color: palette.text }]}>Adicionar prateleira</Text>
        </Pressable>
        <Text style={[styles.bookCount, { color: palette.mutedText }]}>{bookCount} {bookCount === 1 ? 'livro' : 'livros'}</Text>
      </View>
    </View>
  );
}

function BookSlot({ isNight, label, onPress }: {
  isNight: boolean; label: string; onPress: () => void;
}) {
  const color = isNight ? darkTheme.selectionText : colors.sageDark;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [styles.bookButton, styles.emptyBookSlot, { borderColor: color }, pressed && styles.pressed]}>
      <Ionicons name="add" color={color} size={26} accessible={false} />
    </Pressable>
  );
}

const bookHeight = 184;
const spineHeight = 194;

function ShelfBookFace({ book, active, lean, label, onPress }: {
  book: Book; active: boolean; lean: number; label: string; onPress: () => void;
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
      { rotate: withSpring(`${active ? 0 : restingLean}deg`, { damping: 20, overshootClamping: true, reduceMotion: ReduceMotion.System }) },
    ],
  }));
  const contactShadow = useAnimatedStyle(() => ({
    opacity: withSpring(active ? 0.08 : 0.2, { damping: 20, overshootClamping: true, reduceMotion: ReduceMotion.System }),
    transform: [{ scaleX: withSpring(active ? 0.72 : 1, { damping: 20, overshootClamping: true, reduceMotion: ReduceMotion.System }) }],
  }));
  return (
    <Pressable accessibilityLabel={label} accessibilityRole="button" accessibilityState={{ selected: active }}
      accessibilityHint={active ? 'Abre os detalhes do livro' : 'Destaca o livro e mostra o título'}
      onTouchEnd={event => event.stopPropagation()}
      onPress={onPress}
      style={({ pressed }) => [styles.bookButton, restingLean !== 0 && styles.leaningBook, pressed && styles.pressed]}>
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
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.cream },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingTop: 14, paddingBottom: 24, gap: 16 },
  header: { minHeight: 48, marginHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  headerTitle: { flex: 1, textAlign: 'center', fontFamily: typography.editorial, fontSize: 30, lineHeight: 40 },
  headerButton: { ...controls.iconButton, borderWidth: 1 },
  shelfSection: { gap: 24 },
  shelfFooter: { alignItems: 'center', gap: 10 },
  singleShelf: { marginHorizontal: 12 },
  shelfHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, gap: 12, marginBottom: 2 },
  shelfTitleButton: { flexShrink: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 },
  shelfLabel: { fontSize: 15, fontWeight: '600', flexShrink: 1 },
  shelfCount: { fontSize: 11 },
  highlightLabel: { position: 'absolute', top: 3, left: 0, right: 0, alignItems: 'center', gap: 1, paddingHorizontal: 12 },
  bookRowViewport: { height: spineHeight + 26 },
  bookRow: { height: '100%', alignItems: 'flex-end', gap: 6, paddingHorizontal: 14 },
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
  shelfBoard: { height: 28, overflow: 'hidden', marginTop: -1, borderRadius: 3 },
  shelfWood: { position: 'absolute', width: '104%', left: '-2%', height: 330, top: -153 },
  addShelfButton: { ...controls.button, alignSelf: 'stretch', marginHorizontal: 18, borderWidth: 1, borderStyle: 'dashed', flexDirection: 'row', gap: 8 },
  addShelfText: { ...controls.buttonText,  },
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
  deleteShelfText: { ...controls.buttonText,  },
  shelfHelpText: { fontSize: 12, lineHeight: 17, textAlign: 'center' },
  disabled: controls.buttonDisabled,
  pressed: controls.buttonPressed,
});
