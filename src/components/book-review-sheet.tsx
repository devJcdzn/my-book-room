import { CompletionDatePicker } from '@/src/components/completion-date-picker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppTextInput, FieldError, formFieldStyles } from '@/src/components/app-text-input';
import { BookCover } from '@/src/components/book-cover';
import { RatingChoices } from '@/src/components/book-rating';
import { FormScrollView } from '@/src/components/form-scroll-view';
import { PrimaryButton } from '@/src/components/primary-button';
import { TransitionModal } from '@/src/components/transition-modal';
import { colors, controls, darkTheme, radii, typography } from '@/src/theme';
import type { Book } from '@/src/types/book';
import { bookRatingCategories, type BookCategoryRatings } from '@/src/utils/book-rating';

export function BookReviewSheet({
  book, isNight, title, visible, rating, review, categoryRatings, date, onDateChange,
  onRatingChange, onReviewChange, onCategoriesChange, onClose, onSave,
  beforeRating, audience, afterAudience, error, disabled, saving, cancelLabel, saveLabel,
}: {
  book: Book;
  isNight: boolean;
  title: string;
  visible: boolean;
  rating?: number;
  date: string;
  onDateChange: (date: string) => void;
  review: string;
  categoryRatings: BookCategoryRatings;
  onRatingChange: (rating: number) => void;
  onReviewChange: (review: string) => void;
  onCategoriesChange: (ratings: BookCategoryRatings) => void;
  onClose: () => void;
  onSave: () => void;
  beforeRating?: ReactNode;
  audience?: ReactNode;
  afterAudience?: ReactNode;
  error?: string;
  disabled?: boolean;
  saving?: boolean;
  cancelLabel: string;
  saveLabel: string;
}) {
  const insets = useSafeAreaInsets();
  const [showCategories, setShowCategories] = useState(false);
  const palette = {
    surface: isNight ? darkTheme.surface : colors.paper,
    surfaceStrong: isNight ? darkTheme.surfaceElevated : colors.softFill,
    text: isNight ? darkTheme.text : colors.ink,
    muted: isNight ? darkTheme.textMuted : colors.muted,
    border: isNight ? darkTheme.border : colors.line,
    accent: isNight ? darkTheme.selectionText : colors.sageDark,
  };

  return (
    <TransitionModal
      sheet
      onRequestClose={onClose}
      transparent
      visible={visible}
    >
      <View style={styles.modalOverlay}>
        <Pressable accessibilityLabel="Fechar avaliação" onPress={onClose} style={StyleSheet.absoluteFill} />
        <View style={[styles.completionSheet, { backgroundColor: palette.surface, paddingBottom: Math.max(insets.bottom, 20) + 12 }]}>
          <View style={styles.sheetGrabber} />
          <FormScrollView style={styles.completionScroll} contentContainerStyle={styles.completionContent} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={styles.completionBook}>
              <BookCover color={book.coverColor} coverUrl={book.coverUrl} artwork={book.artwork} style={styles.completionCover}>
                {!book.coverUrl && <Ionicons name="book-outline" size={21} color={colors.paper} accessible={false} />}
              </BookCover>
              <View style={styles.completionBookCopy}>
                <Text style={[styles.sheetTitle, { color: palette.text }]}>{title}</Text>
                <Text numberOfLines={2} style={{ color: palette.text }}>{book.title}</Text>
                <Text numberOfLines={1} style={{ color: palette.muted }}>{book.author}</Text>
              </View>
            </View>
            {beforeRating}
            {visible && <CompletionDatePicker date={date} onChange={onDateChange} isNight={isNight} />}
            <View style={[styles.completionRating, { backgroundColor: palette.surfaceStrong }]}>
              <Text style={[styles.completionRatingLabel, { color: palette.text, textAlign: 'center' }]}>Avaliação geral</Text>
              <Text style={{ color: palette.muted, textAlign: 'center' }}>{rating ? `${rating} de 5 estrelas` : 'Escolha de 1 a 5 estrelas'}</Text>
              <RatingChoices label="Avaliação geral" value={rating} onChange={onRatingChange} isNight={isNight} large />
            </View>
            <Text style={[styles.completionRatingLabel, { color: palette.text, marginTop: 4 }]}>Resenha · opcional</Text>
            <AppTextInput
              accessibilityLabel="Resenha final opcional"
              multiline
              onChangeText={onReviewChange}
              placeholder="O que você vai levar deste livro?"
              placeholderTextColor={palette.muted}
              style={[formFieldStyles.field, isNight && formFieldStyles.night, styles.reviewDraftInput]}
              textAlignVertical="top"
              value={review}
            />
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: showCategories }}
              onPress={() => setShowCategories(value => !value)}
              style={({ pressed }) => [styles.reviewButton, { backgroundColor: palette.surfaceStrong }, pressed && styles.pressed]}>
              <Text style={[styles.reviewButtonText, { color: palette.text }]}>Categorias opcionais</Text>
              <Ionicons name={showCategories ? 'chevron-up' : 'chevron-down'} size={17} color={palette.accent} />
            </Pressable>
            {showCategories && bookRatingCategories.map(({ id, label, icon }) => (
              <View key={id}>
                <RatingChoices label={label} icon={icon} value={categoryRatings[id]} isNight={isNight}
                  onChange={value => onCategoriesChange({ ...categoryRatings, [id]: categoryRatings[id] === value ? undefined : value })} />
              </View>
            ))}
            {audience}
            {afterAudience}
            <FieldError isNight={isNight} message={error} />
          </FormScrollView>
          <View style={[styles.completionFooter, { borderColor: palette.border }]}>
            <PrimaryButton label={cancelLabel} tone="secondary" isNight={isNight} style={{ flex: 1 }}
              onPress={onClose} />
            <PrimaryButton label={saveLabel} isNight={isNight} style={{ flex: 1.5 }}
              disabled={!rating || disabled} loading={saving} onPress={onSave} />
          </View>
        </View>
      </View>
    </TransitionModal>
  );
}

const styles = StyleSheet.create({
  pressed: controls.buttonPressed,
  reviewButton: { ...controls.button, flexDirection: 'row', gap: 9 },
  reviewButtonText: { ...controls.buttonText, flex: 1 },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20, 14, 12, 0.44)' },
  completionSheet: { maxHeight: '92%', paddingHorizontal: 22, paddingTop: 10, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderCurve: 'continuous' },
  sheetGrabber: { width: 44, height: 5, alignSelf: 'center', marginBottom: 16, borderRadius: 3, backgroundColor: 'rgba(120, 108, 98, 0.36)' },
  sheetTitle: { marginBottom: 6, color: colors.ink, fontFamily: typography.editorial, fontSize: 25, fontWeight: '600', lineHeight: 32 },
  reviewDraftInput: { minHeight: 112, lineHeight: 22 },
  completionScroll: { flexGrow: 0, flexShrink: 1 },
  completionContent: { gap: 12, paddingBottom: 12 },
  completionFooter: { flexDirection: 'row', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 },
  completionBook: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  completionCover: { width: 64, height: 96, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  completionBookCopy: { flex: 1 },
  completionRating: { padding: 12, gap: 4, borderRadius: radii.medium },
  completionRatingLabel: { color: colors.ink, fontSize: 14, fontWeight: '600' },
});
