import { selectTourBook, TourHint, useTourStep } from '@/src/components/onboarding-tour';
import { TOUR } from '@/src/utils/onboarding';
import { AppTextInput } from '@/src/components/app-text-input';
import Ionicons from '@expo/vector-icons/Ionicons';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ScreenHeader } from '@/src/components/screen-header';
import { CatalogBookGrid } from '@/src/components/catalog-book-grid';
import { ReadingEmptyState } from '@/src/components/reading-empty-state';
import { resolveAmbience } from '@/src/types/ambience';
import { useBookSearch } from '@/src/hooks/use-book-search';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, colors, darkTheme, radii, typography } from '@/src/theme';
import type { BookSearchResult } from '@/src/types/book';

const categories = [
  { label: 'Populares', query: '' },
  { label: 'Ficção', query: 'subject:fiction' },
  { label: 'Fantasia', query: 'subject:fantasy' },
  { label: 'Negócios', query: 'subject:business' },
  { label: 'Autoajuda', query: 'subject:self-help' },
];

export default function CatalogScreen() {
  const { from, query: initialQuery, shelfId, status: targetStatus } = useLocalSearchParams<{ from?: string; query?: string; shelfId?: string; status?: string }>();
  const [query, setQuery] = useState(typeof initialQuery === 'string' ? initialQuery : '');
  const [searchFocused, setSearchFocused] = useState(false);
  const [categoryIndex, setCategoryIndex] = useState(0);
  const insets = useSafeAreaInsets();
  const category = categories[categoryIndex];
  const books = useLibraryStore((state) => state.books);
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);
  const isNight = resolveAmbience(ambienceMode) === 'night';
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const { error, hasMore, loadMore, loadMoreError, results, retry, status } = useBookSearch(query.trim() ? query : category.query);
  const savedBooks = useMemo(() => {
    const index = new Map<string, (typeof books)[number]>();
    for (const book of books) {
      index.set(book.id, book);
      const key = book.openLibraryWorkKey;
      if (key && !index.has(key)) index.set(key, book);
    }
    return index;
  }, [books]);
  const hasQuery = query.trim().length > 0;
  const isShortQuery = query.trim().length === 1;

  const openBook = (result: BookSearchResult) => {
    const savedBook = savedBooks.get(result.workKey);
    if (savedBook) {
      if (guided && savedBook.status === targetStatus && selectTourBook(savedBook.id)) return;
      router.navigate({ pathname: '/book-progress', params: { bookId: savedBook.id, from } });
      return;
    }
    router.navigate({
      pathname: '/book-progress',
      params: {
        preview: 'true',
        from,
        shelfId,
        status: targetStatus,
        workKey: result.workKey,
        title: result.title,
        author: result.author,
        authors: result.authors?.map(a => a.name),
        editionKey: result.editionKey,
        googleVolumeId: result.googleVolumeId,
        locale: result.locale,
        coverId: result.coverId ? String(result.coverId) : undefined,
        coverUrl: result.coverUrl,
        isbn: result.isbn,
        firstPublishYear: result.firstPublishYear ? String(result.firstPublishYear) : undefined,
        totalPages: result.totalPages ? String(result.totalPages) : undefined,
      },
    });
  };

  const tourStep = useTourStep();
  const guidedPath = useLibraryStore(state => state.onboardingAnswers.path);
  const guided = from === 'onboarding' && tourStep === TOUR.library;
  const wishlist = targetStatus === 'want-to-read';
  const back = () => {
    if (guided) useLibraryStore.getState().setOnboardingStep(guidedPath === 'organize' ? TOUR.shelves : TOUR.librarySetup);
    else if (router.canGoBack()) router.back();
    else router.replace('/books');
  };
  const clearSearch = () => setQuery('');
  const addBookManually = () => {
    router.navigate({
      pathname: '/book-scanner',
      params: {
        from,
        shelfId,
        status: targetStatus,
        query: query.trim(),
      },
    });
  };

  return (
    <View style={[styles.screen, isNight && styles.darkScreen]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style={isNight ? 'light' : 'dark'} />
      <ScreenHeader title="Catálogo" isNight={isNight} onBack={back} />
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 20) + 16 }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        style={[styles.screen, isNight && styles.darkScreen]}
      >
        {guided && <TourHint night={isNight}
          title={wishlist ? 'Qual livro você quer ler?' : guidedPath === 'organize' ? 'Escolha um livro para a estante' : 'Que livro você está lendo?'}
          text={wishlist ? 'Escolha um título para guardar em Quero ler. Você pode começar quando quiser.' : 'Busque por título ou autor. Depois de adicionar o livro, marque onde parou.'}
          action="Cadastrar ou escanear" onAction={addBookManually} skipLabel="Depois"
          onSkipStep={() => useLibraryStore.getState().setOnboardingStep(TOUR.goal)} />}
        <View style={[styles.searchField, isNight && styles.darkSearchField, searchFocused && { borderColor: accent }]}>
          <Ionicons color={isNight ? darkTheme.textMuted : colors.muted} name="search" size={19} />
          <AppTextInput
            accessibilityLabel="Buscar livros no catálogo"
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            selectionColor={accent}
            keyboardAppearance={isNight ? 'dark' : 'light'}
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={setQuery}
            placeholder="Buscar por título ou autor"
            placeholderTextColor={isNight ? darkTheme.textSubtle : colors.mutedLight}
            returnKeyType="search"
            style={[styles.searchInput, isNight && styles.darkSearchInput]}
            value={query}
          />
          {query.length ? (
            <Pressable accessibilityLabel="Limpar busca" accessibilityRole="button" hitSlop={10} onPress={clearSearch} style={styles.clearButton}>
              <Ionicons color={isNight ? darkTheme.textMuted : colors.muted} name="close-circle" size={19} />
            </Pressable>
          ) : null}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categories} style={styles.categoryScroll}>
          {categories.map((item, index) => {
            const selected = !hasQuery && categoryIndex === index;
            return (
              <Pressable
                key={item.label}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => { setQuery(''); setCategoryIndex(index); }}
                style={({ pressed }) => [styles.category, isNight && styles.darkCategory, selected && { backgroundColor: isNight ? darkTheme.selection : colors.sageSoft, borderColor: accent }, pressed && styles.pressed]}
              >
                <Text style={[styles.categoryText, isNight && styles.darkText, selected && { color: accent, fontWeight: '700' }]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.headingRow}>
          <View style={styles.headingCopy}>
            <Text style={[styles.heading, isNight && styles.darkText]}>{hasQuery ? 'Resultados' : categoryIndex === 0 ? 'Descubra livros' : category.label}</Text>
            <Text style={[styles.subheading, isNight && styles.darkMuted]}>
              {hasQuery ? 'Encontre uma obra para sua biblioteca.' : 'Explore títulos para sua próxima leitura.'}
            </Text>
          </View>
          <Text style={[styles.resultCount, isNight && styles.darkMuted]}>{!isShortQuery && results.length ? results.length : ''}</Text>
        </View>

        {isShortQuery ? (
          <Text style={[styles.feedback, isNight && styles.darkMuted]}>Digite mais uma letra para buscar.</Text>
        ) : null}
        {status === 'loading' ? (
          <ActivityIndicator color={accent} style={styles.loading} />
        ) : null}
        {error ? (
          <View style={styles.feedbackGroup}>
            <Text style={[styles.feedback, isNight && styles.darkMuted]}>{error}</Text>
            <Pressable accessibilityRole="button" onPress={retry}>
              <Text style={[styles.retry, isNight && styles.darkAccent]}>Tentar novamente</Text>
            </Pressable>
          </View>
        ) : null}
        {status === 'empty' ? (
          hasQuery ? (
            <ReadingEmptyState
              isNight={isNight}
              compact
              emblemIcon="search-outline"
              title="Não encontrou este título?"
              description="Cadastre o livro manualmente com os dados que você já tem."
              label="Adicionar manualmente"
              icon="create-outline"
              onPress={addBookManually}
            />
          ) : (
            <ReadingEmptyState
              isNight={isNight}
              compact
              emblemIcon="book-outline"
              title="Nenhum título disponível"
              description="Tente buscar por outro termo ou explore outra categoria."
            />
          )
        ) : null}
        {!isShortQuery && results.length ? (
          <CatalogBookGrid savedBooks={savedBooks} isNight={isNight} onOpen={openBook} results={results} />
        ) : null}
        {loadMoreError ? <Text style={[styles.feedback, isNight && styles.darkMuted]}>{loadMoreError}</Text> : null}
        {hasMore && results.length && !isShortQuery ? (
          <Pressable accessibilityRole="button" disabled={status === 'loadingMore'} onPress={loadMore} style={styles.loadMore}>
            {status === 'loadingMore' ? (
              <ActivityIndicator color={accent} />
            ) : (
              <Text style={[styles.retry, isNight && styles.darkAccent]}>Carregar mais</Text>
            )}
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.cream },
  darkScreen: { backgroundColor: darkTheme.bg },
  content: { paddingHorizontal: 20, paddingTop: 8, gap: 20 },
  searchField: { minHeight: controls.input.minHeight, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: controls.input.paddingHorizontal, borderRadius: radii.medium, borderCurve: 'continuous', borderWidth: controls.input.borderWidth, borderColor: colors.line, backgroundColor: colors.paper },
  darkSearchField: { backgroundColor: darkTheme.inputBg, borderColor: darkTheme.inputBorder },
  searchInput: { flex: 1, alignSelf: 'stretch', minHeight: controls.input.minHeight - 2 * controls.input.borderWidth, paddingVertical: 0, color: colors.ink, fontSize: controls.input.fontSize },
  darkSearchInput: { color: darkTheme.text },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headingCopy: { flex: 1, gap: 3 },
  heading: { color: colors.ink, fontFamily: typography.editorial, fontSize: 24, lineHeight: 32 },
  subheading: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  resultCount: { color: colors.muted, fontSize: 13, fontVariant: ['tabular-nums'] },
  loading: { paddingVertical: 24 },
  feedbackGroup: { alignItems: 'flex-start', gap: 8 },
  feedback: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  emptyState: { gap: 16, padding: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, borderRadius: radii.large, borderCurve: 'continuous', backgroundColor: colors.paper },
  darkEmptyState: { backgroundColor: darkTheme.surface, borderColor: darkTheme.border },
  emptyCopy: { gap: 4 },
  emptyTitle: { color: colors.ink, fontSize: 17, fontWeight: '600' },
  emptyAction: { ...controls.button, flexDirection: 'row', gap: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, backgroundColor: colors.sageSoft },
  darkEmptyAction: { borderColor: darkTheme.border, backgroundColor: darkTheme.selection },
  emptyActionText: { flex: 1, color: colors.sageDark, fontSize: 15, fontWeight: '600' },
  retry: { color: colors.sageDark, fontSize: 14, fontWeight: '600' },
  darkText: { color: darkTheme.text },
  darkMuted: { color: darkTheme.textMuted },
  darkAccent: { color: colors.sageSoft },
  loadMore: { ...controls.button },
  clearButton: { ...controls.iconButton, marginRight: -8 },
  categoryScroll: { marginHorizontal: -20 },
  categories: { paddingHorizontal: 20, gap: 8 },
  category: { minHeight: 44, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, backgroundColor: colors.paper },
  darkCategory: { backgroundColor: darkTheme.surface, borderColor: darkTheme.border },
  categoryText: { color: colors.inkSoft, fontSize: 13, fontWeight: '500' },
  pressed: controls.buttonPressed,
});
