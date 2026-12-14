import { useAppTheme, makeThemeStyles } from '@/src/app-theme';
import { PrimaryButton } from '@/src/components/primary-button';
import { STICKER_ASSETS } from '@/src/components/sticker-assets';
import { TactileCard } from '@/src/components/tactile-card';
import { StickerPicker, StickerPickerSheet, StickerRow } from './sticker-picker';
import type { ReactNode, Ref } from 'react';
import { FormScrollView } from '@/src/components/form-scroll-view';
import { showSaveFailure, showSaveFeedback } from '@/src/components/save-feedback';
import { AppTextInput, FieldError, useFormFieldStyles } from '@/src/components/app-text-input';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { type TextInput, Keyboard, KeyboardAvoidingView, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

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
  const { height } = useWindowDimensions();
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
  const dividerColor = isNight ? darkTheme.borderSubtle : colors.lineSubtle;
  const iconChipBg = isNight ? darkTheme.surfaceElevated : colors.softFill;
  const selectionBg = isNight ? darkTheme.selection : colors.sageSoft;
  const inputBg = isNight ? darkTheme.inputBg : colors.softFill;
  const inputBorder = isNight ? darkTheme.inputBorder : colors.inputBorder;
  const favoriteStarColor = isNight ? '#E8B866' : accent;
  const hasDetails = Boolean(page.trim() || tags.length > 0 || selectedFolderId || isFavorite);

  const folderTint = (colorId: string) => {
    const match = READING_FOLDER_COLORS.find((item) => item.id === colorId);
    return match ? (isNight ? match.dark : match.light) : colorId;
  };

  const closeDetails = () => {
    Keyboard.dismiss();
    setDetailsOpen(false);
    setCollectionOpen(false);
  };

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
    <PrimaryButton
      label={pagePalette ? 'Salvar' : entryId ? 'Salvar alterações' : 'Salvar memória'}
      disabled={!description.trim()}
      onPress={handleSave}
      {...(pagePalette
        ? {
            backgroundColor: pagePalette.text,
            textColor: '#FAF5EE',
            style: styles.footerSaveButton,
          }
        : {})}
    />
  );

  const firstStickerAsset = stickerIds[0] ? STICKER_ASSETS[stickerIds[0]] : undefined;

  const detailsSheetContent = pagePalette ? (
    <View style={styles.detailsFields}>
      <TactileCard compact isNight={isNight} radius={18} style={styles.detailCard}>
        <View style={styles.detailRow}>
          <View style={[styles.detailIconChip, { backgroundColor: iconChipBg }]}>
            <Ionicons name="bookmark-outline" size={17} color={accent} accessible={false} />
          </View>
          <View style={styles.detailRowCopy}>
            <Text style={[styles.detailRowTitle, { color: text }]}>Página</Text>
            <Text style={[styles.detailRowSub, { color: muted }]}>
              Até {selectedBook.totalPages} págs. · Opcional
            </Text>
          </View>
          <AppTextInput
            accessibilityLabel="Página da memória, opcional"
            keyboardAppearance={isNight ? 'dark' : 'light'}
            keyboardType="number-pad"
            invalid={Boolean(pageError)}
            onChangeText={(value) => {
              setPage(value.replace(/\D/g, ''));
              setPageError('');
            }}
            placeholder="—"
            placeholderTextColor={muted}
            selectionColor={accent}
            style={[
              styles.detailPageInput,
              { backgroundColor: inputBg, borderColor: inputBorder, color: text },
            ]}
            value={page}
          />
        </View>
        {pageError ? (
          <View style={styles.detailPageError}>
            <FieldError isNight={isNight} message={pageError} />
          </View>
        ) : null}

        <View style={[styles.detailDivider, { backgroundColor: dividerColor }]} />

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: collectionOpen }}
          accessibilityLabel={`Coleção: ${selectedFolder?.name ?? 'Sem coleção'}`}
          onPress={() => {
            if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
            Keyboard.dismiss();
            setCollectionOpen((open) => !open);
          }}
          style={({ pressed }) => [styles.detailRow, pressed && styles.pressed]}
        >
          <View style={[styles.detailIconChip, { backgroundColor: iconChipBg }]}>
            <Ionicons name="folder-outline" size={17} color={accent} accessible={false} />
          </View>
          <View style={styles.detailRowCopy}>
            <Text style={[styles.detailRowTitle, { color: text }]}>Coleção</Text>
            <View style={styles.detailFolderMeta}>
              {selectedFolder ? (
                <View
                  style={[
                    styles.folderDot,
                    { backgroundColor: folderTint(selectedFolder.colorId), borderColor: dividerColor },
                  ]}
                />
              ) : null}
              <Text numberOfLines={1} style={[styles.detailRowSub, { color: muted }]}>
                {selectedFolder?.name ?? 'Sem coleção'}
              </Text>
            </View>
          </View>
          <Ionicons
            name={collectionOpen ? 'chevron-up' : 'chevron-down'}
            size={17}
            color={muted}
            accessible={false}
          />
        </Pressable>

        {collectionOpen ? (
          <View style={[styles.collectionInlinePanel, { borderTopColor: dividerColor }]}>
            {[{ id: undefined, name: 'Sem coleção', colorId: undefined }, ...readingFolders].map((folder) => {
              const selected = selectedFolderId === folder.id;
              return (
                <Pressable
                  key={folder.id ?? 'none'}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                    chooseCollection(folder.id);
                  }}
                  style={({ pressed }) => [
                    styles.collectionInlineOption,
                    selected && { backgroundColor: selectionBg },
                    pressed && styles.pressed,
                  ]}
                >
                  {folder.colorId ? (
                    <View
                      style={[
                        styles.folderDot,
                        { backgroundColor: folderTint(folder.colorId), borderColor: dividerColor },
                      ]}
                    />
                  ) : (
                    <Ionicons name="folder-open-outline" size={15} color={selected ? accent : muted} accessible={false} />
                  )}
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.collectionInlineLabel,
                      { color: selected ? accent : text },
                      selected && styles.collectionInlineLabelSelected,
                    ]}
                  >
                    {folder.name}
                  </Text>
                  {selected ? (
                    <Ionicons name="checkmark" size={17} color={accent} accessible={false} />
                  ) : null}
                </Pressable>
              );
            })}
            <View style={[styles.detailInputCapsule, { backgroundColor: inputBg, borderColor: inputBorder }]}>
              <AppTextInput
                accessibilityLabel="Nome da nova coleção"
                placeholder="Nova coleção"
                placeholderTextColor={muted}
                selectionColor={accent}
                value={collectionName}
                maxLength={32}
                onChangeText={setCollectionName}
                onSubmitEditing={createCollection}
                returnKeyType="done"
                style={styles.detailCapsuleInput}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Criar coleção"
                disabled={!collectionName.trim()}
                onPress={createCollection}
                style={({ pressed }) => [
                  styles.detailCapsuleAdd,
                  { backgroundColor: collectionName.trim() ? accent : 'transparent' },
                  pressed && collectionName.trim() && styles.pressed,
                ]}
              >
                <Ionicons
                  name="add"
                  size={18}
                  color={collectionName.trim() ? actionText : muted}
                  accessible={false}
                />
              </Pressable>
            </View>
          </View>
        ) : null}

        <View style={[styles.detailDivider, { backgroundColor: dividerColor }]} />

        <Pressable
          accessibilityLabel={isFavorite ? 'Remover dos favoritos' : 'Marcar como favorita'}
          accessibilityRole="button"
          accessibilityState={{ selected: isFavorite }}
          onPress={() => {
            if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
            setIsFavorite((value) => !value);
          }}
          style={({ pressed }) => [styles.detailRow, pressed && styles.pressed]}
        >
          <View style={[styles.detailIconChip, { backgroundColor: isFavorite ? selectionBg : iconChipBg }]}>
            <Ionicons
              name={isFavorite ? 'star' : 'star-outline'}
              size={17}
              color={isFavorite ? favoriteStarColor : muted}
              accessible={false}
            />
          </View>
          <View style={styles.detailRowCopy}>
            <Text style={[styles.detailRowTitle, { color: text }]}>
              {isFavorite ? 'Memória favorita' : 'Marcar como favorita'}
            </Text>
            <Text style={[styles.detailRowSub, { color: muted }]}>
              Destacar no topo do diário
            </Text>
          </View>
          {isFavorite ? (
            <View style={[styles.favoriteStatePill, { backgroundColor: selectionBg, borderColor: accent }]}>
              <Ionicons name="checkmark" size={13} color={accent} accessible={false} />
              <Text style={[styles.favoriteStateText, { color: accent }]}>Ativa</Text>
            </View>
          ) : (
            <View style={[styles.favoriteEmptyCircle, { borderColor: dividerColor }]} />
          )}
        </Pressable>
      </TactileCard>

      <TactileCard compact isNight={isNight} radius={18} style={styles.detailCardPadded}>
        <View style={styles.detailCardHeader}>
          <Ionicons name="color-palette-outline" size={15} color={muted} accessible={false} />
          <Text style={[styles.detailCardHeading, { color: muted }]}>Papel da memória</Text>
        </View>
        <View style={styles.detailColorRow}>
          {READING_NOTE_COLORS.map((color, index) => {
            const selected = noteColor === color;
            const swatch = getReadingNotePalette(color);
            return (
              <Pressable
                key={color}
                accessibilityLabel={`Selecionar cor ${index + 1}`}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                hitSlop={4}
                onPress={() => {
                  if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                  handleColorChange(color);
                  onPageColorChange?.(color);
                }}
                style={({ pressed }) => [
                  styles.detailSwatch,
                  {
                    backgroundColor: swatch.surface,
                    borderColor: selected ? swatch.accent : swatch.border,
                    borderWidth: selected ? 2.5 : 1,
                  },
                  pressed && styles.pressed,
                ]}
              >
                {selected ? <Ionicons color={swatch.accent} name="checkmark" size={18} accessible={false} /> : null}
              </Pressable>
            );
          })}
        </View>
      </TactileCard>

      <TactileCard compact isNight={isNight} radius={18} style={styles.detailCardPadded}>
        <View style={styles.detailCardHeaderRow}>
          <View style={styles.detailCardHeader}>
            <Ionicons name="pricetag-outline" size={15} color={muted} accessible={false} />
            <Text style={[styles.detailCardHeading, { color: muted }]}>Tags</Text>
          </View>
          <Text style={[styles.detailCardHint, { color: muted }]}>
            {tags.length > 0 ? `${tags.length}/12` : 'Opcional'}
          </Text>
        </View>

        {tags.length < 12 ? (
          <View style={[styles.detailInputCapsule, { backgroundColor: inputBg, borderColor: inputBorder }]}>
            <AppTextInput
              accessibilityLabel="Nova tag"
              value={tagDraft}
              onChangeText={setTagDraft}
              onSubmitEditing={() => {
                if (tagDraft.trim()) addTag(tagDraft);
              }}
              maxLength={32}
              returnKeyType="done"
              placeholder="Adicionar tag"
              placeholderTextColor={muted}
              selectionColor={accent}
              style={styles.detailCapsuleInput}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Adicionar tag"
              disabled={!tagDraft.trim()}
              onPress={() => addTag(tagDraft)}
              style={({ pressed }) => [
                styles.detailCapsuleAdd,
                { backgroundColor: tagDraft.trim() ? accent : 'transparent' },
                pressed && tagDraft.trim() && styles.pressed,
              ]}
            >
              <Ionicons
                name="add"
                size={18}
                color={tagDraft.trim() ? actionText : muted}
                accessible={false}
              />
            </Pressable>
          </View>
        ) : null}

        {tags.length > 0 ? (
          <View style={styles.detailTagChips}>
            {tags.map((tag) => (
              <Pressable
                key={readingNoteSearchKey(tag)}
                accessibilityRole="button"
                accessibilityLabel={`Remover tag ${tag}`}
                onPress={() => {
                  if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                  setTags((current) => current.filter((item) => item !== tag));
                }}
                style={({ pressed }) => [styles.detailTagChip, { backgroundColor: selectionBg }, pressed && styles.pressed]}
              >
                <Text style={[styles.detailTagChipText, { color: accent }]}>{tag}</Text>
                <Ionicons name="close" size={14} color={accent} accessible={false} />
              </Pressable>
            ))}
          </View>
        ) : null}

        {suggestedTags.length > 0 ? (
          <View style={styles.detailTagChips}>
            {suggestedTags.map((tag) => (
              <Pressable
                key={tag}
                accessibilityRole="button"
                accessibilityLabel={`Usar tag ${tag}`}
                onPress={() => {
                  if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                  addTag(tag);
                }}
                style={({ pressed }) => [
                  styles.detailTagChip,
                  { borderColor: dividerColor, borderWidth: StyleSheet.hairlineWidth },
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name="add" size={14} color={muted} accessible={false} />
                <Text style={[styles.detailTagChipText, { color: muted }]}>{tag}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </TactileCard>
    </View>
  ) : null;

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
                styles.footerPillButton,
                {
                  borderColor: stickerIds.length > 0 ? pagePalette.accent : pagePalette.border,
                  backgroundColor: stickerIds.length > 0
                    ? 'rgba(50, 37, 31, 0.10)'
                    : 'rgba(255, 255, 255, 0.44)',
                  boxShadow: [
                    { offsetX: 0, offsetY: 1, blurRadius: 0, color: 'rgba(255, 255, 255, 0.50)', inset: true },
                    { offsetX: 0, offsetY: pressed ? -0.5 : -2, blurRadius: 0, color: 'rgba(50, 37, 31, 0.14)', inset: true },
                  ],
                },
                pressed && styles.footerPillPressed,
              ]}
            >
              {firstStickerAsset ? (
                <Image source={firstStickerAsset} contentFit="contain" style={styles.footerStickerThumb} accessible={false} />
              ) : (
                <Ionicons name="shapes-outline" size={16} color={pagePalette.text} accessible={false} />
              )}
              <Text style={[styles.footerPillLabel, { color: pagePalette.text }]}>
                Stickers
              </Text>
              {stickerIds.length > 0 ? (
                <View style={[styles.stickerCountBadge, { backgroundColor: pagePalette.text }]}>
                  <Text style={styles.stickerCountText}>
                    {stickerIds.length}
                  </Text>
                </View>
              ) : null}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Detalhes da memória"
              onPress={() => {
                Keyboard.dismiss();
                setDetailsOpen(true);
              }}
              style={({ pressed }) => [
                styles.footerPillButton,
                {
                  borderColor: pagePalette.border,
                  backgroundColor: 'rgba(255, 255, 255, 0.44)',
                  boxShadow: [
                    { offsetX: 0, offsetY: 1, blurRadius: 0, color: 'rgba(255, 255, 255, 0.50)', inset: true },
                    { offsetX: 0, offsetY: pressed ? -0.5 : -2, blurRadius: 0, color: 'rgba(50, 37, 31, 0.14)', inset: true },
                  ],
                },
                pressed && styles.footerPillPressed,
              ]}
            >
              <Ionicons name="options-outline" size={17} color={pagePalette.text} accessible={false} />
              <Text style={[styles.footerPillLabel, { color: pagePalette.text }]}>Detalhes</Text>
              {hasDetails ? (
                <View style={[styles.detailsActiveDot, { backgroundColor: pagePalette.accent }]} />
              ) : null}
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
        <LibrarySheet
          hasForm
          height={Math.min(640, Math.round(height * 0.82))}
          backgroundColor={isNight ? darkTheme.bg : colors.cream}
          mutedColor={muted}
          textColor={text}
          title="Detalhes da memória"
          visible={detailsOpen}
          onClose={closeDetails}
          footer={(
            <View style={[styles.detailsFooter, { borderTopColor: dividerColor }]}>
              <PrimaryButton label="Concluir" isNight={isNight} onPress={closeDetails} />
            </View>
          )}
        >
          {detailsSheetContent}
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
  editorFooter: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingTop: 8 },
  footerPillButton: {
    minHeight: 44,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    borderCurve: 'continuous',
  },
  footerPillPressed: { opacity: 0.88, transform: [{ translateY: 1 }] },
  footerPillLabel: { fontSize: 13, fontWeight: '600' },
  footerStickerThumb: { width: 18, height: 18 },
  footerSaveButton: { minHeight: 44 },
  detailsActiveDot: { width: 6, height: 6, borderRadius: 3 },
  stickerCountBadge: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  stickerCountText: { color: '#FAF5EE', fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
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
  detailsFields: { gap: 14, paddingBottom: 12 },
  detailsFooter: { paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  detailCard: { padding: 0 },
  detailCardPadded: { padding: 14, gap: 12 },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 58,
  },
  detailIconChip: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailRowCopy: { flex: 1, gap: 2 },
  detailRowTitle: { fontSize: 15, fontWeight: '600' },
  detailRowSub: { fontSize: 12 },
  detailPageInput: {
    width: 84,
    minHeight: 38,
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  detailPageError: { paddingHorizontal: 14, paddingBottom: 10, marginTop: -4 },
  detailDivider: { height: StyleSheet.hairlineWidth, marginLeft: 60 },
  detailFolderMeta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  folderDot: { width: 10, height: 10, borderRadius: 5, borderWidth: StyleSheet.hairlineWidth },
  collectionInlinePanel: {
    borderTopWidth: StyleSheet.hairlineWidth,
    padding: 12,
    gap: 6,
  },
  collectionInlineOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 42,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderCurve: 'continuous',
  },
  collectionInlineLabel: { flex: 1, fontSize: 14 },
  collectionInlineLabelSelected: { fontWeight: '600' },
  favoriteStatePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  favoriteStateText: { fontSize: 12, fontWeight: '600' },
  favoriteEmptyCircle: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5 },
  detailCardHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  detailCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  detailCardHeading: { fontSize: 13, fontWeight: '600' },
  detailCardHint: { fontSize: 12, fontVariant: ['tabular-nums'] },
  detailColorRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  detailSwatch: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  detailInputCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 46,
    paddingLeft: 12,
    paddingRight: 6,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  detailCapsuleInput: { flex: 1, minHeight: 40, fontSize: 14, paddingHorizontal: 0 },
  detailCapsuleAdd: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  detailTagChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  detailTagChip: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    borderRadius: radii.full,
  },
  detailTagChipText: { flexShrink: 1, fontSize: 13, fontWeight: '500' },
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
