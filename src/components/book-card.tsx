import { useAppTheme, makeThemeStyles } from '@/src/app-theme';
import { formatRating } from '@/src/components/book-rating';
import { showAlert } from '@/src/components/app-dialog';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInUp, LinearTransition } from 'react-native-reanimated';

import { BookCover } from '@/src/components/book-cover';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, radii, typography } from '@/src/theme';
import type { Book } from '@/src/types/book';

type Props = {
  book: Book;
  index: number;
  isActiveOnDesk: boolean;
};

export function BookCard({ book, index, isActiveOnDesk }: Props) {
  const { colors, darkTheme, isNight } = useAppTheme();
  const styles = useStyles();
  const updateProgress = useLibraryStore((state) => state.updateProgress);
  const selectActiveBook = useLibraryStore((state) => state.selectActiveBook);
  const removeBook = useLibraryStore((state) => state.removeBook);
  const completingBookId = useLibraryStore((state) => state.completingBookId);

  const progress = Math.min(1, Math.max(0, book.currentPage / Math.max(1, book.totalPages)));
  const percent = Math.round(progress * 100);
  const isReading = book.status === 'reading';
  const isCompleted = book.status === 'completed';

  const triggerHaptic = () => {
    if (process.env.EXPO_OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleOpenDetails = () => {
    triggerHaptic();
    router.navigate({ pathname: '/book-progress', params: { bookId: book.id } });
  };

  const handleStep = (delta: number) => {
    triggerHaptic();
    const next = Math.min(book.totalPages, Math.max(0, book.currentPage + delta));
    updateProgress(book.id, next);
  };

  const handleSelectActive = () => {
    triggerHaptic();
    if (!selectActiveBook(book.id)) {
      showAlert('Mesa cheia', 'A mesa comporta até três livros. Remova um livro da mesa antes de começar outro.');
    }
  };

  const handleConfirmDelete = () => {
    showAlert(
      'Remover livro',
      `Deseja remover "${book.title}" da sua biblioteca?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Remover',
          style: 'destructive',
          onPress: () => {
            if (process.env.EXPO_OS === 'ios') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            removeBook(book.id);
          },
        },
      ]
    );
  };


  const handleComplete = () => {
    triggerHaptic();
    router.push({ pathname: '/book-progress', params: { bookId: book.id, complete: '1' } });
  };

  return (
    <Animated.View
      entering={FadeInUp.delay(index * 35).duration(200)}
      layout={LinearTransition.duration(180)}
      style={styles.cardContainer}
    >
      <Pressable
        accessibilityHint="Toque para abrir detalhes e memórias"
        accessibilityLabel={`Livro ${book.title}, ${book.author}, ${percent}% lido`}
        accessibilityRole="button"
        onPress={handleOpenDetails}
        style={({ pressed }) => [styles.card, isNight && styles.darkCard, pressed && styles.cardPressed]}
      >
        <BookCover color={book.coverColor} coverUrl={book.coverUrl} artwork={book.artwork} style={styles.coverContainer}>
          <View style={styles.coverSpineShade} />
          <View style={styles.coverPageEdge} />
          <View style={styles.coverBookmark} />
        </BookCover>

        {/* Informações centrais */}
        <View style={styles.content}>
          <View style={styles.headerRow}>
            <View style={styles.titlesWrap}>
              <Text selectable numberOfLines={1} style={[styles.title, isNight && styles.darkTitle]}>
                {book.title}
              </Text>
              <Text selectable numberOfLines={1} style={[styles.author, isNight && styles.darkMutedText]}>
                {book.author}
              </Text>
            </View>

            {/* Menu ou botão de exclusão */}
            <Pressable
              accessibilityLabel="Opções do livro"
              hitSlop={8}
              onPress={handleConfirmDelete}
              style={styles.deleteButton}
            >
              <Ionicons color={isNight ? darkTheme.textSubtle : colors.muted} name="ellipsis-horizontal" size={18} />
            </Pressable>
          </View>

          {/* Status e badges */}
          <View style={styles.statusRow}>
            {isCompleted ? (
              <View style={[styles.completedBadge, isNight && styles.darkCompletedBadge]}>
                <Ionicons color={isNight ? '#78C296' : colors.sage} name="checkmark-circle-outline" size={14} />
                <Text selectable style={[styles.completedText, isNight && styles.darkCompletedText]}>Concluído</Text>
                {book.rating ? (
                  <View style={styles.ratingInline}>
                    <Ionicons color={isNight ? darkTheme.accent : colors.terracotta} name="star" size={12} />
                    <Text style={[styles.ratingText, isNight && styles.darkTitle]}>{formatRating(book.rating)}</Text>
                  </View>
                ) : null}
              </View>
            ) : (
              <View style={styles.badgeRow}>
                {isActiveOnDesk ? (
                  <View style={[styles.activeBadge, isNight && styles.darkActiveBadge]}>
                    <Ionicons color={isNight ? darkTheme.accent : colors.terracotta} name="book-outline" size={13} />
                    <Text selectable style={[styles.activeBadgeText, isNight && styles.darkActiveBadgeText]}>Aberto na mesa</Text>
                  </View>
                ) : (
                  <Pressable hitSlop={6} onPress={handleSelectActive} style={[styles.inactiveBadge, isNight && styles.darkInactiveBadge]}>
                    <Ionicons color={isNight ? darkTheme.textSubtle : colors.muted} name="arrow-up-circle-outline" size={13} />
                    <Text selectable style={[styles.inactiveBadgeText, isNight && styles.darkMutedText]}>Colocar na mesa</Text>
                  </Pressable>
                )}
                <Text selectable style={[styles.pageInfo, isNight && styles.darkSubtleText]}>
                  {book.currentPage}/{book.totalPages} págs.
                </Text>
              </View>
            )}
            <Text selectable style={[styles.percentText, isNight && styles.darkPercentText]}>{percent}%</Text>
          </View>

          {/* Barra de progresso */}
          <View style={[styles.progressBarBg, isNight && styles.darkProgressBarBg]}>
            <View style={[styles.progressBarFill, { width: `${percent}%` }]} />
          </View>

          {/* Ações rápidas */}
          {isReading && (
            <View style={styles.actionsRow}>
              <View style={styles.steppers}>
                <Pressable
                  accessibilityLabel="Retroceder 10 páginas"
                  hitSlop={4}
                  onPress={() => handleStep(-10)}
                  style={({ pressed }) => [styles.stepBtn, isNight && styles.darkStepBtn, pressed && styles.stepBtnPressed]}
                >
                  <Text style={[styles.stepBtnText, isNight && styles.darkTitle]}>-10</Text>
                </Pressable>
                <Pressable
                  accessibilityLabel="Avançar 10 páginas"
                  hitSlop={4}
                  onPress={() => handleStep(10)}
                  style={({ pressed }) => [styles.stepBtn, isNight && styles.darkStepBtn, pressed && styles.stepBtnPressed]}
                >
                  <Text style={[styles.stepBtnText, isNight && styles.darkTitle]}>+10</Text>
                </Pressable>
              </View>

              {percent >= 100 || book.totalPages > 0 && book.currentPage >= book.totalPages ? (
                <Pressable
                  disabled={Boolean(completingBookId)}
                  onPress={handleComplete}
                  style={styles.finishBtn}
                >
                  <Ionicons color={styles.finishBtnText.color} name="checkmark" size={13} />
                  <Text style={styles.finishBtnText}>Concluir</Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={handleOpenDetails}
                  style={styles.detailsPill}
                >
                  <Ionicons color={isNight ? darkTheme.textSubtle : colors.muted} name="reader-outline" size={13} />
                  <Text style={[styles.detailsPillText, isNight && styles.darkMutedText]}>Memórias do Diário</Text>
                </Pressable>
              )}
            </View>
          )}
        </View>
      </Pressable>
    </Animated.View>
  );
}

const useStyles = makeThemeStyles(({ colors, darkTheme, isNight }) => StyleSheet.create({
  cardContainer: {
    marginVertical: 4,
  },
  card: {
    flexDirection: 'row',
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    backgroundColor: colors.paper,
    overflow: 'hidden',
    boxShadow: '0 2px 8px rgba(50, 37, 31, 0.04)',
  },
  cardPressed: {
    opacity: 0.94,
    transform: [{ scale: 0.995 }],
  },
  coverContainer: {
    width: 64,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'flex-start',
    borderRightWidth: 1,
    borderRightColor: 'rgba(0,0,0,0.06)',
  },
  coverSpineShade: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 8,
    backgroundColor: 'rgba(0,0,0,0.18)',
  },
  coverPageEdge: {
    position: 'absolute',
    right: 3,
    top: 6,
    bottom: 6,
    width: 3,
    borderRadius: 1,
    backgroundColor: 'rgba(255,255,255,0.4)',
  },
  coverBookmark: {
    position: 'absolute',
    top: 0,
    left: 18,
    width: 5,
    height: 16,
    backgroundColor: '#FFE5B4',
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  content: {
    flex: 1,
    padding: 13,
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  titlesWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: colors.ink,
    fontFamily: typography.editorial,
    lineHeight: 20,
  },
  author: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 16,
  },
  deleteButton: { ...controls.iconButton },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radii.small,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(185, 95, 59, 0.08)',
  },
  activeBadgeText: {
    color: colors.terracottaDark,
    fontSize: 11,
    fontWeight: '700',
  },
  inactiveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radii.small,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(53, 42, 36, 0.04)',
  },
  inactiveBadgeText: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '600',
  },
  completedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.small,
    borderCurve: 'continuous',
    backgroundColor: colors.sageSoft,
  },
  completedText: {
    color: colors.sageDark,
    fontSize: 12,
    fontWeight: '700',
  },
  ratingInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginLeft: 4,
  },
  ratingText: {
    color: colors.terracottaDark,
    fontSize: 11,
    fontWeight: '700',
  },
  pageInfo: {
    color: colors.muted,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  percentText: {
    color: colors.terracottaDark,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  progressBarBg: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.line,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: colors.terracotta,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  steppers: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepBtn: {
    minWidth: controls.iconButton.width,
    minHeight: controls.iconButton.height,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: controls.button.borderRadius,
    borderCurve: 'continuous',
    backgroundColor: '#EDE5D8',
    borderWidth: 1,
    borderColor: 'rgba(53, 42, 36, 0.06)',
  },
  stepBtnPressed: {
    opacity: 0.65,
    transform: [{ scale: 0.96 }],
  },
  stepBtnText: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  finishBtn: {
    minHeight: controls.iconButton.height,
    justifyContent: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radii.small,
    borderCurve: 'continuous',
    backgroundColor: isNight ? darkTheme.primary : colors.terracotta,
  },
  finishBtnText: {
    color: isNight ? darkTheme.actionText : colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  detailsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.small,
  },
  detailsPillText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  darkCard: {
    backgroundColor: darkTheme.surface,
    borderColor: darkTheme.border,
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.35)',
  },
  darkTitle: {
    color: darkTheme.text,
  },
  darkMutedText: {
    color: darkTheme.textMuted,
  },
  darkSubtleText: {
    color: darkTheme.textSubtle,
  },
  darkCompletedBadge: {
    backgroundColor: 'rgba(120, 194, 150, 0.16)',
  },
  darkCompletedText: {
    color: '#78C296',
  },
  darkActiveBadge: {
    backgroundColor: 'rgba(182, 90, 61, 0.18)',
  },
  darkActiveBadgeText: {
    color: darkTheme.accent,
  },
  darkInactiveBadge: {
    backgroundColor: darkTheme.surfaceElevated,
  },
  darkPercentText: {
    color: darkTheme.accent,
  },
  darkProgressBarBg: {
    backgroundColor: darkTheme.border,
  },
  darkStepBtn: {
    backgroundColor: darkTheme.surfaceElevated,
  },
}));
