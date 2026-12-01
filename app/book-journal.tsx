import { StickerRow } from '@/src/components/sticker-picker';
import { ShareBookJournalModal } from '@/src/components/books/share-book-journal-modal';
import { TourHint, useTourStep } from '@/src/components/onboarding-tour';
import { useOpenPlus } from '@/src/components/plus-cta';
import { useCollectionPurchases } from '@/src/services/collection-access';
import { TOUR } from '@/src/utils/onboarding';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RatingStars } from '@/src/components/book-rating';
import { BookCover } from '@/src/components/book-cover';
import { ScreenHeader } from '@/src/components/screen-header';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, controls, darkTheme, getReadingNotePalette, radii, typography } from '@/src/theme';
import { resolveAmbience } from '@/src/types/ambience';
import { localDateKey } from '@/src/utils/reading-days';
import { READING_NOTE_COLORS } from '@/src/utils/reading-note';
import { formatReadingDuration, readingTimeLabel } from '@/src/utils/reading-session';

const monthLabel = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
const dayLabel = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' });
const fullDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full' });

export default function BookJournal() {
  const { bookId } = useLocalSearchParams<{ bookId: string }>();
  const book = useLibraryStore(state => state.books.find(item => item.id === bookId));
  const sessions = useLibraryStore(state => state.readingSessions);
  const folders = useLibraryStore(state => state.readingFolders);
  const night = resolveAmbience(useLibraryStore(state => state.ambienceMode)) === 'night';
  const insets = useSafeAreaInsets();
  const text = night ? darkTheme.text : colors.ink;
  const muted = night ? darkTheme.textMuted : colors.muted;
  const accent = night ? darkTheme.selectionText : colors.sageDark;
  const surface = night ? darkTheme.surface : colors.paper;
  const border = night ? darkTheme.border : colors.line;
  const entries = [
    ...sessions.filter(session => session.bookId === book?.id).map(session => ({
      kind: 'session' as const, day: session.readingDate, timestamp: session.createdAt, session,
    })),
    ...(book?.readingEntries ?? []).map((note, index) => ({
      kind: 'note' as const, day: localDateKey(new Date(note.createdAt)), timestamp: note.createdAt, note,
      color: note.color ?? READING_NOTE_COLORS[index % READING_NOTE_COLORS.length],
    })),
    ...(book?.completions ?? []).map(completion => ({
      kind: 'completion' as const, day: completion.date, timestamp: completion.createdAt ?? '', completion,
    })),
  ].sort((a, b) => b.day.localeCompare(a.day) || b.timestamp.localeCompare(a.timestamp));

  const tourStep = useTourStep();
  const [guidedVisit] = useState(tourStep === TOUR.diary);
  useEffect(() => {
    if (tourStep === TOUR.diary && book && useLibraryStore.getState().activeBookId === book.id) {
      useLibraryStore.getState().setOnboardingStep(TOUR.finish);
    }
  }, [tourStep, book]);
  const plus = useCollectionPurchases(state => state.plus);
  const openPlus = useOpenPlus('journalShare');
  const [shareVisible, setShareVisible] = useState(false);

  return (
    <View style={[styles.screen, { backgroundColor: night ? darkTheme.bg : colors.cream }]}>
      <ScreenHeader
        title="Diário do livro"
        isNight={night}
        onBack={() => router.canGoBack() ? router.back() : router.replace('/books')}
        right={book ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={plus ? 'Compartilhar diário de leitura' : 'Desbloquear compartilhamento do diário com Nookly+'}
            onPress={() => {
              if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
              if (plus) setShareVisible(true);
              else openPlus();
            }}
            style={({ pressed }) => [
              styles.shareButton,
              { backgroundColor: surface, borderColor: border },
              pressed && controls.buttonPressed,
            ]}
          >
            <Ionicons name="share-outline" size={20} color={plus ? text : accent} accessible={false} />
          </Pressable>
        ) : undefined}
      />
      {guidedVisit && <View style={{ marginHorizontal: 20, marginBottom: 12 }}>
        <TourHint
          night={night}
          title="Memória guardada no Diário"
          text="Todas as suas notas e trechos ficam reunidos aqui. Volte à leitura para concluir a sessão."
          action="Voltar à leitura"
          onAction={() => {
            useLibraryStore.getState().setOnboardingStep(TOUR.finish);
            if (router.canGoBack()) router.back();
            else router.replace('/(tabs)');
          }}
        />
      </View>}
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        {book && <>
          <View style={styles.hero}>
            <BookCover color={book.coverColor} coverUrl={book.coverUrl} artwork={book.artwork} style={styles.cover} />
            <View style={styles.copy}>
              <Text accessibilityRole="header" style={[styles.bookTitle, { color: text }]}>{book.title}</Text>
              <Text style={{ color: muted }}>{book.author}</Text>
            </View>
          </View>
        </>}
        {!entries.length && (
          <View style={[styles.empty, { backgroundColor: surface }]}>
            <Ionicons name="reader-outline" size={25} color={accent} />
            <Text style={{ color: muted }}>{!book ? 'Livro indisponível.' : 'Seu diário ainda está vazio.'}</Text>
          </View>
        )}
        {entries.map((entry, index) => {
          const day = new Date(`${entry.day}T12:00:00`);
          const previous = entries[index - 1]?.day;
          const newDay = previous !== entry.day;
          const newMonth = previous?.slice(0, 7) !== entry.day.slice(0, 7);
          const folder = entry.kind === 'note' ? folders.find(item => item.id === entry.note.folderId) : undefined;
          const tint = entry.kind === 'note' ? getReadingNotePalette(entry.color, night) : undefined;
          return (
            <View key={entry.kind === 'session' ? `session-${entry.session.id}` : entry.kind === 'note' ? `note-${entry.note.id}` : `completion-${entry.completion.id}`}>
              {newMonth && <Text accessibilityRole="header" style={[styles.month, { color: muted }]}>{monthLabel.format(day)}</Text>}
              <View style={styles.row}>
                <View style={styles.day} accessible={newDay} accessibilityLabel={newDay ? fullDate.format(day) : undefined}>
                  {newDay && <>
                    <Text style={[styles.dayNumber, { color: text }]}>{day.getDate()}</Text>
                    <Text style={[styles.weekday, { color: muted }]}>{dayLabel.format(day).replace(/\.$/, '')}</Text>
                  </>}
                </View>
                <View style={[styles.rail, { borderColor: border }]}>
                  {entry.kind === 'session' ? (
                    <Pressable accessibilityRole="button" style={({ pressed }) => [
                      styles.entry, styles.session, pressed && controls.buttonPressed,
                    ]} onPress={() => router.push({ pathname: '/reading-session', params: { sessionId: entry.session.id, returnTo: 'book-journal' } })}>
                      <View style={styles.line}>
                        <Ionicons name="time-outline" size={16} color={accent} />
                        <Text style={[styles.copy, styles.entryTitle, { color: text }]}>{entry.session.name}</Text>
                        <Ionicons name="chevron-forward" size={15} color={muted} />
                      </View>
                      <Text style={[styles.sessionMeta, { color: muted }]}>
                        {entry.session.pagesRead === 1 ? '1 página lida' : `${entry.session.pagesRead} páginas lidas`}
                        {entry.session.endingPage > entry.session.startingPage ? ` · p. ${entry.session.startingPage}–${entry.session.endingPage}` : ''}
                        {' · '}
                        {entry.session.durationSeconds === undefined ? 'Tempo não informado' : (
                          <Text accessibilityLabel={`${formatReadingDuration(entry.session.durationSeconds)}, ${readingTimeLabel(entry.session)}`}>
                            {formatReadingDuration(entry.session.durationSeconds)}
                          </Text>
                        )}
                      </Text>
                      {entry.session.description?.trim() ? <Text numberOfLines={2} style={[styles.sessionMeta, { color: muted }]}>{entry.session.description}</Text> : null}
                    </Pressable>
                  ) : entry.kind === 'completion' ? (
                    <Pressable accessibilityRole="button" style={({ pressed }) => [styles.entry, pressed && controls.buttonPressed]}
                      onPress={() => router.push({ pathname: '/book-completion-activity', params: { bookId, completionId: entry.completion.id } })}>
                      <View style={styles.line}>
                        <Ionicons name="checkmark-circle-outline" size={16} color={accent} />
                        <Text style={[styles.copy, styles.entryTitle, { color: text }]}>Leitura concluída</Text>
                        <Ionicons name="chevron-forward" size={15} color={muted} />
                      </View>
                      {entry.completion.rating ? <RatingStars rating={entry.completion.rating} color={accent} /> : null}
                      {entry.completion.notes?.trim() ? <Text numberOfLines={3} style={[styles.body, { color: text }]}>{entry.completion.notes}</Text> : null}
                    </Pressable>
                  ) : (
                    <Pressable accessibilityRole="button" style={({ pressed }) => [
                      styles.entry, pressed && controls.buttonPressed,
                    ]} onPress={() => router.push({ pathname: '/(tabs)/diary/note', params: { bookId: bookId!, entryId: entry.note.id, color: entry.color } })}>
                      <View style={styles.line}>
                        <View style={[styles.noteIcon, { backgroundColor: tint?.surface ?? surface }]}><Ionicons name="bookmark-outline" size={14} color={tint?.text ?? accent} /></View>
                        <Text style={[styles.copy, styles.entryTitle, { color: tint?.text ?? text }]}>{entry.note.title || 'Memória'}</Text>
                        {entry.note.page !== undefined && <Text style={{ color: tint?.text ?? muted }}>p. {entry.note.page}</Text>}
                      </View>
                      <Text numberOfLines={6} style={[styles.memoryText, { color: tint?.text ?? text }]}>{entry.note.text}</Text>
                      <StickerRow ids={entry.note.stickerIds} size={52} gap={10} scrapbook />
                      {(folder || Boolean(entry.note.tags?.length)) && (
                        <View style={styles.tags}>
                          {folder && <View style={[styles.tag, { borderColor: tint?.border ?? border }]}>
                            <Ionicons name="folder-outline" size={13} color={tint?.text ?? muted} />
                            <Text style={[styles.tagText, { color: tint?.text ?? text }]}>{folder.name}</Text>
                          </View>}
                          {entry.note.tags?.map(tag => (
                            <Text key={tag} style={[styles.tag, { color: tint?.text ?? text, borderColor: tint?.border ?? border }]}>#{tag}</Text>
                          ))}
                        </View>
                      )}
                    </Pressable>
                  )}
                </View>
              </View>
            </View>
          );
        })}
      </ScrollView>
      {book && plus ? (
        <ShareBookJournalModal
          visible={shareVisible}
          book={book}
          sessions={sessions}
          onClose={() => setShareVisible(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  shareButton: { ...controls.iconButton, borderWidth: StyleSheet.hairlineWidth },
  content: { padding: 20, maxWidth: 680, width: '100%', alignSelf: 'center' },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: 18 },
  cover: { width: 48, height: 70, borderRadius: 5 },
  copy: { flex: 1, gap: 4 },
  bookTitle: { fontFamily: typography.editorial, fontSize: 22 },
  empty: { alignItems: 'center', padding: 22, gap: 10, borderRadius: radii.large },
  month: { marginLeft: 62, marginTop: 8, marginBottom: 12, fontWeight: '600', textTransform: 'capitalize' },
  row: { flexDirection: 'row' },
  day: { width: 48, alignItems: 'flex-start', paddingTop: 8, paddingRight: 6, gap: 2 },
  dayNumber: { fontFamily: typography.editorial, fontSize: 25, fontVariant: ['tabular-nums'] },
  weekday: { fontSize: 11, textTransform: 'uppercase' },
  rail: { flex: 1, borderLeftWidth: StyleSheet.hairlineWidth, paddingLeft: 13, paddingBottom: 14 },
  entry: { gap: 7, paddingVertical: 10, paddingRight: 4, borderRadius: radii.medium },
  line: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  noteIcon: { width: 23, height: 23, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  session: { gap: 4, paddingVertical: 7 },
  sessionMeta: { fontSize: 13, lineHeight: 18 },
  memoryText: { fontFamily: typography.editorial, fontSize: 20, lineHeight: 29 },
  entryTitle: { fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 22 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, paddingHorizontal: 7, paddingVertical: 3, maxWidth: '100%' },
  tagText: { flexShrink: 1 },
});
