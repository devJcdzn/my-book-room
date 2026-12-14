import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { memo, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '@/src/app-theme';
import { showSaveFailure, showSaveFeedback } from '@/src/components/save-feedback';
import { TactileCard, tactileReliefStyle } from '@/src/components/tactile-card';
import { TransitionModal } from '@/src/components/transition-modal';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, getReadingNotePalette, typography } from '@/src/theme';
import { READING_NOTE_COLORS } from '@/src/utils/reading-note';

const MAX_NOTE_LENGTH = 1000;

export const ReadingMemorySheet = memo(function ReadingMemorySheet({
  bookId,
  visible,
  isNight,
  onClose,
}: {
  bookId: string;
  visible: boolean;
  isNight: boolean;
  onClose: () => void;
}) {
  const { colors, darkTheme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const writingRef = useRef<TextInput>(null);

  const book = useLibraryStore((state) => state.books.find((item) => item.id === bookId));
  const addEntry = useLibraryStore((state) => state.addReadingEntry);

  const [text, setText] = useState('');
  const [page, setPage] = useState('');
  const [pageError, setPageError] = useState('');
  const [noteColor, setNoteColor] = useState<string>(READING_NOTE_COLORS[0]);
  const [isFavorite, setIsFavorite] = useState(false);
  const [colorsOpen, setColorsOpen] = useState(false);

  const sheetBg = isNight ? darkTheme.bg : colors.cream;
  const cardBg = isNight ? darkTheme.surface : colors.paper;
  const tactileBorder = isNight ? darkTheme.border : colors.lineSubtle;
  const sheetBorder = isNight ? darkTheme.borderSubtle : colors.line;
  const ink = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const selectionBg = isNight ? darkTheme.selection : colors.sageSoft;
  const primaryBg = isNight ? darkTheme.primary : colors.ink;
  const primaryText = isNight ? darkTheme.actionText : colors.paper;
  const danger = isNight ? darkTheme.danger : colors.danger;
  const grabber = isNight ? 'rgba(255, 255, 255, 0.24)' : 'rgba(50, 37, 31, 0.18)';

  const activeSwatch = getReadingNotePalette(noteColor);
  const canSave = Boolean(book && text.trim().length > 0);
  const remainingCount = MAX_NOTE_LENGTH - text.length;

  const resetDraft = () => {
    setText('');
    setPage('');
    setPageError('');
    setNoteColor(READING_NOTE_COLORS[0]);
    setIsFavorite(false);
    setColorsOpen(false);
  };

  const handleClose = () => {
    Keyboard.dismiss();
    setColorsOpen(false);
    setPageError('');
    onClose();
  };

  const handleSave = () => {
    const trimmed = text.trim();
    if (!book || !trimmed) return;

    const normalizedPage = page.trim();
    const parsedPage = normalizedPage ? Number(normalizedPage) : undefined;
    if (
      parsedPage !== undefined &&
      (!Number.isInteger(parsedPage) || parsedPage < 1 || parsedPage > book.totalPages)
    ) {
      setPageError(`Informe uma página entre 1 e ${book.totalPages}.`);
      if (Platform.OS === 'ios') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
      return;
    }

    const latestBook = useLibraryStore.getState().books.find((item) => item.id === book.id);
    if (!latestBook) {
      showSaveFailure('Não foi possível salvar. O livro já não está disponível.');
      return;
    }
    if (parsedPage !== undefined && parsedPage > latestBook.totalPages) {
      setPageError(`Informe uma página entre 1 e ${latestBook.totalPages}.`);
      return;
    }

    if (Platform.OS === 'ios') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }

    addEntry(book.id, {
      title: '',
      text: trimmed,
      page: parsedPage,
      isFavorite,
      color: noteColor,
      stickerIds: [],
      tags: [],
    });

    showSaveFeedback('Memória salva');
    resetDraft();
    Keyboard.dismiss();
    onClose();
  };

  const pagePlaceholder =
    book && book.currentPage > 0 ? `Pág. ${book.currentPage}` : 'Página';

  return (
    <TransitionModal
      sheet
      transparent
      visible={visible}
      onShow={() => {
        setTimeout(() => writingRef.current?.focus(), 60);
      }}
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}
      >
        <Pressable accessible={false} onPress={handleClose} style={StyleSheet.absoluteFill} />

        <View
          style={[
            styles.sheet,
            {
              backgroundColor: sheetBg,
              borderColor: sheetBorder,
              paddingBottom: Math.max(insets.bottom, 14),
            },
          ]}
        >
          <View style={[styles.grabber, { backgroundColor: grabber }]} />

          {/* Calm editorial header */}
          <View style={styles.header}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fechar anotação"
              hitSlop={8}
              onPress={handleClose}
              style={({ pressed }) => [
                styles.closeBtn,
                { backgroundColor: cardBg },
                tactileReliefStyle(isNight, { borderColor: tactileBorder, compact: true }),
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="close" size={18} color={muted} accessible={false} />
            </Pressable>

            <View style={styles.headerCenter}>
              <Text accessibilityRole="header" numberOfLines={1} style={[styles.title, { color: ink }]}>
                Anotação
              </Text>
              {book ? (
                <Text numberOfLines={1} style={[styles.bookSubtitle, { color: muted }]}>
                  {book.title}
                </Text>
              ) : null}
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Salvar anotação"
              accessibilityState={{ disabled: !canSave }}
              disabled={!canSave}
              onPress={handleSave}
              style={({ pressed }) => [
                styles.savePill,
                { backgroundColor: canSave ? primaryBg : cardBg },
                tactileReliefStyle(isNight, { borderColor: canSave ? primaryBg : tactileBorder, compact: true }),
                !canSave && styles.disabledPill,
                pressed && canSave && styles.pressed,
              ]}
            >
              <Text style={[styles.savePillText, { color: canSave ? primaryText : muted }]}>
                Salvar
              </Text>
            </Pressable>
          </View>

          {/* Protagonist writing card with delicate paper-color margin stripe */}
          <TactileCard
            isNight={isNight}
            backgroundColor={cardBg}
            borderColor={tactileBorder}
            radius={18}
            style={styles.writingCard}
          >
            <View style={styles.writingRow}>
              <View
                pointerEvents="none"
                style={[styles.marginStripe, { backgroundColor: activeSwatch.surface }]}
              />
              <TextInput
                ref={writingRef}
                accessibilityLabel="Texto da anotação"
                keyboardAppearance={isNight ? 'dark' : 'light'}
                maxLength={MAX_NOTE_LENGTH}
                multiline
                onChangeText={setText}
                placeholder="Escreva uma ideia, trecho ou impressão…"
                placeholderTextColor={muted}
                selectionColor={accent}
                style={[styles.writingInput, { color: ink }]}
                textAlignVertical="top"
                value={text}
              />
            </View>
            {remainingCount <= 200 ? (
              <Text style={[styles.charCounter, { color: remainingCount <= 40 ? danger : muted }]}>
                {remainingCount}
              </Text>
            ) : null}
          </TactileCard>

          {pageError ? (
            <Text accessibilityRole="alert" style={[styles.errorText, { color: danger }]}>
              {pageError}
            </Text>
          ) : null}

          {/* Collapsed-by-default compact color strip */}
          {colorsOpen ? (
            <Animated.View entering={FadeIn.duration(130).reduceMotion(ReduceMotion.System)}>
              <TactileCard
                isNight={isNight}
                compact
                backgroundColor={cardBg}
                borderColor={tactileBorder}
                radius={16}
                style={styles.colorStripCard}
              >
                {READING_NOTE_COLORS.map((color, idx) => {
                  const swatch = getReadingNotePalette(color);
                  const selected = noteColor === color;
                  return (
                    <Pressable
                      key={color}
                      accessibilityRole="radio"
                      accessibilityLabel={`Cor do papel ${idx + 1}`}
                      accessibilityState={{ selected }}
                      hitSlop={6}
                      onPress={() => {
                        if (Platform.OS === 'ios') void Haptics.selectionAsync();
                        setNoteColor(color);
                        setColorsOpen(false);
                      }}
                      style={({ pressed }) => [
                        styles.colorDot,
                        {
                          backgroundColor: swatch.surface,
                          borderColor: selected ? ink : 'rgba(50, 37, 31, 0.16)',
                          borderWidth: selected ? 2 : 1,
                        },
                        pressed && styles.pressed,
                      ]}
                    >
                      {selected ? (
                        <Ionicons name="checkmark" size={14} color={swatch.accent} accessible={false} />
                      ) : null}
                    </Pressable>
                  );
                })}
              </TactileCard>
            </Animated.View>
          ) : null}

          {/* Quiet single-row utility rail flush above the keyboard */}
          <View style={styles.utilityRail}>
            <View
              style={[
                styles.pagePill,
                { backgroundColor: cardBg },
                tactileReliefStyle(isNight, { borderColor: pageError ? danger : tactileBorder, compact: true }),
              ]}
            >
              <Ionicons name="bookmark-outline" size={14} color={accent} accessible={false} />
              <TextInput
                accessibilityLabel="Página da anotação, opcional"
                keyboardAppearance={isNight ? 'dark' : 'light'}
                keyboardType="number-pad"
                maxLength={5}
                onChangeText={(value) => {
                  setPage(value.replace(/\D/g, ''));
                  if (pageError) setPageError('');
                }}
                placeholder={pagePlaceholder}
                placeholderTextColor={muted}
                selectionColor={accent}
                style={[styles.pageInput, { color: ink }]}
                value={page}
              />
            </View>

            <View style={styles.railRight}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cor do papel"
                accessibilityState={{ expanded: colorsOpen }}
                hitSlop={6}
                onPress={() => {
                  if (Platform.OS === 'ios') void Haptics.selectionAsync();
                  setColorsOpen((prev) => !prev);
                }}
                style={({ pressed }) => [
                  styles.railIconBtn,
                  { backgroundColor: colorsOpen ? selectionBg : cardBg },
                  tactileReliefStyle(isNight, { borderColor: colorsOpen ? accent : tactileBorder, compact: true }),
                  pressed && styles.pressed,
                ]}
              >
                <View
                  style={[
                    styles.colorIndicator,
                    {
                      backgroundColor: activeSwatch.surface,
                      borderColor: isNight ? 'rgba(255, 255, 255, 0.28)' : 'rgba(50, 37, 31, 0.22)',
                    },
                  ]}
                />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isFavorite ? 'Remover dos favoritos' : 'Favoritar anotação'}
                accessibilityState={{ selected: isFavorite }}
                hitSlop={6}
                onPress={() => {
                  if (Platform.OS === 'ios') void Haptics.selectionAsync();
                  setIsFavorite((prev) => !prev);
                }}
                style={({ pressed }) => [
                  styles.railIconBtn,
                  { backgroundColor: isFavorite ? selectionBg : cardBg },
                  tactileReliefStyle(isNight, { borderColor: isFavorite ? accent : tactileBorder, compact: true }),
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name={isFavorite ? 'star' : 'star-outline'}
                  size={17}
                  color={isFavorite ? accent : muted}
                  accessible={false}
                />
              </Pressable>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </TransitionModal>
  );
});

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(18, 15, 13, 0.48)',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 0,
    paddingTop: 10,
    paddingHorizontal: 18,
    gap: 12,
    boxShadow: '0px -12px 32px rgba(0, 0, 0, 0.24)',
  },
  grabber: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 13,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    gap: 1,
  },
  title: {
    fontFamily: typography.editorial,
    fontSize: 21,
    lineHeight: 26,
  },
  bookSubtitle: {
    fontSize: 12,
    lineHeight: 16,
  },
  savePill: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 13,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledPill: {
    opacity: 0.55,
  },
  savePillText: {
    fontSize: 14,
    fontWeight: '600',
  },
  writingCard: {
    padding: 14,
    gap: 6,
  },
  writingRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
  },
  marginStripe: {
    width: 3.5,
    borderRadius: 2,
    marginVertical: 3,
  },
  writingInput: {
    flex: 1,
    minHeight: 118,
    maxHeight: 210,
    fontSize: 16.5,
    lineHeight: 25,
    paddingTop: 1,
    paddingBottom: 2,
    paddingHorizontal: 0,
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: '500',
    paddingHorizontal: 4,
  },
  colorStripCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  colorDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  utilityRail: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  pagePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 13,
    borderCurve: 'continuous',
    minWidth: 100,
    maxWidth: 136,
  },
  pageInput: {
    flex: 1,
    height: '100%',
    fontSize: 13.5,
    fontWeight: '600',
    paddingVertical: 0,
    paddingTop: 0,
    paddingBottom: 0,
    textAlignVertical: 'center',
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  railRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  charCounter: {
    fontSize: 11.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    alignSelf: 'flex-end',
  },
  railIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 13,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorIndicator: {
    width: 19,
    height: 19,
    borderRadius: 10,
    borderWidth: 1,
  },
  pressed: controls.buttonPressed,
});
