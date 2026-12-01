import { localDateKey } from '@/src/utils/reading-days';
import { BookReviewSheet } from '@/src/components/book-review-sheet';
import { ReviewAudience } from '@/src/components/review-audience';
import { useAuth } from '@/src/providers/auth-provider';
import { BookModelPreview } from '@/src/components/book-model-preview';
import { BookRatingBreakdown, RatingStars } from '@/src/components/book-rating';
import { type BookCategoryRatings } from '@/src/utils/book-rating';
import { FormScrollView } from '@/src/components/form-scroll-view';
import { TransitionModal } from '@/src/components/transition-modal';
import { AppTextInput, FieldError } from '@/src/components/app-text-input';
import { showAlert } from '@/src/components/app-dialog';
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
import { resolveAmbience } from '@/src/types/ambience';
import { GENRES, genresFromSubjects, suggestedGenres, type Genre } from '@/src/utils/sticker-rewards';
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
import { controls, colors, darkTheme, radii, typography } from '@/src/theme';
import type { Book, BookCollection, BookSearchResult, BookSeriesMembership } from '@/src/types/book';

const pageLimit = 99_999;
const amazonAssociateTag = process.env.EXPO_PUBLIC_AMAZON_ASSOCIATE_TAG?.trim();

const amazonSearchUrlForBook = (book: Pick<Book, 'title' | 'author' | 'isbn'>) => {
  if (!amazonAssociateTag) return undefined;

  const normalizedIsbn = book.isbn?.trim();
  const searchQuery = normalizedIsbn && isValidIsbn(normalizedIsbn)
    ? normalizeIsbn(normalizedIsbn)
    : [book.title, book.author === 'Autor desconhecido' ? undefined : book.author].filter(Boolean).join(' ');

  return `https://www.amazon.com.br/s?k=${encodeURIComponent(searchQuery)}&tag=${encodeURIComponent(amazonAssociateTag)}`;
};

export default function BookProgressPage() {
  const params = useLocalSearchParams<{
    bookId?: string | string[];
    complete?: string;
    preview?: string | string[];
    from?: string | string[];
    shelfId?: string | string[];
    status?: string | string[];
    workKey?: string | string[];
    title?: string | string[];
    author?: string | string[];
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
  }, [previewRequested, previewWorkKey, previewTitle, previewAuthor, previewPages, params.coverId, params.firstPublishYear, params.editionKey, params.googleVolumeId, params.locale, params.coverUrl, params.isbn]);
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const stackedHero = width < 360 || fontScale > 1.2;
  const books = useLibraryStore((state) => state.books);
  const deskBookIds = useLibraryStore((state) => state.deskBookIds);
  const completingBookId = useLibraryStore((state) => state.completingBookId);
  const activeReadingTimer = useLibraryStore((state) => state.activeReadingTimer);
  const selectActiveBook = useLibraryStore((state) => state.selectActiveBook);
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
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);
  const isNight = resolveAmbience(ambienceMode) === 'night';
  const savedBook = books.find((item) => item.id === bookId)
    ?? (previewResult ? books.find((item) => item.openLibraryWorkKey === previewResult.workKey) : undefined);
  const previewBook = useMemo<Book | undefined>(() => previewResult && !savedBook ? {
    id: previewResult.workKey,
    source: 'open-library',
    openLibraryWorkKey: previewResult.workKey,
    openLibraryEditionKey: previewResult.editionKey,
    coverId: previewResult.coverId,
    coverUrl: previewResult.coverUrl,
    isbn: previewResult.isbn,
    firstPublishYear: previewResult.firstPublishYear,
    title: previewResult.title,
    author: previewResult.author,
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
  const { user } = useAuth();
  const [completionDate, setCompletionDate] = useState(() => localDateKey(new Date()));
  const [completionGenres, setCompletionGenres] = useState<Genre[]>([]);
  const [reviewPublic, setReviewPublic] = useState(true);
  const [completionConfirmationVisible, setCompletionConfirmationVisible] = useState(params.complete === '1' && savedBook?.status === 'reading');
  const workKey = bookDetailsLookup?.workKey;
  const isbn = bookDetailsLookup?.isbn ?? bookForLookup?.isbn;
  const reviewKey = resolveCommunityReviewKey({ workKey, isbn });
  const [community, setCommunity] = useState<{
    key: string; reviews: { rating: number; review: string | null; published_at: string }[];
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
  const [reviewDraft, setReviewDraft] = useState(params.complete === '1' && !isRereading ? savedBook?.notes ?? '' : '');
  const [expandedSynopsisId, setExpandedSynopsisId] = useState<string>();
  const [categoryRatings, setCategoryRatings] = useState<BookCategoryRatings>(params.complete === '1' && !isRereading ? savedBook?.categoryRatings ?? {} : {});
  const [completionRatingDraft, setCompletionRatingDraft] = useState(params.complete === '1' && !isRereading ? savedBook?.rating : undefined);
  const [pageCountPromptVisible, setPageCountPromptVisible] = useState(false);
  const [pageCountDraft, setPageCountDraft] = useState('');
  const [pageCountError, setPageCountError] = useState('');
  const [pendingPreviewAction, setPendingPreviewAction] = useState<'reading' | 'want-to-read'>('reading');
  const [previewPagesOverride, setPreviewPagesOverride] = useState<number>();
  const [statusSheetVisible, setStatusSheetVisible] = useState(false);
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
  const isReading = book.status === 'reading';
  const canComplete = book.status !== 'completed' && book.status !== 'completing';
  const requestedShelfId = param(params.shelfId);

  const saveCatalogPreview = (status: 'reading' | 'want-to-read' | 'completed', totalPages: number, notes?: string, rating?: number, categories?: BookCategoryRatings, date?: string, genres?: Genre[]) => {
    if (!previewResult) return;
    addOpenLibraryBook({ ...previewResult, totalPages }, {
      status,
      shelfId: status !== 'completed' && requestedShelfId ? requestedShelfId : undefined,
      notes,
      rating,
      categoryRatings: categories,
      date,
      genres,
    });
    const saved = useLibraryStore.getState().books.find((item) => item.id === previewResult.workKey);
    if (saved) {
      if (Platform.OS === 'ios') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (param(params.from) === 'onboarding') {
        router.dismissTo('/onboarding');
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
    setPreviewPagesOverride(totalPages);
    setPageCountPromptVisible(false);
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
    setReviewPublic(true);
    setCompletionDate(localDateKey(new Date()));
    const confirmed = book.genresConfirmed ? book.genres ?? [] : [
      ...new Set([...suggestedGenres(book), ...genresFromSubjects(details?.subjects ?? [])]),
    ];
    setCompletionGenres(confirmed);
    setReviewDraft(isRereading ? '' : book.notes ?? '');
    setCompletionRatingDraft(isRereading ? undefined : book.rating);
    setCategoryRatings(isRereading ? {} : book.categoryRatings ?? {});
    setPageCountDraft('');
    setPageCountError('');
    setCompletionConfirmationVisible(true);
  };

  const confirmCompletion = () => {
    if (!canComplete || completionLocked || !completionRatingDraft) return;
    const syncVisibility = async () => {
      if (!supabase || !user || !reviewKey) return;
      const client = supabase;
      try {
        const { data: { session } } = await client.auth.getSession();
        if (session?.user.id !== user.id) throw new Error('Sessão indisponível');
        const reviews = client.from('community_book_reviews');
        const { error } = reviewPublic
          ? await reviews.upsert({
            user_id: user.id,
            book_key: reviewKey,
            rating: completionRatingDraft,
            review: reviewDraft.trim().slice(0, 2000) || null,
            published_at: new Date().toISOString(),
          }, { onConflict: 'user_id,book_key' })
          : await reviews.delete().eq('user_id', user.id).eq('book_key', reviewKey);
        if (error) throw error;
        setReviewRefresh(value => value + 1);
      } catch {
        showAlert('Leitura concluída', reviewPublic
          ? 'A avaliação foi salva no livro. Você pode tentar publicá-la nos detalhes.'
          : 'A avaliação foi salva no livro. Se havia uma versão pública, confira se ela ainda aparece nos detalhes.');
      }
    };
    Keyboard.dismiss();
    if (isPreview) {
      const totalPages = book.totalPages || Number(pageCountDraft.trim());
      if (!Number.isInteger(totalPages) || totalPages < 1 || totalPages > pageLimit) {
        setPageCountError(`Informe um número entre 1 e ${pageLimit.toLocaleString('pt-BR')}.`);
        return;
      }
      saveCatalogPreview('completed', totalPages, reviewDraft, completionRatingDraft, categoryRatings, completionDate, completionGenres);
      void syncVisibility();
      setCompletionConfirmationVisible(false);
      return;
    }
    if (book.status === 'want-to-read') {
      completeBook(book.id, { notes: reviewDraft, rating: completionRatingDraft, categoryRatings, date: completionDate, genres: completionGenres });
      void syncVisibility();
      setCompletionConfirmationVisible(false);
      router.back();
      return;
    }
    updateOpinion(book.id, { notes: reviewDraft.trim(), rating: completionRatingDraft, categoryRatings });
    setBookGenres(book.id, completionGenres);
    setCompletionConfirmationVisible(false);
    if (Platform.OS === 'ios') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
    setTimeout(() => {
      requestCompletion(book.id, completionDate);
      if (useLibraryStore.getState().completingBookId === book.id) void syncVisibility();
    }, 180);
  };

  const commitPage = (value = pageDraft ?? String(book.currentPage)) => {
    const parsed = Number(value.trim());
    if (Number.isInteger(parsed)) updateProgress(book.id, Math.min(book.totalPages, Math.max(0, parsed)));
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
          <RoundButton accessibilityLabel="Voltar" icon="chevron-back" onPress={() => router.back()} palette={palette} />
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
              <RoundButton accessibilityLabel="Editar livro" icon="create-outline"
                onPress={() => router.push({ pathname: '/book-scanner', params: { bookId: book.id } })} palette={palette} />
              <RoundButton accessibilityLabel="Remover da biblioteca" icon="trash-outline" onPress={confirmRemove} palette={palette} destructive />
            </View>
          ) : <View style={styles.menuTrigger} />}
        </View>

        <View style={[styles.hero, stackedHero && styles.heroStacked]}>
          <View style={{ flexDirection: 'row', gap: 5 }}>
            {!isPreview && <Pressable accessibilityRole="button" accessibilityLabel={spineUri ? 'Editar lombada' : 'Adicionar lombada'}
              accessibilityHint={spineUri ? 'Mantenha pressionado para ampliar a lombada' : undefined}
              onLongPress={spineUri ? () => setInspectingSpine(true) : undefined}
              hitSlop={8} onPress={() => router.push({ pathname: '/book-scanner', params: { bookId: book.id, face: 'spine' } })}
              style={{ width: spineUri && spineAspect?.uri === spineUri ? Math.min(42, Math.max(12, 225 * spineAspect.ratio)) : 26, borderRadius: 5, borderWidth: spineUri ? 0 : 1, borderStyle: 'dashed',
                borderColor: palette.muted, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' }}>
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
            <Text selectable style={[styles.author, { color: palette.muted }]}>{book.author}</Text>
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
                {
                  backgroundColor: book.status === 'completed'
                    ? (isNight ? '#304337' : '#dceadf')
                    : isOnDesk ? (isNight ? '#383e50' : '#e2e8f5')
                      : book.status === 'want-to-read' ? (isNight ? '#463927' : '#f1e5cd') : palette.surface,
                },
                !isPreview && pressed && styles.pressed,
              ]}
            >
              <Ionicons color={palette.text}
                name={book.status === 'completed' ? 'checkmark' : isOnDesk ? 'book' : book.status === 'want-to-read' ? 'bookmark-outline' : 'book-outline'}
                size={13} />
              <Text numberOfLines={1} style={[styles.bookStatusText, { color: palette.text }]}>
                {isPreview ? 'Catálogo' : book.status === 'completed' ? 'Concluído'
                  : isOnDesk ? 'Na mesa' : book.status === 'want-to-read' ? 'Quero ler' : 'Na biblioteca'}
              </Text>
              {!isPreview ? (
                <Ionicons color={palette.muted} name="chevron-down" size={11} accessible={false} />
              ) : null}
            </Pressable>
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

        <View style={styles.readingActions}>
          {book.status !== 'completed' && <Pressable
            accessibilityRole="button"
            disabled={completionLocked}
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
              if (!selectActiveBook(book.id)) {
                showAlert('Mesa cheia', 'A mesa comporta até três livros. Remova um livro da mesa antes de começar outro.');
                return;
              }
              if (startReadingTimer(book.id)) router.replace('/reading-timer');
            }}
            style={({ pressed }) => [
              styles.startButton,
              { backgroundColor: palette.fill },
              completionLocked && styles.disabledButton,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons color={palette.actionText} name={isPreview ? 'add' : 'play'} size={17} />
            <Text style={[styles.startButtonText, { color: palette.actionText }]}>
              {isPreview ? previewTargetStatus === 'want-to-read' ? 'Adicionar à lista' : 'Adicionar livro'
                  : activeReadingTimer ? 'Retomar sessão'
                    : isOnDesk ? 'Continuar leitura' : 'Começar leitura'}
            </Text>
          </Pressable>}
          {!isPreview && <View style={styles.actionRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => book.status === 'completed'
                ? router.push({ pathname: '/book-journal', params: { bookId: book.id } })
                : openReadingLog()}
              style={({ pressed }) => [styles.startButton, styles.registerButton, {
                backgroundColor: isNight ? darkTheme.selection : colors.sageSoft,
              }, pressed && styles.pressed]}
            >
              <Ionicons name={book.status === 'completed' ? 'reader-outline' : 'create-outline'} color={palette.accent} size={18} accessible={false} />
              <Text style={[styles.startButtonText, { color: palette.accent }]}>{book.status === 'completed' ? 'Ver diário' : 'Registrar leitura'}</Text>
            </Pressable>
            {book.status !== 'completed' && (
              <Pressable
                accessibilityLabel="Ver diário do livro"
                accessibilityRole="button"
                onPress={() => router.push({ pathname: '/book-journal', params: { bookId: book.id } })}
                style={({ pressed }) => [
                  styles.journalPillButton,
                  { borderColor: palette.border, backgroundColor: palette.surface },
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons color={palette.text} name="reader-outline" size={17} accessible={false} />
                <Text style={[styles.journalPillText, { color: palette.text }]}>Diário</Text>
              </Pressable>
            )}
          </View>}
        </View>

        {activeSeriesMembership ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Ver coleção ${activeSeriesMembership.title}`}
            onPress={openBookCollection}
            style={({ pressed }) => [
              styles.collectionCard,
              {
                backgroundColor: cardPalette.surface,
                borderColor: cardPalette.border,
              },
              pressed && styles.pressed,
            ]}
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
                  <Ionicons color={cardPalette.accent} name="albums-outline" size={19} accessible={false} />
                </View>
              )}

              <View style={styles.collectionCopy}>
                <View style={styles.collectionBadgeRow}>
                  <Text style={[styles.collectionEyebrow, { color: cardPalette.accent }]}>
                    Coleção
                  </Text>
                  {activeSeriesMembership.position ? (
                    <View
                      style={[
                        styles.collectionPositionBadge,
                        { backgroundColor: isNight ? darkTheme.selection : colors.sageSoft },
                      ]}
                    >
                      <Text style={[styles.collectionPositionText, { color: cardPalette.accent }]}>
                        {activeSeriesMembership.totalBooks
                          ? `Livro ${activeSeriesMembership.position} de ${activeSeriesMembership.totalBooks}`
                          : `Livro ${activeSeriesMembership.position}`}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text numberOfLines={1} style={[styles.collectionTitle, { color: cardPalette.text }]}>
                  {activeSeriesMembership.title}
                </Text>
                <Text numberOfLines={1} style={[styles.collectionSubtitle, { color: cardPalette.muted }]}>
                  {collectionProgress
                    ? `${collectionProgress.completedCount}/${collectionProgress.totalBooks} concluídos · ${collectionProgress.inLibraryCount} no acervo`
                    : 'Ver ordem de leitura da série'}
                </Text>
              </View>

              <View
                style={[
                  styles.collectionActionPill,
                  { backgroundColor: isNight ? darkTheme.selection : colors.sageSoft },
                ]}
              >
                <Ionicons color={cardPalette.accent} name="chevron-forward" size={17} accessible={false} />
              </View>
            </View>
          </Pressable>
        ) : null}

        <View style={[styles.progressCard, { backgroundColor: cardPalette.surface, borderColor: cardPalette.border }]}>
          <View style={styles.progressHeading}>
            <Text style={[styles.sectionLabel, { color: cardPalette.muted }]}>Progresso</Text>
            <Text style={[styles.progressPercent, { color: cardPalette.text }]}>{Math.round(progress * 100)}%</Text>
          </View>
          <View accessible accessibilityRole="progressbar" accessibilityLabel="Progresso da leitura" accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }} style={[styles.progressTrack, { backgroundColor: cardPalette.surfaceStrong }]}>
            <View style={[styles.progressFill, { backgroundColor: cardPalette.accent, width: `${progress * 100}%` }]} />
          </View>
          {isReading && !isPreview ? (
            <View style={styles.progressActions}>
              {editingProgress ? (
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
                    style={[styles.pageInput, { color: cardPalette.text, borderColor: cardPalette.border }]}
                    value={pageDraft ?? String(book.currentPage)}
                  />
                  <Text style={[styles.pageTotal, { color: cardPalette.muted }]}>/ {book.totalPages} páginas</Text>
                  <Pressable accessibilityLabel="Corrigir página" accessibilityRole="button" onPress={() => commitPage()} style={styles.progressIconButton}>
                    <Ionicons color={cardPalette.text} name="checkmark" size={19} />
                  </Pressable>
                  <Pressable accessibilityLabel="Cancelar edição do progresso" accessibilityRole="button" onPress={() => { setPageDraft(undefined); setEditingProgress(false); }} style={styles.progressIconButton}>
                    <Ionicons color={cardPalette.muted} name="close" size={19} />
                  </Pressable>
                </View>
              ) : (
                <View style={styles.pageDisplayRow}>
                  <Text style={[styles.pageCount, { color: cardPalette.text }]}>
                    {book.currentPage} <Text style={{ color: cardPalette.muted, fontWeight: '400' }}>/ {book.totalPages} páginas</Text>
                  </Text>
                  <Pressable
                    accessibilityLabel="Corrigir página"
                    accessibilityRole="button"
                    onPress={() => { setPageDraft(String(book.currentPage)); setEditingProgress(true); }}
                    style={styles.progressIconButton}
                  >
                    <Ionicons color={cardPalette.muted} name="create-outline" size={19} />
                  </Pressable>
                </View>
              )}
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setTotalError('');
                  setTotalDraft(String(book.totalPages));
                  setEditingTotal((value) => !value);
                }}
                style={styles.textAction}
              >
                <Text style={[styles.textActionLabel, { color: cardPalette.muted }]}>Editar total</Text>
              </Pressable>
            </View>
          ) : book.status === 'completed' ? (
            <Text style={[styles.completedLabel, { color: cardPalette.text }]}>Leitura concluída · {book.totalPages} páginas</Text>
          ) : <Text style={[styles.completedLabel, { color: cardPalette.muted }]}>{book.totalPages > 0 ? `0 / ${book.totalPages} páginas` : 'Total de páginas não informado'}</Text>}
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
                  style={[styles.totalInput, { borderColor: cardPalette.border, color: cardPalette.text }]}
                  value={totalDraft}
                />
                <Pressable accessibilityRole="button" onPress={saveTotalPages} style={styles.totalSaveButton}>
                  <Text style={[styles.totalSaveLabel, { color: cardPalette.text }]}>Salvar</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => setEditingTotal(false)} style={styles.totalCancelButton}>
                  <Text style={[styles.totalSaveLabel, { color: cardPalette.muted }]}>Cancelar</Text>
                </Pressable>
              </View>
              <FieldError isNight={palette.isDark} message={totalError} />
            </View>
          ) : null}
        </View>

        {amazonSearchUrl ? (
          <View style={[styles.sectionCard, { backgroundColor: cardPalette.surface, borderColor: cardPalette.border }]}>
            <Pressable
              accessibilityLabel={`Ver opções de ${book.title} na Amazon`}
              accessibilityRole="link"
              onPress={openAmazonBook}
              style={({ pressed }) => [styles.amazonButton, pressed && styles.pressed]}
            >
              <FontAwesome name="amazon" size={23} color={colors.ink} accessible={false} />
              <Text style={styles.amazonButtonText}>Ver opções na Amazon</Text>
              <Ionicons color={colors.ink} name="open-outline" size={17} accessible={false} />
            </Pressable>
            <Text style={[styles.amazonCaption, { color: cardPalette.muted }]}>Encontre este livro na Amazon.</Text>
          </View>
        ) : null}

        {modelVisible && <BookModelPreview book={book} visible={modelVisible} onClose={() => setModelVisible(false)} />}
        {!isPreview && book.status === 'completed' ? <View style={[styles.sectionCard, { backgroundColor: cardPalette.surface, borderColor: cardPalette.border }]}>
          <View style={styles.ratingSection}>
            <Text style={[styles.sectionTitle, { color: cardPalette.text }]}>Sua avaliação</Text>
            {book.rating ? <RatingStars rating={book.rating} color={cardPalette.accent} /> : null}
          </View>
          <BookRatingBreakdown book={book} isNight={isNight} />
          {book.notes?.trim() ? <Text selectable style={[styles.description, { color: cardPalette.muted }]}>{book.notes.trim()}</Text> : null}
          <Pressable accessibilityRole="button"
            onPress={() => router.push({ pathname: '/book-completion-activity', params: {
              bookId: book.id, completionId: book.completions?.at(-1)?.id, edit: '1',
            } })}
            style={({ pressed }) => [styles.reviewButton, { backgroundColor: cardPalette.surfaceStrong }, pressed && styles.pressed]}>
            <Ionicons name="create-outline" size={19} color={cardPalette.accent} />
            <Text style={[styles.reviewButtonText, { color: cardPalette.accent }]}>Editar avaliação</Text>
            <Ionicons name="chevron-forward" size={17} color={cardPalette.accent} />
          </Pressable>
        </View> : null}

        {metadataKey ? (
          <View style={[styles.sectionCard, { backgroundColor: cardPalette.surface, borderColor: cardPalette.border }]}>
            {details?.description ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={synopsisExpanded ? 'Recolher sinopse' : 'Expandir sinopse'}
                accessibilityState={{ expanded: synopsisExpanded }}
                onPress={() => setExpandedSynopsisId(synopsisExpanded ? undefined : book.id)}
                style={({ pressed }) => [styles.synopsisHeading, pressed && styles.pressed]}
              >
                <Text style={[styles.sectionTitle, { color: cardPalette.text }]}>Sobre o livro</Text>
                <Ionicons name={synopsisExpanded ? 'chevron-up' : 'chevron-down'} size={20} color={cardPalette.text} />
              </Pressable>
            ) : <View style={styles.synopsisHeading}><Text style={[styles.sectionTitle, { color: cardPalette.text }]}>Sobre o livro</Text></View>}
            <View style={!synopsisExpanded && styles.synopsisPreview}>
              {details?.description ? (
                <Text selectable numberOfLines={synopsisExpanded ? undefined : 4} style={[styles.description, { color: cardPalette.muted }]}>{details.description}</Text>
              ) : metadataLoading ? (
                <View accessibilityLabel="Carregando sinopse" accessibilityState={{ busy: true }} accessible style={styles.synopsisSkeleton}>
                  {(['100%', '94%', '98%', '65%'] as const).map(width => (
                    <View key={width} style={[styles.synopsisSkeletonLine, { width, backgroundColor: cardPalette.surfaceStrong }]} />
                  ))}
                </View>
              ) : metadataFailed ? (
                <Pressable accessibilityRole="button" onPress={() => setReloadMetadata((value) => value + 1)}>
                  <Text style={[styles.description, { color: cardPalette.muted }]}>Não foi possível carregar os dados. Tentar novamente</Text>
                </Pressable>
              ) : (
                <Text style={[styles.description, { color: cardPalette.muted }]}>Sinopse indisponível na Open Library.</Text>
              )}
            </View>
          </View>
        ) : null}

        {book.totalPages > 0 || book.firstPublishYear || book.isbn || hasBibliographicDetails ? (
          <View style={[styles.sectionCard, { backgroundColor: cardPalette.surface, borderColor: cardPalette.border }]}>
            <Text style={[styles.sectionTitle, { color: cardPalette.text }]}>Informações</Text>
            <BibliographicDetails details={details ?? { subjects: [], publishers: [], firstPublishDate: book.firstPublishYear?.toString(), isbn: book.isbn }} localPages={book.totalPages} palette={cardPalette} />
          </View>
        ) : null}

        <View style={[styles.sectionCard, { backgroundColor: cardPalette.surface, borderColor: cardPalette.border }]}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: cardPalette.text }]}>Avaliações da comunidade</Text>
          {community?.key === reviewKey && !community?.failed && community?.summary
            && community.summary.average_rating !== null ? (
              <View style={[styles.communitySummary]}>
                <Ionicons name="star" size={21} color={cardPalette.accent} />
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
              <View accessible accessibilityLabel={`${entry.rating} de 5 estrelas`} style={styles.ratingRow}>
                {[1, 2, 3, 4, 5].map(value => (
                  <Ionicons key={value} name={value <= entry.rating ? 'star' : 'star-outline'}
                    color={value <= entry.rating ? cardPalette.accent : cardPalette.muted} size={17} />
                ))}
              </View>
              <Text style={{ color: cardPalette.muted }}>{new Date(entry.published_at).toLocaleDateString('pt-BR')}</Text>
              {entry.review ? <Text style={[styles.description, { color: cardPalette.text }]}>{entry.review}</Text> : null}
            </View>
          )) : supabase && reviewKey && community?.key !== reviewKey ? (
            <Text style={[styles.description, { color: cardPalette.muted }]}>Carregando avaliações…</Text>
          ) : (
            <View style={styles.communityEmpty}>
              <View style={[styles.communityEmptyIcon, { backgroundColor: cardPalette.surfaceStrong }]}>
                <Ionicons name="star-outline" size={26} color={cardPalette.accent} />
              </View>
              <Text style={[styles.communityEmptyTitle, { color: cardPalette.text }]}>Ainda sem avaliações</Text>
              {!reviewKey && <Text style={[styles.description, { color: cardPalette.muted, textAlign: 'center' }]}>
                Disponível para livros do catálogo ou com ISBN.
              </Text>}
            </View>
          )}

        </View>

      </FormScrollView>
        {isPreview && previewTargetStatus !== 'want-to-read' ? (
        <View style={[styles.previewFooter, { backgroundColor, paddingBottom: Math.max(insets.bottom, 14) }]}>
          <Pressable accessibilityRole="button" onPress={() => requestPreviewAdd('want-to-read')} style={({ pressed }) => [styles.wantToReadButton, { borderColor: palette.border }, pressed && styles.pressed]}>
            <Ionicons color={palette.text} name="bookmark-outline" size={18} />
            <Text style={[styles.wantToReadLabel, { color: palette.text }]}>Quero ler</Text>
          </Pressable>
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
          <View style={[styles.pageCountSheet, { backgroundColor: palette.surface, paddingBottom: Math.max(insets.bottom, 20) + 12 }]}>
            <View style={styles.sheetGrabber} />
            <FormScrollView style={styles.pageCountScroll}>
              <Text style={[styles.sheetTitle, { color: palette.text }]}>Total de páginas</Text>
              <Text style={[styles.sheetDescription, { color: palette.muted }]}>Informe o total desta edição para salvar o livro na sua estante.</Text>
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
                style={[styles.pageCountPromptInput, { color: palette.text, backgroundColor: palette.surfaceStrong, borderColor: palette.border }]}
                value={pageCountDraft}
              />
              <FieldError isNight={palette.isDark} message={pageCountError} />
            </FormScrollView>
            <View style={styles.sheetActions}>
              <Pressable accessibilityRole="button" onPress={() => setPageCountPromptVisible(false)} style={({ pressed }) => [styles.sheetCancelButton, pressed && styles.pressed]}>
                <Text style={[styles.sheetCancelLabel, { color: palette.text }]}>Cancelar</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={confirmPageCount} style={({ pressed }) => [styles.sheetConfirmButton, { backgroundColor: palette.fill }, pressed && styles.pressed]}>
                <Text style={[styles.sheetConfirmLabel, { color: palette.actionText }]}>Continuar</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </TransitionModal>
      <BookReviewSheet
        book={book} isNight={isNight} visible={completionConfirmationVisible} title="Concluir leitura"
        date={completionDate} onDateChange={setCompletionDate}
        rating={completionRatingDraft} review={reviewDraft} categoryRatings={categoryRatings}
        onRatingChange={setCompletionRatingDraft} onReviewChange={setReviewDraft} onCategoriesChange={setCategoryRatings}
        onClose={() => setCompletionConfirmationVisible(false)} onSave={confirmCompletion}
        cancelLabel="Agora não" saveLabel="Concluir leitura" disabled={completionLocked}
        beforeRating={(
          <View style={styles.completionGenresSection}>
            {isPreview && book.totalPages < 1 ? (
              <>
                <AppTextInput
                  accessibilityLabel="Total de páginas do livro"
                  keyboardType="number-pad"
                  maxLength={5}
                  invalid={Boolean(pageCountError)}
                  onChangeText={(value) => { setPageCountDraft(value); setPageCountError(''); }}
                  placeholder="Total de páginas"
                  placeholderTextColor={palette.muted}
                  style={[styles.pageCountPromptInput, { color: palette.text, backgroundColor: palette.surfaceStrong, borderColor: palette.border }]}
                  value={pageCountDraft}
                />
                <FieldError isNight={palette.isDark} message={pageCountError} />
              </>
            ) : null}

            <Text style={[styles.completionGenreTitle, { color: palette.text }]}>
              Gêneros
            </Text>

            <View style={styles.completionGenreOptions}>
              {(Object.entries(GENRES) as [Genre, string][]).map(([genre, label]) => {
                const selected = completionGenres.includes(genre);
                return (
                  <Pressable
                    key={genre}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                    onPress={() => setCompletionGenres((current) => selected
                      ? current.filter((item) => item !== genre)
                      : [...current, genre])}
                    style={({ pressed }) => [
                      styles.completionGenreChip,
                      {
                        backgroundColor: selected
                          ? (isNight ? darkTheme.selection : colors.sageSoft)
                          : palette.surfaceStrong,
                        borderColor: selected ? palette.accent : 'transparent',
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.completionGenreChipText,
                        { color: selected ? palette.accent : palette.muted },
                        selected && styles.completionGenreChipTextSelected,
                      ]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
        audience={
          supabase && user && reviewKey ? (
            <ReviewAudience reviewPublic={reviewPublic} onChange={setReviewPublic} isNight={isNight} />
          ) : null
        }
      />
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
        backgroundColor={palette.surface}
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
              {
                backgroundColor: isOnDesk ? (isNight ? darkTheme.selection : colors.sageSoft) : palette.surfaceStrong,
                borderColor: isOnDesk ? palette.accent : 'transparent',
              },
              pressed && styles.pressed,
            ]}
          >
            <View style={[styles.statusSheetIcon, { backgroundColor: palette.surface }]}>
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
              {
                backgroundColor: book.status === 'reading' && !isOnDesk
                  ? (isNight ? darkTheme.selection : colors.sageSoft)
                  : palette.surfaceStrong,
                borderColor: book.status === 'reading' && !isOnDesk ? palette.accent : 'transparent',
              },
              pressed && styles.pressed,
            ]}
          >
            <View style={[styles.statusSheetIcon, { backgroundColor: palette.surface }]}>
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
                {
                  backgroundColor: palette.surfaceStrong,
                  borderColor: 'transparent',
                },
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.statusSheetIcon, { backgroundColor: isNight ? darkTheme.selection : colors.sageSoft }]}>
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
    </KeyboardAvoidingView>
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
          borderColor: accent ? palette.accent : palette.border,
          backgroundColor: accent ? (palette.isDark ? darkTheme.selection : colors.sageSoft) : palette.surface,
        },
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
        size={21}
      />
    </Pressable>
  );
}

function BibliographicDetails({
  details,
  localPages,
  palette,
}: {
  details: OpenLibraryBookDetails;
  localPages: number;
  palette: { text: string; muted: string; border: string; surfaceStrong: string };
}) {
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

  const subjects = [...new Set(details.subjects.filter(subject => !/^\w+:[\w-]+=/i.test(subject)))];
  if (!facts.length && !subjects.length) return null;
  return (
    <View style={[styles.metadata, { borderTopColor: palette.border }]}>
      {facts.map(([label, value]) => (
        <View key={label} style={styles.metadataRow}>
          <Text style={[styles.metadataLabel, { color: palette.muted }]}>{label}</Text>
          <Text selectable style={[styles.metadataValue, { color: palette.text }]}>{value}</Text>
        </View>
      ))}
      {subjects.length ? (
        <View style={styles.subjects}>
          <Text style={[styles.metadataLabel, { color: palette.muted }]}>Assuntos</Text>
          <View style={styles.subjectList}>
            {subjects.map((subject) => (
              <View key={subject} style={[styles.subjectPill, { backgroundColor: palette.surfaceStrong, borderColor: palette.border }]}>
                <Text numberOfLines={1} style={[styles.subjectText, { color: palette.text }]}>{subject}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: 14, paddingHorizontal: 16 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52 },
  menuTrigger: { width: controls.iconButton.width, height: controls.iconButton.height },
  roundButton: { ...controls.iconButton, borderWidth: 1 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 20, paddingHorizontal: 6, paddingVertical: 8 },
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
  author: { fontSize: 14, lineHeight: 21 },
  bookStatus: { alignSelf: 'flex-start', maxWidth: '100%', justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 11, borderCurve: 'continuous' },
  bookStatusText: { fontSize: 12, fontWeight: '500', lineHeight: 17, flexShrink: 1 },
  readingActions: { gap: 8 },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  startButton: { ...controls.button, flexDirection: 'row', gap: 8 },
  registerButton: { flex: 1, minHeight: 48, paddingHorizontal: 12 },
  startButtonText: { ...controls.buttonText, color: colors.paper, lineHeight: 22, flexShrink: 1, textAlign: 'center' },
  journalPillButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: radii.full,
    borderCurve: 'continuous',
  },
  journalPillText: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },
  completeButton: { ...controls.iconButton, borderWidth: 1 },
  disabledButton: { opacity: 0.55 },
  pressed: controls.buttonPressed,
  progressCard: { gap: 12, padding: 16, borderWidth: StyleSheet.hairlineWidth, borderRadius: radii.large, borderCurve: 'continuous' },
  collectionCard: {
    paddingHorizontal: 15,
    paddingVertical: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 22,
    borderCurve: 'continuous',
  },
  collectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  collectionMiniCovers: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 2,
  },
  collectionMiniCoverItem: {
    width: 34,
    height: 50,
    borderRadius: 6,
    borderCurve: 'continuous',
    borderWidth: 2,
    overflow: 'hidden',
  },
  collectionMiniCoverImage: {
    width: '100%',
    height: '100%',
  },
  collectionIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 13,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  collectionCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  collectionBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  collectionEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  collectionPositionBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 7,
    borderCurve: 'continuous',
  },
  collectionPositionText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  collectionTitle: {
    fontFamily: typography.editorial,
    fontSize: 19,
    lineHeight: 24,
  },
  collectionSubtitle: {
    fontSize: 12,
    lineHeight: 17,
    fontVariant: ['tabular-nums'],
  },
  collectionActionPill: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionLabel: { fontSize: 14, fontWeight: '600' },
  progressPercent: { fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
  progressTrack: { height: 8, overflow: 'hidden', borderRadius: radii.full },
  progressFill: { height: '100%', borderRadius: radii.full },
  progressActions: { minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  pageInputGroup: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  pageInput: { minWidth: 48, paddingHorizontal: 5, paddingVertical: 3, borderBottomWidth: 1, fontSize: 16, fontWeight: '700', textAlign: 'right', fontVariant: ['tabular-nums'] },
  pageTotal: { fontSize: 13 },
  pageDisplayRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7 },
  pageCount: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  progressIconButton: { ...controls.iconButton },
  completionDateLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  completionDateText: { flexShrink: 1, fontSize: 12 },
  textAction: { minHeight: controls.iconButton.height, justifyContent: 'center', paddingHorizontal: 4 },
  textActionLabel: { fontSize: 13, fontWeight: '600' },
  completedLabel: { paddingVertical: 2, fontSize: 14, fontWeight: '600' },
  totalEditor: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  totalInput: { ...controls.input, flex: 1 },
  totalSaveButton: { minHeight: controls.iconButton.height, justifyContent: 'center', paddingHorizontal: 12 },
  totalCancelButton: { minHeight: controls.iconButton.height, justifyContent: 'center', paddingHorizontal: 4 },
  totalSaveLabel: { fontSize: 14, fontWeight: '600' },
  communitySummary: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  communityEmpty: { alignItems: 'center', paddingVertical: 8, paddingHorizontal: 8, gap: 6 },
  communityEmptyIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  communityEmptyTitle: { fontSize: 17, fontWeight: '600', textAlign: 'center' },
  ratingSection: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  synopsisPreview: { minHeight: 92 },
  synopsisSkeleton: { height: 92, justifyContent: 'space-around' },
  synopsisSkeletonLine: { height: 10, borderRadius: 5 },
  synopsisHeading: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sectionTitle: { fontFamily: typography.editorial, fontSize: 19, lineHeight: 26 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  starTouch: { minWidth: 28, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  sectionCard: { gap: 12, padding: 16, borderRadius: 22, borderCurve: 'continuous' },
  description: { fontSize: 14, lineHeight: 23 },
  metadata: { gap: 14 },
  metadataRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  metadataLabel: { width: 112, fontSize: 13, fontWeight: '500' },
  metadataValue: { flex: 1, fontSize: 14, lineHeight: 20 },
  subjects: { gap: 9, paddingTop: 2 },
  subjectList: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  subjectPill: { alignItems: 'center', justifyContent: 'center', maxWidth: '100%', paddingHorizontal: 10, paddingVertical: 6, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, borderCurve: 'continuous' },
  subjectText: { textAlign: 'center', fontSize: 12, lineHeight: 18, flexShrink: 1 },
  reviewButton: { ...controls.button, flexDirection: 'row', gap: 9 },
  reviewButtonText: { ...controls.buttonText, flex: 1 },
  amazonButton: { ...controls.button, minHeight: 52, flexDirection: 'row', gap: 12, backgroundColor: '#F4CE91' },
  amazonButtonText: { ...controls.buttonText, flex: 1, color: colors.ink, fontWeight: '600' },
  amazonCaption: { fontSize: 12, lineHeight: 18 },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20, 14, 12, 0.44)' },
  modalKeyboard: { flex: 1, justifyContent: 'flex-end' },
  sheetGrabber: { width: 44, height: 5, alignSelf: 'center', marginBottom: 16, borderRadius: 3, backgroundColor: 'rgba(120, 108, 98, 0.36)' },
  pageCountScroll: { flexGrow: 0, flexShrink: 1 },
  pageCountSheet: { maxHeight: '100%', paddingHorizontal: 22, paddingTop: 10, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderCurve: 'continuous' },
  pageCountPromptInput: { ...controls.input, minHeight: 52, marginBottom: 4, borderColor: '#E5D8C8', color: colors.ink, backgroundColor: '#F2E8D9' },
  previewFooter: { paddingHorizontal: 22, paddingTop: 10 },
  wantToReadButton: { ...controls.button, flexDirection: 'row', gap: 8, borderWidth: 1 },
  wantToReadLabel: { fontSize: 15, fontWeight: '600' },
  sheetTitle: { marginBottom: 6, color: colors.ink, fontFamily: typography.editorial, fontSize: 25, fontWeight: '600', lineHeight: 32 },
  sheetDescription: { marginBottom: 18, color: colors.muted, fontSize: 14, lineHeight: 20 },
  completionGenresSection: {
    gap: 8,
  },
  completionGenreTitle: { fontSize: 14, fontWeight: '600' },
  completionGenreOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  completionGenreChip: {
    minHeight: 32,
    paddingHorizontal: 11,
    borderRadius: 10,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
  completionGenreChipText: { fontSize: 12.5, fontWeight: '500' },
  completionGenreChipTextSelected: { fontWeight: '600' },
  sheetActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  sheetCancelButton: { ...controls.button, flex: 1 },
  sheetCancelLabel: { ...controls.buttonText, textAlign: 'center' },
  sheetConfirmButton: { ...controls.button, flex: 1.3, backgroundColor: colors.ink },
  sheetConfirmLabel: { ...controls.buttonText, color: colors.paper, textAlign: 'center' },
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
    borderCurve: 'continuous',
    borderWidth: 1,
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
});
