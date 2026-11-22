import { PrimaryButton } from '@/src/components/primary-button';
import { ReviewAudience } from '@/src/components/review-audience';
import { useAuth } from '@/src/providers/auth-provider';
import { supabase } from '@/src/services/supabase';
import { isValidIsbn, normalizeIsbn } from '@/src/services/open-library';
import { CompletionShareSheet } from '@/src/components/completion-share-sheet';
import { BookReviewSheet } from '@/src/components/book-review-sheet';
import type { Book, BookCompletion } from '@/src/types/book';
import { formatActivityDate } from '@/src/utils/completion-activity';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BookCover } from '@/src/components/book-cover';
import { BookRatingBreakdown, RatingStars } from '@/src/components/book-rating';
import { ScreenHeader } from '@/src/components/screen-header';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, controls, darkTheme, radii, typography } from '@/src/theme';
import { resolveAmbience } from '@/src/types/ambience';

export default function BookCompletionActivity() {
  const { bookId, completionId, edit, share } = useLocalSearchParams<{ bookId: string; completionId: string; edit?: string; share?: string }>();
  const book = useLibraryStore(state => state.books.find(item => item.id === bookId));
  const completion = completionId ? book?.completions?.find(item => item.id === completionId)
    : book?.status === 'completed' ? {
      id: '', date: book.completedOn ?? '', rating: book.rating, notes: book.notes,
      categoryRatings: book.categoryRatings, createdAt: undefined,
    } : undefined;
  const isNight = resolveAmbience(useLibraryStore(state => state.ambienceMode)) === 'night';
  const [sharing, setSharing] = useState(share === '1');
  const [editing, setEditing] = useState(edit === '1');
  const text = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;

  return (
    <View style={{ flex: 1, backgroundColor: isNight ? darkTheme.bg : colors.cream }}>
      <ScreenHeader title="Finalizou um Livro" isNight={isNight}
        onBack={() => router.canGoBack() ? router.back() : router.replace('/activity')} />
      <ScrollView contentContainerStyle={styles.content}>
        {book && completion ? (
          <>
            <View style={[styles.hero, { backgroundColor: isNight ? darkTheme.surface : colors.paper }]}>
              <BookCover color={book.coverColor} coverUrl={book.coverUrl} artwork={book.artwork} style={styles.cover} />
              <Text accessibilityRole="header" style={[styles.title, { color: text }]}>{book.title}</Text>
              <Text style={{ color: muted }}>{book.author}</Text>
              <View style={styles.metadata}>
                {completion.rating && <RatingStars rating={completion.rating} color={isNight ? darkTheme.selectionText : colors.sageDark} />}
                <Text style={{ color: muted }}>{completion.date ? formatActivityDate(completion.date, completion.createdAt) : 'Data não informada'}</Text>
              </View>
            </View>
            {(completion.rating || completion.categoryRatings || completion.notes?.trim()) ? (
              <View style={[styles.review, { backgroundColor: isNight ? darkTheme.surface : colors.paper }]}>
                <Text accessibilityRole="header" style={[styles.title, { color: text }]}>Sua avaliação</Text>
                <BookRatingBreakdown book={completion} isNight={isNight} />
                {completion.notes?.trim() ? <Text selectable style={[styles.notes, { color: text }]}>{completion.notes.trim()}</Text> : null}
              </View>
            ) : null}
            <View style={styles.actions}>
              {([
                { label: 'Compartilhar', icon: 'share-outline', action: () => setSharing(true) },
                { label: 'Editar', icon: 'create-outline', action: () => setEditing(true) },
              ] as const).map(({ label, icon, action }) => (
                <Pressable key={label} accessibilityRole="button" onPress={action}
                  style={({ pressed }) => [controls.button, styles.action, { backgroundColor: isNight ? darkTheme.surface : colors.paper }, pressed && controls.buttonPressed]}>
                  <Ionicons name={icon} size={19} color={text} />
                  <Text style={[controls.buttonText, { color: text }]}>{label}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/book-progress', params: { bookId: book.id } })}
              style={({ pressed }) => [controls.button, { backgroundColor: isNight ? darkTheme.selection : colors.sageSoft }, pressed && controls.buttonPressed]}>
              <Text style={[controls.buttonText, { color: isNight ? darkTheme.selectionText : colors.sageDark }]}>Ver livro</Text>
            </Pressable>
          </>
        ) : <Text style={{ color: muted }}>Conclusão indisponível.</Text>}
      </ScrollView>
      {sharing && book && completion && <CompletionShareSheet book={book} completion={completion} isNight={isNight} onClose={() => setSharing(false)} />}
      {editing && book && completion && <CompletionEditor key={completion.id} book={book} completion={completion} isNight={isNight}
        onClose={() => setEditing(false)} onSave={input => {
          const store = useLibraryStore.getState();
          if (completion.id) store.updateBookCompletion(book.id, completion.id, input);
          else {
            store.updateOpinion(book.id, input);
            if (input.date) store.updateCompletedOn(book.id, input.date);
          }
          setEditing(false);
        }} />}

    </View>
  );
}

function CompletionEditor({ book, completion, isNight, onClose, onSave }: {
  book: Book;
  completion: BookCompletion;
  isNight: boolean;
  onClose: () => void;
  onSave: (completion: BookCompletion) => void;
}) {
  const [draft, setDraft] = useState(completion);
  const [date, setDate] = useState(completion.date);
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const { user } = useAuth();
  const isbn = book.catalogIsbn ?? book.isbn;
  const bookKey = book.openLibraryWorkKey ? `/works/${book.openLibraryWorkKey.split('/').pop()}`
    : isbn && isValidIsbn(isbn) ? `isbn:${normalizeIsbn(isbn)}` : undefined;
  const canShare = Boolean(supabase && user && bookKey && (book.completions?.at(-1)?.id ?? '') === completion.id);
  const [audience, setAudience] = useState<boolean>();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const saveLock = useRef(false);
  const [visibilityAttempt, setVisibilityAttempt] = useState(0);
  const [visibilityError, setVisibilityError] = useState(false);

  useEffect(() => {
    if (!canShare || !supabase || !user) return;
    let active = true;
    void supabase.from('community_book_reviews').select('rating')
      .eq('user_id', user.id).eq('book_key', bookKey).maybeSingle().then(({ data, error }) => {
        if (!active) return;
        if (error) setVisibilityError(true);
        else setAudience(Boolean(data));
      });
    return () => { active = false; };
  }, [bookKey, canShare, user, visibilityAttempt]);

  const save = async () => {
    if (saveLock.current || !draft.rating || (canShare && audience === undefined)) return;
    saveLock.current = true;
    setSaving(true);
    setSaveError('');
    try {
      if (canShare && supabase && user && bookKey) {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user.id !== user.id) throw new Error('Sessão indisponível');
        const reviews = supabase.from('community_book_reviews');
        const { error } = audience
          ? await reviews.upsert({ user_id: user.id, book_key: bookKey, rating: draft.rating,
            review: draft.notes?.trim().slice(0, 2000) || null, published_at: new Date().toISOString() },
          { onConflict: 'user_id,book_key' })
          : await reviews.delete().eq('user_id', user.id).eq('book_key', bookKey);
        if (error) throw error;
      }
      onSave({ ...draft, date });
    } catch {
      setSaveError('Não foi possível salvar a avaliação. Tente novamente.');
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  };
  return (
    <BookReviewSheet book={book} isNight={isNight} visible title="Editar avaliação"
      date={date} onDateChange={setDate}
      rating={draft.rating} review={draft.notes ?? ''} categoryRatings={draft.categoryRatings ?? {}}
      onRatingChange={rating => setDraft(value => ({ ...value, rating }))}
      onReviewChange={notes => setDraft(value => ({ ...value, notes }))}
      onCategoriesChange={categoryRatings => setDraft(value => ({ ...value, categoryRatings }))}
      onClose={() => { if (!saveLock.current) onClose(); }} onSave={save}
      disabled={canShare && audience === undefined} saving={saving} error={saveError}
      cancelLabel="Cancelar" saveLabel="Salvar alterações"
      audience={canShare ? (audience !== undefined ? (
        <ReviewAudience reviewPublic={audience} onChange={value => { if (!saveLock.current) setAudience(value); }} isNight={isNight} />
      ) : visibilityError ? (
        <PrimaryButton label="Tentar carregar visibilidade" tone="secondary" isNight={isNight}
          onPress={() => { setVisibilityError(false); setVisibilityAttempt(value => value + 1); }} />
      ) : <Text style={{ color: muted }}>Carregando visibilidade…</Text>) : null}
    />
  );
}

const styles = StyleSheet.create({
  metadata: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { flex: 1, flexDirection: 'row', gap: 8 },
  content: { padding: 20, paddingBottom: 36, gap: 16, maxWidth: 680, width: '100%', alignSelf: 'center' },
  hero: { borderRadius: radii.large, padding: 20, alignItems: 'center', gap: 8 },
  cover: { width: 86, height: 126, borderRadius: radii.small },
  title: { fontFamily: typography.editorial, fontSize: 22 },
  review: { borderRadius: radii.large, padding: 18, gap: 8 },
  notes: { fontSize: 16, lineHeight: 24 },
});
