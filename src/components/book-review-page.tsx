import { PaperSurface } from '@/src/components/paper-surface';
import { useAppTheme, makeThemeStyles } from '@/src/app-theme';
import { ActivityBookCard } from './community';
import { PublicationSwitch, SessionThemes, useBookCardTheme } from './session-themes';
import { useCommunity } from '@/src/services/community';
import type { CardStyle } from '@/src/utils/community';
import { DiscoveryTip } from '@/src/components/onboarding-tour';
import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, useEffect, useRef, useState } from 'react';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { BackHandler, Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, type TextInput, View } from 'react-native';

import Animated, { Easing, useAnimatedStyle, useDerivedValue, useReducedMotion, withSpring, withTiming } from 'react-native-reanimated';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { LibrarySheet } from '@/src/components/library-sheet';
import { localDateKey } from '@/src/utils/reading-days';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FormScrollView } from '@/src/components/form-scroll-view';
import { PrimaryButton } from '@/src/components/primary-button';
import { ScreenHeader } from '@/src/components/screen-header';
import { AppTextInput, FieldError } from '@/src/components/app-text-input';
import { BookCover } from '@/src/components/book-cover';
import { BookRatingInput, formatRating } from '@/src/components/book-rating';
import { CompletionDatePicker } from '@/src/components/completion-date-picker';
import { controls, radii, typography } from '@/src/theme';
import type { Book } from '@/src/types/book';
import { GENRES, type Genre } from '@/src/utils/sticker-rewards';
import { bookRatingCategories, type BookCategoryRatings } from '@/src/utils/book-rating';

const titles = { date: 'Data da conclusão', genres: 'Gêneros', categories: 'Notas por categoria' };
const heartSize = 36;

export type ReviewValues = {
  publication?: CardStyle;
  rating: number;
  notes: string;
  date: string;
  categoryRatings: BookCategoryRatings;
  isFavorite: boolean;
};

export function BookReviewPage({
  title, saveLabel, onClose, onSave, disabled, saving,
  book,
  isNight,
  rating: initialRating,
  date: initialDate,
  genres = [],
  onGenresChange,
  review,
  categoryRatings: initialCategories,
  pageCount,
  onPageCountChange,
  pageCountError,
  error,
}: {
  title: string;
  saveLabel: string;
  onClose: () => void;
  onSave: (values: ReviewValues) => void;
  disabled?: boolean;
  saving?: boolean;
  book: Book;
  isNight: boolean;
  rating?: number;
  date: string;
  genres?: Genre[];
  onGenresChange?: (genres: Genre[]) => void;
  review: string;
  categoryRatings: BookCategoryRatings;
  pageCount?: string;
  onPageCountChange?: (value: string) => void;
  pageCountError?: string;
  error?: string;
}) {
  const { colors, darkTheme, reading } = useAppTheme();
  const styles = useStyles();
  const [rating, setRating] = useState(initialRating);
  const [categoryRatings, setCategoryRatings] = useState(initialCategories);
  const [date, setDate] = useState(initialDate);
  const [isFavorite, setFavorite] = useState(Boolean(book.isFavorite));
  // Keep the hit regions fixed until the first drag ends.
  const [firstDrag, setFirstDrag] = useState(false);
  const revealed = !!rating && !firstDrag;
  const reveal = useDerivedValue(() => withSpring(revealed ? 1 : 0, { duration: 400, dampingRatio: 1 }));
  // Half of one of the six equal slots centers the five stars before the heart appears.
  const groupStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: `${(1 - reveal.value) * 100 / 12}%` as const }],
  }));
  const heartStyle = useAnimatedStyle(() => ({ opacity: reveal.value }));
  const [notes, setNotes] = useState(review);
  const profile = useCommunity(state => state.profile);
  const [publishPeriod, setPublishPeriod] = useState<string>();
  const publish = !!profile?.visible && !!profile.chosen && !!publishPeriod && publishPeriod === profile.period;
  const theme = useBookCardTheme(publish ? book : undefined);
  const save = () => {
    if (rating && !saving && !disabled) onSave({ rating, notes, ...(publish && { publication: theme.style }), date, categoryRatings, isFavorite });
  };
  const [section, setSection] = useState<keyof typeof titles>();
  const [keyboardOpen, setKeyboardOpen] = useState(() => Keyboard.isVisible());
  const [writing, setWriting] = useState(false);
  const [reviewHeight, setReviewHeight] = useState(84);
  const closeSheet = () => setSection(undefined);

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  const insets = useSafeAreaInsets();
  const ratedCount = Object.values(categoryRatings).filter(Boolean).length;
  const pages = useRef<TextInput>(null);
  useEffect(() => {
    if (pageCountError) pages.current?.focus();
  }, [pageCountError]);

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => back.remove();
  }, [onClose]);
  const palette = {
    surface: isNight ? darkTheme.surface : colors.paper,
    background: isNight ? darkTheme.bg : colors.cream,
    text: isNight ? darkTheme.text : colors.ink,
    muted: isNight ? darkTheme.textMuted : colors.muted,
    border: isNight ? darkTheme.border : colors.line,
    accent: isNight ? darkTheme.selectionText : colors.sageDark,
  };

  const option = (key: keyof typeof titles, icon: React.ComponentProps<typeof Ionicons>['name'], summary: string) => (
    <Pressable accessibilityRole="button" onPress={() => { Keyboard.dismiss(); setSection(key); }}
      style={({ pressed }) => [styles.option, key !== 'date' && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: palette.border }, pressed && controls.buttonPressed]}>
      <Ionicons name={icon} size={19} color={palette.muted} accessible={false} />
      <Text style={[styles.fieldLabel, { color: palette.text }]}>{titles[key]}</Text>
      <Text numberOfLines={2} style={[styles.summary, { color: palette.muted }]}>{summary}</Text>
      <Ionicons name="chevron-forward" size={16} color={palette.muted} accessible={false} />
    </Pressable>
  );

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: palette.background }}>
      <StatusBar style={isNight ? 'light' : 'dark'} />
      <ScreenHeader title={title} isNight={isNight} onBack={onClose} />
      <FormScrollView style={{ flex: 1 }} contentContainerStyle={styles.content}
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}>
        <ReviewShelf book={book} />
        <Text accessibilityRole="header" numberOfLines={3} style={[styles.bookTitle, { color: palette.text }]}>
          {book.title}
        </Text>
        {book.author ? <Text numberOfLines={2} style={[styles.bookAuthor, { color: palette.muted }]}>{book.author}</Text> : null}

        <View style={styles.rating}>
          <Animated.View style={[styles.stars, groupStyle]}>
            <View style={{ flex: 5 }}>
              <BookRatingInput size={38} value={rating} onChange={setRating} onDragging={active => setFirstDrag(active && !rating)} isNight={isNight} />
            </View>
            <Animated.View style={[{ flex: 1 }, heartStyle]} pointerEvents={revealed ? 'auto' : 'none'}
              accessibilityElementsHidden={!revealed} importantForAccessibility={revealed ? 'auto' : 'no-hide-descendants'}>
              <FavoriteHeart inRating selected={isFavorite} isNight={isNight} onChange={setFavorite} />
            </Animated.View>
          </Animated.View>
          <Text style={[styles.ratingValue, { color: rating ? palette.accent : palette.muted }]}>
            {rating ? `Nota geral · ${formatRating(rating)} de 5` : 'Toque ou arraste para avaliar'}
          </Text>
        </View>

        <DiscoveryTip area="review" night={isNight}>Arraste para dar meias estrelas. Depois, toque no coração para salvar o livro em Favoritos com qualquer nota.</DiscoveryTip>
        {onPageCountChange ? (
          <View style={styles.pageCountSection}>
            <Text style={[styles.fieldLabel, { color: palette.text }]}>Total de páginas</Text>
            <AppTextInput
              ref={pages}
              accessibilityLabel="Total de páginas do livro"
              keyboardType="number-pad"
              maxLength={5}
              invalid={Boolean(pageCountError)}
              onChangeText={onPageCountChange}
              placeholder="Ex.: 320"
              placeholderTextColor={palette.muted}
              style={[styles.pageCountInput, { backgroundColor: palette.surface, borderColor: reading.inputBorder, color: palette.text }]}
              value={pageCount ?? ''}
            />
            <FieldError isNight={isNight} message={pageCountError} />
          </View>
        ) : null}

        <View style={[styles.note, { borderColor: writing ? palette.accent : palette.border }]}>
          <Text accessible={false} allowFontScaling={false} style={[styles.quote, { color: isNight ? darkTheme.accent : colors.terracotta }]}>“</Text>
          <AppTextInput
            accessibilityLabel="Resenha final opcional"
            multiline
            scrollEnabled
            onFocus={() => setWriting(true)}
            onBlur={() => setWriting(false)}
            onContentSizeChange={({ nativeEvent }) => setReviewHeight(Math.max(84, Math.min(156, Math.ceil(nativeEvent.contentSize.height))))}
            onChangeText={setNotes}
            placeholder="Escreva sua resenha…"
            placeholderTextColor={palette.muted}
            style={[styles.reviewInput, { color: palette.text, height: writing ? 156 : reviewHeight }]}
            textAlignVertical="top"
            defaultValue={review}
          />
        </View>

        <PaperSurface style={{ paddingHorizontal: 14 }}>
          {option('date', 'calendar-outline', date === localDateKey(new Date()) ? 'Hoje'
            : date ? new Date(`${date}T12:00:00`).toLocaleDateString('pt-BR') : 'Selecionar')}
          {onGenresChange && option('genres', 'pricetags-outline', genres.length > 2
            ? `${genres.length} gêneros` : genres.map(id => GENRES[id]).join(', ') || 'Escolher')}
          {option('categories', 'star-outline', ratedCount ? `${ratedCount} de ${bookRatingCategories.length}` : 'Avaliar')}
          {profile?.visible && profile.chosen && (
            <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: palette.border }}>
              <PublicationSwitch value={publish} disabled={!!saving}
                onValueChange={on => setPublishPeriod(on ? profile.period : undefined)} />
            </View>
          )}
        </PaperSurface>
        {publish && (
          <View style={{ gap: 10, marginTop: 12 }}>
            <SessionThemes {...theme.controls} disabled={saving} />
            <ActivityBookCard book={book} local activity="Terminou de ler" rating={rating}
              favorite={isFavorite} review={notes.trim().slice(0, 2000)} {...theme.style} />
          </View>
        )}
        <FieldError isNight={isNight} message={error} />
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
          {!keyboardOpen && (
            <PrimaryButton label={saveLabel} onPress={save} isNight={isNight}
              backgroundColor={palette.accent}
              disabled={!rating || disabled} loading={saving} />
          )}
        </View>
      </FormScrollView>
      <LibrarySheet visible={!!section} onClose={closeSheet} hasForm
        title={section ? titles[section] : ''} backgroundColor={palette.surface}
        textColor={palette.text} mutedColor={palette.muted}
        footer={section && section !== 'date' ? (
          <PrimaryButton label="Pronto" onPress={closeSheet} isNight={isNight}
            backgroundColor={palette.accent} />
        ) : null}>
        {section === 'date' && (
          <CompletionDatePicker date={date} isNight={isNight}
            onChange={value => { setDate(value); closeSheet(); }} />
        )}
        {section === 'genres' && onGenresChange && (
          <View style={styles.genreOptions}>
            {(Object.entries(GENRES) as [Genre, string][]).map(([genre, label]) => {
              const selected = genres.includes(genre);
              return (
                <Pressable
                  key={genre}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  onPress={() => onGenresChange(selected
                    ? genres.filter((item) => item !== genre)
                    : [...genres, genre])}
                  style={({ pressed }) => [
                    styles.genreChip,
                    pressed && controls.buttonPressed,
                  ]}
                >
                  <Ionicons name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={20}
                    color={selected ? palette.accent : palette.muted} accessible={false} />
                  <Text style={[styles.genreText, { color: selected ? palette.accent : palette.text }]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
        {section === 'categories' && (
          <GestureHandlerRootView style={{ flex: 0 }}>
            {bookRatingCategories.map(({ id, label }, index) => {
              const value = categoryRatings[id];
              return (
                <View key={id} style={[styles.categoryRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: palette.border }]}>
                  <View style={styles.categoryName}>
                    <Text style={[styles.genreText, { color: palette.text }]}>{label}</Text>
                    {value ? (
                      <Pressable accessibilityRole="button" accessibilityLabel={`Limpar nota de ${label}`}
                        onPress={() => setCategoryRatings({ ...categoryRatings, [id]: undefined })}
                        hitSlop={6} style={styles.clear}>
                        <Text style={{ color: palette.accent }}>{formatRating(value)}</Text>
                        <Ionicons name="close-circle-outline" size={16} color={palette.muted} />
                      </Pressable>
                    ) : null}
                  </View>
                  <View style={styles.categoryStars}>
                    <BookRatingInput size={27} label={label} value={value} isNight={isNight}
                      onChange={next => setCategoryRatings({ ...categoryRatings, [id]: next })} />
                  </View>
                </View>
              );
            })}
          </GestureHandlerRootView>
        )}
      </LibrarySheet>
    </KeyboardAvoidingView>
  );
}

const ReviewShelf = memo(function ReviewShelf({ book }: { book: Book }) {
  const { colors } = useAppTheme();
  const styles = useStyles();
  return (
    <View style={styles.shelf} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.wood} />
      <Image source={require('@/assets/library-mimos/frontal/plant.webp')} contentFit="contain" contentPosition="bottom" style={styles.prop} />
      <View style={styles.binding}>
        <BookCover bookId={book.id} color={colors.terracottaDark} coverUrl={book.coverUrl}
          artwork={book.artwork} style={styles.cover}>
          <View style={styles.spine} />
          <View style={styles.bookplate}>
            <Text allowFontScaling={false} numberOfLines={1} style={styles.coverAuthor}>{book.author}</Text>
            <Text allowFontScaling={false} numberOfLines={3} adjustsFontSizeToFit style={styles.coverTitle}>{book.title}</Text>
            <Ionicons name="leaf-outline" size={13} color={colors.cream} />
          </View>
        </BookCover>
      </View>
      <Image source={require('@/assets/library-mimos/frontal/cat.webp')} contentFit="contain" contentPosition="bottom" style={styles.prop} />
    </View>
  );
});

export function FavoriteHeart({ selected, isNight, onChange, inRating = false }: {
  inRating?: boolean;
  selected: boolean;
  isNight: boolean;
  onChange: (next: boolean) => void;
}) {
  const { colors, darkTheme } = useAppTheme();
  const styles = useStyles();
  const color = isNight ? darkTheme.danger : colors.danger;
  return (
    <Pressable accessibilityRole="togglebutton" accessibilityState={{ checked: selected }}
      accessibilityLabel={selected ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
      onPress={() => { onChange(!selected); void Haptics.selectionAsync(); }}
      style={({ pressed }) => [styles.favoriteButton, inRating && { width: '100%' }, pressed && controls.buttonPressed]}>
      {inRating ? (
        <RatingHeart selected={selected} color={color} />
      ) : (
        <Ionicons name={selected ? 'heart' : 'heart-outline'} size={28} color={color} accessible={false} />
      )}
    </Pressable>
  );
}

function RatingHeart({ selected, color }: { selected: boolean; color: string }) {
  const reduced = useReducedMotion();
  const fill = useDerivedValue(() => withTiming(selected ? 1 : 0, {
    duration: selected ? 250 : 160,
    easing: Easing.bezier(0.23, 1, 0.32, 1),
  }));
  const beat = useAnimatedStyle(() => ({
    transform: [{ scale: reduced ? 1 : 1 + 0.13 * Math.sin(Math.PI * fill.value ** 4) }],
  }));
  // Move the clipping window and glyph in opposite directions so only the fill line travels.
  const mask = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - fill.value) * heartSize }] }));
  const ink = useAnimatedStyle(() => ({ transform: [{ translateY: (fill.value - 1) * heartSize }] }));

  return (
    <Animated.View style={beat} pointerEvents="none">
      <Ionicons name="heart-outline" size={heartSize} color={color} accessible={false} />
      <Animated.View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }, mask]}>
        <Animated.View style={ink}>
          <Ionicons name="heart" size={heartSize} color={color} accessible={false} />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const useStyles = makeThemeStyles(({ colors }) => StyleSheet.create({
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 20, flexGrow: 1 },
  footer: { marginTop: 'auto', paddingTop: 20 },
  rating: { marginTop: 19, marginBottom: 20, maxWidth: 350, width: '100%', alignSelf: 'center', gap: 7 },
  stars: { flexDirection: 'row', maxWidth: 312, width: '96%', alignSelf: 'center' },
  favoriteButton: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' },
  ratingValue: { fontSize: 15, lineHeight: 20, textAlign: 'center', fontWeight: '500', fontVariant: ['tabular-nums'] },
  shelf: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 14, marginTop: 4,
    paddingBottom: 10, marginBottom: 16, width: '100%', maxWidth: 350, alignSelf: 'center' },
  prop: { width: '25%', height: 108 },
  wood: { position: 'absolute', bottom: 0, width: '92%', height: 11, borderRadius: 3,
    borderTopWidth: 4, borderTopColor: '#D2A675', backgroundColor: '#926443', boxShadow: '0 6px 10px #6A371629' },
  binding: { paddingRight: 3, backgroundColor: '#E3C79C', borderRightWidth: 1, borderColor: '#723219',
    borderRadius: 5, boxShadow: '1px 5px 10px #39190532' },
  cover: { width: 98, height: 148, borderRadius: 4 },
  spine: { position: 'absolute', left: 3, top: 0, bottom: 0, width: 3, backgroundColor: 'rgba(0,0,0,0.16)' },
  bookplate: { flex: 1, margin: 7, marginLeft: 10, paddingHorizontal: 1, paddingVertical: 5, alignItems: 'center', justifyContent: 'space-around',
    borderWidth: StyleSheet.hairlineWidth, borderColor: '#EAC184' },
  coverAuthor: { fontFamily: typography.editorial, color: colors.cream, fontSize: 8 },
  coverTitle: { fontFamily: typography.editorial, color: colors.cream, fontSize: 15, textAlign: 'center' },
  bookTitle: { fontFamily: typography.editorial, fontSize: 24, lineHeight: 32, textAlign: 'center' },
  bookAuthor: { marginTop: 4, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  pageCountSection: { gap: 8, marginBottom: 16 },
  pageCountInput: { minHeight: 50, borderWidth: StyleSheet.hairlineWidth, borderRadius: radii.medium, paddingHorizontal: 14, fontFamily: typography.ui, fontSize: 16 },
  fieldLabel: { fontFamily: typography.ui, fontSize: 16, fontWeight: '500', flexShrink: 1 },
  summary: { flex: 1, fontSize: 14, textAlign: 'right' },
  genreOptions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', paddingBottom: 14 },
  genreChip: { width: '49%', minHeight: 48, flexDirection: 'row', gap: 8, alignItems: 'center' },
  genreText: { fontFamily: typography.ui, fontSize: 15, flexShrink: 1 },
  note: { flexDirection: 'row', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 13 },
  quote: { fontFamily: typography.editorial, fontSize: 40, lineHeight: 44 },
  reviewInput: { flex: 1, padding: 0, fontFamily: typography.editorial, fontSize: 18, lineHeight: 27 },
  option: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  categoryRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', minHeight: 74, paddingVertical: 6 },
  categoryName: { flexGrow: 1, flexBasis: 112, paddingRight: 6 },
  categoryStars: { flexGrow: 1, flexBasis: 198 },
  clear: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 32, minWidth: 52 },
}));
