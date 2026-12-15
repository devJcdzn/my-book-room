import { useAppTheme } from '@/src/app-theme';
import { BookCover } from '@/src/components/book-cover';
import { RatingStars } from '@/src/components/book-rating';
import { BookReviewPage, type ReviewValues } from '@/src/components/book-review-page';
import { CompletionShareSheet } from '@/src/components/completion-share-sheet';
import { PrimaryButton } from '@/src/components/primary-button';
import { ReadingEmptyState } from '@/src/components/reading-empty-state';
import { ScreenHeader } from '@/src/components/screen-header';
import { PaperSurface } from '@/src/components/paper-surface';
import { TactileActionButton, TactileCard } from '@/src/components/tactile-card';
import { useAuth } from '@/src/providers/auth-provider';
import { useCommunity } from '@/src/services/community';
import { supabase } from '@/src/services/supabase';
import { useLibraryStore } from '@/src/store/library-store';
import { typography } from '@/src/theme';
import type { Book, BookCompletion } from '@/src/types/book';
import { resolveCommunityReviewKey } from '@/src/utils/book-key';
import { bookRatingCategories } from '@/src/utils/book-rating';
import { formatActivityDate } from '@/src/utils/completion-activity';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function BookCompletionActivity() {
  const { isNight, reading: palette } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { bookId, completionId, edit, share } = useLocalSearchParams<{ bookId: string; completionId: string; edit?: string; share?: string }>();
  const book = useLibraryStore(state => state.books.find(item => item.id === bookId));
  const completion = completionId ? book?.completions?.find(item => item.id === completionId)
    : book?.status === 'completed' ? {
      id: '', date: book.completedOn ?? '', rating: book.rating, notes: book.notes,
      categoryRatings: book.categoryRatings, createdAt: undefined,
    } : undefined;
  const [sharing, setSharing] = useState(share === '1');
  const [editing, setEditing] = useState(edit === '1');

  if (editing && book && completion) {
    return (
      <CompletionEditor key={completion.id} book={book} completion={completion} isNight={isNight}
        onClose={() => edit === '1' && router.canGoBack() ? router.back() : setEditing(false)}
        onSave={input => {
          const store = useLibraryStore.getState();
          if (completion.id) store.updateBookCompletion(book.id, completion.id, input);
          else {
            store.updateOpinion(book.id, input);
            if (input.date) store.updateCompletedOn(book.id, input.date);
          }
          setEditing(false);
        }} />
    );
  }

  const starColor = isNight ? '#E9C478' : '#BE8328';
  const heartColor = isNight ? '#E87363' : '#B65A3D';
  const notes = completion?.notes?.trim();
  const hasNotes = Boolean(notes);
  const categoryEntries = completion?.categoryRatings
    ? bookRatingCategories.flatMap((cat) => {
        const value = completion.categoryRatings?.[cat.id];
        return typeof value === 'number' && value > 0 ? [{ ...cat, value }] : [];
      })
    : [];
  const dateLabel = completion?.date ? formatActivityDate(completion.date, completion.createdAt) : undefined;
  const metaCaption = [
    dateLabel,
    book && book.totalPages > 0 ? `${book.totalPages} páginas` : undefined,
  ].filter(Boolean).join(' · ');

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <StatusBar style={isNight ? 'light' : 'dark'} />
      <ScreenHeader
        title="Finalizou um Livro"
        isNight={isNight}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/activity'))}
      />

      {book && completion ? (
        <ScrollView
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 20) + 16 }]}
          showsVerticalScrollIndicator={false}
        >
          <TactileCard isNight={isNight} style={styles.hero}>
            <BookCover bookId={book.id} color={book.coverColor} coverUrl={book.coverUrl} artwork={book.artwork} style={styles.cover}>
              <Ionicons name="book-outline" color="#FAF5EE" size={28} accessible={false} />
            </BookCover>

            <View style={styles.heroIdentity}>
              <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>{book.title}</Text>
              {book.author ? <Text style={[styles.author, { color: palette.muted }]}>{book.author}</Text> : null}
            </View>

            {completion.rating || book.isFavorite ? (
              <View style={styles.ratingBlock}>
                {completion.rating ? (
                  <RatingStars rating={completion.rating} color={starColor} size={22} />
                ) : null}
                {book.isFavorite ? (
                  <View style={styles.favoriteRow}>
                    <Ionicons name="heart" size={14} color={heartColor} accessible={false} />
                    <Text style={[styles.favoriteLabel, { color: heartColor }]}>Favorito</Text>
                  </View>
                ) : null}
              </View>
            ) : null}

            {metaCaption ? (
              <>
                <View style={[styles.heroDivider, { backgroundColor: palette.border }]} />
                <Text style={[styles.metaCaption, { color: palette.muted }]}>{metaCaption}</Text>
              </>
            ) : null}
          </TactileCard>

          {hasNotes || categoryEntries.length > 0 ? (
            <PaperSurface isNight={isNight} style={styles.review}>
              {hasNotes ? (
                <View style={[styles.quoteBlock, { borderLeftColor: palette.accent }]}>
                  <Text selectable style={[styles.quoteText, { color: palette.text }]}>{`“${notes}”`}</Text>
                </View>
              ) : null}

              {hasNotes && categoryEntries.length > 0 ? (
                <View style={[styles.reviewDivider, { backgroundColor: palette.border }]} />
              ) : null}

              {categoryEntries.length > 0 ? (
                <View style={styles.categoryList}>
                  {categoryEntries.map((entry, index) => (
                    <View
                      key={entry.id}
                      style={[
                        styles.categoryRow,
                        index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.border },
                      ]}
                    >
                      <View style={styles.categoryLabelWrap}>
                        <Ionicons name={entry.icon} size={16} color={palette.muted} accessible={false} />
                        <Text style={[styles.categoryLabel, { color: palette.text }]}>{entry.label}</Text>
                      </View>
                      <View style={styles.categoryScoreWrap}>
                        <RatingStars rating={entry.value} color={starColor} size={14} />
                        <Text style={[styles.categoryScore, { color: palette.muted }]}>
                          {entry.value.toFixed(1).replace('.', ',')}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}
            </PaperSurface>
          ) : null}

          <View style={styles.actionsBlock}>
            <PrimaryButton
              label="Compartilhar conquista"
              isNight={isNight}
              backgroundColor={palette.action}
              textColor={palette.actionText}
              onPress={() => {
                if (Platform.OS === 'ios') void Haptics.selectionAsync();
                setSharing(true);
              }}
            />
            <View style={styles.secondaryActionsRow}>
              <TactileActionButton
                icon="create-outline"
                label="Editar"
                isNight={isNight}
                palette={palette}
                onPress={() => {
                  if (Platform.OS === 'ios') void Haptics.selectionAsync();
                  setEditing(true);
                }}
              />
              <TactileActionButton
                icon="book-outline"
                label="Ver livro"
                isNight={isNight}
                palette={palette}
                onPress={() => {
                  if (Platform.OS === 'ios') void Haptics.selectionAsync();
                  router.push({ pathname: '/book-progress', params: { bookId: book.id } });
                }}
              />
            </View>
          </View>
        </ScrollView>
      ) : (
        <View style={styles.emptyWrap}>
          <ReadingEmptyState
            isNight={isNight}
            emblemIcon="ribbon-outline"
            title="Conclusão indisponível"
            description="Este registro pode ter sido excluído ou não está mais na sua biblioteca."
            label="Voltar"
            icon="arrow-back"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/activity'))}
          />
        </View>
      )}

      {sharing && book && completion ? (
        <CompletionShareSheet book={book} completion={completion} isNight={isNight} onClose={() => setSharing(false)} />
      ) : null}
    </View>
  );
}

function CompletionEditor({ book, completion, isNight, onClose, onSave }: {
  book: Book;
  completion: BookCompletion;
  isNight: boolean;
  onClose: () => void;
  onSave: (completion: ReviewValues) => void;
}) {
  const { user } = useAuth();
  const profileVisible = useCommunity(state => Boolean(state.profile?.visible));
  const isbn = book.catalogIsbn ?? book.isbn;
  const bookKey = resolveCommunityReviewKey({ workKey: book.openLibraryWorkKey, isbn });
  const canShare = Boolean(supabase && user && bookKey && (book.completions?.at(-1)?.id ?? '') === completion.id);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const saveLock = useRef(false);

  const save = async (draft: ReviewValues) => {
    if (saveLock.current || !draft.rating) return;
    saveLock.current = true;
    setSaving(true);
    setSaveError('');
    try {
      if (canShare && profileVisible && supabase && user && bookKey) {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user.id !== user.id) throw new Error('Sessão indisponível');
        const reviews = supabase.from('community_book_reviews');
        const { error } = await reviews.upsert(
          {
            user_id: user.id,
            book_key: bookKey,
            rating: draft.rating,
            review: draft.notes?.trim().slice(0, 2000) || null,
            published_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,book_key' },
        );
        if (error) throw error;
      }
      onSave(draft);
    } catch {
      setSaveError('Não foi possível salvar a avaliação. Tente novamente.');
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  };
  return (
    <BookReviewPage book={book} isNight={isNight} title="Editar avaliação"
      date={completion.date} rating={completion.rating}
      review={completion.notes ?? ''} categoryRatings={completion.categoryRatings ?? {}}
      onClose={() => { if (!saveLock.current) onClose(); }} onSave={save}
      saving={saving}
      error={saveError}
      saveLabel="Salvar alterações"
    />
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 14,
    gap: 16,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  hero: {
    padding: 22,
    alignItems: 'center',
    gap: 14,
  },
  cover: {
    width: 104,
    height: 154,
    borderRadius: 9,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 10px 22px rgba(10, 6, 4, 0.28)',
  },
  heroIdentity: {
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
  },
  title: {
    fontFamily: typography.editorial,
    fontSize: 23,
    lineHeight: 28,
    textAlign: 'center',
  },
  author: {
    fontSize: 14,
    textAlign: 'center',
  },
  ratingBlock: {
    alignItems: 'center',
    gap: 6,
  },
  favoriteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  favoriteLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  heroDivider: {
    width: '100%',
    height: StyleSheet.hairlineWidth,
    opacity: 0.55,
    marginTop: 2,
  },
  metaCaption: {
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  review: {
    padding: 20,
    gap: 14,
  },
  quoteBlock: {
    borderLeftWidth: 2.5,
    paddingLeft: 12,
  },
  quoteText: {
    fontFamily: typography.editorial,
    fontSize: 17,
    lineHeight: 25,
  },
  reviewDivider: {
    height: StyleSheet.hairlineWidth,
    opacity: 0.5,
  },
  categoryList: {
    gap: 0,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    gap: 10,
  },
  categoryLabelWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  categoryLabel: {
    fontSize: 14.5,
    fontWeight: '500',
  },
  categoryScoreWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  categoryScore: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    minWidth: 24,
    textAlign: 'right',
  },
  actionsBlock: {
    gap: 10,
    marginTop: 2,
  },
  secondaryActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  emptyWrap: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
});
