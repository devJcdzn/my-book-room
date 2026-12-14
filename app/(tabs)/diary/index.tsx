import { useAppTheme, makeThemeStyles } from '@/src/app-theme';
import { showAlert } from '@/src/components/app-dialog';
import { StickerRow } from '@/src/components/sticker-picker';
import { localDateKey, parseReadingDate } from '@/src/utils/reading-days';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import { FieldError } from '@/src/components/app-text-input';
import { CollectionEditor, CollectionOptionsMenu, FolderCover } from '@/src/components/diary-collection-editor';
import { PrimaryButton } from '@/src/components/primary-button';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, Stack } from 'expo-router';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { useMemo, useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';

import { LibrarySheet } from '@/src/components/library-sheet';
import { ReadingEmptyState } from '@/src/components/reading-empty-state';
import { TactileCard, TactileTopSheen, tactileReliefStyle } from '@/src/components/tactile-card';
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
  const { width, height, fontScale } = useWindowDimensions();
  const columnCount = width < 360 || fontScale > 1.2 ? 1 : 2;
  const books = useLibraryStore((state) => state.books);
  const readingFolders = useLibraryStore((state) => state.readingFolders);
  const toggleFavorite = useLibraryStore((state) => state.toggleReadingEntryFavorite);
  const [showSearchFilters, setShowSearchFilters] = useState(false);
  const [search, setSearch] = useState<NoteSearch>(emptyNoteSearch);
  const [draft, setDraft] = useState<NoteSearch>(emptyNoteSearch);
  const [filterQuery, setFilterQuery] = useState('');
  const [dateError, setDateError] = useState('');
  const activeFilterCount = Number(Boolean(search.favorites)) + Number(Boolean(search.book)) + Number(readingFolders.some(folder => folder.id === search.collection))
    + search.tags.length + Number(Boolean(search.days || search.from || search.to));
  const draftFilterCount = Number(Boolean(draft.favorites)) + Number(Boolean(draft.book)) + Number(readingFolders.some(folder => folder.id === draft.collection))
    + draft.tags.length + Number(Boolean(draft.days || draft.from || draft.to));
  const advancedSearch = activeFilterCount > 0;
  const screenBg = isNight ? darkTheme.bg : colors.cream;
  const surfaceBg = isNight ? darkTheme.surface : colors.paper;
  const elevatedBg = isNight ? darkTheme.surfaceElevated : colors.softFill;
  const borderColor = isNight ? darkTheme.border : colors.line;
  const dividerColor = isNight ? darkTheme.borderSubtle : colors.lineSubtle;
  const accentColor = isNight ? darkTheme.selectionText : colors.sageDark;
  const selectionBg = isNight ? darkTheme.selection : colors.sageSoft;
  const inkColor = isNight ? darkTheme.text : colors.ink;
  const mutedColor = isNight ? darkTheme.textMuted : colors.muted;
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
  const activeFilterPills = useMemo(() => {
    const pills: { key: string; label: string; onRemove: () => void }[] = [];
    if (search.favorites) {
      pills.push({
        key: 'favorites',
        label: 'Favoritas',
        onRemove: () => setSearch(current => ({ ...current, favorites: false })),
      });
    }
    if (search.book) {
      const bookTitle = bookOptions.find(([id]) => id === search.book)?.[1] ?? 'Livro';
      pills.push({
        key: `book:${search.book}`,
        label: bookTitle,
        onRemove: () => setSearch(current => ({ ...current, book: undefined })),
      });
    }
    if (search.collection) {
      const folder = readingFolders.find(item => item.id === search.collection);
      if (folder) {
        pills.push({
          key: `collection:${folder.id}`,
          label: folder.name,
          onRemove: () => setSearch(current => ({ ...current, collection: undefined })),
        });
      }
    }
    for (const tagKey of search.tags) {
      const rawTag = tagOptions.find(([id]) => id === tagKey)?.[1] ?? tagKey;
      pills.push({
        key: `tag:${tagKey}`,
        label: rawTag.startsWith('#') ? rawTag : `#${rawTag}`,
        onRemove: () => setSearch(current => ({ ...current, tags: current.tags.filter(item => item !== tagKey) })),
      });
    }
    if (search.days) {
      pills.push({
        key: `days:${search.days}`,
        label: `Últimos ${search.days} dias`,
        onRemove: () => setSearch(current => ({ ...current, days: undefined })),
      });
    } else if (search.from || search.to) {
      const periodLabel = search.from && search.to
        ? `${search.from} – ${search.to}`
        : search.from
          ? `A partir de ${search.from}`
          : `Até ${search.to}`;
      pills.push({
        key: 'period:range',
        label: periodLabel,
        onRemove: () => setSearch(current => ({ ...current, from: '', to: '' })),
      });
    }
    return pills;
  }, [bookOptions, readingFolders, search, tagOptions]);
  const filterGroups = useMemo(() => {
    const queryKey = readingNoteSearchKey(filterQuery);
    return [
      {
        label: 'Livro',
        options: bookOptions,
        selected: (id: string) => draft.book === id,
        select: (id: string) => setDraft(value => ({ ...value, book: value.book === id ? undefined : id })),
      },
      {
        label: 'Coleção',
        options: readingFolders.map(folder => [folder.id, folder.name] as [string, string]),
        selected: (id: string) => draft.collection === id,
        select: (id: string) => setDraft(value => ({ ...value, collection: value.collection === id ? undefined : id })),
      },
      {
        label: 'Tags',
        options: tagOptions,
        selected: (id: string) => draft.tags.includes(id),
        select: (id: string) => setDraft(value => ({
          ...value,
          tags: value.tags.includes(id) ? value.tags.filter(tag => tag !== id) : [...value.tags, id],
        })),
      },
    ].map(group => ({
      ...group,
      matches: group.options.filter(([, name]) => readingNoteSearchKey(name).includes(queryKey)),
    })).filter(group => group.matches.length > 0);
  }, [bookOptions, draft.book, draft.collection, draft.tags, filterQuery, readingFolders, tagOptions]);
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

  const confirmDeleteFolder = (folderId: string) => {
    showAlert('Excluir coleção?', 'As memórias continuam no Diário, sem coleção.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: () => useLibraryStore.getState().removeReadingFolder(folderId),
      },
    ]);
  };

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
      <View key={item.entry.id} style={[styles.entryCard, { backgroundColor: notePalette.surface }, tactileReliefStyle(false, { borderColor: notePalette.border, compact: true })]}>
        <TactileTopSheen isNight={false} subtle />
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

                <View style={styles.searchRow}>
                  <View
                    style={[
                      styles.searchBar,
                      { backgroundColor: surfaceBg },
                      tactileReliefStyle(isNight, {
                        borderColor: searchFocused ? accentColor : borderColor,
                        compact: true,
                      }),
                    ]}
                  >
                    <Ionicons
                      color={searchFocused ? accentColor : mutedColor}
                      name="search-outline"
                      size={18}
                      accessible={false}
                    />
                    <TextInput
                      accessibilityLabel="Buscar memórias de leitura"
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardAppearance={isNight ? 'dark' : 'light'}
                      onBlur={() => setSearchFocused(false)}
                      onChangeText={setQuery}
                      onFocus={() => setSearchFocused(true)}
                      placeholder="Buscar memórias ou livros"
                      placeholderTextColor={mutedColor}
                      returnKeyType="search"
                      selectionColor={accentColor}
                      style={[styles.searchInput, { color: inkColor }]}
                      value={query}
                    />
                    {query.length > 0 ? (
                      <Pressable
                        accessibilityLabel="Limpar busca"
                        accessibilityRole="button"
                        hitSlop={6}
                        onPress={() => setQuery('')}
                        style={({ pressed }) => [styles.clearSearch, pressed && styles.favoritePressed]}
                      >
                        <Ionicons color={mutedColor} name="close-circle" size={18} accessible={false} />
                      </Pressable>
                    ) : null}
                  </View>

                  <Pressable
                    accessibilityLabel={
                      activeFilterCount > 0
                        ? `Filtros avançados, ${activeFilterCount} ativos`
                        : 'Filtros avançados das memórias'
                    }
                    accessibilityRole="button"
                    accessibilityState={{ selected: advancedSearch }}
                    onPress={() => {
                      if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                      openSearchFilters();
                    }}
                    style={({ pressed }) => [
                      styles.filterTrigger,
                      { backgroundColor: advancedSearch ? selectionBg : surfaceBg },
                      tactileReliefStyle(isNight, {
                        borderColor: advancedSearch ? accentColor : borderColor,
                        compact: true,
                        allowOverflow: true,
                      }),
                      pressed && styles.entryCardPressed,
                    ]}
                  >
                    <Ionicons
                      name="options-outline"
                      size={20}
                      color={advancedSearch ? accentColor : inkColor}
                      accessible={false}
                    />
                    {activeFilterCount > 0 ? (
                      <View
                        style={[
                          styles.filterBadge,
                          { backgroundColor: accentColor, borderColor: screenBg },
                        ]}
                      >
                        <Text style={[styles.filterBadgeText, { color: isNight ? darkTheme.bg : colors.paper }]}>
                          {activeFilterCount}
                        </Text>
                      </View>
                    ) : null}
                  </Pressable>
                </View>

                {activeFilterPills.length > 0 ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.activeFilterScroll}
                    contentContainerStyle={styles.activeFilterStrip}
                  >
                    {activeFilterPills.map((pill) => (
                      <Pressable
                        key={pill.key}
                        accessibilityRole="button"
                        accessibilityLabel={`Remover filtro ${pill.label}`}
                        onPress={pill.onRemove}
                        style={({ pressed }) => [
                          styles.activeFilterChip,
                          { backgroundColor: selectionBg },
                          tactileReliefStyle(isNight, { borderColor: accentColor, compact: true }),
                          pressed && styles.entryCardPressed,
                        ]}
                      >
                        <Text numberOfLines={1} style={[styles.activeFilterChipText, { color: accentColor }]}>
                          {pill.label}
                        </Text>
                        <Ionicons name="close" size={13} color={accentColor} accessible={false} />
                      </Pressable>
                    ))}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Limpar todos os filtros"
                      onPress={() => setSearch(emptyNoteSearch)}
                      style={({ pressed }) => [
                        styles.activeFilterChip,
                        { backgroundColor: surfaceBg },
                        tactileReliefStyle(isNight, { borderColor: borderColor, compact: true }),
                        pressed && styles.entryCardPressed,
                      ]}
                    >
                      <Text style={[styles.activeFilterChipText, { color: mutedColor }]}>Limpar</Text>
                    </Pressable>
                  </ScrollView>
                ) : null}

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
                      const folderWidth = Math.min(132, (width - 96) / columnCount);
                      return (
                        <View key={folder.id} style={styles.collectionCardWrap}>
                          <TactileCard
                            compact
                            isNight={isNight}
                            backgroundColor={surfaceBg}
                            borderColor={dividerColor}
                            radius={20}
                            style={styles.collectionCard}
                          >
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`${folder.name}, ${count} ${count === 1 ? 'memória' : 'memórias'}`}
                              style={({ pressed }) => [styles.collectionTile, pressed && styles.entryCardPressed]}
                              onPress={() => router.push({ pathname: '/(tabs)/diary/collection', params: { folderId: folder.id } })}
                            >
                              <FolderCover folder={folder} isNight={isNight} width={folderWidth} />
                              <Text numberOfLines={2} style={[styles.collectionName, isNight && styles.darkTitle]}>{folder.name}</Text>
                              <Text style={[styles.collectionCount, isNight && styles.darkMutedText]}>
                                {count} {count === 1 ? 'memória' : 'memórias'}
                              </Text>
                            </Pressable>
                          </TactileCard>
                          <View style={styles.collectionMenuWrap}>
                            <CollectionOptionsMenu
                              variant="card"
                              folderName={folder.name}
                              isNight={isNight}
                              onEdit={() => setFolderEditor(folder)}
                              onNewMemory={() => router.navigate({ pathname: '/diary/note', params: { folderId: folder.id } })}
                              onDelete={() => confirmDeleteFolder(folder.id)}
                            />
                          </View>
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
            style={({ pressed }) => [
              styles.create,
              {
                bottom: Math.max(insets.bottom, 12) + 84,
                backgroundColor: isNight ? darkTheme.primary : colors.sageDark,
                boxShadow: [
                  {
                    offsetX: 0,
                    offsetY: 1,
                    blurRadius: 0,
                    color: isNight ? 'rgba(255, 255, 255, 0.20)' : 'rgba(255, 255, 255, 0.18)',
                    inset: true,
                  },
                  {
                    offsetX: 0,
                    offsetY: pressed ? -0.5 : -2,
                    blurRadius: 0,
                    color: isNight ? 'rgba(0, 0, 0, 0.34)' : 'rgba(20, 14, 10, 0.24)',
                    inset: true,
                  },
                  {
                    offsetX: 0,
                    offsetY: 4,
                    blurRadius: 12,
                    color: isNight ? 'rgba(0, 0, 0, 0.28)' : 'rgba(32, 20, 14, 0.14)',
                  },
                ],
              },
              pressed && styles.entryCardPressed,
            ]}>
            <Ionicons name="add" size={21} color={isNight ? darkTheme.actionText : colors.paper} />
            <Text style={[styles.createNoteLabel, { color: isNight ? darkTheme.actionText : colors.paper }]}>
              {activeSection === 'notes' ? 'Nova memória' : 'Nova coleção'}
            </Text>
          </Pressable>
        )}
      </View>

      <LibrarySheet
        hasForm
        backgroundColor={screenBg}
        borderColor={dividerColor}
        height={Math.min(Math.round(height * 0.84), 660)}
        mutedColor={mutedColor}
        onClose={() => setShowSearchFilters(false)}
        textColor={inkColor}
        title="Filtrar memórias"
        visible={showSearchFilters}
        footer={
          <View style={[styles.filterFooter, { borderTopColor: dividerColor }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Limpar filtros"
              disabled={draftFilterCount === 0 && !filterQuery.trim()}
              onPress={() => {
                if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                setDraft(emptyNoteSearch);
                setFilterQuery('');
                setDateError('');
              }}
              style={({ pressed }) => [
                styles.filterResetButton,
                { backgroundColor: surfaceBg },
                tactileReliefStyle(isNight, { borderColor: borderColor, compact: true }),
                draftFilterCount === 0 && !filterQuery.trim() && styles.buttonDisabled,
                pressed && styles.entryCardPressed,
              ]}
            >
              <Text style={[styles.filterResetLabel, { color: inkColor }]}>Limpar</Text>
            </Pressable>
            <PrimaryButton
              label={draftFilterCount > 0 ? `Aplicar (${draftFilterCount})` : 'Aplicar filtros'}
              isNight={isNight}
              onPress={applySearchFilters}
              style={styles.filterApplyButton}
            />
          </View>
        }
      >
        <View style={styles.searchFilters}>
          <View
            style={[
              styles.sheetSearchBar,
              { backgroundColor: surfaceBg },
              tactileReliefStyle(isNight, { borderColor, compact: true }),
            ]}
          >
            <Ionicons name="search-outline" size={17} color={mutedColor} accessible={false} />
            <TextInput
              accessibilityLabel="Encontrar livro, coleção ou tag"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardAppearance={isNight ? 'dark' : 'light'}
              onChangeText={setFilterQuery}
              placeholder="Encontrar livro, coleção ou tag"
              placeholderTextColor={mutedColor}
              returnKeyType="search"
              selectionColor={accentColor}
              style={[styles.sheetSearchInput, { color: inkColor }]}
              value={filterQuery}
            />
            {filterQuery.length > 0 ? (
              <Pressable
                accessibilityLabel="Limpar busca nos filtros"
                accessibilityRole="button"
                hitSlop={6}
                onPress={() => setFilterQuery('')}
                style={({ pressed }) => [styles.clearSearch, pressed && styles.favoritePressed]}
              >
                <Ionicons name="close-circle" size={17} color={mutedColor} accessible={false} />
              </Pressable>
            ) : null}
          </View>

          <TactileCard compact isNight={isNight} radius={18} style={styles.toggleCard}>
            <Pressable
              accessibilityRole="switch"
              accessibilityLabel="Somente favoritas"
              accessibilityState={{ checked: Boolean(draft.favorites) }}
              onPress={() => {
                if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                setDraft(value => ({ ...value, favorites: !value.favorites }));
              }}
              style={({ pressed }) => [styles.toggleRow, pressed && styles.entryCardPressed]}
            >
              <View
                style={[
                  styles.toggleIconBadge,
                  { backgroundColor: draft.favorites ? selectionBg : elevatedBg },
                ]}
              >
                <Ionicons
                  name={draft.favorites ? 'star' : 'star-outline'}
                  size={17}
                  color={draft.favorites ? accentColor : mutedColor}
                  accessible={false}
                />
              </View>
              <View style={styles.toggleCopy}>
                <Text style={[styles.toggleTitle, { color: inkColor }]}>Somente favoritas</Text>
                <Text style={[styles.toggleSubtitle, { color: mutedColor }]}>
                  Apenas memórias marcadas com estrela
                </Text>
              </View>
              <Ionicons
                name={draft.favorites ? 'checkmark-circle' : 'ellipse-outline'}
                size={22}
                color={draft.favorites ? accentColor : mutedColor}
                accessible={false}
              />
            </Pressable>
          </TactileCard>

          {filterGroups.length > 0 ? (
            <TactileCard compact isNight={isNight} radius={18} style={styles.filterSectionCard}>
              {filterGroups.map((group, groupIndex) => (
                <View key={group.label}>
                  {groupIndex > 0 ? (
                    <View style={[styles.sectionDivider, { backgroundColor: dividerColor }]} />
                  ) : null}
                  <View style={styles.searchFilterGroup}>
                    <Text style={[styles.colorLabel, { color: mutedColor }]}>{group.label}</Text>
                    <View style={styles.searchFilterChips}>
                      {group.matches.map(([id, name]) => (
                        <FilterChip
                          key={id}
                          label={name}
                          isNight={isNight}
                          selected={group.selected(id)}
                          onPress={() => group.select(id)}
                        />
                      ))}
                    </View>
                  </View>
                </View>
              ))}
            </TactileCard>
          ) : filterQuery.trim() ? (
            <TactileCard compact isNight={isNight} radius={16} style={styles.filterNoMatchCard}>
              <Text style={[styles.toggleSubtitle, { color: mutedColor }]}>
                Nenhum livro, coleção ou tag para &ldquo;{filterQuery.trim()}&rdquo;.
              </Text>
            </TactileCard>
          ) : null}

          <TactileCard compact isNight={isNight} radius={18} style={styles.filterSectionCard}>
            <View style={styles.searchFilterGroup}>
              <Text style={[styles.colorLabel, { color: mutedColor }]}>Período da memória</Text>
              <View style={styles.searchFilterChips}>
                {[7, 30, 90].map(days => (
                  <FilterChip
                    key={days}
                    label={`${days} dias`}
                    isNight={isNight}
                    selected={draft.days === days}
                    onPress={() => {
                      setDateError('');
                      setDraft(value => ({ ...value, days: value.days === days ? undefined : days, from: '', to: '' }));
                    }}
                  />
                ))}
              </View>
            </View>
            <View style={[styles.sectionDivider, { backgroundColor: dividerColor }]} />
            <View style={styles.activeSearch}>
              {(['from', 'to'] as const).map(field => (
                <View key={field} style={styles.dateField}>
                  <Text style={[styles.colorLabel, { color: mutedColor }]}>
                    {field === 'from' ? 'De' : 'Até'}
                  </Text>
                  <View
                    style={[
                      styles.dateInputBar,
                      { backgroundColor: elevatedBg },
                      tactileReliefStyle(isNight, { borderColor, compact: true }),
                    ]}
                  >
                    <Ionicons name="calendar-outline" size={15} color={mutedColor} accessible={false} />
                    <TextInput
                      accessibilityLabel={field === 'from' ? 'Data inicial' : 'Data final'}
                      keyboardAppearance={isNight ? 'dark' : 'light'}
                      keyboardType="numbers-and-punctuation"
                      maxLength={10}
                      onChangeText={value => {
                        setDateError('');
                        setDraft(current => ({ ...current, [field]: value, days: undefined }));
                      }}
                      placeholder="DD/MM/AAAA"
                      placeholderTextColor={mutedColor}
                      selectionColor={accentColor}
                      style={[styles.dateInputText, { color: inkColor }]}
                      value={draft[field]}
                    />
                  </View>
                </View>
              ))}
            </View>
            <FieldError isNight={isNight} message={dateError} />
          </TactileCard>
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
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={() => {
        if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
        onPress();
      }}
      style={({ pressed }) => [
        styles.filterChip,
        { backgroundColor },
        tactileReliefStyle(isNight, { borderColor, compact: true }),
        pressed && styles.entryCardPressed,
      ]}
    >
      {selected ? <Ionicons color={color} name="checkmark" size={14} accessible={false} /> : null}
      <Text numberOfLines={1} style={[styles.filterText, { color }]}>{label}</Text>
    </Pressable>
  );
}

const tabTransition = FadeIn.duration(90).reduceMotion(ReduceMotion.System);

const useStyles = makeThemeStyles(({ colors, darkTheme }) => StyleSheet.create({
  header: { minHeight: 44, alignItems: 'flex-start', justifyContent: 'center' },
  title: { fontFamily: typography.editorial, fontSize: 30, lineHeight: 40, color: colors.ink },
  entryFolder: { minHeight: 22, color: colors.inkSoft, fontSize: 11, lineHeight: 17, fontWeight: '600' },
  screen: { flex: 1, backgroundColor: colors.cream },
  darkScreen: { backgroundColor: darkTheme.bg },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', gap: 16, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 24 },
  sectionContent: { gap: 16 },
  darkTitle: { color: darkTheme.text },
  darkMutedText: { color: darkTheme.textMuted },
  activeSearch: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  dateField: { flex: 1, minWidth: 115, gap: 6 },
  dateInputBar: {
    height: 44,
    borderRadius: 13,
    paddingHorizontal: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dateInputText: {
    flex: 1,
    height: '100%',
    paddingVertical: 0,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  collectionCardWrap: { position: 'relative' },
  collectionCard: { padding: 0 },
  collectionTile: { alignItems: 'center', gap: 6, paddingTop: 22, paddingHorizontal: 12, paddingBottom: 16 },
  collectionMenuWrap: { position: 'absolute', top: 8, right: 8 },
  featuredText: { fontSize: 21, lineHeight: 29 },
  collectionName: { color: colors.ink, fontFamily: typography.editorial, fontSize: 18, lineHeight: 23, textAlign: 'center', marginTop: 4 },
  collectionCount: { color: colors.muted, fontSize: 12, lineHeight: 16, textAlign: 'center' },
  searchFilters: { gap: 14, paddingTop: 4, paddingBottom: 12 },
  sheetSearchBar: {
    height: 44,
    borderRadius: 14,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sheetSearchInput: {
    flex: 1,
    height: '100%',
    paddingVertical: 0,
    fontSize: 14,
    includeFontPadding: false,
  },
  toggleCard: { padding: 0 },
  toggleRow: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  toggleIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleCopy: { flex: 1, gap: 2 },
  toggleTitle: { fontSize: 14.5, fontWeight: '600' },
  toggleSubtitle: { fontSize: 12, lineHeight: 16 },
  filterSectionCard: { padding: 14, gap: 12 },
  filterNoMatchCard: { padding: 14, alignItems: 'center' },
  sectionDivider: { height: StyleSheet.hairlineWidth },
  searchFilterGroup: { gap: 8 },
  searchFilterChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filterFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  filterResetButton: {
    height: 50,
    paddingHorizontal: 16,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterResetLabel: { fontSize: 14, fontWeight: '600' },
  filterApplyButton: { flex: 1 },
  buttonDisabled: controls.buttonDisabled,
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchBar: {
    flex: 1,
    height: 48,
    borderRadius: 16,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchInput: {
    flex: 1,
    height: '100%',
    paddingVertical: 0,
    fontSize: 15,
    includeFontPadding: false,
  },
  clearSearch: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  filterTrigger: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBadgeText: { fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  activeFilterScroll: { marginVertical: -3 },
  activeFilterStrip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4, paddingHorizontal: 2 },
  activeFilterChip: {
    height: 32,
    maxWidth: 200,
    paddingHorizontal: 11,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  activeFilterChipText: { flexShrink: 1, fontSize: 12.5, fontWeight: '600' },
  filterChip: { minHeight: 36, maxWidth: 220, borderRadius: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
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
  colorLabel: { color: colors.muted, fontSize: 12, fontWeight: '600' },
}));
