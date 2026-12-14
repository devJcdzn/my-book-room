import { useAppTheme, makeThemeStyles } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/src/components/book-cover';
import { BookshelfPlank } from '@/src/components/bookshelf-plank';
import { ScreenHeader } from '@/src/components/screen-header';
import { useBookCoverUri } from '@/src/components/use-book-cover-uri';
import {
  bookSeriesService,
  computeCollectionProgress,
} from '@/src/services/book-series';
import { deriveBookColor, useLibraryStore } from '@/src/store/library-store';
import { controls, radii, typography } from '@/src/theme';
import { bookThickness } from '@/src/types/book-artwork';
import type {
  Book,
  BookCollection,
  BookCollectionItem,
  BookSearchResult,
  BookStatus,
} from '@/src/types/book';

type EnrichedCollectionEntry = {
  item: BookCollectionItem;
  matchedBook: Book | undefined;
  status: BookStatus | undefined;
};

const SHELF_COVER_HEIGHT = 126;
const SHELF_COVER_WIDTH = 84;
const SHELF_SPINE_HEIGHT = 132;

export default function BookCollectionPage() {
  const { colors, darkTheme, isNight } = useAppTheme();
  const styles = useStyles();
  const params = useLocalSearchParams<{
    collectionId?: string | string[];
    seriesTitle?: string | string[];
    bookId?: string | string[];
    workKey?: string | string[];
    editionKey?: string | string[];
    isbn?: string | string[];
    title?: string | string[];
    author?: string | string[];
  }>();
  const param = (value?: string | string[]) => (Array.isArray(value) ? value[0] : value);

  const collectionId = param(params.collectionId);
  const seriesTitleParam = param(params.seriesTitle);
  const bookId = param(params.bookId);
  const workKey = param(params.workKey);
  const editionKey = param(params.editionKey);
  const isbn = param(params.isbn);
  const titleParam = param(params.title);
  const authorParam = param(params.author);

  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const books = useLibraryStore((state) => state.books);
  const deskBookIds = useLibraryStore((state) => state.deskBookIds);

  const anchorBook = useMemo(
    () =>
      books.find((item) => item.id === bookId)
      ?? (workKey ? books.find((item) => item.openLibraryWorkKey === workKey) : undefined),
    [bookId, books, workKey],
  );
  const [reloadNonce, setReloadNonce] = useState(0);

  const resolveKey = `${collectionId ?? ''}:${seriesTitleParam ?? ''}:${anchorBook?.id ?? bookId ?? ''}:${workKey ?? ''}:${isbn ?? ''}:${titleParam ?? ''}:${reloadNonce}`;
  const [collectionState, setCollectionState] = useState<{
    key: string;
    status: 'loaded' | 'empty';
    collection?: BookCollection;
  }>();

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    const resolve = async () => {
      const lookupTitle = anchorBook?.title ?? titleParam ?? seriesTitleParam;
      const fallbackLookup = lookupTitle
        ? {
            workKey: anchorBook?.openLibraryWorkKey ?? workKey,
            editionKey: anchorBook?.openLibraryEditionKey ?? editionKey,
            isbn: anchorBook?.catalogIsbn ?? anchorBook?.isbn ?? isbn,
            title: lookupTitle,
            author: anchorBook?.author ?? authorParam ?? 'Autor desconhecido',
            openLibrarySeries: seriesTitleParam ? [seriesTitleParam] : undefined,
          }
        : undefined;

      if (collectionId) {
        const byId = await bookSeriesService.getCollectionById(
          collectionId,
          fallbackLookup,
          controller.signal,
        );
        if (byId && byId.items.length > 0) return byId;
      }

      if (!fallbackLookup) return undefined;

      const resolved = await bookSeriesService.resolveBookCollection(
        fallbackLookup,
        controller.signal,
      );
      return resolved?.collection;
    };

    void resolve()
      .then((resolved) => {
        if (!active || controller.signal.aborted) return;
        setCollectionState({
          key: resolveKey,
          status: resolved ? 'loaded' : 'empty',
          collection: resolved,
        });
      })
      .catch(() => {
        if (!active || controller.signal.aborted) return;
        setCollectionState({ key: resolveKey, status: 'empty' });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    anchorBook?.author,
    anchorBook?.catalogIsbn,
    anchorBook?.isbn,
    anchorBook?.openLibraryEditionKey,
    anchorBook?.openLibraryWorkKey,
    anchorBook?.title,
    authorParam,
    collectionId,
    editionKey,
    isbn,
    resolveKey,
    seriesTitleParam,
    titleParam,
    workKey,
  ]);

  const palette = {
    background: isNight ? darkTheme.bg : colors.cream,
    surface: isNight ? darkTheme.surface : colors.paper,
    surfaceElevated: isNight ? darkTheme.surfaceElevated : colors.softFill,
    text: isNight ? darkTheme.text : colors.ink,
    muted: isNight ? darkTheme.textMuted : colors.muted,
    border: isNight ? darkTheme.border : colors.lineSubtle,
    line: isNight ? darkTheme.border : colors.line,
    accent: isNight ? darkTheme.selectionText : colors.sageDark,
    selection: isNight ? darkTheme.selection : colors.sageSoft,
    fill: isNight ? darkTheme.primary : colors.ink,
    actionText: isNight ? darkTheme.actionText : colors.paper,
  };

  const isLoadingCollection = collectionState?.key !== resolveKey;
  const collection = collectionState?.key === resolveKey ? collectionState.collection : undefined;
  const progress = useMemo(
    () => (collection ? computeCollectionProgress(collection, books) : undefined),
    [books, collection],
  );

  // Author discovery: other collections and books by the same creator
  const authorForDiscovery = collection?.author ?? anchorBook?.author ?? authorParam;
  const collectionWorkKeys = useMemo(
    () =>
      (collection?.items ?? [])
        .map((item) => item.workKey)
        .filter((key): key is string => Boolean(key)),
    [collection?.items],
  );
  const authorDiscoveryKey = `${collection?.id ?? ''}:${authorForDiscovery ?? ''}:${collectionWorkKeys.join('|')}`;
  const [authorWorksState, setAuthorWorksState] = useState<{
    key: string;
    collections: Pick<BookCollection, 'id' | 'title' | 'author' | 'totalBooks'>[];
    books: BookSearchResult[];
  }>();

  useEffect(() => {
    if (!collection || !authorForDiscovery || authorForDiscovery === 'Autor desconhecido') return;
    let active = true;
    const controller = new AbortController();

    void bookSeriesService
      .getAuthorMoreWorks({
        author: authorForDiscovery,
        excludeCollectionId: collection.id,
        excludeWorkKeys: collectionWorkKeys,
        signal: controller.signal,
      })
      .then((result) => {
        if (!active || controller.signal.aborted) return;
        setAuthorWorksState({
          key: authorDiscoveryKey,
          collections: result.collections,
          books: result.books,
        });
      })
      .catch(() => undefined);

    return () => {
      active = false;
      controller.abort();
    };
  }, [authorDiscoveryKey, authorForDiscovery, collection, collectionWorkKeys]);

  const authorMore = authorWorksState?.key === authorDiscoveryKey ? authorWorksState : undefined;
  const hasAuthorMore = Boolean(
    authorMore && (authorMore.collections.length > 0 || authorMore.books.length > 0),
  );

  const openCollectionEntry = (entry: EnrichedCollectionEntry) => {
    if (Platform.OS === 'ios') void Haptics.selectionAsync();
    if (entry.matchedBook) {
      router.push({
        pathname: '/book-progress',
        params: { bookId: entry.matchedBook.id },
      });
      return;
    }

    const { item } = entry;
    const previewWorkKey = item.workKey ?? `series:${collection?.id ?? 'item'}:${item.itemKey}`;
    router.push({
      pathname: '/book-progress',
      params: {
        preview: 'true',
        status: 'want-to-read',
        workKey: previewWorkKey,
        title: item.title,
        author: item.author || collection?.author || anchorBook?.author || 'Autor desconhecido',
        ...(item.editionKey ? { editionKey: item.editionKey } : {}),
        ...(item.coverId ? { coverId: String(item.coverId) } : {}),
        ...(item.coverUrl ? { coverUrl: item.coverUrl } : {}),
        ...(item.isbn ? { isbn: item.isbn } : {}),
        ...(item.firstPublishYear ? { firstPublishYear: String(item.firstPublishYear) } : {}),
        ...(item.totalPages ? { totalPages: String(item.totalPages) } : {}),
      },
    });
  };

  const openOtherCollection = (other: Pick<BookCollection, 'id' | 'title' | 'author'>) => {
    if (Platform.OS === 'ios') void Haptics.selectionAsync();
    router.push({
      pathname: '/book-collection',
      params: {
        collectionId: other.id,
        seriesTitle: other.title,
        title: other.title,
        author: other.author ?? authorForDiscovery,
      },
    });
  };

  const openAuthorBook = (result: BookSearchResult) => {
    if (Platform.OS === 'ios') void Haptics.selectionAsync();
    const saved = books.find((b) => b.openLibraryWorkKey === result.workKey || b.id === result.workKey);
    if (saved) {
      router.push({ pathname: '/book-progress', params: { bookId: saved.id } });
      return;
    }
    router.push({
      pathname: '/book-progress',
      params: {
        preview: 'true',
        status: 'want-to-read',
        workKey: result.workKey,
        title: result.title,
        author: result.author,
        ...(result.editionKey ? { editionKey: result.editionKey } : {}),
        ...(result.coverId ? { coverId: String(result.coverId) } : {}),
        ...(result.coverUrl ? { coverUrl: result.coverUrl } : {}),
        ...(result.isbn ? { isbn: result.isbn } : {}),
        ...(result.firstPublishYear ? { firstPublishYear: String(result.firstPublishYear) } : {}),
        ...(result.totalPages ? { totalPages: String(result.totalPages) } : {}),
      },
    });
  };

  const nextEnrichedEntry = useMemo(
    () => progress?.items.find((entry) => entry.status !== 'completed'),
    [progress],
  );
  const missingCount = progress ? Math.max(0, progress.totalBooks - progress.inLibraryCount) : 0;

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <StatusBar style={isNight ? 'light' : 'dark'} />
      <ScreenHeader
        title="Coleção"
        isNight={isNight}
        onBack={() => router.back()}
      />

      {isLoadingCollection && !collection ? (
        <View style={styles.centerState}>
          <ActivityIndicator color={palette.accent} size="small" />
          <Text style={[styles.stateTitle, { color: palette.text }]}>
            Organizando a estante…
          </Text>
          <Text style={[styles.stateSubtitle, { color: palette.muted }]}>
            Reunindo os volumes e a ordem de leitura da série.
          </Text>
        </View>
      ) : !collection || !progress ? (
        <View style={styles.centerState}>
          <View style={[styles.emptyIconWrap, { backgroundColor: palette.selection }]}>
            <Ionicons color={palette.accent} name="albums-outline" size={26} />
          </View>
          <Text style={[styles.stateTitle, { color: palette.text }]}>
            Coleção não localizada
          </Text>
          <Text style={[styles.stateSubtitle, { color: palette.muted }]}>
            Não encontramos outros volumes vinculados a esta obra no momento.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setReloadNonce((value) => value + 1)}
            style={({ pressed }) => [
              styles.retryButton,
              { backgroundColor: palette.surface, borderColor: palette.line },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons color={palette.accent} name="refresh-outline" size={17} />
            <Text style={[styles.retryButtonLabel, { color: palette.text }]}>
              Tentar novamente
            </Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom, 20) + 32 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Unified Editorial Hero + Wooden Shelf + Nookly Journey Counter */}
          <View
            style={[
              styles.heroCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.heroHeader}>
              <View style={styles.heroHeadingTop}>
                <Text selectable style={[styles.heroTitle, { color: palette.text }]}>
                  {collection.title}
                </Text>
                <View style={[styles.countPill, { backgroundColor: palette.surfaceElevated }]}>
                  <Text style={[styles.countPillText, { color: palette.muted }]}>
                    {progress.completedCount}/{progress.totalBooks}
                  </Text>
                </View>
              </View>
              {collection.author ? (
                <Text selectable style={[styles.heroSubtitle, { color: palette.muted }]}>
                  {collection.author}
                </Text>
              ) : null}
            </View>

            {/* Wooden Bookshelf Stage */}
            <View style={styles.shelfContainer}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.shelfScrollContent}
              >
                <View style={styles.shelfStage}>
                  <View style={styles.shelfBooksRow}>
                    {progress.items.map((entry, index) => (
                      <CollectionShelfBook
                        key={entry.item.itemKey}
                        entry={entry}
                        index={index}
                        isCurrentBook={Boolean(anchorBook && entry.matchedBook?.id === anchorBook.id)}
                        palette={palette}
                        onPress={() => openCollectionEntry(entry)}
                      />
                    ))}
                  </View>
                  <View style={styles.shelfWoodWrap}>
                    <BookshelfPlank isNight={isNight} size="compact" />
                  </View>
                </View>
              </ScrollView>
            </View>

            {/* Nookly Journey Metrics (matching Profile "Minha jornada" style) */}
            <View style={styles.journeyBlock}>
              <View style={[styles.primaryCountCard, { backgroundColor: palette.selection }]}>
                <View style={styles.primaryCountRow}>
                  <View style={[styles.primaryCountIcon, { backgroundColor: palette.surface }]}>
                    <Ionicons color={palette.accent} name="albums-outline" size={20} />
                  </View>
                  <View style={styles.primaryCountCopy}>
                    <Text style={[styles.primaryCountLabel, { color: palette.accent }]}>
                      Progresso na coleção
                    </Text>
                    <View style={styles.primaryCountValueRow}>
                      <Text selectable style={[styles.primaryCountValue, { color: palette.text }]}>
                        {progress.completedCount}
                      </Text>
                      <Text style={[styles.primaryCountTotal, { color: palette.muted }]}>
                        / {progress.totalBooks} {progress.totalBooks === 1 ? 'volume' : 'volumes'}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.primaryPercentValue, { color: palette.accent }]}>
                    {Math.round(progress.completionRatio * 100)}%
                  </Text>
                </View>

                <View
                  accessible
                  accessibilityRole="progressbar"
                  accessibilityLabel="Progresso de conclusão da coleção"
                  accessibilityValue={{
                    min: 0,
                    max: 100,
                    now: Math.round(progress.completionRatio * 100),
                  }}
                  style={[styles.progressBarTrack, { backgroundColor: palette.surface }]}
                >
                  <View
                    style={[
                      styles.progressBarFill,
                      {
                        backgroundColor: palette.accent,
                        width: `${Math.max(
                          progress.completedCount > 0 ? 6 : 0,
                          Math.round(progress.completionRatio * 100),
                        )}%`,
                      },
                    ]}
                  />
                </View>

                {nextEnrichedEntry ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Próximo na ordem: ${nextEnrichedEntry.item.title}`}
                    onPress={() => openCollectionEntry(nextEnrichedEntry)}
                    style={({ pressed }) => [
                      styles.nextBookRow,
                      { backgroundColor: palette.surface },
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.nextBookCopy}>
                      <Text style={[styles.nextBookLabel, { color: palette.accent }]}>
                        {nextEnrichedEntry.matchedBook?.status === 'reading'
                          ? 'Continuar leitura'
                          : 'Próximo na ordem'}
                      </Text>
                      <Text numberOfLines={1} style={[styles.nextBookTitle, { color: palette.text }]}>
                        {nextEnrichedEntry.item.position
                          ? `Livro ${nextEnrichedEntry.item.position} · `
                          : ''}
                        {nextEnrichedEntry.item.title}
                      </Text>
                    </View>
                    <Ionicons color={palette.accent} name="chevron-forward" size={18} />
                  </Pressable>
                ) : null}
              </View>

              <View style={[styles.metricsRow, fontScale > 1.3 && styles.metricsStack]}>
                <CollectionMetric
                  icon="checkmark-done-outline"
                  label={progress.completedCount === 1 ? 'concluído' : 'concluídos'}
                  value={progress.completedCount}
                  palette={palette}
                />
                <CollectionMetric
                  icon="library-outline"
                  label="no acervo"
                  value={progress.inLibraryCount}
                  palette={palette}
                />
                <CollectionMetric
                  icon={missingCount === 0 ? 'sparkles-outline' : 'bookmark-outline'}
                  label={missingCount === 1 ? 'falta' : 'faltam'}
                  value={missingCount}
                  palette={palette}
                />
              </View>
            </View>
          </View>

          {/* Clean Reading Order Card */}
          <View
            style={[
              styles.orderCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                Ordem de leitura
              </Text>
              <Text style={[styles.sectionSubtitle, { color: palette.muted }]}>
                Acompanhe os volumes da série em sequência.
              </Text>
            </View>

            <View style={styles.orderList}>
              {progress.items.map((entry, index) => {
                const isLast = index === progress.items.length - 1;
                const saved = entry.matchedBook;
                const isOnDesk = Boolean(saved && deskBookIds.includes(saved.id));
                const isAnchor = Boolean(anchorBook && saved?.id === anchorBook.id);

                return (
                  <View key={entry.item.itemKey}>
                    <CollectionOrderRow
                      entry={entry}
                      index={index}
                      isAnchor={isAnchor}
                      isOnDesk={isOnDesk}
                      isNight={isNight}
                      palette={palette}
                      onPress={() => openCollectionEntry(entry)}
                    />
                    {!isLast ? (
                      <View
                        style={[
                          styles.orderDivider,
                          { backgroundColor: palette.line },
                        ]}
                      />
                    ) : null}
                  </View>
                );
              })}
            </View>
          </View>

          {/* More by the same creator (Collections + Books) */}
          {hasAuthorMore && authorForDiscovery ? (
            <View
              style={[
                styles.authorMoreCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>
                  Mais de {authorForDiscovery}
                </Text>
                <Text style={[styles.sectionSubtitle, { color: palette.muted }]}>
                  Outras coleções e obras do mesmo autor no catálogo.
                </Text>
              </View>

              {authorMore && authorMore.collections.length > 0 ? (
                <View style={styles.authorCollectionsList}>
                  {authorMore.collections.map((otherCol) => (
                    <Pressable
                      key={otherCol.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Abrir coleção ${otherCol.title}`}
                      onPress={() => openOtherCollection(otherCol)}
                      style={({ pressed }) => [
                        styles.otherCollectionChip,
                        { backgroundColor: palette.surfaceElevated },
                        pressed && styles.pressed,
                      ]}
                    >
                      <View
                        style={[
                          styles.otherCollectionIcon,
                          { backgroundColor: palette.selection },
                        ]}
                      >
                        <Ionicons color={palette.accent} name="albums-outline" size={16} />
                      </View>
                      <View style={styles.otherCollectionCopy}>
                        <Text
                          numberOfLines={1}
                          style={[styles.otherCollectionTitle, { color: palette.text }]}
                        >
                          {otherCol.title}
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={[styles.otherCollectionMeta, { color: palette.muted }]}
                        >
                          {otherCol.totalBooks > 0
                            ? `Coleção · ${otherCol.totalBooks} volumes`
                            : 'Explorar coleção'}
                        </Text>
                      </View>
                      <Ionicons color={palette.muted} name="chevron-forward" size={17} />
                    </Pressable>
                  ))}
                </View>
              ) : null}

              {authorMore && authorMore.books.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.authorBooksScroll}
                >
                  {authorMore.books.map((bookResult) => {
                    const saved = books.find(
                      (b) => b.openLibraryWorkKey === bookResult.workKey || b.id === bookResult.workKey,
                    );
                    const coverColor = saved?.coverColor ?? deriveBookColor(bookResult.workKey);
                    const coverUrl = saved?.coverUrl ?? bookResult.coverUrl;

                    return (
                      <Pressable
                        key={bookResult.workKey}
                        accessibilityRole="button"
                        accessibilityLabel={`Ver ${bookResult.title}`}
                        onPress={() => openAuthorBook(bookResult)}
                        style={({ pressed }) => [
                          styles.authorBookCard,
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={styles.authorBookCoverWrap}>
                          <BookCover
                            color={coverColor}
                            coverUrl={coverUrl}
                            artwork={saved?.artwork}
                            style={styles.authorBookCover}
                          >
                            {!coverUrl && !saved?.artwork?.faces.cover ? (
                              <Ionicons color={colors.paper} name="book-outline" size={22} />
                            ) : null}
                          </BookCover>
                          {saved ? (
                            <View
                              style={[
                                styles.authorBookSavedMark,
                                { backgroundColor: palette.surface },
                              ]}
                            >
                              <Ionicons color={palette.accent} name="checkmark" size={12} />
                            </View>
                          ) : null}
                        </View>
                        {bookResult.series ? (
                          <Text
                            numberOfLines={1}
                            style={[styles.authorBookSeriesTag, { color: palette.accent }]}
                          >
                            {bookResult.series.position
                              ? `#${bookResult.series.position} · ${bookResult.series.title}`
                              : bookResult.series.title}
                          </Text>
                        ) : null}
                        <Text
                          numberOfLines={2}
                          style={[styles.authorBookTitle, { color: palette.text }]}
                        >
                          {bookResult.title}
                        </Text>
                        {bookResult.firstPublishYear ? (
                          <Text
                            numberOfLines={1}
                            style={[styles.authorBookYear, { color: palette.muted }]}
                          >
                            {bookResult.firstPublishYear}
                          </Text>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

function CollectionMetric({
  icon,
  label,
  value,
  palette,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: number;
  palette: {
    surfaceElevated: string;
    text: string;
    muted: string;
    accent: string;
  };
}) {
  const styles = useStyles();
  return (
    <View style={[styles.metricCard, { backgroundColor: palette.surfaceElevated }]}>
      <View style={styles.metricHeading}>
        <Ionicons color={palette.accent} name={icon} size={18} />
        <Text
          selectable
          adjustsFontSizeToFit
          numberOfLines={1}
          style={[styles.metricValue, { color: palette.text }]}
        >
          {value.toLocaleString('pt-BR')}
        </Text>
      </View>
      <Text style={[styles.metricLabel, { color: palette.muted }]}>{label}</Text>
    </View>
  );
}

function CollectionShelfBook({
  entry,
  index,
  isCurrentBook,
  palette,
  onPress,
}: {
  entry: EnrichedCollectionEntry;
  index: number;
  isCurrentBook: boolean;
  palette: {
    surface: string;
    surfaceElevated: string;
    text: string;
    muted: string;
    line: string;
    accent: string;
    selection: string;
  };
  onPress: () => void;
}) {
  const styles = useStyles();
  const { item, matchedBook: book } = entry;
  const spineUri = useBookCoverUri(book, 'spine');
  const coverUri = useBookCoverUri(book, 'cover');
  const [spineSize, setSpineSize] = useState<{ uri: string; width: number; height: number }>();

  const fallbackColor = book?.coverColor ?? deriveBookColor(item.workKey ?? item.itemKey);
  const effectiveCoverUrl = book?.coverUrl ?? item.coverUrl;
  const inLibrary = Boolean(book);
  const isCompleted = book?.status === 'completed';

  const loadedSpine = spineSize?.uri === spineUri ? spineSize : undefined;
  const spineRatio = loadedSpine
    ? loadedSpine.width / loadedSpine.height
    : bookThickness(book?.totalPages ?? item.totalPages ?? 260);
  const pairedSpineWidth = Math.min(22, Math.max(10, SHELF_COVER_HEIGHT * spineRatio));
  const positionNumber = item.position ?? index + 1;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Volume ${positionNumber}: ${item.title}${isCompleted ? ', concluído' : inLibrary ? ', no seu acervo' : ', fora do acervo'}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.shelfBookSlot,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.shelfBookObject, !inLibrary && styles.shelfBookMissing]}>
        {spineUri ? (
          <View
            style={[
              styles.shelfPairedSpine,
              { width: pairedSpineWidth, height: SHELF_COVER_HEIGHT },
            ]}
          >
            <Image
              source={spineUri}
              recyclingKey={spineUri}
              contentFit="cover"
              onLoad={({ source }) => {
                if (source.width > 0 && source.height > 0) {
                  setSpineSize({ uri: spineUri, width: source.width, height: source.height });
                }
              }}
              style={StyleSheet.absoluteFill}
            />
          </View>
        ) : null}

        <View style={styles.shelfCoverDepth}>
          <View
            pointerEvents="none"
            style={[
              styles.shelfBookSide,
              { backgroundColor: book?.dominantCoverColor ?? fallbackColor },
            ]}
          />
          <BookCover
            color={fallbackColor}
            coverUrl={effectiveCoverUrl}
            artwork={book?.artwork}
            style={[
              styles.shelfCover,
              {
                width: SHELF_COVER_WIDTH,
                height: SHELF_COVER_HEIGHT,
              },
            ]}
          >
            {!coverUri && !effectiveCoverUrl ? (
              <View style={styles.shelfCoverFallback}>
                <Text numberOfLines={3} style={styles.shelfCoverFallbackText}>
                  {item.title}
                </Text>
              </View>
            ) : null}
          </BookCover>

          <View
            style={[
              styles.shelfCornerBadge,
              {
                backgroundColor: isCompleted
                  ? palette.accent
                  : isCurrentBook
                    ? palette.text
                    : palette.surface,
              },
            ]}
          >
            {isCompleted ? (
              <Ionicons color={palette.surface} name="checkmark" size={11} />
            ) : (
              <Text
                style={[
                  styles.shelfCornerBadgeText,
                  {
                    color: isCurrentBook ? palette.surface : palette.text,
                  },
                ]}
              >
                {positionNumber}
              </Text>
            )}
          </View>
        </View>
      </View>
    </Pressable>
  );
}

function CollectionOrderRow({
  entry,
  index,
  isAnchor,
  isOnDesk,
  isNight,
  palette,
  onPress,
}: {
  entry: EnrichedCollectionEntry;
  index: number;
  isAnchor: boolean;
  isOnDesk: boolean;
  isNight: boolean;
  palette: {
    surface: string;
    surfaceElevated: string;
    text: string;
    muted: string;
    line: string;
    accent: string;
    selection: string;
  };
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  const styles = useStyles();
  const { item, matchedBook: book } = entry;
  const spineUri = useBookCoverUri(book, 'spine');
  const coverColor = book?.coverColor ?? deriveBookColor(item.workKey ?? item.itemKey);
  const coverUrl = book?.coverUrl ?? item.coverUrl;
  const positionNumber = item.position ?? index + 1;
  const pages = book?.totalPages || item.totalPages;
  const publishYear = book?.firstPublishYear ?? item.firstPublishYear;
  const readingPercent =
    book && book.status === 'reading' && book.totalPages > 0
      ? Math.round(Math.min(1, book.currentPage / book.totalPages) * 100)
      : undefined;

  const statusMeta = useEntryStatusMeta(book, isOnDesk, isNight, readingPercent);
  const subtitleParts = [
    `Livro ${positionNumber}`,
    publishYear ? `${publishYear}` : undefined,
    pages && pages > 0 ? `${pages} pág.` : undefined,
  ].filter(Boolean);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Livro ${positionNumber}: ${item.title}, ${statusMeta.label}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.orderRow,
        isAnchor && {
          backgroundColor: isNight ? 'rgba(134, 163, 141, 0.08)' : 'rgba(83, 97, 73, 0.06)',
          marginHorizontal: -10,
          paddingHorizontal: 10,
          borderRadius: 16,
        },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.orderMediaWrap}>
        {spineUri ? (
          <Image
            source={spineUri}
            recyclingKey={spineUri}
            contentFit="cover"
            style={styles.orderMiniSpine}
          />
        ) : null}
        <BookCover
          color={coverColor}
          coverUrl={coverUrl}
          artwork={book?.artwork}
          style={styles.orderCover}
        >
          {!coverUrl && !book?.artwork?.faces.cover ? (
            <Ionicons color={colors.paper} name="book-outline" size={18} />
          ) : null}
        </BookCover>
      </View>

      <View style={styles.orderCopy}>
        <Text numberOfLines={2} style={[styles.orderTitle, { color: palette.text }]}>
          {item.title}
        </Text>

        <Text numberOfLines={1} style={[styles.orderMeta, { color: palette.muted }]}>
          {subtitleParts.join(' · ')}
        </Text>

        {book ? (
          <View style={[styles.orderStatusPill, { backgroundColor: statusMeta.bg }]}>
            <Ionicons color={statusMeta.fg} name={statusMeta.icon} size={11} />
            <Text style={[styles.orderStatusText, { color: statusMeta.fg }]}>
              {statusMeta.label}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.orderTrailing}>
        {book ? (
          <Ionicons color={palette.muted} name="chevron-forward" size={19} />
        ) : (
          <View style={[styles.addVolumePill, { backgroundColor: palette.surfaceElevated }]}>
            <Ionicons color={palette.accent} name="add" size={15} />
            <Text style={[styles.addVolumeText, { color: palette.accent }]}>
              Ver
            </Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

function useEntryStatusMeta(
  book: Book | undefined,
  isOnDesk: boolean,
  isNight: boolean,
  readingPercent?: number,
): {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  bg: string;
  fg: string;
} {
  const { colors, darkTheme } = useAppTheme();
  if (!book) {
    return {
      label: 'Ver no catálogo',
      icon: 'add-outline',
      bg: isNight ? darkTheme.surfaceElevated : colors.softFill,
      fg: isNight ? darkTheme.textMuted : colors.muted,
    };
  }
  if (book.status === 'completed') {
    return {
      label: 'Concluído',
      icon: 'checkmark',
      bg: isNight ? '#304337' : '#dceadf',
      fg: isNight ? darkTheme.selectionText : colors.sageDark,
    };
  }
  if (book.status === 'want-to-read') {
    return {
      label: 'Quero ler',
      icon: 'bookmark-outline',
      bg: isNight ? '#463927' : '#f1e5cd',
      fg: isNight ? darkTheme.text : colors.ink,
    };
  }
  return {
    label:
      readingPercent !== undefined && readingPercent > 0
        ? `${isOnDesk ? 'Na mesa' : 'Lendo'} · ${readingPercent}%`
        : isOnDesk
          ? 'Na mesa'
          : 'Lendo',
    icon: isOnDesk ? 'book' : 'book-outline',
    bg: isNight ? '#383e50' : '#e2e8f5',
    fg: isNight ? darkTheme.text : colors.ink,
  };
}

const useStyles = makeThemeStyles(({ colors }) => StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    gap: 16,
    paddingHorizontal: 18,
    paddingTop: 4,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 10,
  },
  emptyIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 20,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  stateTitle: {
    fontFamily: typography.editorial,
    fontSize: 22,
    lineHeight: 28,
    textAlign: 'center',
  },
  stateSubtitle: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  retryButton: {
    ...controls.button,
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
    paddingHorizontal: 18,
    borderWidth: StyleSheet.hairlineWidth,
  },
  retryButtonLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  heroCard: {
    gap: 18,
    paddingVertical: 20,
    borderRadius: 26,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  heroHeader: {
    gap: 4,
    paddingHorizontal: 18,
  },
  heroHeadingTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  heroTitle: {
    flex: 1,
    fontFamily: typography.editorial,
    fontSize: 28,
    lineHeight: 34,
  },
  countPill: {
    marginTop: 4,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: radii.full,
  },
  countPillText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  heroSubtitle: {
    fontSize: 14,
    lineHeight: 20,
  },
  shelfContainer: {
    paddingTop: 2,
  },
  shelfScrollContent: {
    paddingHorizontal: 18,
  },
  shelfStage: {
    minWidth: '100%',
  },
  shelfBooksRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 14,
    paddingHorizontal: 10,
    minHeight: SHELF_SPINE_HEIGHT + 4,
  },
  shelfBookSlot: {
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  shelfBookObject: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
  },
  shelfBookMissing: {
    opacity: 0.62,
  },
  shelfPairedSpine: {
    borderRadius: 3,
    overflow: 'hidden',
    boxShadow: '1px 2px 4px rgba(35, 24, 17, 0.18)',
  },
  shelfCoverDepth: {
    position: 'relative',
    boxShadow: '2px 3px 6px rgba(35, 24, 17, 0.20)',
  },
  shelfBookSide: {
    position: 'absolute',
    top: 2,
    right: -3,
    bottom: 1,
    width: 4,
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
    opacity: 0.85,
  },
  shelfCover: {
    borderRadius: 6,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shelfCoverFallback: {
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shelfCoverFallbackText: {
    color: colors.paper,
    fontFamily: typography.editorial,
    fontSize: 11,
    lineHeight: 14,
    textAlign: 'center',
  },
  shelfCornerBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shelfCornerBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  shelfWoodWrap: {
    height: 18,
    marginTop: -2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  shelfWoodImage: {
    width: '100%',
    height: '100%',
  },
  journeyBlock: {
    gap: 10,
    paddingHorizontal: 18,
  },
  primaryCountCard: {
    gap: 12,
    padding: 16,
    borderRadius: 20,
    borderCurve: 'continuous',
  },
  primaryCountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  primaryCountIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryCountCopy: {
    flex: 1,
    gap: 2,
  },
  primaryCountLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  primaryCountValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  primaryCountValue: {
    fontFamily: typography.editorial,
    fontSize: 32,
    lineHeight: 36,
    fontVariant: ['tabular-nums'],
  },
  primaryCountTotal: {
    fontSize: 14,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  primaryPercentValue: {
    fontFamily: typography.editorial,
    fontSize: 22,
    lineHeight: 28,
    fontVariant: ['tabular-nums'],
  },
  progressBarTrack: {
    height: 7,
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: radii.full,
  },
  nextBookRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 14,
    borderCurve: 'continuous',
  },
  nextBookCopy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  nextBookLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  nextBookTitle: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 19,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  metricsStack: {
    flexDirection: 'column',
  },
  metricCard: {
    flex: 1,
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 13,
    borderRadius: 16,
    borderCurve: 'continuous',
  },
  metricHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  metricValue: {
    flex: 1,
    fontFamily: typography.editorial,
    fontSize: 24,
    lineHeight: 28,
    fontVariant: ['tabular-nums'],
  },
  metricLabel: {
    fontSize: 12,
    lineHeight: 16,
  },
  orderCard: {
    gap: 12,
    paddingVertical: 18,
    borderRadius: 26,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  sectionHeader: {
    gap: 2,
    paddingHorizontal: 18,
  },
  sectionTitle: {
    fontFamily: typography.editorial,
    fontSize: 21,
    lineHeight: 26,
  },
  sectionSubtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  orderList: {
    paddingHorizontal: 18,
  },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingVertical: 12,
  },
  orderDivider: {
    height: StyleSheet.hairlineWidth,
  },
  orderMediaWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  orderMiniSpine: {
    width: 11,
    height: 70,
    borderRadius: 2,
  },
  orderCover: {
    width: 48,
    height: 70,
    borderRadius: 6,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderCopy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  orderTitle: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
  },
  orderMeta: {
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  orderStatusPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderCurve: 'continuous',
  },
  orderStatusText: {
    fontSize: 11,
    fontWeight: '600',
  },
  orderTrailing: {
    paddingLeft: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addVolumePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.full,
  },
  addVolumeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  authorMoreCard: {
    gap: 16,
    paddingVertical: 18,
    borderRadius: 26,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  authorCollectionsList: {
    gap: 8,
    paddingHorizontal: 18,
  },
  otherCollectionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 16,
    borderCurve: 'continuous',
  },
  otherCollectionIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  otherCollectionCopy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  otherCollectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 19,
  },
  otherCollectionMeta: {
    fontSize: 12,
    lineHeight: 16,
  },
  authorBooksScroll: {
    gap: 14,
    paddingHorizontal: 18,
  },
  authorBookCard: {
    width: 102,
    gap: 4,
  },
  authorBookCoverWrap: {
    position: 'relative',
  },
  authorBookCover: {
    width: 102,
    height: 150,
    borderRadius: 8,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorBookSavedMark: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 21,
    height: 21,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorBookSeriesTag: {
    fontSize: 10,
    fontWeight: '700',
    lineHeight: 13,
    marginTop: 2,
  },
  authorBookTitle: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 17,
  },
  authorBookYear: {
    fontSize: 11,
    lineHeight: 15,
    fontVariant: ['tabular-nums'],
  },
  pressed: controls.buttonPressed,
}));
