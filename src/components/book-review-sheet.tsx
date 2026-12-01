import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppTextInput, FieldError } from '@/src/components/app-text-input';
import { BookCover } from '@/src/components/book-cover';
import { RatingChoices } from '@/src/components/book-rating';
import { CompletionDatePicker } from '@/src/components/completion-date-picker';
import { FormScrollView } from '@/src/components/form-scroll-view';
import { PrimaryButton } from '@/src/components/primary-button';
import { TransitionModal } from '@/src/components/transition-modal';
import { colors, controls, darkTheme, radii, typography } from '@/src/theme';
import type { Book } from '@/src/types/book';
import { bookRatingCategories, type BookCategoryRatings } from '@/src/utils/book-rating';

export function BookReviewSheet({
  book,
  isNight,
  title,
  visible,
  rating,
  review,
  categoryRatings,
  date,
  onDateChange,
  onRatingChange,
  onReviewChange,
  onCategoriesChange,
  onClose,
  onSave,
  beforeRating,
  audience,
  afterAudience,
  error,
  disabled,
  saving,
  cancelLabel,
  saveLabel,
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
    border: isNight ? darkTheme.border : colors.lineSubtle,
    line: isNight ? darkTheme.border : colors.line,
    accent: isNight ? darkTheme.selectionText : colors.sageDark,
  };

  return (
    <TransitionModal sheet onRequestClose={onClose} transparent visible={visible}>
      <View style={styles.modalOverlay}>
        <Pressable
          accessibilityLabel="Fechar avaliação"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View
          style={[
            styles.completionSheet,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
              paddingBottom: Math.max(insets.bottom, 18) + 8,
            },
          ]}
        >
          <View style={styles.sheetGrabber} />

          <View style={styles.sheetHeader}>
            <Text accessibilityRole="header" style={[styles.sheetTitle, { color: palette.text }]}>
              {title}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={cancelLabel || 'Fechar'}
              onPress={onClose}
              style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}
            >
              <Ionicons name="close" size={22} color={palette.muted} accessible={false} />
            </Pressable>
          </View>

          <FormScrollView
            style={styles.completionScroll}
            contentContainerStyle={styles.completionContent}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Unboxed Book Identity Row */}
            <View style={styles.completionBook}>
              <BookCover
                bookId={book.id}
                color={book.coverColor}
                coverUrl={book.coverUrl}
                artwork={book.artwork}
                style={styles.completionCover}
              >
                {!book.coverUrl && !book.artwork?.faces.cover ? (
                  <Ionicons
                    name="book-outline"
                    size={20}
                    color={colors.paper}
                    accessible={false}
                  />
                ) : null}
              </BookCover>
              <View style={styles.completionBookCopy}>
                <Text numberOfLines={2} style={[styles.bookTitle, { color: palette.text }]}>
                  {book.title}
                </Text>
                {book.author ? (
                  <Text numberOfLines={1} style={[styles.bookAuthor, { color: palette.muted }]}>
                    {book.author}
                  </Text>
                ) : null}
              </View>
            </View>

            {/* Minimalist Star Rating */}
            <View
              style={[
                styles.ratingSection,
                { borderTopColor: palette.line, borderBottomColor: palette.line },
              ]}
            >
              <RatingChoices
                label="Avaliação geral"
                value={rating}
                onChange={(next) => {
                  if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                  onRatingChange(next);
                }}
                isNight={isNight}
                large
              />
              <Text style={[styles.ratingCaption, { color: palette.muted }]}>
                {rating ? `${rating} de 5 estrelas` : 'Toque para avaliar de 1 a 5 estrelas'}
              </Text>
            </View>

            {/* Completion Date */}
            {visible ? (
              <CompletionDatePicker
                date={date}
                onChange={onDateChange}
                isNight={isNight}
              />
            ) : null}

            {/* Minimalist Genres Slot */}
            {beforeRating}

            {/* Review Note */}
            <View style={styles.reviewSection}>
              <Text style={[styles.sectionLabel, { color: palette.text }]}>Resenha</Text>
              <AppTextInput
                accessibilityLabel="Resenha final opcional"
                multiline
                onChangeText={onReviewChange}
                placeholder="O que você vai levar deste livro?"
                placeholderTextColor={palette.muted}
                style={[
                  styles.reviewDraftInput,
                  {
                    color: palette.text,
                    backgroundColor: palette.surfaceStrong,
                  },
                ]}
                textAlignVertical="top"
                value={review}
              />
            </View>

            {/* Quiet Progressive Disclosure for Optional Categories */}
            <View style={styles.categoriesSection}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: showCategories }}
                onPress={() => {
                  if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                  setShowCategories((value) => !value);
                }}
                style={({ pressed }) => [
                  styles.categoriesToggle,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.categoriesToggleText, { color: palette.muted }]}>
                  Avaliar por categoria
                </Text>
                <Ionicons
                  name={showCategories ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color={palette.muted}
                  accessible={false}
                />
              </Pressable>

              {showCategories ? (
                <View
                  style={[
                    styles.categoriesCard,
                    { backgroundColor: palette.surfaceStrong },
                  ]}
                >
                  {bookRatingCategories.map(({ id, label, icon }, idx) => (
                    <View
                      key={id}
                      style={[
                        styles.categoryRowWrap,
                        idx > 0 && {
                          borderTopWidth: StyleSheet.hairlineWidth,
                          borderTopColor: palette.line,
                        },
                      ]}
                    >
                      <RatingChoices
                        label={label}
                        icon={icon}
                        value={categoryRatings[id]}
                        isNight={isNight}
                        onChange={(value) =>
                          onCategoriesChange({
                            ...categoryRatings,
                            [id]: categoryRatings[id] === value ? undefined : value,
                          })
                        }
                      />
                    </View>
                  ))}
                </View>
              ) : null}
            </View>

            {audience}
            {afterAudience}
            <FieldError isNight={isNight} message={error} />
          </FormScrollView>

          <View style={[styles.completionFooter, { borderColor: palette.line }]}>
            <PrimaryButton
              label={saveLabel}
              isNight={isNight}
              disabled={!rating || disabled}
              loading={saving}
              onPress={onSave}
            />
          </View>
        </View>
      </View>
    </TransitionModal>
  );
}

const styles = StyleSheet.create({
  pressed: controls.buttonPressed,
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(22, 18, 15, 0.42)',
  },
  completionSheet: {
    maxHeight: '92%',
    paddingHorizontal: 22,
    paddingTop: 10,
    borderTopLeftRadius: radii.large,
    borderTopRightRadius: radii.large,
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 0,
    borderCurve: 'continuous',
  },
  sheetGrabber: {
    width: 44,
    height: 5,
    alignSelf: 'center',
    marginBottom: 12,
    borderRadius: 3,
    backgroundColor: 'rgba(120, 108, 98, 0.36)',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 14,
  },
  sheetTitle: {
    flex: 1,
    fontFamily: typography.editorial,
    fontSize: 25,
    fontWeight: '600',
    lineHeight: 32,
  },
  closeButton: {
    ...controls.iconButton,
    marginRight: -6,
  },
  completionScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  completionContent: {
    gap: 16,
    paddingBottom: 14,
  },
  completionBook: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  completionCover: {
    width: 54,
    height: 80,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completionBookCopy: {
    flex: 1,
    gap: 3,
  },
  bookTitle: {
    fontFamily: typography.editorial,
    fontSize: 19,
    lineHeight: 24,
  },
  bookAuthor: {
    fontSize: 14,
    lineHeight: 19,
  },
  ratingSection: {
    alignItems: 'center',
    paddingVertical: 12,
    gap: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  ratingCaption: {
    fontSize: 12.5,
    textAlign: 'center',
  },
  reviewSection: {
    gap: 8,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  reviewDraftInput: {
    minHeight: 88,
    fontSize: 15,
    lineHeight: 22,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    borderCurve: 'continuous',
  },
  categoriesSection: {
    gap: 6,
    marginTop: -4,
  },
  categoriesToggle: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  categoriesToggleText: {
    fontSize: 13.5,
    fontWeight: '500',
  },
  categoriesCard: {
    borderRadius: 16,
    borderCurve: 'continuous',
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  categoryRowWrap: {
    paddingVertical: 2,
  },
  completionFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
  },
});
