import { useAppTheme, makeThemeStyles } from '@/src/app-theme';
import { StickerRow } from '@/src/components/sticker-picker';
import { getStickerProgress } from '@/src/utils/sticker-rewards';
import { localDateKey, parseReadingDate } from '@/src/utils/reading-days';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import { AppTextInput, FieldError } from '@/src/components/app-text-input';
import { CollectionEditor, FolderCover } from '@/src/components/diary-collection-editor';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, Stack } from 'expo-router';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { useMemo, useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { LibrarySheet } from '@/src/components/library-sheet';
import { ReadingEmptyState } from '@/src/components/reading-empty-state';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, getReadingNotePalette, radii, typography } from '@/src/theme';
import type { ReadingEntry } from '@/src/types/book';
import { READING_NOTE_COLORS, getReadingNoteText, readingNoteSearchKey } from '@/src/utils/reading-note';

type DiaryItem = { entry: ReadingEntry; noteColor: string; bookId: string; title: string; author: string; folderLabel?: string; content: string };

type NoteSearch = { favorites?: boolean; book?: string; collection?: string; tags: string[]; days?: number; from: string; to: string };
const emptyNoteSearch: NoteSearch = { tags: [], from: '', to: '' };

const fullNoteDate = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric', month: 'short', year: 'numeric',
});

const shortNoteDate = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });

const NOTE_PREVIEW_LINES = 5;

const estimateCardHeight = (item: DiaryItem) => {
  const folderLines = item.folderLabel ? Math.min(2, Math.max(1, Math.ceil(item.folderLabel.length / 19))) : 0;
  const contentLines = Math.min(NOTE_PREVIEW_LINES, Math.max(1, Math.ceil(item.content.length / 22)));
  return 100 + (item.entry.stickerIds?.length ? 64 : 0) + folderLines * 18 + contentLines * 22;
};

export default function DiaryScreen() {
  const { colors, darkTheme, isNight } = useAppTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const columnCount = width < 360 || fontScale > 1.2 ? 1 : 2;
  const books = useLibraryStore((state) => state.books);
  const readingFolders = useLibraryStore((state) => state.readingFolders);
  const stickerRewards = useLibraryStore((state) => state.stickerRewards);
  const stickerRedemptions = useLibraryStore((state) => state.stickerRedemptions);
  const toggleFavorite = useLibraryStore((state) => state.toggleReadingEntryFavorite);
  const { creditBalance } = useMemo(() => getStickerProgress(stickerRewards, stickerRedemptions), [stickerRewards, stickerRedemptions]);
  const availableStickerChoices = creditBalance.total;
  const [showSearchFilters, setShowSearchFilters] = useState(false);
  const [search, setSearch] = useState<NoteSearch>(emptyNoteSearch);
  const [draft, setDraft] = useState<NoteSearch>(emptyNoteSearch);
  const [filterQuery, setFilterQuery] = useState('');
  const [dateError, setDateError] = useState('');
  const activeFilterCount = Number(Boolean(search.favorites)) + Number(Boolean(search.book)) + Number(readingFolders.some(folder => folder.id === search.collection))
    + search.tags.length + Number(Boolean(search.days || search.from || search.to));
  const advancedSearch = activeFilterCount > 0;
  const clearSearch = () => { setQuery(''); setSearch(emptyNoteSearch); };
  const openSearchFilters = () => {
    Keyboard.dismiss();
    setDraft(search);
    setFilterQuery('');
    setDateError('');
    setShowSearchFilters(true);
  };
  const applySearchFilters = () => {
    const from = parseReadingDate(draft.from);
    const to = parseReadingDate(draft.to);
    if ((draft.from.trim() && !from) || (draft.to.trim() && !to) || (from && to && from > to)) {
      setDateError('Informe datas válidas em DD/MM/AAAA, com início antes do fim.');
      return;
    }
    setSearch({ ...draft, from: draft.from.trim(), to: draft.to.trim() });
    setShowSearchFilters(false);
  };
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [folderEditor, setFolderEditor] = useState<typeof readingFolders[number] | 'new'>();
  const [activeSection, setActiveSection] = useState<'notes' | 'collections'>('notes');

  const entries = useMemo(() => {
    const folders = new Map(readingFolders.map(folder => [folder.id, folder.name.trim()]));
    const sorted = books.flatMap((book) => (book.readingEntries ?? []).map((entry) => {
      const folderName = entry.folderId ? folders.get(entry.folderId) : undefined;
      const reservedFolderNames = ['todos', 'geral', 'favoritos'];
      const folderLabel = folderName && !reservedFolderNames.includes(folderName.toLocaleLowerCase('pt-BR')) ? folderName : undefined;
      const content = getReadingNoteText(entry);
      return {
        entry,
        bookId: book.id,
        title: book.title,
        author: book.author,
        folderLabel,
        content,
      };
    })).sort((a, b) => b.entry.createdAt.localeCompare(a.entry.createdAt));
    return sorted.map((item, index) => ({
      ...item, noteColor: item.entry.color ?? READING_NOTE_COLORS[index % READING_NOTE_COLORS.length],
    }));
  }, [books, readingFolders]);
  const folderCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const { entry: { folderId } } of entries) {
      if (folderId) counts.set(folderId, (counts.get(folderId) ?? 0) + 1);
    }
    return counts;
  }, [entries]);
  const visibleEntries = useMemo(() => {
    const terms = readingNoteSearchKey(query).split(/\s+/).filter(Boolean);
    const cutoff = new Date();
    if (search.days) cutoff.setDate(cutoff.getDate() - search.days + 1);
    const from = search.days ? localDateKey(cutoff) : parseReadingDate(search.from);
    const to = parseReadingDate(search.to);
    const collection = readingFolders.find(folder => folder.id === search.collection);
    if (!terms.length && !search.favorites && !search.book && !collection && !from && !to && !search.tags.length) return entries;
    return entries.filter(item => {
      const date = from || to ? localDateKey(new Date(item.entry.createdAt)) : '';
      const tags = search.tags.length ? (item.entry.tags ?? []).map(readingNoteSearchKey) : [];
      const searchable = terms.length ? readingNoteSearchKey([
        item.folderLabel, item.entry.title, item.entry.text, item.title, item.author, ...(item.entry.tags ?? []),
      ].join(' ')) : '';
      return (!search.favorites || item.entry.isFavorite)
        && (!search.book || item.bookId === search.book)
        && (!collection || item.entry.folderId === collection.id)
        && (!from || date >= from)
        && (!to || date <= to)
        && search.tags.every(tag => tags.includes(tag))
        && terms.every(term => searchable.includes(term));
    });
  }, [entries, query, search, readingFolders]);
  const tagOptions = useMemo(() => [...new Map(entries.flatMap(({ entry }) =>
    (entry.tags ?? []).map(tag => [readingNoteSearchKey(tag), tag] as const))).entries()]
    .sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')), [entries]);
  const bookOptions = useMemo(() => [...new Map(entries.map(item => [item.bookId, item.title])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')), [entries]);
  const searchingNotes = Boolean(query.trim()) || advancedSearch;
  const columns = useMemo(() => {
    const count = visibleEntries.length === 2 ? 1 : columnCount;
    const result: DiaryItem[][] = Array.from({ length: count }, () => []);
    const heights = Array.from({ length: count }, () => 0);
    visibleEntries.slice(1).forEach((item) => {
      const index = count === 1 || heights[0] <= heights[1] ? 0 : 1;
      result[index].push(item);
      heights[index] += estimateCardHeight(item) + 12;
    });
    return result;
  }, [columnCount, visibleEntries]);

  const handleCreateNote = () => {
    if (process.env.EXPO_OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.navigate('/diary/note');
  };

  const openCreateFolder = () => setFolderEditor('new');

  const handleToggleFavorite = (item: DiaryItem) => {
    if (process.env.EXPO_OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    toggleFavorite(item.bookId, item.entry.id);
  };

  const cardPress = (item: DiaryItem, noteColor: string) => router.navigate({
    pathname: '/diary/note',
    params: { bookId: item.bookId, entryId: item.entry.id, color: noteColor },
  });

  const renderNote = (item: DiaryItem, featured = false) => {
    const { noteColor } = item;
    const notePalette = getReadingNotePalette(noteColor);
    return (
      <View key={item.entry.id} style={[styles.entryCard, { backgroundColor: notePalette.surface, borderColor: notePalette.border }]}>
        <Pressable
          accessibilityHint="Abre esta memória para editar"
          accessibilityLabel={`${item.folderLabel ? `${item.folderLabel}. ` : ''}${item.content}. Livro: ${item.title}${item.entry.page ? `, página ${item.entry.page}` : ''}. ${fullNoteDate.format(new Date(item.entry.createdAt))}`}
          accessibilityRole="button"
          onPress={() => cardPress(item, noteColor)}
          style={({ pressed }) => [styles.entryContent, pressed && styles.entryCardPressed]}
        >
          <View style={[styles.entryHeading, !item.folderLabel && styles.entryHeadingWithFavorite]}>
            {item.folderLabel ? <Text numberOfLines={1} style={[styles.entryFolder, styles.entryHeadingWithFavorite, { color: notePalette.muted }]}>{item.folderLabel}</Text> : null}
            <Text numberOfLines={NOTE_PREVIEW_LINES} ellipsizeMode="tail" style={[styles.entryText, featured && styles.featuredText, { color: notePalette.text }]}>
              {item.content}
            </Text>
          </View>
          <StickerRow ids={item.entry.stickerIds} size={featured ? 48 : 38} gap={8} scrapbook />
          {!!item.entry.tags?.length && (
            <Text numberOfLines={1} style={[styles.entryDate, { color: notePalette.muted }]}>
              {item.entry.tags.map(tag => `#${tag}`).join(' · ')}
            </Text>
          )}
          <View style={styles.entryMetadata}>
            <Text numberOfLines={2} style={[styles.bookTitle, { color: notePalette.muted }]}>{item.title}</Text>
            <Text style={[styles.entryDate, { color: notePalette.muted }]}>
              {item.entry.page ? `p. ${item.entry.page} · ` : ''}{shortNoteDate.format(new Date(item.entry.createdAt))}
            </Text>
          </View>
        </Pressable>
        <Pressable
          accessibilityLabel={item.entry.isFavorite ? 'Remover memória dos favoritos' : 'Adicionar memória aos favoritos'}
          accessibilityRole="button"
          accessibilityState={{ selected: item.entry.isFavorite }}
          onPress={() => handleToggleFavorite(item)}
          style={({ pressed }) => [styles.favoriteButton, pressed && styles.favoritePressed]}
        >
          <Ionicons color={item.entry.isFavorite ? notePalette.accent : notePalette.muted}
            name={item.entry.isFavorite ? 'star' : 'star-outline'} size={17} />
        </Pressable>
      </View>
    );
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />

      <View style={[styles.screen, isNight && styles.darkScreen]}>
        <ScrollView
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 12) + 152 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <Text accessibilityRole="header" style={[styles.title, isNight && styles.darkTitle]}>Diário</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                availableStickerChoices > 0
                  ? availableStickerChoices === 1
                    ? 'Stickers, 1 crédito disponível'
                    : `Stickers, ${availableStickerChoices} créditos disponíveis`
                  : 'Stickers'
              }
              onPress={() => {
                router.push('/sticker-rewards');
              }}
              style={({ pressed }) => [
                styles.stickerHeaderButton,
                {
                  backgroundColor: availableStickerChoices > 0
                    ? (isNight ? darkTheme.selection : colors.sageSoft)
                    : (isNight ? darkTheme.surface : colors.paper),
                  borderColor: availableStickerChoices > 0
                    ? (isNight ? darkTheme.selectionText : colors.sageDark)
                    : (isNight ? darkTheme.border : colors.line),
                },
                pressed && styles.entryCardPressed,
              ]}
            >
              <Ionicons
                name={availableStickerChoices > 0 ? 'sparkles' : 'sparkles-outline'}
                size={15}
                color={
                  availableStickerChoices > 0
                    ? (isNight ? darkTheme.selectionText : colors.sageDark)
                    : (isNight ? darkTheme.text : colors.ink)
                }
                accessible={false}
              />
              <Text
                style={[
                  styles.stickerHeaderLabel,
                  {
                    color: availableStickerChoices > 0
                      ? (isNight ? darkTheme.selectionText : colors.sageDark)
                      : (isNight ? darkTheme.text : colors.ink),
                  },
                ]}
              >
                Stickers
              </Text>
              {availableStickerChoices > 0 ? (
                <View
                  style={[
                    styles.stickerHeaderBadge,
                    { backgroundColor: isNight ? darkTheme.selectionText : colors.sageDark },
                  ]}
                >
                  <Text
                    style={[
                      styles.stickerHeaderBadgeText,
                      { color: isNight ? darkTheme.actionText : colors.paper },
                    ]}
                  >
                    {availableStickerChoices}
                  </Text>
                </View>
              ) : null}
            </Pressable>
          </View>

          <SegmentedTabs
            items={[
              { id: 'notes', label: 'Memórias', icon: 'reader-outline' },
              { id: 'collections', label: 'Coleções', icon: 'folder-outline' },
            ]}
            isNight={isNight}
            selected={activeSection}
            onSelect={setActiveSection}
          />

          <Animated.View key={activeSection} entering={tabTransition} style={styles.sectionContent}>
            {activeSection === 'notes' ? (
              <>

                <View style={[styles.searchWrap, isNight && styles.darkSearchWrap, searchFocused && { borderColor: isNight ? darkTheme.selectionText : colors.sageDark }]}>
                  <Ionicons color={isNight ? darkTheme.textMuted : colors.muted} name="search" size={18} />
                  <AppTextInput
                    accessibilityLabel="Buscar memórias de leitura"
                    onChangeText={setQuery}
                    onFocus={() => setSearchFocused(true)}
                    onBlur={() => setSearchFocused(false)}
                    keyboardAppearance={isNight ? 'dark' : 'light'}
                    selectionColor={isNight ? darkTheme.selectionText : colors.sageDark}
                    placeholder="Buscar memórias ou livros"
                    placeholderTextColor={isNight ? darkTheme.textMuted : colors.muted}
                    returnKeyType="search"
                    style={[styles.searchInput, isNight && styles.darkTitle]}
                    value={query}
                  />
                  {query.length > 0 ? (
                    <Pressable accessibilityLabel="Limpar busca" accessibilityRole="button" onPress={() => setQuery('')} style={styles.clearSearch}>
                      <Ionicons color={isNight ? darkTheme.textMuted : colors.muted} name="close-circle" size={18} />
                    </Pressable>
                  ) : null}
                  <Pressable accessibilityLabel="Filtros avançados das memórias" accessibilityRole="button"
                    accessibilityState={{ selected: advancedSearch }} onPress={openSearchFilters} style={styles.clearSearch}>
                    <Ionicons name="options-outline" size={20} color={advancedSearch
                      ? (isNight ? darkTheme.selectionText : colors.sageDark)
                      : (isNight ? darkTheme.textMuted : colors.muted)} />
                  </Pressable>
                </View>

                {books.length === 0 ? (
                  <ReadingEmptyState isNight={isNight}
                    artwork={require('@/assets/onboarding/reading-journal.webp')}
                    title="Seu diário começa com um livro"
                    description="Adicione um livro à biblioteca para escrever sua primeira memória."
                    label="Adicionar livro" icon="add" onPress={() => router.navigate('/books/catalog')} />
                ) : searchingNotes && visibleEntries.length === 0 ? (
                  <ReadingEmptyState isNight={isNight}
                    artwork={require('@/assets/onboarding/reading-lamp.webp')}
                    title="Nenhuma memória encontrada"
                    description="Tente outra busca ou ajuste os filtros."
                    label="Limpar busca" icon="close" onPress={clearSearch} />
                ) : !visibleEntries.length ? (
                  <ReadingEmptyState isNight={isNight} artwork={require('@/assets/onboarding/reading-journal.webp')}
                    title="Sua primeira memória"
                    description="Guarde um trecho ou uma ideia de um livro."
                    label="Nova memória" icon="add" onPress={handleCreateNote} />
                ) : (
                  <View style={{ gap: 11 }}>
                    {renderNote(visibleEntries[0], true)}
                    <View style={styles.columns}>
                      {columns.map((column, index) => (
                        <View key={index} style={styles.column}>
                          {column.map(item => renderNote(item))}
                        </View>
                      ))}
                    </View>
                  </View>
                )}
              </>
            ) : !readingFolders.length ? (
              <ReadingEmptyState isNight={isNight} artwork={require('@/assets/onboarding/book-stack.webp')}
                title="Crie sua primeira coleção"
                description="Escolha uma cor, uma foto ou um sticker para a pasta e reúna suas memórias."
                label="Nova coleção" icon="add" onPress={openCreateFolder} />
            ) : (
              <View style={styles.columns}>
                {Array.from({ length: columnCount }, (_, columnIndex) => (
                  <View key={columnIndex} style={styles.column}>
                    {readingFolders.filter((_, index) => index % columnCount === columnIndex).map(folder => {
                      const count = folderCounts.get(folder.id) ?? 0;
                      return (
                        <View key={folder.id}>
                          <Pressable accessibilityRole="button"
                            style={({ pressed }) => [styles.collectionTile, pressed && styles.entryCardPressed]}
                            onPress={() => router.push({ pathname: '/(tabs)/diary/collection', params: { folderId: folder.id } })}>
                            <FolderCover folder={folder} isNight={isNight} width={Math.min(190, (width - 52) / columnCount)} />
                            <Text numberOfLines={2} style={[styles.collectionName, isNight && styles.darkTitle]}>{folder.name}</Text>
                            <Text style={[styles.entryDate, isNight && styles.darkMutedText]}>{count} {count === 1 ? 'memória' : 'memórias'}</Text>
                          </Pressable>
                          <Pressable accessibilityRole="button" accessibilityLabel={`Personalizar ${folder.name}`}
                            onPress={() => setFolderEditor(folder)}
                            style={({ pressed }) => [styles.editFolder, pressed && styles.favoritePressed]}>
                            <Ionicons name="pencil" size={15} color={colors.ink} style={styles.pencil} />
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                ))}
              </View>
            )}
          </Animated.View>
        </ScrollView>
        {(activeSection === 'collections' ? readingFolders.length > 0 : visibleEntries.length > 0) && (
          <Pressable accessibilityRole="button" onPress={activeSection === 'notes' ? handleCreateNote : openCreateFolder}
            style={({ pressed }) => [styles.create, { bottom: Math.max(insets.bottom, 12) + 84,
              backgroundColor: isNight ? darkTheme.primary : colors.sageDark }, pressed && styles.entryCardPressed]}>
            <Ionicons name="add" size={21} color={isNight ? darkTheme.actionText : colors.paper} />
            <Text style={[styles.createNoteLabel, { color: isNight ? darkTheme.actionText : colors.paper }]}>
              {activeSection === 'notes' ? 'Nova memória' : 'Nova coleção'}
            </Text>
          </Pressable>
        )}
      </View>

      <LibrarySheet
        hasForm
        backgroundColor={isNight ? darkTheme.surface : colors.paper}
        height={590}
        mutedColor={isNight ? darkTheme.textMuted : colors.muted}
        onClose={() => setShowSearchFilters(false)}
        textColor={isNight ? darkTheme.text : colors.ink}
        title="Filtrar memórias"
        visible={showSearchFilters}
      >
        <View style={styles.searchFilters}>
          <AppTextInput accessibilityLabel="Encontrar livro, coleção ou tag" placeholder="Encontrar livro, coleção ou tag"
            value={filterQuery} onChangeText={setFilterQuery}
            style={[styles.folderNameInput, isNight && styles.folderNameInputNight]} />
          <FilterChip label="Somente favoritas" isNight={isNight} selected={Boolean(draft.favorites)}
            onPress={() => setDraft(value => ({ ...value, favorites: !value.favorites }))} />
          {([
            { label: 'Livro', options: bookOptions, selected: (id: string) => draft.book === id,
              select: (id: string) => setDraft(value => ({ ...value, book: value.book === id ? undefined : id })) },
            { label: 'Coleção', options: readingFolders.map(folder => [folder.id, folder.name]), selected: (id: string) => draft.collection === id,
              select: (id: string) => setDraft(value => ({ ...value, collection: value.collection === id ? undefined : id })) },
            { label: 'Tags', options: tagOptions, selected: (id: string) => draft.tags.includes(id),
              select: (id: string) => setDraft(value => ({ ...value, tags: value.tags.includes(id) ? value.tags.filter(tag => tag !== id) : [...value.tags, id] })) },
          ]).map(({ label, options, selected, select }) => {
            const matches = options.filter(([, name]) => readingNoteSearchKey(name).includes(readingNoteSearchKey(filterQuery)));
            return matches.length > 0 && (
              <View key={label} style={styles.searchFilterGroup}>
                <Text style={[styles.colorLabel, isNight && styles.darkMutedText]}>{label}</Text>
                <View style={styles.searchFilterChips}>
                  {matches.map(([id, name]) => <FilterChip key={id} label={name} isNight={isNight}
                    selected={selected(id)} onPress={() => select(id)} />)}
                </View>
              </View>
            );
          })}
          <View style={styles.searchFilterGroup}>
            <Text style={[styles.colorLabel, isNight && styles.darkMutedText]}>Período da memória</Text>
            <View style={styles.searchFilterChips}>
              {[7, 30, 90].map(days => <FilterChip key={days} label={`${days} dias`} isNight={isNight}
                selected={draft.days === days} onPress={() => {
                  setDateError('');
                  setDraft(value => ({ ...value, days: value.days === days ? undefined : days, from: '', to: '' }));
                }} />)}
            </View>
            <View style={styles.activeSearch}>
              {(['from', 'to'] as const).map(field => (
                <View key={field} style={styles.dateField}>
                  <Text style={[styles.colorLabel, isNight && styles.darkMutedText]}>{field === 'from' ? 'De' : 'Até'}</Text>
                  <AppTextInput accessibilityLabel={field === 'from' ? 'Data inicial' : 'Data final'} placeholder="DD/MM/AAAA"
                    value={draft[field]} maxLength={10} keyboardType="numbers-and-punctuation"
                    onChangeText={value => {
                      setDateError('');
                      setDraft(current => ({ ...current, [field]: value, days: undefined }));
                    }}
                    style={[styles.folderNameInput, isNight && styles.folderNameInputNight]} />
                </View>
              ))}
            </View>
            <FieldError isNight={isNight} message={dateError} />
          </View>
          <FilterChip label="Limpar seleção" isNight={isNight} selected={false}
            onPress={() => { setDraft(emptyNoteSearch); setFilterQuery(''); setDateError(''); }} />
          <Pressable accessibilityRole="button" onPress={applySearchFilters}
            style={[styles.createFolderButton, isNight && { backgroundColor: darkTheme.primary }]}>
            <Text style={{ color: isNight ? darkTheme.actionText : colors.paper, fontWeight: '600' }}>Aplicar filtros</Text>
          </Pressable>
        </View>
      </LibrarySheet>

      {folderEditor && (
        <CollectionEditor folder={folderEditor === 'new' ? undefined : folderEditor}
          isNight={isNight} onClose={() => setFolderEditor(undefined)} />
      )}
    </>
  );
}

function FilterChip({ isNight, label, selected, onPress }: {
  isNight: boolean;
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors, darkTheme } = useAppTheme();
  const styles = useStyles();
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const backgroundColor = selected
    ? (isNight ? darkTheme.selection : colors.sageSoft)
    : (isNight ? darkTheme.surface : colors.paper);
  const color = selected ? accent : isNight ? darkTheme.textMuted : colors.inkSoft;
  const borderColor = selected ? accent : isNight ? darkTheme.border : colors.line;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress}
      style={({ pressed }) => [styles.filterChip, { backgroundColor, borderColor }, pressed && styles.entryCardPressed]}>
      {selected && <Ionicons color={color} name="checkmark" size={15} accessible={false} />}
      <Text style={[styles.filterText, { color }]}>{label}</Text>
    </Pressable>
  );
}

const tabTransition = FadeIn.duration(90).reduceMotion(ReduceMotion.System);

const useStyles = makeThemeStyles(({ colors, darkTheme }) => StyleSheet.create({
  header: { minHeight: 48, alignItems: 'flex-start', justifyContent: 'center' },
  stickerHeaderButton: { position: 'absolute', right: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, borderRadius: radii.full, borderWidth: StyleSheet.hairlineWidth },
  stickerHeaderLabel: { fontSize: 13, fontWeight: '600' },
  stickerHeaderBadge: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  stickerHeaderBadgeText: { fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  title: { fontFamily: typography.editorial, fontSize: 30, lineHeight: 40, color: colors.ink },
  entryFolder: { minHeight: 22, color: colors.inkSoft, fontSize: 11, lineHeight: 17, fontWeight: '600' },
  screen: { flex: 1, backgroundColor: colors.cream },
  darkScreen: { backgroundColor: darkTheme.bg },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', gap: 16, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 24 },
  sectionContent: { gap: 16 },
  darkTitle: { color: darkTheme.text },
  darkMutedText: { color: darkTheme.textMuted },
  activeSearch: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dateField: { flex: 1, minWidth: 105, gap: 5 },
  collectionTile: { alignItems: 'center', gap: 5, paddingBottom: 14 },
  editFolder: { position: 'absolute', top: 0, right: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pencil: { backgroundColor: colors.paper, padding: 7, borderRadius: 15, overflow: 'hidden' },
  featuredText: { fontSize: 21, lineHeight: 29 },
  collectionName: { color: colors.ink, fontFamily: typography.editorial, fontSize: 18, textAlign: 'center' },
  searchFilters: { gap: 18, paddingVertical: 8 },
  searchFilterGroup: { gap: 8 },
  searchFilterChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  searchWrap: { minHeight: controls.input.minHeight, paddingHorizontal: controls.input.paddingHorizontal, borderWidth: controls.input.borderWidth, borderColor: colors.inputBorder, borderRadius: radii.medium, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.paper },
  darkSearchWrap: { backgroundColor: darkTheme.inputBg, borderColor: darkTheme.inputBorder },
  searchInput: { flex: 1, alignSelf: 'stretch', minHeight: controls.input.minHeight - 2 * controls.input.borderWidth, paddingVertical: 0, color: colors.ink, fontSize: controls.input.fontSize },
  clearSearch: { ...controls.iconButton, marginRight: -8 },
  filterChip: { minHeight: 44, maxWidth: 220, borderWidth: StyleSheet.hairlineWidth, borderRadius: radii.full, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  filterText: { flexShrink: 1, fontSize: 13, fontWeight: '600' },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  column: { flex: 1, gap: 11 },
  create: { position: 'absolute', right: 20, borderRadius: radii.full, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, paddingHorizontal: 18 },
  createNoteLabel: { color: colors.sageDark, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  entryCard: { borderRadius: radii.large, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth },
  entryCardPressed: { opacity: 0.86 },
  entryContent: { padding: 14, gap: 8 },
  entryHeading: { gap: 4 },
  entryHeadingWithFavorite: { paddingRight: 28 },
  entryText: { fontFamily: typography.editorial, fontSize: 16, lineHeight: 22 },
  favoriteButton: { position: 'absolute', top: 0, right: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  favoritePressed: { opacity: 0.55 },
  entryMetadata: { gap: 2 },
  bookTitle: { color: colors.ink, fontSize: 12, lineHeight: 16, fontWeight: '600' },
  entryDate: { color: colors.inkSoft, fontSize: 11, lineHeight: 15 },
  folderNameInput: { ...controls.input, borderRadius: radii.medium, borderCurve: 'continuous', borderColor: colors.inputBorder, color: colors.ink, backgroundColor: colors.softFill },
  folderNameInputNight: { color: darkTheme.text, backgroundColor: darkTheme.inputBg, borderColor: darkTheme.inputBorder },
  colorLabel: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  createFolderButton: { ...controls.button, marginTop: 3, backgroundColor: colors.ink },
}));
