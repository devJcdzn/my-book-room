import { useAppTheme, makeThemeStyles } from '@/src/app-theme';
import { StickerPicker, StickerPickerSheet, StickerRow } from './sticker-picker';
import type { ReactNode, Ref } from 'react';
import { FormScrollView } from '@/src/components/form-scroll-view';
import { showSaveFailure, showSaveFeedback } from '@/src/components/save-feedback';
import { AppTextInput, FieldError, useFormFieldStyles } from '@/src/components/app-text-input';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { type TextInput, Keyboard, KeyboardAvoidingView, Pressable, StyleSheet, Text, View } from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookCover } from '@/src/components/book-cover';
import { LibrarySheet } from '@/src/components/library-sheet';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, getReadingNotePalette, radii, typography } from '@/src/theme';
import { READING_FOLDER_COLORS, READING_NOTE_COLORS, getReadingNoteText, normalizeReadingNoteTags, readingNoteSearchKey } from '@/src/utils/reading-note';
import { getStickerProgress, STICKER_PACKS } from '@/src/utils/sticker-rewards';

type DiaryEntryFormProps = {
  bookId?: string;
  entryId?: string;
  folderId?: string;
  initialColor: string;
  onPageColorChange?: (color: string) => void;
  onSaved?: () => void;
  writingRef?: Ref<TextInput>;
  onBeforeNavigate?: () => void;
  renderSheet?: (fields: ReactNode, saveAction: ReactNode) => ReactNode;
};

export function DiaryEntryForm({ bookId: initialBookId, entryId, folderId: initialFolderId, initialColor, onPageColorChange, onSaved, writingRef, onBeforeNavigate, renderSheet }: DiaryEntryFormProps) {
  const { colors, darkTheme, isNight } = useAppTheme();
  const formFieldStyles = useFormFieldStyles();
  const styles = useStyles();
  const books = useLibraryStore((state) => state.books);
  const readingFolders = useLibraryStore((state) => state.readingFolders);
  const stickerRewards = useLibraryStore((state) => state.stickerRewards);
  const stickerRedemptions = useLibraryStore((state) => state.stickerRedemptions);
  const addEntry = useLibraryStore((state) => state.addReadingEntry);
  const updateEntry = useLibraryStore((state) => state.updateReadingEntry);
  const initialBook = useMemo(() => books.find(book => book.id === initialBookId)
    ?? (entryId ? books.find(book => book.readingEntries?.some(entry => entry.id === entryId)) : undefined)
    ?? books[0], [books, initialBookId, entryId]);
  const initialEntry = useMemo(() => entryId ? initialBook?.readingEntries?.find(entry => entry.id === entryId) : undefined,
    [entryId, initialBook]);
  const [selectedBookOverride, setSelectedBookId] = useState<string>();
  const selectedBookId = selectedBookOverride ?? initialBook?.id ?? '';
  const selectedBook = useMemo(() => books.find(book => book.id === selectedBookId), [books, selectedBookId]);
  const [description, setDescription] = useState(() => getReadingNoteText(initialEntry));
  const [stickerIds,setStickerIds] = useState(initialEntry?.stickerIds ?? []);
  const [tags, setTags] = useState(initialEntry?.tags ?? []);
  const [tagDraft, setTagDraft] = useState('');
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [collectionName, setCollectionName] = useState('');
  const [page, setPage] = useState(initialEntry?.page ? String(initialEntry.page) : '');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [stickersOpen, setStickersOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const { creditBalance, previewStickerIds } = useMemo(() => {
    const progress = getStickerProgress(stickerRewards, stickerRedemptions);
    const unlocked = STICKER_PACKS.filter((pack) => progress.unlockedPackIds.has(pack.id));
    const picks = unlocked
      .flatMap((pack) => pack.stickers.slice(0, 1).map((sticker) => sticker.id))
      .slice(0, 2);
    const fallback = STICKER_PACKS[0]?.stickers.slice(0, 2).map((sticker) => sticker.id) ?? [];
    return {
      creditBalance: progress.creditBalance,
      previewStickerIds: picks.length >= 2 ? picks : fallback,
    };
  }, [stickerRewards, stickerRedemptions]);
  const [pageError, setPageError] = useState('');
  const [noteColor, setNoteColor] = useState(initialEntry?.color ?? initialColor);
  const [isFavorite, setIsFavorite] = useState(initialEntry?.isFavorite ?? false);
  const [selectedFolderId, setSelectedFolderId] = useState(initialEntry?.folderId ?? initialFolderId);
  const [isBookSelectorVisible, setBookSelectorVisible] = useState(false);
  const [bookQuery, setBookQuery] = useState('');

  const pagePalette = onPageColorChange ? getReadingNotePalette(noteColor) : undefined;
  const background = pagePalette?.surface ?? (isNight ? darkTheme.bg : colors.cream);
  const text = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const actionText = isNight ? darkTheme.actionText : colors.paper;

  const showDetails = !renderSheet || detailsOpen;
  const knownTags = useMemo(() => {
    const unique = new Map<string, string>();
    if (!showDetails) return unique;
    for (const book of books) {
      for (const entry of book.readingEntries ?? []) {
        for (const tag of entry.tags ?? []) unique.set(readingNoteSearchKey(tag), tag);
      }
    }
    return unique;
  }, [books, showDetails]);
  const suggestedTags = useMemo(() => {
    const selected = new Set(tags.map(readingNoteSearchKey));
    const query = readingNoteSearchKey(tagDraft);
    const matches: string[] = [];
    for (const [key, tag] of knownTags) {
      if (!selected.has(key) && key.includes(query)) matches.push(tag);
      if (matches.length === 5) break;
    }
    return matches;
  }, [knownTags, tags, tagDraft]);
  const bookSearch = readingNoteSearchKey(bookQuery);
  const selectedFolder = readingFolders.find(folder => folder.id === selectedFolderId);

  const addTag = (value: string) => {
    setTags(current => normalizeReadingNoteTags([...current, ...value.split(',')]));
    setTagDraft('');
  };

  const chooseCollection = (id?: string) => {
    setSelectedFolderId(id);
    setCollectionOpen(false);
  };

  const createCollection = () => {
    const existing = readingFolders.find(folder => readingNoteSearchKey(folder.name) === readingNoteSearchKey(collectionName));
    const id = existing?.id ?? useLibraryStore.getState().addReadingFolder({ name: collectionName, colorId: READING_FOLDER_COLORS[0].id });
    if (id) {
      setCollectionName('');
      chooseCollection(id);
    }
  };

  const handleColorChange = (color: string) => {
    setNoteColor(color);
  };

  const handleSave = () => {
    const normalizedDescription = description.trim();
    if (!selectedBook || !normalizedDescription) return;
    const normalizedPage = page.trim();
    const parsedPage = normalizedPage ? Number(normalizedPage) : undefined;
    if (parsedPage !== undefined && (!Number.isInteger(parsedPage) || parsedPage < 1 || parsedPage > selectedBook.totalPages)) {
      setPageError(`Informe uma página entre 1 e ${selectedBook.totalPages}.`);
      Keyboard.dismiss();
      if (pagePalette) setDetailsOpen(true);
      return;
    }
    setPageError('');
    const book = useLibraryStore.getState().books.find(item => item.id === selectedBook.id);
    if (!book || (entryId && !book.readingEntries?.some(entry => entry.id === entryId))) {
      showSaveFailure('Não foi possível salvar. O livro ou a memória já não está disponível.');
      return;
    }
    if (parsedPage !== undefined && parsedPage > book.totalPages) {
      setPageError(`Informe uma página entre 1 e ${book.totalPages}.`);
      Keyboard.dismiss();
      if (pagePalette) setDetailsOpen(true);
      return;
    }
    if (process.env.EXPO_OS === 'ios') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const input = {
      stickerIds,
      title: '',
      text: normalizedDescription,
      page: parsedPage,
      isFavorite,
      color: noteColor,
      folderId: selectedFolderId,
      tags: normalizeReadingNoteTags([...tags, ...tagDraft.split(',')]),
    };
    if (entryId) updateEntry(selectedBook.id, entryId, input);
    else addEntry(selectedBook.id, input);
    showSaveFeedback('Memória salva');
    if (onSaved) onSaved();
    else router.back();
  };

  if (!selectedBook) {
    return (
      <View style={[styles.empty, { backgroundColor: background }]}>
        <Text style={[styles.emptyTitle, { color: pagePalette?.text ?? text }]}>Adicione um livro para começar uma memória.</Text>
        <Pressable onPress={() => router.navigate('/books/catalog')} style={[styles.saveButton, isNight && styles.nightSaveButton]}>
          <Text style={[styles.saveText, { color: actionText }]}>Abrir catálogo</Text>
        </Pressable>
      </View>
    );
  }

  const bookHero = (
    <View style={[styles.bookHero, isNight && styles.nightGroup, pagePalette && styles.pageBook]}>
      <BookCover bookId={selectedBook.id} color={selectedBook.coverColor} coverUrl={selectedBook.coverUrl} artwork={selectedBook.artwork} style={styles.cover} />
      <View style={styles.bookHeroCopy}>
        <Text numberOfLines={3} style={[styles.bookTitle, { color: pagePalette?.text ?? text }]}>{selectedBook.title}</Text>
        <Text numberOfLines={1} style={[styles.bookAuthor, { color: pagePalette?.muted ?? muted }]}>{selectedBook.author}</Text>

      </View>
      {!entryId && !onSaved && <Ionicons name="chevron-forward" size={17} color={pagePalette?.muted ?? muted} accessible={false} />}
    </View>
  );

  const collectionFields = (
    <View style={styles.bookList}>
      {[{ id: undefined, name: 'Sem coleção' }, ...readingFolders].map(folder => (
        <Pressable key={folder.id ?? 'none'} accessibilityRole="button"
          accessibilityState={{ selected: selectedFolderId === folder.id }}
          onPress={() => chooseCollection(folder.id)} style={[styles.collectionOption, isNight && styles.nightField]}>
          <Ionicons name="folder-outline" size={19} color={accent} accessible={false} />
          <Text style={[styles.collectionLabel, { color: text }]}>{folder.name}</Text>
          {selectedFolderId === folder.id && <Ionicons name="checkmark" size={18} color={accent} accessible={false} />}
        </Pressable>
      ))}
      <View style={styles.tagInputRow}>
        <AppTextInput accessibilityLabel="Nome da nova coleção" placeholder="Nova coleção" value={collectionName}
          maxLength={32} onChangeText={setCollectionName} onSubmitEditing={createCollection} returnKeyType="done"
          style={[formFieldStyles.field, isNight && formFieldStyles.night, styles.tagInput]} />
        <Pressable accessibilityRole="button" accessibilityLabel="Criar coleção" disabled={!collectionName.trim()}
          onPress={createCollection} style={[styles.tagAdd, !collectionName.trim() && styles.saveDisabled]}>
          <Ionicons name="add-circle-outline" size={26} color={accent} />
        </Pressable>
      </View>
    </View>
  );

  const fields = (
    <>
      {!entryId && !onSaved ? (
        <Pressable
          accessibilityHint="Escolhe outro livro para vincular a memória"
          accessibilityLabel={`Livro selecionado: ${selectedBook.title}. Alterar livro`}
          accessibilityRole="button"
          onPress={() => { Keyboard.dismiss(); setBookQuery(''); setBookSelectorVisible(true); }}
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          {bookHero}
        </Pressable>
      ) : renderSheet ? null : bookHero}

      <View style={renderSheet ? undefined : [styles.inputGroup, isNight && styles.nightGroup, pagePalette && styles.pageSection]}>
        {!pagePalette && !renderSheet && <FieldLabel isNight={isNight} label="Memória" />}
        <AppTextInput
          ref={writingRef}
          accessibilityLabel="Texto da memória"
          keyboardAppearance={isNight ? 'dark' : 'light'}
          maxLength={1000}
          multiline
          onChangeText={setDescription}
          placeholder={renderSheet ? "Escreva uma ideia ou trecho…" : "Escreva uma ideia, um trecho ou uma impressão da leitura."}
          placeholderTextColor={pagePalette?.muted}
          selectionColor={pagePalette?.accent ?? accent}
          style={renderSheet ? styles.quickWriting : [formFieldStyles.field, isNight && formFieldStyles.night, styles.descriptionInput, pagePalette && styles.pageWriting, pagePalette && { color: pagePalette.text }]}
          textAlignVertical="top"
          value={description}
        />
      </View>

      {pagePalette ? (
        stickerIds.length > 0 ? (
          <View style={styles.stickerShowcase}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Editar stickers da memória"
              onPress={() => { Keyboard.dismiss(); setStickersOpen(true); }}
              style={({ pressed }) => [styles.appliedStickers, pressed && styles.pressed]}
            >
              <StickerRow ids={stickerIds} size={68} gap={14} scrapbook />
            </Pressable>
            {stickerIds.length < 3 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Adicionar mais um sticker"
                onPress={() => { Keyboard.dismiss(); setStickersOpen(true); }}
                style={({ pressed }) => [
                  styles.addStickerSlot,
                  {
                    borderColor: pagePalette.border,
                    backgroundColor: 'rgba(255, 255, 255, 0.34)',
                  },
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name="add" size={22} color={pagePalette.muted} accessible={false} />
              </Pressable>
            ) : null}
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Decorar com stickers. Escolha até 3 stickers para esta memória."
            onPress={() => {
              if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
              Keyboard.dismiss();
              setStickersOpen(true);
            }}
            style={({ pressed }) => [
              styles.stickerCtaCard,
              {
                borderColor: pagePalette.border,
                backgroundColor: 'rgba(255, 255, 255, 0.56)',
              },
              pressed && styles.pressed,
            ]}
          >
            <View
              style={[
                styles.stickerCtaStage,
                {
                  backgroundColor: 'rgba(255, 255, 255, 0.72)',
                },
              ]}
            >
              <StickerRow ids={previewStickerIds} size={42} gap={4} scrapbook />
            </View>
            <View style={styles.stickerCtaCopy}>
              <Text style={[styles.stickerCtaTitle, { color: pagePalette.text }]}>
                Decorar com stickers
              </Text>
              <Text style={[styles.stickerCtaSubtitle, { color: pagePalette.muted }]}>
                {creditBalance.total > 0
                  ? `Adicione até 3 stickers · ${creditBalance.total} ${creditBalance.total === 1 ? 'crédito disponível' : 'créditos disponíveis'}`
                  : 'Escolha até 3 stickers para ilustrar esta memória'}
              </Text>
            </View>
            <View style={[styles.stickerCtaAction, { backgroundColor: accent }]}>
              <Ionicons name="add" size={20} color={actionText} accessible={false} />
            </View>
          </Pressable>
        )
      ) : null}
    </>
  );

  const pageInput = (
    <AppTextInput
      accessibilityLabel="Página da memória, opcional"
      keyboardAppearance={isNight ? 'dark' : 'light'}
      keyboardType="number-pad"
      invalid={Boolean(pageError)}
      onChangeText={(value) => { setPage(value.replace(/\D/g, '')); setPageError(''); }}
      placeholder={renderSheet ? "Página" : `1–${selectedBook.totalPages}`}
      placeholderTextColor={muted}
      selectionColor={accent}
      style={renderSheet ? styles.quickPage : [formFieldStyles.field, isNight && formFieldStyles.night, pagePalette && styles.detailInput]}
      value={page}
    />
  );
  const extraFields = showDetails && (
    <>
      <View style={[styles.inputGroup, isNight && styles.nightGroup, pagePalette && styles.pageSection]}>
        <FieldLabel isNight={isNight} label="Tags" optional />
        {!!tags.length && (
          <View style={styles.tagList}>
            {tags.map(tag => (
              <Pressable key={readingNoteSearchKey(tag)} accessibilityRole="button" accessibilityLabel={`Remover tag ${tag}`}
                onPress={() => setTags(current => current.filter(item => item !== tag))}
                style={[styles.tag, { backgroundColor: isNight ? darkTheme.selection : colors.sageSoft }]}>
                <Text style={[styles.tagLabel, { color: accent }]}>{tag}</Text>
                <Ionicons name="close" size={15} color={accent} accessible={false} />
              </Pressable>
            ))}
          </View>
        )}
        {tags.length < 12 && (
          <>
            <View style={styles.tagInputRow}>
              <AppTextInput accessibilityLabel="Nova tag" value={tagDraft} onChangeText={setTagDraft}
                onSubmitEditing={() => addTag(tagDraft)} maxLength={32} returnKeyType="done"
                placeholder={pagePalette ? "Adicionar tag" : "Personagem, tema ou capítulo"} style={[formFieldStyles.field, isNight && formFieldStyles.night, styles.tagInput, pagePalette && styles.detailInput]} />
              <Pressable accessibilityRole="button" accessibilityLabel="Adicionar tag" disabled={!tagDraft.trim()}
                onPress={() => addTag(tagDraft)} style={[styles.tagAdd, !tagDraft.trim() && styles.saveDisabled]}>
                <Ionicons name="add-circle-outline" size={26} color={accent} />
              </Pressable>
            </View>
            {!!suggestedTags.length && (
              <View style={styles.tagList}>
                {suggestedTags.map(tag => (
                  <Pressable key={tag} accessibilityRole="button" accessibilityLabel={`Usar tag ${tag}`} onPress={() => addTag(tag)}
                    style={[styles.tag, { borderColor: isNight ? darkTheme.border : colors.line, borderWidth: StyleSheet.hairlineWidth }]}>
                    <Ionicons name="add" size={15} color={muted} accessible={false} />
                    <Text style={[styles.tagLabel, { color: muted }]}>{tag}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </>
        )}
      </View>

      <Pressable accessibilityRole="button" accessibilityLabel={`Coleção: ${selectedFolder?.name ?? 'Nenhuma'}`}
        onPress={() => { if (!renderSheet && !pagePalette) Keyboard.dismiss(); setCollectionOpen(!collectionOpen); }}
        style={({ pressed }) => [styles.collectionRow, isNight && styles.nightGroup, pagePalette && styles.pageSection, pressed && styles.pressed]}>
        <Ionicons name="folder-outline" size={21} color={accent} accessible={false} />
        <View style={styles.bookHeroCopy}>
          <Text style={[styles.label, { color: text }]}>Coleção</Text>
          <Text style={{ color: muted }}>{selectedFolder?.name ?? 'Sem coleção'}</Text>
        </View>
        <Ionicons name="chevron-forward" size={17} color={muted} accessible={false} />
      </Pressable>

      {(onSaved || pagePalette) && collectionOpen && collectionFields}

      <View style={styles.colorSection}>
        <FieldLabel label="Cor da memória" isNight={isNight} />
        <View style={styles.colorOptions}>
          {READING_NOTE_COLORS.map((color, index) => {
            const selected = noteColor === color;
            const swatch = getReadingNotePalette(color);
            return (
              <Pressable
                key={color}
                accessibilityLabel={`Selecionar cor ${index + 1}`}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                hitSlop={5}
                onPress={() => { handleColorChange(color); onPageColorChange?.(color); }}
                style={[styles.colorOption, { backgroundColor: swatch.surface, borderColor: selected ? swatch.accent : swatch.border }, selected && styles.selectedColorOption]}
              >
                {selected ? <Ionicons color={swatch.accent} name="checkmark" size={19} /> : null}
              </Pressable>
            );
          })}
        </View>
      </View>

      {!pagePalette && (
        <StickerPicker
          inline
          value={stickerIds}
          onChange={setStickerIds}
          limit={3}
          isNight={isNight}
          onBeforeNavigate={onBeforeNavigate ?? onSaved}
        />
      )}

      <Pressable
        accessibilityLabel={isFavorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
        accessibilityRole="button"
        accessibilityState={{ selected: isFavorite }}
        onPress={() => setIsFavorite((value) => !value)}
        style={[styles.favoriteAction, isNight && styles.nightField, isFavorite && { backgroundColor: isNight ? darkTheme.selection : colors.sageSoft, borderColor: accent }, pagePalette && styles.pageFavorite]}
      >
        <Ionicons color={accent} name={isFavorite ? 'star' : 'star-outline'} size={18} />
        <Text style={[styles.favoriteText, { color: text }]}>{isFavorite ? 'Memória favorita' : 'Adicionar aos favoritos'}</Text>
      </Pressable>
    </>
  );

  const details = (
    <>
      {renderSheet ? (
        <>
          <View style={[styles.quickTools, { borderColor: isNight ? darkTheme.border : colors.line }]}>
            <View style={[styles.quickPageRow, { backgroundColor: isNight ? darkTheme.surfaceElevated : colors.softFill }]}>
              <Ionicons name="bookmark-outline" size={16} color={muted} />
              {pageInput}
            </View>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: detailsOpen }}
              onPress={() => { Keyboard.dismiss(); setDetailsOpen(open => !open); }}
              style={({ pressed }) => [styles.quickTool, pressed && styles.pressed]}>
              <Text style={{ color: accent, fontWeight: '600' }}>Detalhes</Text>
              <Ionicons name={detailsOpen ? 'chevron-up' : 'chevron-down'} size={16} color={accent} />
            </Pressable>
          </View>
          <FieldError isNight={isNight} message={pageError} />
        </>
      ) : (
        <View style={[styles.inputGroup, isNight && styles.nightGroup, pagePalette && styles.pageSection]}>
          <FieldLabel isNight={isNight} label="Página" optional />
          {pageInput}
          <FieldError isNight={isNight} message={pageError} />
        </View>
      )}

      {extraFields}
    </>
  );

  if (renderSheet) {
    const disabled = !description.trim();
    return renderSheet(<>{fields}{details}</>, (
      <Pressable accessibilityRole="button" accessibilityLabel="Salvar memória" disabled={disabled}
        accessibilityState={{ disabled }} onPress={handleSave}
        style={({ pressed }) => [styles.quickSave, pressed && styles.pressed]}>
        <Text style={[styles.quickSaveText, { color: disabled ? muted : accent }]}>Salvar</Text>
      </Pressable>
    ));
  }

  const saveButton = (
    <Pressable accessibilityRole="button" disabled={!description.trim()} onPress={handleSave} style={({ pressed }) => [styles.saveButton, isNight && styles.nightSaveButton, !description.trim() && styles.saveDisabled, pressed && styles.pressed]}>
      <Text numberOfLines={1} style={[styles.saveText, { color: actionText }]}>
        {pagePalette ? 'Salvar' : entryId ? 'Salvar alterações' : 'Salvar memória'}
      </Text>
    </Pressable>
  );



  return (
    <>
      <KeyboardAvoidingView behavior={process.env.EXPO_OS === 'ios' ? 'padding' : 'height'} style={styles.editor}>
        <FormScrollView
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustKeyboardInsets={!pagePalette}
          contentContainerStyle={styles.content}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          style={{ flex: 1, backgroundColor: background }}
        >
          {fields}
          {!pagePalette && <>{details}{saveButton}</>}
        </FormScrollView>
        {pagePalette && (
          <View style={[styles.editorFooter, { backgroundColor: background, paddingBottom: Math.max(8, insets.bottom) }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={stickerIds.length > 0 ? `Stickers, ${stickerIds.length} selecionados` : 'Stickers'}
              onPress={() => {
                Keyboard.dismiss();
                setStickersOpen(true);
              }}
              style={({ pressed }) => [
                styles.stickerFooterButton,
                {
                  borderColor: stickerIds.length > 0 ? accent : pagePalette.border,
                  backgroundColor: stickerIds.length > 0
                    ? (isNight ? darkTheme.selection : colors.sageSoft)
                    : (isNight ? 'rgba(255, 255, 255, 0.05)' : 'rgba(255, 255, 255, 0.36)'),
                },
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name={stickerIds.length > 0 ? 'sparkles' : 'sparkles-outline'}
                size={17}
                color={stickerIds.length > 0 ? accent : pagePalette.text}
                accessible={false}
              />
              <Text style={[styles.favoriteText, { color: stickerIds.length > 0 ? accent : pagePalette.text }]}>
                Stickers
              </Text>
              {stickerIds.length > 0 ? (
                <View style={[styles.stickerCountBadge, { backgroundColor: accent }]}>
                  <Text style={[styles.stickerCountText, { color: isNight ? darkTheme.actionText : colors.paper }]}>
                    {stickerIds.length}
                  </Text>
                </View>
              ) : null}
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => { Keyboard.dismiss(); setDetailsOpen(true); }}
              style={({ pressed }) => [styles.detailsButton, { borderColor: pagePalette.border }, pressed && styles.pressed]}>
              <Ionicons name="options-outline" size={19} color={pagePalette.text} accessible={false} />
              <Text style={[styles.favoriteText, { color: pagePalette.text }]}>Detalhes</Text>
            </Pressable>
            <View style={styles.editor}>{saveButton}</View>
          </View>
        )}
      </KeyboardAvoidingView>

      {pagePalette && (
        <StickerPickerSheet
          visible={stickersOpen}
          onClose={() => setStickersOpen(false)}
          value={stickerIds}
          onChange={setStickerIds}
          limit={3}
          isNight={isNight}
        />
      )}

      {pagePalette && (
        <LibrarySheet hasForm height={590} backgroundColor={isNight ? darkTheme.surface : colors.paper}
          mutedColor={muted} textColor={text} title="Detalhes da memória"
          visible={detailsOpen} onClose={() => { Keyboard.dismiss(); setDetailsOpen(false); setCollectionOpen(false); }}>
          <View style={styles.detailsFields}>{details}</View>
        </LibrarySheet>
      )}

      <LibrarySheet hasForm backgroundColor={isNight ? darkTheme.surface : colors.paper}
        height={460} mutedColor={muted} onClose={() => setCollectionOpen(false)}
        textColor={text} title="Coleções" visible={!pagePalette && !onSaved && collectionOpen}>
        {collectionFields}
      </LibrarySheet>

      <LibrarySheet
        hasForm
        backgroundColor={isNight ? darkTheme.surface : colors.paper}
        description="Escolha o livro ao qual esta memória ficará vinculada."
        height={620}
        mutedColor={isNight ? darkTheme.textMuted : colors.muted}
        onClose={() => setBookSelectorVisible(false)}
        textColor={isNight ? darkTheme.text : colors.ink}
        title="Vincular a um livro"
        visible={isBookSelectorVisible}
      >
        <View style={styles.bookList}>
          <AppTextInput accessibilityLabel="Buscar livro" placeholder="Buscar por título ou autor" value={bookQuery}
            onChangeText={setBookQuery} style={[formFieldStyles.field, isNight && formFieldStyles.night]} />
          {isBookSelectorVisible && books.filter(book => !bookSearch || readingNoteSearchKey(`${book.title} ${book.author}`).includes(bookSearch)).map((book) => (
            <Pressable
              key={book.id}
              accessibilityRole="button"
              accessibilityState={{ selected: selectedBookId === book.id }}
              onPress={() => { setSelectedBookId(book.id); setBookSelectorVisible(false); }}
              style={[styles.bookOption, isNight && styles.nightField]}
            >
              <BookCover bookId={book.id} color={book.coverColor} coverUrl={book.coverUrl} artwork={book.artwork} style={styles.optionCover} />
              <View style={styles.bookOptionInfo}>
                <Text numberOfLines={2} style={[styles.bookOptionTitle, isNight && styles.nightText]}>{book.title}</Text>
                <Text numberOfLines={1} style={[styles.bookOptionAuthor, isNight && styles.nightMuted]}>{book.author}</Text>
              </View>
              {selectedBookId === book.id ? <Ionicons color={accent} name="checkmark-circle" size={20} /> : null}
            </Pressable>
          ))}
        </View>
      </LibrarySheet>
    </>
  );
}

function FieldLabel({ label, optional, isNight }: { label: string; optional?: boolean; isNight: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.labelRow}>
      <Text style={[styles.label, isNight && styles.nightText]}>{label}</Text>
      {optional ? <Text style={[styles.optionalLabel, isNight && styles.nightMuted]}>Opcional</Text> : null}
    </View>
  );
}

const useStyles = makeThemeStyles(({ colors, darkTheme }) => StyleSheet.create({
  editor: { flex: 1 },
  editorFooter: { flexDirection: 'row', alignItems: 'stretch', gap: 8, paddingHorizontal: 20, paddingTop: 8 },
  stickerFooterButton: { minHeight: 44, flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 11, borderWidth: StyleSheet.hairlineWidth, borderRadius: radii.medium, borderCurve: 'continuous' },
  stickerCountBadge: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  stickerCountText: { fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  stickerShowcase: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 14, paddingTop: 4, paddingBottom: 8 },
  appliedStickers: { alignSelf: 'flex-start', paddingVertical: 4 },
  addStickerSlot: { width: 52, height: 52, borderRadius: radii.medium, borderCurve: 'continuous', borderWidth: 1, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  stickerCtaCard: {
    minHeight: 82,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 22,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  stickerCtaStage: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 15,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickerCtaCopy: {
    flex: 1,
    gap: 3,
  },
  stickerCtaTitle: {
    fontFamily: typography.editorial,
    fontSize: 18,
    lineHeight: 23,
  },
  stickerCtaSubtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  stickerCtaAction: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailsButton: { minHeight: 44, flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 11, borderWidth: StyleSheet.hairlineWidth, borderRadius: radii.medium, borderCurve: 'continuous' },
  detailsFields: { gap: 18 },
  detailInput: { minHeight: 44, paddingVertical: 8 },
  tagList: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  tag: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, borderRadius: radii.full },
  tagLabel: { flexShrink: 1, fontSize: 13, fontWeight: '500' },
  tagInputRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tagInput: { flex: 1, minWidth: 0 },
  tagAdd: controls.iconButton,
  collectionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, backgroundColor: colors.paper, borderRadius: radii.large, borderCurve: 'continuous' },
  collectionOption: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 12, borderRadius: radii.medium, backgroundColor: colors.softFill },
  collectionLabel: { flex: 1 },
  content: { gap: 20, padding: 20, paddingTop: 8, paddingBottom: 42 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20, padding: 24 },
  emptyTitle: { color: colors.ink, fontFamily: typography.editorial, fontSize: 21, textAlign: 'center' },
  bookHero: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, backgroundColor: colors.paper, borderRadius: radii.large, borderCurve: 'continuous' },
  bookHeroCopy: { flex: 1, gap: 5 },
  cover: { width: 48, height: 72, borderRadius: 6, overflow: 'hidden' },
  bookTitle: { fontFamily: typography.editorial, fontSize: 17, lineHeight: 24 },
  bookAuthor: { fontSize: 13, lineHeight: 18 },
  colorSection: { gap: 12 },
  colorOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  colorOption: { ...controls.iconButton, borderWidth: 1, borderColor: 'rgba(50, 37, 31, 0.13)', alignItems: 'center', justifyContent: 'center' },
  selectedColorOption: { borderWidth: 2 },
  inputGroup: { gap: 12, padding: 16, borderRadius: radii.large, borderCurve: 'continuous', backgroundColor: colors.paper },
  nightGroup: { backgroundColor: darkTheme.surface },
  labelRow: { minHeight: 20, flexDirection: 'row', alignItems: 'baseline', gap: 7 },
  label: { color: colors.ink, fontFamily: typography.editorial, fontSize: 18, lineHeight: 24 },
  optionalLabel: { color: colors.muted, fontSize: 12 },
  pageBook: { padding: 0, backgroundColor: 'transparent' },
  pageSection: { padding: 0, backgroundColor: 'transparent' },
  quickSave: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'flex-end' },
  quickSaveText: { fontSize: 16, fontWeight: '600' },
  quickWriting: { height: 142, paddingHorizontal: 2, paddingVertical: 12, fontSize: 17, lineHeight: 26 },
  quickTools: { paddingTop: 10, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, gap: 8 },
  quickPageRow: { flexDirection: 'row', gap: 6, alignItems: 'center', paddingHorizontal: 12, borderRadius: radii.medium, minWidth: 104, maxWidth: '55%' },
  quickPage: { minWidth: 56, flexShrink: 1, minHeight: 44, fontSize: 15, paddingHorizontal: 0 },
  quickTool: { flexDirection: 'row', gap: 6, minHeight: 46, alignItems: 'center' },
  pageWriting: { minHeight: 136, backgroundColor: 'transparent', borderWidth: 0, paddingHorizontal: 0, paddingVertical: 8, fontSize: 19, lineHeight: 29 },
  pageFavorite: { backgroundColor: 'transparent', borderWidth: 0, paddingHorizontal: 0 },
  descriptionInput: { minHeight: 215, lineHeight: 25, fontSize: 17 },
  nightField: { backgroundColor: darkTheme.inputBg, borderColor: darkTheme.inputBorder, color: darkTheme.text },
  nightText: { color: darkTheme.text },
  nightMuted: { color: darkTheme.textMuted },
  favoriteAction: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 13, paddingVertical: 10, borderRadius: radii.medium, backgroundColor: 'rgba(255, 255, 255, 0.46)', borderWidth: 1, borderColor: 'rgba(50, 37, 31, 0.1)' },
  favoriteText: { color: colors.inkSoft, fontSize: 13, fontWeight: '600' },
  saveButton: { ...controls.button, backgroundColor: colors.ink },
  nightSaveButton: { backgroundColor: darkTheme.primary },
  saveDisabled: controls.buttonDisabled,
  saveText: { ...controls.buttonText, color: colors.white },
  pressed: controls.buttonPressed,
  bookList: { gap: 9, paddingBottom: 8 },
  bookOption: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: radii.medium, backgroundColor: 'rgba(50, 37, 31, 0.05)' },
  optionCover: { width: 35, height: 50, borderRadius: 4 },
  bookOptionInfo: { flex: 1, gap: 3 },
  bookOptionTitle: { color: colors.ink, fontSize: 13, fontWeight: '600' },
  bookOptionAuthor: { color: colors.muted, fontSize: 11 },
}));
