import { showSaveFeedback } from '@/src/components/save-feedback';
import { hasPlusAccess } from '@/src/config/features';
import { useCollectionPurchases } from '@/src/services/collection-access';
import { planFeedback } from '@/src/utils/reading-plan';
import { ReadingPlans } from '@/src/components/reading-plans';
import { useAppTheme, makeThemeStyles } from '@/src/app-theme';
import { selectTourBook } from '@/src/components/onboarding-tour';
import { postCompletion, postStart } from '@/src/services/community';
import { localDateKey } from '@/src/utils/reading-days';
import { BookReviewPage, FavoriteHeart, type ReviewValues } from '@/src/components/book-review-page';
import { BookModelPreview } from '@/src/components/book-model-preview';
import { BookRatingBreakdown, RatingStars } from '@/src/components/book-rating';
import { ShareBookJournalModal } from '@/src/components/books/share-book-journal-modal';
import { FormScrollView } from '@/src/components/form-scroll-view';
import { PrimaryButton } from '@/src/components/primary-button';
import { ScreenBackButton } from '@/src/components/screen-header';
import { StickerRow } from '@/src/components/sticker-picker';
import { PaperSurface, paperSurfaceStyle } from '@/src/components/paper-surface';
import { TactileActionButton, TactileCard, tactileReliefStyle } from '@/src/components/tactile-card';
import { TransitionModal } from '@/src/components/transition-modal';
import { AppTextInput, FieldError } from '@/src/components/app-text-input';
import { showAlert } from '@/src/components/app-dialog';
import { buildAllJournalTimelineItems, computeBookJournalSummary } from '@/src/services/share-book-journal';
import { formatReadingDuration } from '@/src/utils/reading-session';
import { MenuView, type MenuAction } from '@expo/ui/community/menu';
import { supabase } from '@/src/services/supabase';
import { trackEvent } from '@/src/services/analytics';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import * as Linking from 'expo-linking';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Image } from 'expo-image';
import { useBookCoverUri } from '@/src/components/use-book-cover-uri';
import { LibrarySheet } from '@/src/components/library-sheet';
import { SpineInspection } from '@/src/components/spine-inspection';
import { BookCover } from '@/src/components/book-cover';
import { genresFromSubjects, suggestedGenres, type Genre } from '@/src/utils/sticker-rewards';
import { bookCatalogClient } from '@/src/services/book-catalog';
import { isValidIsbn, normalizeIsbn, openLibraryClient, type OpenLibraryBookDetails } from '@/src/services/open-library';
import { getPreferredCatalogLocale, normalizeCatalogLocale, resolveCommunityReviewKey } from '@/src/utils/book-key';
import {
  bookSeriesService,
  computeCollectionProgress,
  extractSeriesSignal,
  matchLibraryBookToCollectionItem,
} from '@/src/services/book-series';
import { deriveBookColor, useLibraryStore } from '@/src/store/library-store';
import { controls, getReadingNotePalette, radii, typography } from '@/src/theme';
import type { Book, BookCollection, BookSearchResult, BookSeriesMembership } from '@/src/types/book';

const pageLimit = 99_999;
const amazonAssociateTag = process.env.EXPO_PUBLIC_AMAZON_ASSOCIATE_TAG?.trim();

const BOOK_MENU_ICONS = {
  pencil: 'create-outline',
  'book.pages': 'document-text-outline',
  trash: 'trash-outline',
} as const;
type BookMenuSymbol = keyof typeof BOOK_MENU_ICONS;
let bookMenuAndroidIcons: Promise<Partial<Record<BookMenuSymbol, MenuAction['image']>>> | undefined;
function loadBookMenuAndroidIcons() {
  return (bookMenuAndroidIcons ??= Promise.all(
    Object.entries(BOOK_MENU_ICONS).map(async ([symbol, iconName]) => [
      symbol,
      await Ionicons.getImageSource(iconName, 24, 'black'),
    ]),
  ).then(Object.fromEntries));
}

const amazonSearchUrlForBook = (book: Pick<Book, 'title' | 'author' | 'isbn'>) => {
  if (!amazonAssociateTag) return undefined;

  const normalizedIsbn = book.isbn?.trim();
  const searchQuery = normalizedIsbn && isValidIsbn(normalizedIsbn)
    ? normalizeIsbn(normalizedIsbn)
    : [book.title, book.author === 'Autor desconhecido' ? undefined : book.author].filter(Boolean).join(' ');

  return `https://www.amazon.com.br/s?k=${encodeURIComponent(searchQuery)}&tag=${encodeURIComponent(amazonAssociateTag)}`;
};

export default function BookProgressPage() {
  const { colors, darkTheme, isNight, reading } = useAppTheme();
  const styles = useStyles();
  const params = useLocalSearchParams<{
    bookId?: string | string[];
    complete?: string;
    pagesFor?: string;
    preview?: string | string[];
    from?: string | string[];
    shelfId?: string | string[];
    status?: string | string[];
    workKey?: string | string[];
    title?: string | string[];
    author?: string | string[];
    authors?: string | string[];
    editionKey?: string | string[];
    googleVolumeId?: string | string[];
    locale?: string | string[];
    coverId?: string | string[];
    coverUrl?: string | string[];
    isbn?: string | string[];
    firstPublishYear?: string | string[];
    totalPages?: string | string[];
  }>();
  const param = (value?: string | string[]) => Array.isArray(value) ? value[0] : value;
  const bookId = param(params.bookId);
  const previewRequested = param(params.preview) === 'true';
  const previewWorkKey = param(params.workKey);
  const previewTitle = param(params.title);
  const previewAuthor = param(params.author);
  const previewPages = Number(param(params.totalPages));
  const previewTargetStatus = param(params.status) === 'want-to-read' ? 'want-to-read' : 'reading';
  const previewResult = useMemo<BookSearchResult | undefined>(() => {
    if (!previewRequested || !previewWorkKey || !previewTitle) return undefined;
    const coverId = Number(param(params.coverId));
    const firstPublishYear = Number(param(params.firstPublishYear));
    const rawLocale = param(params.locale);
    return {
      workKey: previewWorkKey,
      title: previewTitle,
      authors: params.authors ? [params.authors].flat().map(name => ({ name })) : undefined,
      author: previewAuthor || 'Autor desconhecido',
      ...(param(params.editionKey) ? { editionKey: param(params.editionKey) } : {}),
      ...(param(params.googleVolumeId) ? { googleVolumeId: param(params.googleVolumeId) } : {}),
      ...(rawLocale ? { locale: normalizeCatalogLocale(rawLocale) } : {}),
      ...(Number.isInteger(coverId) && coverId > 0 ? { coverId } : {}),
      ...(param(params.coverUrl) ? { coverUrl: param(params.coverUrl) } : {}),
      ...(param(params.isbn) ? { isbn: param(params.isbn) } : {}),
      ...(Number.isInteger(firstPublishYear) && firstPublishYear > 0 ? { firstPublishYear } : {}),
      ...(Number.isInteger(previewPages) && previewPages > 0 ? { totalPages: previewPages } : {}),
    };
  }, [previewRequested, previewWorkKey, previewTitle, previewAuthor, previewPages, params.authors, params.coverId, params.firstPublishYear, params.editionKey, params.googleVolumeId, params.locale, params.coverUrl, params.isbn]);
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const stackedHero = width < 360 || fontScale > 1.2;
  const books = useLibraryStore((state) => state.books);
  const readingSessions = useLibraryStore((state) => state.readingSessions);
  const deskBookIds = useLibraryStore((state) => state.deskBookIds);
  const completingBookId = useLibraryStore((state) => state.completingBookId);
  const activeReadingTimer = useLibraryStore((state) => state.activeReadingTimer);
  const selectBook = useLibraryStore((state) => state.selectActiveBook);
  const removeFromDesk = useLibraryStore((state) => state.removeFromDesk);
  const reopenBook = useLibraryStore((state) => state.reopenBook);
  const startReadingTimer = useLibraryStore((state) => state.startReadingTimer);
  const addOpenLibraryBook = useLibraryStore((state) => state.addOpenLibraryBook);
  const updateProgress = useLibraryStore((state) => state.updateProgress);
  const updateTotalPages = useLibraryStore((state) => state.updateTotalPages);
  const updateOpinion = useLibraryStore((state) => state.updateOpinion);
  const updateBookSeries = useLibraryStore((state) => state.updateBookSeries);
  const removeBook = useLibraryStore((state) => state.removeBook);
  const completeBook = useLibraryStore((state) => state.completeBook);
  const setBookGenres = useLibraryStore((state) => state.setBookGenres);
  const requestCompletion = useLibraryStore((state) => state.requestCompletion);
  const savedBook = books.find((item) => item.id === bookId)
    ?? (previewResult ? books.find((item) => item.openLibraryWorkKey === previewResult.workKey) : undefined);
  const previewBook = useMemo<Book | undefined>(() => previewResult && !savedBook ? {
    id: previewResult.workKey,
    source: 'open-library',
    openLibraryWorkKey: previewResult.workKey,
    openLibraryEditionKey: previewResult.editionKey,
    publisher: previewResult.publisher,
    coverId: previewResult.coverId,
    coverUrl: previewResult.coverUrl,
    isbn: previewResult.isbn,
    firstPublishYear: previewResult.firstPublishYear,
    title: previewResult.title,
    author: previewResult.author,
    authors: previewResult.authors,
    coverColor: deriveBookColor(previewResult.workKey),
    totalPages: previewResult.totalPages ?? 0,
    currentPage: 0,
    status: previewTargetStatus,
  } : undefined, [previewResult, savedBook, previewTargetStatus]);
  const [modelVisible, setModelVisible] = useState(false);
  const [coverHint] = useState(() => new Animated.Value(0));
  useFocusEffect(useCallback(() => {
    let active = true;
    let hideHint: ReturnType<typeof setTimeout> | undefined;
    coverHint.setValue(0);
    const fadeOut = Animated.timing(coverHint, { toValue: 0, duration: 280, useNativeDriver: true });
    const animation = Animated.sequence([
      Animated.delay(280),
      Animated.timing(coverHint, { toValue: 1, duration: 320, useNativeDriver: true }),
      Animated.delay(1450),
      fadeOut,
    ]);
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (!active) return;
      if (reduced) {
        coverHint.setValue(1);
        hideHint = setTimeout(() => coverHint.setValue(0), 1700);
      } else {
        animation.start();
      }
    });
    return () => { active = false; clearTimeout(hideHint); animation.stop(); coverHint.setValue(0); };
  }, [coverHint]));
  const [coverAspect, setCoverAspect] = useState<{ key?: string; ratio: number }>();
  const [spineAspect, setSpineAspect] = useState<{ uri: string; ratio: number }>();
  const [inspectingSpine, setInspectingSpine] = useState(false);
  const spineUri = useBookCoverUri(savedBook, 'spine');
  const bookForLookup = savedBook ?? previewBook;
  const palette = {
    isDark: isNight,
    background: isNight ? darkTheme.bg : colors.cream,
    surface: isNight ? darkTheme.surface : colors.paper,
    surfaceStrong: isNight ? darkTheme.surfaceElevated : colors.softFill,
    text: isNight ? darkTheme.text : colors.ink,
    muted: isNight ? darkTheme.textMuted : colors.muted,
    border: isNight ? darkTheme.border : colors.line,
    accent: isNight ? darkTheme.selectionText : colors.sageDark,
    fill: isNight ? darkTheme.primary : colors.ink,
    actionText: isNight ? darkTheme.actionText : colors.paper,
  };
  const backgroundColor = palette.background;
  const cardPalette = palette;

  const bookDetailsLookup = useMemo(() => bookForLookup ? ({
    bookId: bookForLookup.id,
    workKey: bookForLookup.openLibraryWorkKey,
    editionKey: bookForLookup.openLibraryEditionKey,
    googleVolumeId: previewResult?.googleVolumeId,
    locale: previewResult?.locale ?? getPreferredCatalogLocale(),
    isbn: bookForLookup.catalogIsbn ?? bookForLookup.isbn,
    title: bookForLookup.title,
    author: bookForLookup.author,
  }) : undefined, [bookForLookup, previewResult?.googleVolumeId, previewResult?.locale]);
  const [metadataState, setMetadataState] = useState<{
    key: string;
    status: 'loaded' | 'failed';
    details?: OpenLibraryBookDetails;
  }>();
  const [reloadMetadata, setReloadMetadata] = useState(0);
  const [pageDraft, setPageDraft] = useState<string>();
  const [editingProgress, setEditingProgress] = useState(false);
  const [totalDraft, setTotalDraft] = useState('');
  const [totalError, setTotalError] = useState('');
  const [editingTotal, setEditingTotal] = useState(false);
  const [completionDate, setCompletionDate] = useState(() => localDateKey(new Date()));
  const [completionGenres, setCompletionGenres] = useState<Genre[]>(() =>
    savedBook?.genresConfirmed ? savedBook.genres ?? [] : savedBook ? suggestedGenres(savedBook) : []);
  const [completionConfirmationVisible, setCompletionConfirmationVisible] = useState(params.complete === '1' && savedBook?.status === 'reading');
  const workKey = bookDetailsLookup?.workKey;
  const isbn = bookDetailsLookup?.isbn ?? bookForLookup?.isbn;
  const reviewKey = resolveCommunityReviewKey({ workKey, isbn });
  const [community, setCommunity] = useState<{
    key: string; reviews: { author_name?: string; rating: number; review: string | null; published_at: string }[];
    summary?: { average_rating: number | null; review_count: number };
    failed: boolean; revision: number;
  }>();
  const [reviewRefresh, setReviewRefresh] = useState(0);

  useFocusEffect(useCallback(() => {
    if (!supabase || !reviewKey) return;
    const client = supabase;
    let active = true;
    void (async () => {
      const [recent, summary] = await Promise.all([
        client.rpc('recent_community_book_reviews', { p_book_key: reviewKey }),
        client.rpc('community_book_review_summary', { p_book_key: reviewKey }).single<{ average_rating: number | null; review_count: number }>(),
      ]);
      if (active) setCommunity({
        key: reviewKey,
        revision: reviewRefresh,
        reviews: recent.data ?? [],
        summary: summary.data ?? undefined,
        failed: Boolean(recent.error || summary.error),
      });
    })();
    return () => { active = false; };
  }, [reviewKey, reviewRefresh]));

  const isRereading = Boolean(savedBook?.completions?.length) && savedBook?.status !== 'completed';
  const [expandedSynopsisId, setExpandedSynopsisId] = useState<string>();
  const [pageCountPromptVisible, setPageCountPromptVisible] = useState(Boolean(params.pagesFor && savedBook?.totalPages === 0));
  const [afterPages, setAfterPages] = useState(params.pagesFor);
  const requestPages = (action: string) => {
    setAfterPages(action);
    setPageCountDraft('');
    setPageCountError('');
    setPageCountPromptVisible(true);
  };
  const [pageCountDraft, setPageCountDraft] = useState('');
  const [pageCountError, setPageCountError] = useState('');
  const [pendingPreviewAction, setPendingPreviewAction] = useState<'reading' | 'want-to-read'>('reading');
  const [previewPagesOverride, setPreviewPagesOverride] = useState<number>();
  const [statusSheetVisible, setStatusSheetVisible] = useState(false);
  const [journalShareVisible, setJournalShareVisible] = useState(false);
  const pendingStatusAction = useRef<'complete' | undefined>(undefined);
  const metadataKey = bookDetailsLookup ? `${bookDetailsLookup.bookId}:${bookDetailsLookup.isbn ?? ""}:${bookDetailsLookup.workKey ?? ""}:${bookDetailsLookup.editionKey ?? ""}:${reloadMetadata}` : '';
  const metadataLoading = Boolean(metadataKey) && (
    metadataState?.key !== metadataKey || metadataState.status !== 'loaded' && metadataState.status !== 'failed'
  );
  const metadataFailed = metadataState?.key === metadataKey && metadataState.status === 'failed';
  const details = metadataState?.key === metadataKey ? metadataState.details : undefined;
  const isPreview = Boolean(previewBook);
  const book = savedBook ?? (previewBook ? {
    ...previewBook,
    totalPages: previewBook.totalPages || previewPagesOverride || details?.editionPageCount || 0,
  } : undefined);
  const synopsisExpanded = Boolean(book && expandedSynopsisId === book.id);
  const hasBibliographicDetails = Boolean(details && (
    details.subjects.length || details.publishers.length || details.publishDate
    || details.firstPublishDate || details.editionPageCount || details.isbn
  ));

  useEffect(() => {
    if (!bookDetailsLookup) return;
    const controller = new AbortController();
    const requestKey = `${bookDetailsLookup.bookId}:${bookDetailsLookup.isbn ?? ""}:${bookDetailsLookup.workKey ?? ""}:${bookDetailsLookup.editionKey ?? ""}:${reloadMetadata}`;
    void openLibraryClient.getBookDetails(bookDetailsLookup, controller.signal)
      .then((result) => setMetadataState({ key: requestKey, status: 'loaded', details: result }))
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === 'AbortError') return;
        setMetadataState({ key: requestKey, status: 'failed' });
      });
    return () => controller.abort();
  }, [bookDetailsLookup, reloadMetadata]);

  const [collectionState, setCollectionState] = useState<{
    key: string;
    status: 'loading' | 'loaded' | 'none';
    collection?: BookCollection;
  }>();

  const seriesLookupInput = useMemo(() => {
    if (!bookForLookup) return undefined;
    return {
      workKey: bookForLookup.openLibraryWorkKey,
      editionKey: bookForLookup.openLibraryEditionKey,
      isbn: details?.isbn ?? bookForLookup.catalogIsbn ?? bookForLookup.isbn,
      title: bookForLookup.title,
      author: bookForLookup.author,
      subjects: details?.subjects,
      openLibrarySeries: details?.series,
    };
  }, [bookForLookup, details?.isbn, details?.series, details?.subjects]);

  const seriesLookupKey = seriesLookupInput
    ? `${bookForLookup?.id ?? ''}:${seriesLookupInput.workKey ?? ''}:${seriesLookupInput.isbn ?? ''}:${(seriesLookupInput.openLibrarySeries ?? []).join('|')}:${(seriesLookupInput.subjects ?? []).join('|')}`
    : '';

  useEffect(() => {
    if (!seriesLookupInput || !seriesLookupKey || metadataLoading) return;
    let active = true;
    const controller = new AbortController();
    void bookSeriesService
      .resolveBookCollection(seriesLookupInput, controller.signal)
      .then((resolved) => {
        if (!active || controller.signal.aborted) return;
        setCollectionState({
          key: seriesLookupKey,
          status: resolved ? 'loaded' : 'none',
          collection: resolved?.collection,
        });
        if (resolved && savedBook) {
          updateBookSeries(savedBook.id, resolved.membership);
        }
      })
      .catch(() => {
        if (!active || controller.signal.aborted) return;
        setCollectionState({ key: seriesLookupKey, status: 'none' });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    metadataLoading,
    savedBook,
    seriesLookupInput,
    seriesLookupKey,
    updateBookSeries,
  ]);

  const resolvedCollection = collectionState?.key === seriesLookupKey ? collectionState.collection : undefined;
  const bookTitleForSeries = book?.title;
  const fallbackSeriesSignal = useMemo(() => bookTitleForSeries ? extractSeriesSignal({
    title: bookTitleForSeries,
    subjects: details?.subjects,
    openLibrarySeries: details?.series,
  }) : undefined, [bookTitleForSeries, details?.series, details?.subjects]);
  const collectionProgress = useMemo(
    () => (resolvedCollection ? computeCollectionProgress(resolvedCollection, books) : undefined),
    [books, resolvedCollection],
  );
  const journalSummary = useMemo(
    () => (savedBook ? computeBookJournalSummary(savedBook, readingSessions) : undefined),
    [readingSessions, savedBook],
  );
  const latestJournalEntry = useMemo(
    () =>
      savedBook
        ? buildAllJournalTimelineItems(savedBook, readingSessions, {
            includeSessions: true,
            sortOrder: 'recent',
          })[0]
        : undefined,
    [readingSessions, savedBook],
  );

  if (!book) {
    return (
      <View style={[styles.unavailable, { backgroundColor }]}>
        <StatusBar style={palette.isDark ? 'light' : 'dark'} />
        <Text style={[styles.unavailableTitle, { color: palette.text }]}>Nenhum livro selecionado</Text>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.secondaryAction}>
          <Text style={styles.secondaryActionLabel}>Voltar à biblioteca</Text>
        </Pressable>
      </View>
    );
  }

  const amazonSearchUrl = amazonSearchUrlForBook(book);
  const openAmazonBook = () => {
    if (!amazonSearchUrl) return;
    void Linking.openURL(amazonSearchUrl)
      .then(() => trackEvent('amazon_affiliate_link_opened', { surface: isPreview ? 'catalog' : 'library' }))
      .catch(() => showAlert('Não foi possível abrir a Amazon', 'Tente novamente em instantes.'));
  };

  const isOnDesk = deskBookIds.includes(book.id);
  const progress = book.totalPages > 0 ? Math.min(1, book.currentPage / book.totalPages) : 0;
  const completionLocked = Boolean(completingBookId);
  const selectActiveBook = (id: string) => {
    const selected = selectBook(id);
    if (selected && book.status === 'want-to-read') void postStart(book);
    return selected;
  };
  const isReading = book.status === 'reading';
  const canComplete = book.status !== 'completed' && book.status !== 'completing';
  const requestedShelfId = param(params.shelfId);

  const saveCatalogPreview = (status: 'reading' | 'want-to-read' | 'completed', totalPages: number, review?: ReviewValues, genres?: Genre[]) => {
    if (!previewResult) return;
    addOpenLibraryBook({
      ...previewResult, totalPages,
      publisher: previewResult.publisher ?? details?.publishers[0],
      thickness: previewResult.thickness ?? details?.thickness,
    }, {
      status,
      shelfId: status !== 'completed' && requestedShelfId ? requestedShelfId : undefined,
      ...review,
      genres,
    });
    const saved = useLibraryStore.getState().books.find((item) => item.id === previewResult.workKey);
    if (saved) {
      if (status === 'reading') void postStart(saved);
      if (Platform.OS === 'ios') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (param(params.from) === 'onboarding') {
        if (!selectTourBook(saved.id)) router.dismissTo('/(tabs)/books');
      } else {
        router.replace({ pathname: '/book-progress', params: { bookId: saved.id } });
      }
    }
  };

  const requestPreviewAdd = (status: 'reading' | 'want-to-read') => {
    if (!isPreview) return;
    if (book.totalPages > 0) {
      saveCatalogPreview(status, book.totalPages);
      return;
    }
    setPendingPreviewAction(status);
    setPageCountDraft('');
    setPageCountError('');
    setPageCountPromptVisible(true);
  };

  const confirmPageCount = () => {
    const totalPages = Number(pageCountDraft.trim());
    if (!Number.isInteger(totalPages) || totalPages < 1 || totalPages > pageLimit) {
      setPageCountError(`Informe um número entre 1 e ${pageLimit.toLocaleString('pt-BR')}.`);
      return;
    }
    setPageCountPromptVisible(false);
    if (!isPreview) {
      updateTotalPages(book.id, totalPages);
      if (afterPages === 'read') {
        if (!selectActiveBook(book.id)) showAlert('Mesa cheia', 'Remova um livro da mesa para continuar.');
        else if (startReadingTimer(book.id)) router.replace('/reading-timer');
      } else if (afterPages === 'progress') {
        setPageDraft(String(book.currentPage));
        setEditingProgress(true);
      } else {
        router.push({ pathname: '/reading-log', params: { bookId: book.id, ...(afterPages === 'completion' ? { mode: 'completion' } : {}) } });
      }
      return;
    }
    setPreviewPagesOverride(totalPages);
    if (previewResult) {
      void bookCatalogClient.upsertBook({
        result: { ...previewResult, totalPages },
        totalPagesSource: 'user',
        locale: previewResult.locale,
      }).catch(() => undefined);
    }
    saveCatalogPreview(pendingPreviewAction, totalPages);
  };

  const openCompletionConfirmation = () => {
    if (!canComplete || completionLocked) return;
    setCompletionDate(localDateKey(new Date()));
    const confirmed = book.genresConfirmed ? book.genres ?? [] : [
      ...new Set([...suggestedGenres(book), ...genresFromSubjects(details?.subjects ?? [])]),
    ];
    setCompletionGenres(confirmed);
    setPageCountDraft('');
    setPageCountError('');
    setCompletionConfirmationVisible(true);
  };

  const confirmCompletion = (review: ReviewValues) => {
    const { rating, notes, date, isFavorite } = review;
    if (!canComplete || completionLocked) return;
    const syncVisibility = () => {
      const saved = useLibraryStore.getState().books.find(item => item.id === (previewResult?.workKey ?? book.id));
      if (saved) void postCompletion(saved, rating, notes);
    };
    Keyboard.dismiss();
    if (isPreview) {
      const totalPages = book.totalPages || Number(pageCountDraft.trim());
      if (!Number.isInteger(totalPages) || totalPages < 1 || totalPages > pageLimit) {
        setPageCountError(`Informe um número entre 1 e ${pageLimit.toLocaleString('pt-BR')}.`);
        return;
      }
      saveCatalogPreview('completed', totalPages, review, completionGenres);
      void syncVisibility();
      setCompletionConfirmationVisible(false);
      return;
    }
    if (book.status === 'want-to-read') {
      completeBook(book.id, { ...review, genres: completionGenres });
      void syncVisibility();
      setCompletionConfirmationVisible(false);
      router.back();
      return;
    }
    updateOpinion(book.id, { notes: notes.trim(), rating, categoryRatings: review.categoryRatings });
    setBookGenres(book.id, completionGenres);
    setCompletionConfirmationVisible(false);
    if (Platform.OS === 'ios') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
    setTimeout(() => {
      requestCompletion(book.id, date, isFavorite);
      if (useLibraryStore.getState().completingBookId === book.id) void syncVisibility();
    }, 180);
  };

  const commitPage = (value = pageDraft ?? String(book.currentPage)) => {
    const parsed = Number(value.trim());
    if (Number.isInteger(parsed)) {
      const page = Math.min(book.totalPages, Math.max(0, parsed));
      updateProgress(book.id, page);
      if (page > book.currentPage && book.readingPlan && hasPlusAccess(useCollectionPurchases.getState().plus)) {
        const feedback = planFeedback(useLibraryStore.getState().books.find(item => item.id === book.id));
        if (feedback) showSaveFeedback(feedback);
      }
    }
    setPageDraft(undefined);
    setEditingProgress(false);
  };

  const saveTotalPages = () => {
    const parsed = Number(totalDraft.trim());
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > pageLimit) {
      setTotalError(`Informe um número entre 1 e ${pageLimit.toLocaleString('pt-BR')}.`);
      return;
    }
    if (isPreview) setPreviewPagesOverride(parsed);
    else updateTotalPages(book.id, parsed);
    setEditingTotal(false);
  };

  const confirmRemove = () => {
    showAlert('Remover livro', `Deseja remover “${book.title}” da sua biblioteca?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
        style: 'destructive',
        onPress: () => {
          if (Platform.OS === 'ios') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          removeBook(book.id);
          router.back();
        },
      },
    ]);
  };

  const openReadingLog = (mode?: 'completion') => {
    if (!book.totalPages && !isPreview) return requestPages(mode ?? 'register');
    if (!mode) trackEvent('reading_action_used', { action: 'register', surface: 'book' });
    router.push({ pathname: '/reading-log', params: { bookId: book.id, ...(mode ? { mode } : {}) } });
  };

  const activeSeriesMembership: BookSeriesMembership | undefined = resolvedCollection
    ? {
        collectionId: resolvedCollection.id,
        title: resolvedCollection.title,
        position: resolvedCollection.items.find((item) => matchLibraryBookToCollectionItem(item, [book])?.id === book.id)?.position
          ?? book.series?.position
          ?? fallbackSeriesSignal?.position,
        positionLabel: resolvedCollection.items.find((item) => matchLibraryBookToCollectionItem(item, [book])?.id === book.id)?.positionLabel
          ?? book.series?.positionLabel
          ?? fallbackSeriesSignal?.positionLabel,
        totalBooks: resolvedCollection.totalBooks,
        source: resolvedCollection.sources[0] ?? 'open_library',
      }
    : book.series ?? fallbackSeriesSignal;
  const openBookCollection = () => {
    if (!activeSeriesMembership) return;
    if (Platform.OS === 'ios') void Haptics.selectionAsync();
    router.push({
      pathname: '/book-collection',
      params: {
        collectionId: resolvedCollection?.id ?? activeSeriesMembership.collectionId,
        seriesTitle: activeSeriesMembership.title,
        bookId: savedBook?.id,
        workKey: book.openLibraryWorkKey,
        editionKey: book.openLibraryEditionKey,
        isbn: details?.isbn ?? book.catalogIsbn ?? book.isbn,
        title: book.title,
        author: book.author,
      },
    });
  };

  if (completionConfirmationVisible) {
    return (
      <BookReviewPage
        book={book} isNight={isNight} title="Concluir leitura"
        date={completionDate}
        rating={isRereading ? undefined : book.rating}
        review={isRereading ? '' : book.notes ?? ''}
        categoryRatings={isRereading ? {} : book.categoryRatings ?? {}}
        onClose={() => params.complete === '1' && router.canGoBack() ? router.back() : setCompletionConfirmationVisible(false)} onSave={confirmCompletion}
        saveLabel="Concluir leitura" disabled={completionLocked}
        genres={completionGenres} onGenresChange={setCompletionGenres}
        pageCount={pageCountDraft} pageCountError={pageCountError}
        onPageCountChange={isPreview && book.totalPages < 1
          ? value => { setPageCountDraft(value); setPageCountError(''); }
          : undefined}
      />
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.screen, { backgroundColor }]}
    >
      <LibrarySheet visible={inspectingSpine && Boolean(spineUri)} title={book.title} description={book.author}
        onClose={() => setInspectingSpine(false)} backgroundColor={isNight ? darkTheme.surface : colors.paper}
        textColor={palette.text} mutedColor={palette.muted}>
        {spineUri && <SpineInspection uri={spineUri} />}
      </LibrarySheet>
      <StatusBar style={palette.isDark ? 'light' : 'dark'} />
      <FormScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 20) + (isPreview ? 108 : 24) },
        ]}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <ScreenBackButton isNight={isNight} onPress={() => router.back()} />
          {!isPreview ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {canComplete ? (
                <RoundButton
                  accessibilityLabel="Concluir leitura"
                  icon="checkmark"
                  onPress={openCompletionConfirmation}
                  palette={palette}
                  accent
                  disabled={completionLocked}
                />
              ) : null}
              <BookOptionsMenu
                isNight={isNight}
                palette={palette}
                onEdit={() => router.push({ pathname: '/book-scanner', params: { bookId: book.id } })}
                onEditTotal={() => {
                  setTotalError('');
                  setTotalDraft(book.totalPages ? String(book.totalPages) : '');
                  setEditingTotal(true);
                }}
                onRemove={confirmRemove}
              />
            </View>
          ) : <View style={styles.menuTrigger} />}
        </View>

        <View style={[styles.hero, stackedHero && styles.heroStacked]}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {!isPreview && <Pressable accessibilityRole="button" accessibilityLabel={spineUri ? 'Editar lombada' : 'Adicionar lombada'}
              accessibilityHint={spineUri ? 'Mantenha pressionado para ampliar a lombada' : undefined}
              onLongPress={spineUri ? () => setInspectingSpine(true) : undefined}
              hitSlop={8} onPress={() => router.push({ pathname: '/book-scanner', params: { bookId: book.id, face: 'spine' } })}
              style={[
                styles.spineSlot,
                {
                  width: spineUri && spineAspect?.uri === spineUri ? Math.min(42, Math.max(12, 225 * spineAspect.ratio)) : 22,
                  backgroundColor: spineUri ? 'transparent' : palette.surface,
                  borderColor: palette.border,
                  borderWidth: spineUri ? 0 : StyleSheet.hairlineWidth,
                },
              ]}>
              {spineUri ? <Image source={spineUri} recyclingKey={spineUri} contentFit="contain" style={StyleSheet.absoluteFill}
                onLoad={({ source }) => {
                  if (source.width > 0 && source.height > 0) setSpineAspect({ uri: spineUri, ratio: source.width / source.height });
                }} />
                : <Ionicons name="add" size={13} color={palette.muted} />}
            </Pressable>}
          <Pressable accessibilityRole="button" accessibilityLabel="Explorar capa em 3D"
            onPress={() => { coverHint.stopAnimation(); coverHint.setValue(0); setModelVisible(true); }}
            style={styles.coverTrigger}>
          <BookCover color={book.coverColor} coverUrl={book.coverUrl} artwork={book.artwork}
            onImageAspect={ratio => setCoverAspect({ key: book.artwork?.faces.cover?.version ?? book.coverUrl, ratio })}
            style={[styles.cover, { backgroundColor: book.coverUrl || book.artwork?.faces.cover ? 'transparent' : book.coverColor },
              coverAspect && coverAspect.key === (book.artwork?.faces.cover?.version ?? book.coverUrl)
                ? { width: Math.min(150, 225 * coverAspect.ratio) } : undefined]}>
            {!book.coverUrl && (
              <View style={styles.coverFallback} accessible={false}>
                <Text numberOfLines={5} style={styles.coverTitle}>{book.title}</Text>
              </View>
            )}
          </BookCover>
            <Animated.View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants"
              style={[styles.coverHint, { opacity: coverHint }]}>
              <Ionicons name="hand-left-outline" size={24} color={colors.white} />
              <Text style={styles.coverHintText}>Clique aqui</Text>
            </Animated.View>
          </Pressable>
          </View>
          <View style={[styles.heroCopy, stackedHero && styles.heroCopyStacked]}>
            <Text selectable style={[styles.title, { color: palette.text, textAlign: stackedHero ? 'center' : 'left' }]}>{book.title}</Text>
            <View style={[styles.authorLinks, stackedHero && styles.authorLinksCentered]}>
              {(book.authors?.length ? book.authors : [{ name: book.author, key: undefined }]).map(({ name, key }) => (
                <Pressable
                  key={key ?? name}
                  accessibilityRole="link"
                  accessibilityLabel={`Ver detalhes do autor ${name}`}
                  onPress={() => {
                    if (Platform.OS === 'ios') void Haptics.selectionAsync();
                    router.push({ pathname: '/author', params: { name, authorKey: key ?? '' } });
                  }}
                  style={({ pressed }) => [styles.authorLinkButton, pressed && styles.pressed]}
                >
                  <Text numberOfLines={1} style={[styles.author, { color: palette.accent }]}>{name}</Text>
                  <Ionicons name="chevron-forward" size={13} color={palette.accent} accessible={false} />
                </Pressable>
              ))}
            </View>
            <Pressable
              accessibilityRole={isPreview ? 'text' : 'button'}
              accessibilityLabel={
                isPreview
                  ? 'Catálogo'
                  : `Estado do livro: ${book.status === 'completed' ? 'Concluído' : isOnDesk ? 'Na mesa' : book.status === 'want-to-read' ? 'Quero ler' : 'Na biblioteca'}. Toque para alterar`
              }
              disabled={isPreview}
              onPress={() => {
                if (Platform.OS === 'ios') void Haptics.selectionAsync();
                setStatusSheetVisible(true);
              }}
              style={({ pressed }) => [
                styles.bookStatus,
                stackedHero && { alignSelf: 'center' },
                { backgroundColor: palette.surface },
                tactileReliefStyle(isNight, { borderColor: palette.border, compact: true }),
                !isPreview && pressed && styles.pressed,
              ]}
            >
              <Ionicons
                color={book.status === 'completed' || isOnDesk ? palette.accent : palette.muted}
                name={book.status === 'completed' ? 'checkmark-circle' : isOnDesk ? 'book' : book.status === 'want-to-read' ? 'bookmark-outline' : 'library-outline'}
                size={13}
                accessible={false}
              />
              <Text numberOfLines={1} style={[styles.bookStatusText, { color: palette.text }]}>
                {isPreview ? 'Catálogo' : book.status === 'completed' ? 'Concluído'
                  : isOnDesk ? 'Na mesa' : book.status === 'want-to-read' ? 'Quero ler' : 'Na biblioteca'}
              </Text>
              {!isPreview ? (
                <Ionicons color={palette.muted} name="chevron-down" size={11} accessible={false} />
              ) : null}
            </Pressable>
            {isRereading && (
              <FavoriteHeart selected={!!book.isFavorite} isNight={isNight}
                onChange={isFavorite => updateOpinion(book.id, { isFavorite })} />
            )}
            {!isPreview && book.status === 'completed' && (
              <Pressable accessibilityRole="button" accessibilityLabel="Editar data da conclusão"
                onPress={() => openReadingLog('completion')}
                style={({ pressed }) => [styles.completionDateLink, pressed && styles.pressed]}>
                <Ionicons name="calendar-outline" size={14} color={palette.muted} />
                <Text style={[styles.completionDateText, { color: palette.muted }]}>
                  {book.completedOn ? new Date(`${book.completedOn}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Informar data'}
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        {isReading && !isPreview && savedBook?.readingPlan && <ReadingPlans book={savedBook} />}
        <View style={styles.readingActions}>
          {book.status !== 'completed' ? (
            <PrimaryButton
              icon={isPreview ? 'add' : 'play'}
              label={
                isPreview
                  ? previewTargetStatus === 'want-to-read'
                    ? 'Adicionar à lista'
                    : 'Adicionar livro'
                  : activeReadingTimer
                    ? 'Retomar sessão'
                    : isOnDesk
                      ? 'Continuar leitura'
                      : 'Começar leitura'
              }
              disabled={completionLocked}
              isNight={isNight}
              backgroundColor={palette.fill}
              textColor={palette.actionText}
              onPress={() => {
                if (completionLocked) return;
                if (isPreview) {
                  requestPreviewAdd(previewTargetStatus);
                  return;
                }
                if (Platform.OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                if (activeReadingTimer) {
                  router.replace('/reading-timer');
                  return;
                }
                if (!book.totalPages) {
                  requestPages('read');
                  return;
                }
                if (!selectActiveBook(book.id)) {
                  showAlert('Mesa cheia', 'A mesa comporta até três livros. Remova um livro da mesa antes de começar outro.');
                  return;
                }
                if (startReadingTimer(book.id)) router.replace('/reading-timer');
              }}
            />
          ) : null}
          {!isPreview ? (
            <View style={styles.actionRow}>
              {book.status === 'completed' ? (
                <>
                  <TactileActionButton
                    icon="bookmark-outline"
                    label="Nova memória"
                    isNight={isNight}
                    onPress={() => router.push({ pathname: '/diary/note', params: { bookId: book.id } })}
                  />
                  <TactileActionButton
                    icon="book-outline"
                    label="Ver diário"
                    isNight={isNight}
                    onPress={() => router.push({ pathname: '/book-journal', params: { bookId: book.id } })}
                  />
                </>
              ) : (
                <>
                  <TactileActionButton
                    icon="create-outline"
                    label="Registrar leitura"
                    isNight={isNight}
                    onPress={() => openReadingLog()}
                  />
                  <TactileActionButton
                    icon="bookmark-outline"
                    label="Nova memória"
                    isNight={isNight}
                    onPress={() => router.push({ pathname: '/diary/note', params: { bookId: book.id } })}
                  />
                </>
              )}
            </View>
          ) : null}
        </View>

        {activeSeriesMembership ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Ver coleção ${activeSeriesMembership.title}`}
            onPress={openBookCollection}
            style={({ pressed }) => [pressed && styles.pressed]}
          >
            <PaperSurface
              isNight={isNight}
              radius={20}
              backgroundColor={cardPalette.surface}
              borderColor={cardPalette.border}
              style={styles.collectionCard}
            >
            <View style={styles.collectionHeaderRow}>
              {resolvedCollection && resolvedCollection.items.length > 0 ? (
                <View style={styles.collectionMiniCovers} accessible={false}>
                  {resolvedCollection.items.slice(0, 3).map((item, idx) => {
                    const matched = matchLibraryBookToCollectionItem(item, books, resolvedCollection.title);
                    return (
                      <View
                        key={item.itemKey}
                        style={[
                          styles.collectionMiniCoverItem,
                          {
                            marginLeft: idx === 0 ? 0 : -11,
                            zIndex: 3 - idx,
                            borderColor: cardPalette.surface,
                          },
                        ]}
                      >
                        <BookCover
                          color={matched?.coverColor ?? deriveBookColor(item.workKey ?? item.itemKey)}
                          coverUrl={matched?.coverUrl ?? item.coverUrl}
                          artwork={matched?.artwork}
                          style={styles.collectionMiniCoverImage}
                        />
                      </View>
                    );
                  })}
                </View>
              ) : (
                <View
                  style={[
                    styles.collectionIconWrap,
                    { backgroundColor: isNight ? darkTheme.selection : colors.sageSoft },
                  ]}
                >
                  <Ionicons color={cardPalette.accent} name="albums-outline" size={18} accessible={false} />
                </View>
              )}

              <View style={styles.collectionCopy}>
                <Text numberOfLines={1} style={[styles.collectionTitle, { color: cardPalette.text }]}>
                  {activeSeriesMembership.title}
                </Text>
                <Text numberOfLines={1} style={[styles.collectionSubtitle, { color: cardPalette.muted }]}>
                  {[
                    activeSeriesMembership.position
                      ? (activeSeriesMembership.totalBooks
                        ? `Livro ${activeSeriesMembership.position} de ${activeSeriesMembership.totalBooks}`
                        : `Livro ${activeSeriesMembership.position}`)
                      : null,
                    collectionProgress
                      ? `${collectionProgress.completedCount}/${collectionProgress.totalBooks} concluídos`
                      : 'Ver ordem da coleção',
                  ].filter(Boolean).join(' · ')}
                </Text>
              </View>

              <Ionicons color={cardPalette.muted} name="chevron-forward" size={17} accessible={false} />
            </View>
            </PaperSurface>
          </Pressable>
        ) : null}

        <PaperSurface
          isNight={isNight}
          radius={radii.large}
          backgroundColor={cardPalette.surface}
          borderColor={cardPalette.border}
          style={styles.progressCard}
        >
          <View style={styles.progressHeading}>
            {isReading && !isPreview ? (
              editingProgress ? (
                <View style={styles.pageInputGroup}>
                  <AppTextInput
                    accessibilityLabel={`Página atual de ${book.title}`}
                    autoFocus
                    keyboardType="number-pad"
                    maxLength={5}
                    onChangeText={setPageDraft}
                    onSubmitEditing={() => commitPage()}
                    returnKeyType="done"
                    selectTextOnFocus
                    style={[styles.pageInput, { color: cardPalette.text, borderColor: reading.inputBorder }]}
                    value={pageDraft ?? String(book.currentPage)}
                  />
                  <Text style={[styles.pageTotal, { color: cardPalette.muted }]}>/ {book.totalPages} págs</Text>
                  <Pressable accessibilityLabel="Salvar página" accessibilityRole="button" onPress={() => commitPage()} style={styles.progressCompactBtn}>
                    <Ionicons color={cardPalette.accent} name="checkmark" size={19} />
                  </Pressable>
                  <Pressable accessibilityLabel="Cancelar edição" accessibilityRole="button" onPress={() => { setPageDraft(undefined); setEditingProgress(false); }} style={styles.progressCompactBtn}>
                    <Ionicons color={cardPalette.muted} name="close" size={18} />
                  </Pressable>
                </View>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Atualizar página atual"
                  onPress={() => {
                    if (!book.totalPages) return requestPages('progress');
                    setPageDraft(String(book.currentPage));
                    setEditingProgress(true);
                  }}
                  style={({ pressed }) => [styles.pageDisplayTrigger, pressed && styles.pressed]}
                >
                  <Text style={[styles.pageCount, { color: cardPalette.text }]}>
                    {book.totalPages
                      ? <>{book.currentPage} <Text style={{ color: cardPalette.muted, fontWeight: '400' }}>/ {book.totalPages} páginas</Text></>
                      : 'Informar páginas'}
                  </Text>
                  <Ionicons color={cardPalette.muted} name="pencil-outline" size={14} accessible={false} />
                </Pressable>
              )
            ) : (
              <Text style={[styles.pageCount, { color: book.status === 'completed' ? cardPalette.text : cardPalette.muted }]}>
                {book.status === 'completed'
                  ? `Concluído${book.totalPages ? ` · ${book.totalPages} págs` : ''}`
                  : book.totalPages > 0 ? `0 / ${book.totalPages} páginas` : 'Páginas não informadas'}
              </Text>
            )}
            <Text style={[styles.progressPercent, { color: cardPalette.accent }]}>{Math.round(progress * 100)}%</Text>
          </View>
          <View accessible accessibilityRole="progressbar" accessibilityLabel="Progresso da leitura" accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }} style={[styles.progressTrack, { backgroundColor: cardPalette.surfaceStrong }]}>
            <View style={[styles.progressFill, { backgroundColor: cardPalette.accent, width: `${progress * 100}%` }]} />
          </View>
          {editingTotal ? (
            <View>
              <View style={styles.totalEditor}>
                <AppTextInput
                  accessibilityLabel="Novo total de páginas"
                  autoFocus
                  keyboardType="number-pad"
                  maxLength={5}
                  invalid={Boolean(totalError)}
                  onChangeText={value => { setTotalDraft(value); setTotalError(''); }}
                  onSubmitEditing={saveTotalPages}
                  returnKeyType="done"
                  selectTextOnFocus
                  style={[styles.totalInput, { borderColor: reading.inputBorder, color: cardPalette.text }]}
                  value={totalDraft}
                />
                <Pressable accessibilityRole="button" onPress={saveTotalPages} style={styles.totalSaveButton}>
                  <Text style={[styles.totalSaveLabel, { color: cardPalette.accent }]}>Salvar</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => setEditingTotal(false)} style={styles.totalCancelButton}>
                  <Text style={[styles.totalSaveLabel, { color: cardPalette.muted }]}>Cancelar</Text>
                </Pressable>
              </View>
              <FieldError isNight={palette.isDark} message={totalError} />
            </View>
          ) : null}
        </PaperSurface>

        {isReading && !isPreview && savedBook && !savedBook.readingPlan && <ReadingPlans book={savedBook} />}

        {/* Cartão Vivo · Diário do livro */}
        {!isPreview && savedBook && journalSummary ? (
          <TactileCard
            isNight={isNight}
            radius={22}
            backgroundColor={cardPalette.surface}
            borderColor={cardPalette.border}
            style={styles.journalCard}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Abrir diário do livro"
              onPress={() => {
                if (Platform.OS === 'ios') void Haptics.selectionAsync();
                router.push({ pathname: '/book-journal', params: { bookId: book.id } });
              }}
              style={({ pressed }) => [styles.journalHeader, pressed && styles.pressed]}
            >
              <View
                style={[
                  styles.journalIconWrap,
                  { backgroundColor: isNight ? darkTheme.selection : colors.sageSoft },
                ]}
              >
                <Ionicons name="book-outline" size={18} color={cardPalette.accent} accessible={false} />
              </View>
              <View style={styles.journalHeaderCopy}>
                <Text style={[styles.sectionTitle, { color: cardPalette.text }]}>Diário do livro</Text>
                <Text numberOfLines={1} style={[styles.journalSubtitle, { color: cardPalette.muted }]}>
                  {journalSummary.totalEntries > 0
                    ? [
                        journalSummary.totalMemories > 0
                          ? `${journalSummary.totalMemories} ${journalSummary.totalMemories === 1 ? 'memória' : 'memórias'}`
                          : null,
                        journalSummary.totalSessions > 0
                          ? `${journalSummary.totalSessions} ${journalSummary.totalSessions === 1 ? 'sessão' : 'sessões'}`
                          : null,
                        journalSummary.totalDurationSeconds > 0
                          ? formatReadingDuration(journalSummary.totalDurationSeconds)
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')
                    : 'Guarde trechos, citações e impressões desta leitura'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={17} color={cardPalette.muted} accessible={false} />
            </Pressable>

            {latestJournalEntry ? (
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  router.push({ pathname: '/book-journal', params: { bookId: book.id } })
                }
                style={({ pressed }) => [pressed && styles.pressed]}
              >
                {latestJournalEntry.kind === 'note' ? (() => {
                  const notePalette = getReadingNotePalette(latestJournalEntry.color);
                  return (
                    <View
                      style={[
                        styles.journalNotePreview,
                        { backgroundColor: notePalette.surface },
                        paperSurfaceStyle({ borderColor: notePalette.border }),
                      ]}
                    >
                      <View style={styles.journalPreviewMetaRow}>
                        <Text numberOfLines={1} style={[styles.journalNoteTitle, { color: notePalette.text }]}>
                          {latestJournalEntry.title || 'Memória'}
                        </Text>
                        {latestJournalEntry.isFavorite ? (
                          <Ionicons name="star" size={13} color={notePalette.accent} accessible={false} />
                        ) : null}
                        {latestJournalEntry.page !== undefined ? (
                          <Text style={[styles.journalNotePage, { color: notePalette.muted }]}>
                            p. {latestJournalEntry.page}
                          </Text>
                        ) : null}
                      </View>
                      <Text numberOfLines={2} style={[styles.journalNoteBody, { color: notePalette.text }]}>
                        {latestJournalEntry.text}
                      </Text>
                      {latestJournalEntry.stickerIds.length > 0 ? (
                        <StickerRow ids={latestJournalEntry.stickerIds.slice(0, 3)} size={34} gap={6} scrapbook />
                      ) : null}
                    </View>
                  );
                })() : latestJournalEntry.kind === 'session' ? (
                  <View style={[styles.journalSessionPreview, { backgroundColor: cardPalette.surfaceStrong }]}>
                    <View style={styles.journalPreviewMetaRow}>
                      <Ionicons name="time-outline" size={14} color={cardPalette.accent} accessible={false} />
                      <Text numberOfLines={1} style={[styles.journalSessionTitle, { color: cardPalette.text }]}>
                        {latestJournalEntry.title}
                      </Text>
                      <Text style={[styles.journalSessionMeta, { color: cardPalette.muted }]}>
                        {latestJournalEntry.pagesRead === 1 ? '1 pág.' : `${latestJournalEntry.pagesRead} págs.`}
                        {latestJournalEntry.durationSeconds
                          ? ` · ${formatReadingDuration(latestJournalEntry.durationSeconds)}`
                          : ''}
                      </Text>
                    </View>
                  </View>
                ) : (
                  <View style={[styles.journalSessionPreview, { backgroundColor: cardPalette.surfaceStrong }]}>
                    <View style={styles.journalPreviewMetaRow}>
                      <Ionicons name="checkmark-circle-outline" size={14} color={cardPalette.accent} accessible={false} />
                      <Text style={[styles.journalSessionTitle, { color: cardPalette.text }]}>Leitura concluída</Text>
                      {latestJournalEntry.rating ? (
                        <RatingStars rating={latestJournalEntry.rating} color={cardPalette.accent} size={13} />
                      ) : null}
                    </View>
                    {latestJournalEntry.notes ? (
                      <Text numberOfLines={2} style={[styles.journalQuotePreview, { color: cardPalette.muted }]}>
                        “{latestJournalEntry.notes}”
                      </Text>
                    ) : null}
                  </View>
                )}
              </Pressable>
            ) : null}

            <View style={[styles.journalFooterRow, { borderTopColor: cardPalette.border }]}>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push({ pathname: '/book-journal', params: { bookId: book.id } })}
                style={({ pressed }) => [styles.journalFooterAction, pressed && styles.pressed]}
              >
                <Text style={[styles.journalFooterLabel, { color: cardPalette.accent }]}>
                  Abrir diário completo
                </Text>
                <Ionicons name="arrow-forward" size={14} color={cardPalette.accent} accessible={false} />
              </Pressable>

              <View style={[styles.journalFooterDivider, { backgroundColor: cardPalette.border }]} />

              {journalSummary.totalEntries > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    if (Platform.OS === 'ios') void Haptics.selectionAsync();
                    setJournalShareVisible(true);
                  }}
                  style={({ pressed }) => [styles.journalFooterAction, pressed && styles.pressed]}
                >
                  <Ionicons name="share-outline" size={14} color={cardPalette.text} accessible={false} />
                  <Text style={[styles.journalFooterLabel, { color: cardPalette.text }]}>
                    Compartilhar Story
                  </Text>
                </Pressable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/diary/note', params: { bookId: book.id } })}
                  style={({ pressed }) => [styles.journalFooterAction, pressed && styles.pressed]}
                >
                  <Ionicons name="add" size={15} color={cardPalette.text} accessible={false} />
                  <Text style={[styles.journalFooterLabel, { color: cardPalette.text }]}>
                    Criar primeira memória
                  </Text>
                </Pressable>
              )}
            </View>
          </TactileCard>
        ) : null}

        {modelVisible && <BookModelPreview book={{
          ...book,
          publisher: book.publisher ?? details?.publishers[0],
          artwork: book.artwork?.thickness || !details?.thickness ? book.artwork
            : { faces: {}, ...book.artwork, thickness: details.thickness },
        }} visible={modelVisible} onClose={() => setModelVisible(false)}
          onShelfFace={isPreview ? undefined : face => useLibraryStore.getState().setShelfFace(book.id, face)}
        />}

        {!isPreview && book.status === 'completed' ? (
          <PaperSurface
            isNight={isNight}
            radius={20}
            backgroundColor={cardPalette.surface}
            borderColor={cardPalette.border}
            style={styles.sectionCard}
          >
            <View style={styles.ratingSection}>
              <Text style={[styles.sectionTitle, { flexGrow: 1, color: cardPalette.text }]}>Sua avaliação</Text>
              {book.rating ? <RatingStars rating={book.rating} color={cardPalette.accent} /> : null}
              <FavoriteHeart selected={!!book.isFavorite} isNight={isNight}
                onChange={isFavorite => updateOpinion(book.id, { isFavorite })} />
            </View>
            <BookRatingBreakdown book={book} isNight={isNight} />
            {book.notes?.trim() ? <Text selectable style={[styles.description, { color: cardPalette.muted }]}>{book.notes.trim()}</Text> : null}
            <TactileActionButton
              icon="create-outline"
              label="Editar avaliação"
              isNight={isNight}
              onPress={() => router.push({ pathname: '/book-completion-activity', params: {
                bookId: book.id, completionId: book.completions?.at(-1)?.id, edit: '1',
              } })}
            />
          </PaperSurface>
        ) : null}

        {/* Unified Detalhes card: Synopsis + Bibliographic Info + quiet Amazon link */}
        {(metadataKey || book.totalPages > 0 || book.firstPublishYear || book.isbn || hasBibliographicDetails || amazonSearchUrl) ? (
          <PaperSurface
            isNight={isNight}
            radius={20}
            backgroundColor={cardPalette.surface}
            borderColor={cardPalette.border}
            style={styles.sectionCard}
          >
            <Text style={[styles.sectionTitle, { color: cardPalette.text }]}>Detalhes</Text>

            {metadataKey ? (
              details?.description ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={synopsisExpanded ? 'Recolher sinopse' : 'Expandir sinopse'}
                  accessibilityState={{ expanded: synopsisExpanded }}
                  onPress={() => setExpandedSynopsisId(synopsisExpanded ? undefined : book.id)}
                  style={styles.synopsisBlock}
                >
                  <Text selectable numberOfLines={synopsisExpanded ? undefined : 3} style={[styles.description, { color: cardPalette.muted }]}>
                    {details.description}
                  </Text>
                  <Text style={[styles.synopsisToggle, { color: cardPalette.accent }]}>
                    {synopsisExpanded ? 'Mostrar menos' : 'Ler sinopse completa'}
                  </Text>
                </Pressable>
              ) : metadataLoading ? (
                <View accessibilityLabel="Carregando sinopse" accessibilityState={{ busy: true }} accessible style={styles.synopsisSkeleton}>
                  {(['100%', '92%', '68%'] as const).map(width => (
                    <View key={width} style={[styles.synopsisSkeletonLine, { width, backgroundColor: cardPalette.surfaceStrong }]} />
                  ))}
                </View>
              ) : metadataFailed ? (
                <Pressable accessibilityRole="button" onPress={() => setReloadMetadata((value) => value + 1)}>
                  <Text style={[styles.description, { color: cardPalette.accent }]}>Não foi possível carregar a sinopse. Tentar novamente</Text>
                </Pressable>
              ) : null
            ) : null}

            {(book.totalPages > 0 || book.firstPublishYear || book.isbn || hasBibliographicDetails) ? (
              <BibliographicDetails
                details={details ?? { subjects: [], publishers: [], firstPublishDate: book.firstPublishYear?.toString(), isbn: book.isbn }}
                localPages={book.totalPages}
                palette={cardPalette}
                withTopDivider={Boolean(metadataKey && (details?.description || metadataLoading || metadataFailed))}
              />
            ) : null}

            {amazonSearchUrl ? (
              <Pressable
                accessibilityLabel={`Ver opções de ${book.title} na Amazon`}
                accessibilityRole="link"
                onPress={openAmazonBook}
                style={({ pressed }) => [
                  styles.amazonInlineLink,
                  { borderTopColor: cardPalette.border },
                  pressed && styles.pressed,
                ]}
              >
                <FontAwesome name="amazon" size={16} color={cardPalette.muted} accessible={false} />
                <Text style={[styles.amazonInlineText, { color: cardPalette.text }]}>Ver opções na Amazon</Text>
                <Ionicons color={cardPalette.muted} name="open-outline" size={16} accessible={false} />
              </Pressable>
            ) : null}
          </PaperSurface>
        ) : null}

        {/* Community reviews: rich card when reviews exist, quiet single-line footer when empty */}
        {(community && community.key === reviewKey && (Boolean(community.reviews.length) || community.failed)) || (supabase && reviewKey && community?.key !== reviewKey) ? (
          <PaperSurface
            isNight={isNight}
            radius={20}
            backgroundColor={cardPalette.surface}
            borderColor={cardPalette.border}
            style={styles.sectionCard}
          >
            <Text accessibilityRole="header" style={[styles.sectionTitle, { color: cardPalette.text }]}>Avaliações da comunidade</Text>
            {community?.key === reviewKey && !community?.failed && community?.summary
              && community.summary.average_rating !== null ? (
                <View style={styles.communitySummary}>
                  <Ionicons name="star" size={19} color={cardPalette.accent} />
                  <Text style={[styles.sectionTitle, { color: cardPalette.text }]}
                    accessibilityLabel={`${community.summary.average_rating.toLocaleString('pt-BR', { minimumFractionDigits: 1 })} de 5 estrelas`}>
                    {community.summary.average_rating.toLocaleString('pt-BR', { minimumFractionDigits: 1 })}
                  </Text>
                  <Text style={[styles.description, { color: cardPalette.muted, flexShrink: 1 }]}>
                    {community.summary.review_count.toLocaleString('pt-BR')} {community.summary.review_count === 1 ? 'avaliação' : 'avaliações'}
                  </Text>
                </View>
              ) : null}
            {community?.key === reviewKey && community?.failed ? (
              <Pressable accessibilityRole="button" onPress={() => setReviewRefresh(value => value + 1)}>
                <Text style={[styles.description, { color: cardPalette.accent }]}>Não foi possível carregar. Tentar novamente</Text>
              </Pressable>
            ) : community?.key === reviewKey && community?.reviews.length ? community.reviews.map((entry, index) => (
              <View key={`${entry.published_at}-${index}`} style={{ gap: 5 }}>
                {entry.author_name && <Text style={{ color: cardPalette.text, fontWeight: '600' }}>{entry.author_name}</Text>}
                <RatingStars rating={entry.rating} size={17} color={cardPalette.accent} />
                <Text style={{ color: cardPalette.muted }}>{new Date(entry.published_at).toLocaleDateString('pt-BR')}</Text>
                {entry.review ? <Text style={[styles.description, { color: cardPalette.text }]}>{entry.review}</Text> : null}
              </View>
            )) : (
              <Text style={[styles.description, { color: cardPalette.muted }]}>Carregando avaliações…</Text>
            )}
          </PaperSurface>
        ) : (
          <View style={styles.communityQuietFooter}>
            <Ionicons name="star-outline" size={14} color={palette.muted} accessible={false} />
            <Text style={[styles.communityQuietText, { color: palette.muted }]}>
              Ainda sem avaliações da comunidade
            </Text>
          </View>
        )}

      </FormScrollView>
        {isPreview && previewTargetStatus !== 'want-to-read' ? (
        <View style={[styles.previewFooter, { backgroundColor, paddingBottom: Math.max(insets.bottom, 14) }]}>
          <TactileActionButton
            icon="bookmark-outline"
            label="Quero ler"
            isNight={isNight}
            onPress={() => requestPreviewAdd('want-to-read')}
          />
        </View>
      ) : null}
      <TransitionModal
        sheet
        onRequestClose={() => setPageCountPromptVisible(false)}
        transparent
        visible={pageCountPromptVisible}
      >
        <View style={styles.modalOverlay}>
          <Pressable accessibilityLabel="Fechar" onPress={() => setPageCountPromptVisible(false)} style={StyleSheet.absoluteFill} />
          <View
            style={[
              styles.pageCountSheet,
              tactileReliefStyle(isNight, { borderColor: palette.border, flatShadow: true }),
              { backgroundColor: palette.surface, paddingBottom: Math.max(insets.bottom, 20) + 12 },
            ]}
          >
            <View style={styles.sheetGrabber} />
            <FormScrollView style={styles.pageCountScroll}>
              <Text style={[styles.sheetTitle, { color: palette.text }]}>Total de páginas</Text>
              <Text style={[styles.sheetDescription, { color: palette.muted }]}>{isPreview ? 'Informe o total desta edição para salvar o livro na sua estante.' : 'Informe o total desta edição para registrar sua leitura.'}</Text>
              <AppTextInput
                accessibilityLabel="Total de páginas do livro"
                autoFocus
                keyboardType="number-pad"
                maxLength={5}
                invalid={Boolean(pageCountError)}
                onChangeText={(value) => { setPageCountDraft(value); setPageCountError(''); }}
                onSubmitEditing={confirmPageCount}
                placeholder="Ex.: 320"
                placeholderTextColor={palette.muted}
                returnKeyType="done"
                style={[styles.pageCountPromptInput, { color: palette.text, backgroundColor: palette.surfaceStrong, borderColor: reading.inputBorder }]}
                value={pageCountDraft}
              />
              <FieldError isNight={palette.isDark} message={pageCountError} />
            </FormScrollView>
            <View style={styles.sheetActions}>
              <PrimaryButton
                tone="secondary"
                label="Cancelar"
                isNight={isNight}
                onPress={() => setPageCountPromptVisible(false)}
                style={styles.sheetCancelButton}
              />
              <PrimaryButton
                label="Continuar"
                isNight={isNight}
                backgroundColor={palette.fill}
                textColor={palette.actionText}
                onPress={confirmPageCount}
                style={styles.sheetConfirmButton}
              />
            </View>
          </View>
        </View>
      </TransitionModal>
      <LibrarySheet
        visible={statusSheetVisible}
        title="Estado da leitura"
        description="Escolha como acompanhar este livro na sua estante."
        onClose={() => setStatusSheetVisible(false)}
        onDismiss={() => {
          const action = pendingStatusAction.current;
          pendingStatusAction.current = undefined;
          if (action === 'complete') openCompletionConfirmation();
        }}
        backgroundColor={isNight ? darkTheme.bg : colors.cream}
        textColor={palette.text}
        mutedColor={palette.muted}
      >
        <View style={styles.statusSheetList}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setStatusSheetVisible(false);
              if (book.status === 'completed') reopenBook(book.id);
              if (!selectActiveBook(book.id)) {
                showAlert('Mesa cheia', 'A mesa comporta até três livros. Remova um livro da mesa antes de colocar outro.');
                return;
              }
              if (Platform.OS === 'ios') void Haptics.selectionAsync();
            }}
            style={({ pressed }) => [
              styles.statusSheetOption,
              tactileReliefStyle(isNight, {
                borderColor: isOnDesk ? palette.accent : palette.border,
                compact: true,
              }),
              {
                backgroundColor: isOnDesk ? (isNight ? darkTheme.selection : colors.sageSoft) : palette.surface,
              },
              pressed && styles.pressed,
            ]}
          >
            <View
              style={[
                styles.statusSheetIcon,
                { backgroundColor: palette.surfaceStrong },
              ]}
            >
              <Ionicons name="book" size={18} color={isOnDesk ? palette.accent : palette.text} />
            </View>
            <View style={styles.statusSheetCopy}>
              <Text style={[styles.statusSheetTitle, { color: palette.text }]}>Na mesa</Text>
              <Text style={[styles.statusSheetSubtitle, { color: palette.muted }]}>Em destaque para leitura ativa</Text>
            </View>
            {isOnDesk ? <Ionicons name="checkmark" size={18} color={palette.accent} /> : null}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setStatusSheetVisible(false);
              if (book.status === 'completed') {
                reopenBook(book.id);
              } else if (book.status === 'want-to-read') {
                if (selectActiveBook(book.id)) removeFromDesk(book.id);
              } else if (isOnDesk) {
                removeFromDesk(book.id);
              }
              if (Platform.OS === 'ios') void Haptics.selectionAsync();
            }}
            style={({ pressed }) => [
              styles.statusSheetOption,
              tactileReliefStyle(isNight, {
                borderColor: book.status === 'reading' && !isOnDesk ? palette.accent : palette.border,
                compact: true,
              }),
              {
                backgroundColor: book.status === 'reading' && !isOnDesk
                  ? (isNight ? darkTheme.selection : colors.sageSoft)
                  : palette.surface,
              },
              pressed && styles.pressed,
            ]}
          >
            <View
              style={[
                styles.statusSheetIcon,
                { backgroundColor: palette.surfaceStrong },
              ]}
            >
              <Ionicons name="book-outline" size={18} color={book.status === 'reading' && !isOnDesk ? palette.accent : palette.text} />
            </View>
            <View style={styles.statusSheetCopy}>
              <Text style={[styles.statusSheetTitle, { color: palette.text }]}>Lendo na biblioteca</Text>
              <Text style={[styles.statusSheetSubtitle, { color: palette.muted }]}>Mantém o progresso salvo na estante</Text>
            </View>
            {book.status === 'reading' && !isOnDesk ? <Ionicons name="checkmark" size={18} color={palette.accent} /> : null}
          </Pressable>

          {canComplete ? (
            <Pressable
              accessibilityRole="button"
              disabled={completionLocked}
              onPress={() => {
                pendingStatusAction.current = 'complete';
                setStatusSheetVisible(false);
              }}
              style={({ pressed }) => [
                styles.statusSheetOption,
                tactileReliefStyle(isNight, { borderColor: palette.border, compact: true }),
                { backgroundColor: palette.surface },
                pressed && styles.pressed,
              ]}
            >
              <View
                style={[
                  styles.statusSheetIcon,
                  { backgroundColor: isNight ? darkTheme.selection : colors.sageSoft },
                ]}
              >
                <Ionicons name="checkmark-circle-outline" size={18} color={palette.accent} />
              </View>
              <View style={styles.statusSheetCopy}>
                <Text style={[styles.statusSheetTitle, { color: palette.text }]}>Concluir leitura</Text>
                <Text style={[styles.statusSheetSubtitle, { color: palette.muted }]}>Registrar data e avaliação</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={palette.muted} />
            </Pressable>
          ) : null}
        </View>
      </LibrarySheet>
      {!isPreview && savedBook ? (
        <ShareBookJournalModal
          visible={journalShareVisible}
          book={savedBook}
          sessions={readingSessions}
          onClose={() => setJournalShareVisible(false)}
        />
      ) : null}
    </KeyboardAvoidingView>
  );
}

function BookOptionsMenu({
  isNight,
  palette,
  onEdit,
  onEditTotal,
  onRemove,
}: {
  isNight: boolean;
  palette: { text: string; surface: string; border: string };
  onEdit: () => void;
  onEditTotal: () => void;
  onRemove: () => void;
}) {
  const { colors, darkTheme } = useAppTheme();
  const styles = useStyles();
  const [androidIcons, setAndroidIcons] = useState<Partial<Record<BookMenuSymbol, MenuAction['image']>>>({});

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    void loadBookMenuAndroidIcons()
      .then(setAndroidIcons)
      .catch(() => {
        bookMenuAndroidIcons = undefined;
      });
  }, []);

  const iconFor = (symbol: BookMenuSymbol): MenuAction['image'] =>
    Platform.OS === 'android' ? androidIcons[symbol] : symbol;
  const dangerColor = isNight ? darkTheme.danger : colors.danger;

  const actions: MenuAction[] = [
    {
      id: 'edit',
      title: 'Editar ou escanear livro',
      image: iconFor('pencil'),
    },
    {
      id: 'total',
      title: 'Alterar total de páginas',
      image: iconFor('book.pages'),
    },
    {
      id: 'remove',
      title: 'Remover da biblioteca',
      image: iconFor('trash'),
      imageColor: dangerColor,
      attributes: { destructive: true },
    },
  ];

  return (
    <MenuView
      style={styles.menuTrigger}
      colorScheme={isNight ? 'dark' : 'light'}
      actions={actions}
      onPressAction={({ nativeEvent }) => {
        if (Platform.OS === 'ios') void Haptics.selectionAsync();
        if (nativeEvent.event === 'edit') onEdit();
        else if (nativeEvent.event === 'total') onEditTotal();
        else if (nativeEvent.event === 'remove') onRemove();
      }}
    >
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel="Mais opções do livro"
        style={[
          styles.roundButton,
          { backgroundColor: palette.surface },
          tactileReliefStyle(isNight, { borderColor: palette.border, compact: true }),
        ]}
      >
        <Ionicons color={palette.text} name="ellipsis-horizontal" size={20} accessible={false} />
      </View>
    </MenuView>
  );
}

function RoundButton({
  accessibilityLabel,
  icon,
  onPress,
  palette,
  destructive = false,
  accent = false,
  disabled = false,
}: {
  accessibilityLabel: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  palette: { text: string; surface: string; border: string; accent: string; isDark: boolean };
  destructive?: boolean;
  accent?: boolean;
  disabled?: boolean;
}) {
  const { colors, darkTheme } = useAppTheme();
  const styles = useStyles();
  const borderColor = accent ? palette.accent : palette.border;
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      disabled={disabled}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [
        styles.roundButton,
        {
          backgroundColor: accent ? (palette.isDark ? darkTheme.selection : colors.sageSoft) : palette.surface,
        },
        tactileReliefStyle(palette.isDark, { borderColor, compact: true }),
        disabled && styles.disabledButton,
        pressed && styles.pressed,
      ]}
    >
      <Ionicons
        color={
          destructive
            ? (palette.isDark ? darkTheme.danger : colors.danger)
            : accent
              ? palette.accent
              : palette.text
        }
        name={icon}
        size={20}
      />
    </Pressable>
  );
}

function BibliographicDetails({
  details,
  localPages,
  palette,
  withTopDivider = false,
}: {
  details: OpenLibraryBookDetails;
  localPages: number;
  palette: { text: string; muted: string; border: string; surfaceStrong: string };
  withTopDivider?: boolean;
}) {
  const styles = useStyles();
  const facts = [
    localPages > 0 ? ['Páginas', String(localPages)] : undefined,
    details.publishers.length ? ['Editora', details.publishers.join(', ')] : undefined,
    details.publishDate ? ['Edição', details.publishDate] : undefined,
    details.firstPublishDate ? ['Publicado originalmente', details.firstPublishDate] : undefined,
    details.editionPageCount && details.editionPageCount !== localPages
      ? ['Páginas nesta edição', String(details.editionPageCount)]
      : undefined,
    details.isbn ? ['ISBN', details.isbn] : undefined,
  ].filter((fact): fact is [string, string] => Boolean(fact));

  const subjects = [...new Set(details.subjects.filter(subject => !/^\w+:[\w-]+=/i.test(subject)))].slice(0, 4);
  if (!facts.length && !subjects.length) return null;
  return (
    <View style={[styles.metadata, withTopDivider && [styles.metadataDivider, { borderTopColor: palette.border }]]}>
      {facts.map(([label, value]) => (
        <View key={label} style={styles.metadataRow}>
          <Text style={[styles.metadataLabel, { color: palette.muted }]}>{label}</Text>
          <Text selectable style={[styles.metadataValue, { color: palette.text }]}>{value}</Text>
        </View>
      ))}
      {subjects.length ? (
        <View style={styles.metadataRow}>
          <Text style={[styles.metadataLabel, { color: palette.muted }]}>Assuntos</Text>
          <Text selectable style={[styles.metadataValue, { color: palette.text }]}>{subjects.join(' · ')}</Text>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeThemeStyles(({ colors }) => StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: 14, paddingHorizontal: 16 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52 },
  menuTrigger: { width: controls.iconButton.width, height: controls.iconButton.height },
  roundButton: { width: controls.iconButton.width, height: controls.iconButton.height, borderRadius: 14, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  spineSlot: { borderRadius: 6, borderCurve: 'continuous', overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 18, paddingHorizontal: 4, paddingVertical: 6 },
  heroStacked: { flexDirection: 'column', alignItems: 'center' },
  heroCopy: { flex: 1, minWidth: 0, gap: 9 },
  heroCopyStacked: { alignSelf: 'stretch', flex: 0, alignItems: 'center' },
  coverTrigger: { borderRadius: radii.small, overflow: 'hidden' },
  coverHint: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(24, 19, 16, 0.45)', alignItems: 'center', justifyContent: 'center', gap: 7 },
  coverHintText: { color: colors.white, fontSize: 13, fontWeight: '600' },
  cover: { width: 150, height: 225, borderRadius: radii.small, borderCurve: 'continuous', justifyContent: 'center' },
  coverFallback: { margin: 14, padding: 10, backgroundColor: colors.paper, borderRadius: 4 },
  coverTitle: { color: colors.ink, fontFamily: typography.editorial, fontSize: 17, textAlign: 'center' },
  title: { fontFamily: typography.editorial, fontSize: 25, lineHeight: 31 },
  authorLinks: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  authorLinksCentered: { justifyContent: 'center' },
  authorLinkButton: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 2 },
  author: { fontSize: 14.5, lineHeight: 20, fontWeight: '600', textDecorationLine: 'underline', flexShrink: 1 },
  bookStatus: { alignSelf: 'flex-start', maxWidth: '100%', justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6, paddingHorizontal: 11, borderRadius: 12, borderCurve: 'continuous' },
  bookStatusText: { fontSize: 12.5, fontWeight: '600', lineHeight: 17, flexShrink: 1 },
  readingActions: { gap: 8 },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  disabledButton: { opacity: 0.55 },
  pressed: controls.buttonPressed,
  progressCard: { gap: 10, paddingHorizontal: 16, paddingVertical: 14 },
  collectionCard: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  journalCard: {
    padding: 15,
    gap: 12,
  },
  journalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  journalIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  journalHeaderCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  journalSubtitle: {
    fontSize: 12.5,
    lineHeight: 17,
    fontVariant: ['tabular-nums'],
  },
  journalNotePreview: {
    borderRadius: 14,
    padding: 12,
    gap: 6,
  },
  journalPreviewMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  journalNoteTitle: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
  },
  journalNotePage: {
    fontSize: 11.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  journalNoteBody: {
    fontFamily: typography.editorial,
    fontSize: 16.5,
    lineHeight: 22,
  },
  journalSessionPreview: {
    borderRadius: 14,
    borderCurve: 'continuous',
    padding: 12,
    gap: 5,
  },
  journalSessionTitle: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
  },
  journalSessionMeta: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  journalQuotePreview: {
    fontSize: 13,
    lineHeight: 18,
    fontStyle: 'italic',
  },
  journalFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 11,
    gap: 10,
  },
  journalFooterAction: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 28,
  },
  journalFooterLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  journalFooterDivider: {
    width: StyleSheet.hairlineWidth,
    height: 16,
  },
  collectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  collectionMiniCovers: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 2,
  },
  collectionMiniCoverItem: {
    width: 30,
    height: 44,
    borderRadius: 5,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  collectionMiniCoverImage: {
    width: '100%',
    height: '100%',
  },
  collectionIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 11,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  collectionCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  collectionTitle: {
    fontFamily: typography.editorial,
    fontSize: 17,
    lineHeight: 22,
  },
  collectionSubtitle: {
    fontSize: 12.5,
    lineHeight: 17,
    fontVariant: ['tabular-nums'],
  },
  progressHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, minHeight: 28 },
  progressPercent: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  progressTrack: { height: 5, overflow: 'hidden', borderRadius: radii.full },
  progressFill: { height: '100%', borderRadius: radii.full },
  pageInputGroup: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  pageInput: { minWidth: 48, paddingHorizontal: 5, paddingVertical: 2, borderBottomWidth: 1, fontSize: 16, fontWeight: '700', textAlign: 'right', fontVariant: ['tabular-nums'] },
  pageTotal: { fontSize: 13 },
  pageDisplayTrigger: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 32 },
  pageCount: { fontSize: 14.5, fontWeight: '600', fontVariant: ['tabular-nums'] },
  progressCompactBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  completionDateLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  completionDateText: { flexShrink: 1, fontSize: 12 },
  totalEditor: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  totalInput: { ...controls.input, flex: 1 },
  totalSaveButton: { minHeight: controls.iconButton.height, justifyContent: 'center', paddingHorizontal: 12 },
  totalCancelButton: { minHeight: controls.iconButton.height, justifyContent: 'center', paddingHorizontal: 4 },
  totalSaveLabel: { fontSize: 14, fontWeight: '600' },
  communitySummary: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  communityQuietFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  communityQuietText: {
    fontSize: 12.5,
  },
  ratingSection: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  synopsisBlock: { gap: 6 },
  synopsisToggle: { fontSize: 13.5, fontWeight: '600' },
  synopsisSkeleton: { height: 64, justifyContent: 'space-around' },
  synopsisSkeletonLine: { height: 9, borderRadius: 5 },
  sectionTitle: { fontFamily: typography.editorial, fontSize: 19, lineHeight: 25 },
  starTouch: { minWidth: 28, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  sectionCard: { gap: 12, padding: 16 },
  description: { fontSize: 14, lineHeight: 22 },
  metadata: { gap: 10 },
  metadataDivider: { paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  metadataRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  metadataLabel: { width: 108, fontSize: 13, fontWeight: '500' },
  metadataValue: { flex: 1, fontSize: 13.5, lineHeight: 19 },
  subjects: { gap: 8, paddingTop: 2 },
  subjectList: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  subjectPill: { alignItems: 'center', justifyContent: 'center', maxWidth: '100%', paddingHorizontal: 9, paddingVertical: 4, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, borderCurve: 'continuous' },
  subjectText: { textAlign: 'center', fontSize: 12, lineHeight: 16, flexShrink: 1 },
  reviewButton: { ...controls.button, flexDirection: 'row', gap: 9 },
  reviewButtonText: { ...controls.buttonText, flex: 1 },
  amazonInlineLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  amazonInlineText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
  },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20, 14, 12, 0.44)' },
  modalKeyboard: { flex: 1, justifyContent: 'flex-end' },
  sheetGrabber: { width: 44, height: 5, alignSelf: 'center', marginBottom: 16, borderRadius: 3, backgroundColor: 'rgba(120, 108, 98, 0.36)' },
  pageCountScroll: { flexGrow: 0, flexShrink: 1 },
  pageCountSheet: { maxHeight: '100%', paddingHorizontal: 22, paddingTop: 10, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderCurve: 'continuous' },
  pageCountPromptInput: { ...controls.input, minHeight: 52, marginBottom: 4 },
  previewFooter: { paddingHorizontal: 22, paddingTop: 10 },
  sheetTitle: { marginBottom: 6, color: colors.ink, fontFamily: typography.editorial, fontSize: 25, fontWeight: '600', lineHeight: 32 },
  sheetDescription: { marginBottom: 18, color: colors.muted, fontSize: 14, lineHeight: 20 },
  sheetActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  sheetCancelButton: { flex: 1 },
  sheetConfirmButton: { flex: 1.3 },
  unavailable: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20, padding: 24 },
  unavailableTitle: { fontFamily: typography.editorial, fontSize: 24 },
  secondaryAction: { ...controls.button, backgroundColor: colors.paper },
  secondaryActionLabel: { ...controls.buttonText, color: colors.ink },
  statusSheetList: { gap: 10 },
  statusSheetOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 13,
    borderRadius: 18,
  },
  statusSheetIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusSheetCopy: { flex: 1, gap: 2 },
  statusSheetTitle: { fontSize: 15, fontWeight: '600', lineHeight: 20 },
  statusSheetSubtitle: { fontSize: 12, lineHeight: 16 },
}));
