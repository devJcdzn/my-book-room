import { formatActivityDate } from '@/src/utils/completion-activity';
import { RatingStars } from '@/src/components/book-rating';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import { showAlert } from '@/src/components/app-dialog';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ReadingEmptyState } from '@/src/components/reading-empty-state';
import { BookCover } from '@/src/components/book-cover';
import { resolveAmbience } from '@/src/types/ambience';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, colors, darkTheme, radii, typography } from '@/src/theme';
import type { Book, BookCompletion, ReadingSession } from '@/src/types/book';
import { readingTimeLabel, readingSessionDate, formatReadingDuration } from '@/src/utils/reading-session';

export default function ActivityScreen() {
  const insets = useSafeAreaInsets();
  const [section, setSection] = useState<'general' | 'mine'>('mine');
  const sessions = useLibraryStore(state => state.readingSessions);
  const removeReadingSession = useLibraryStore(state => state.removeReadingSession);
  const isNight = resolveAmbience(useLibraryStore(state => state.ambienceMode)) === 'night';
  const books = useLibraryStore(state => state.books);
  const activities = useMemo(() => [
    ...sessions.map(session => ({ kind: 'session' as const, date: session.readingDate, timestamp: session.createdAt, session })),
    ...books.flatMap(book => (book.completions ?? []).map(completion => ({
      kind: 'completion' as const, date: completion.date, timestamp: completion.createdAt ?? '', book, completion,
    }))),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.timestamp.localeCompare(a.timestamp)), [sessions, books]);

  const handleDeleteSession = (session: ReadingSession) => {
    showAlert('Excluir sessão?', `“${session.name}” será removida da sua atividade.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Excluir', style: 'destructive', onPress: () => removeReadingSession(session.id) },
    ]);
  };

  return (
    <View style={[styles.screen, isNight && styles.darkScreen]}>
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 12) + 96 }, process.env.EXPO_OS !== 'ios' && { paddingTop: insets.top + 14 }]}
      >
        <View style={styles.header}>
          <Text accessibilityRole="header" style={[styles.title, isNight && styles.darkTitle]}>Atividade</Text>
        </View>
        <SegmentedTabs items={[
          { id: 'general', label: 'Geral', icon: 'people-outline' },
          { id: 'mine', label: 'Minha Atividade', icon: 'time-outline' },
        ]} isNight={isNight} selected={section} onSelect={setSection} />
        <Animated.View key={section} entering={tabTransition}>
          {section === 'general' ? (
            <View style={[styles.comingSoon, { backgroundColor: isNight ? darkTheme.surface : colors.paper }]}>
              <Ionicons name="people-outline" size={36} color={isNight ? darkTheme.selectionText : colors.sageDark} />
              <Text style={[styles.title, isNight && styles.darkTitle]}>Em breve</Text>
              <Text style={{ color: isNight ? darkTheme.textMuted : colors.muted, textAlign: 'center' }}>
                Um espaço para acompanhar as leituras da comunidade Nookly.
              </Text>
            </View>
          ) : activities.length === 0 ? (
            <ReadingEmptyState isNight={isNight}
              artwork={require('@/assets/onboarding/reading-timer.webp')}
              title="Cada leitura conta"
              description="Comece uma sessão ou registre uma leitura pela mesa. Seu histórico aparece aqui."
              label="Ir para minha sala" icon="home-outline" onPress={() => router.navigate('/')} />
          ) : (
            <View style={styles.activityList}>
              {activities.map(item => {
                if (item.kind === 'completion') return <CompletionRow key={`completion:${item.book.id}:${item.completion.id}`} book={item.book} completion={item.completion} isNight={isNight} />;
                const { session } = item;
                return (
                  <ActivityRow
                    key={`session:${session.id}`}
                    isNight={isNight}
                    session={session}
                    onOpen={() => router.push({ pathname: '/reading-session', params: { sessionId: session.id, returnTo: 'activity' } })}
                    onShare={() => router.push({ pathname: '/reading-session', params: { sessionId: session.id, returnTo: 'activity', openShare: '1' } })}
                    onEdit={() => router.push({ pathname: '/reading-log', params: { sessionId: session.id } })}
                    onDelete={() => handleDeleteSession(session)}
                  />
                );
              })}
            </View>
          )}
        </Animated.View>
      </ScrollView>
    </View>
  );
}

function CompletionRow({ book, completion, isNight }: { book: Book; completion: BookCompletion; isNight: boolean }) {
  const text = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const open = (action?: 'edit' | 'share') => router.push({
    pathname: '/book-completion-activity',
    params: { bookId: book.id, completionId: completion.id, ...(action ? { [action]: '1' } : {}) },
  });
  return (
    <View style={[styles.activityRow, { borderBottomColor: isNight ? darkTheme.border : colors.line }]}>
      <Pressable accessibilityRole="button" accessibilityHint="Abre os detalhes da conclusão"
        onPress={() => open()} style={({ pressed }) => [styles.activityPost, pressed && styles.entryCardPressed]}>
        <BookCover color={book.coverColor} coverUrl={book.coverUrl} artwork={book.artwork} style={styles.activityCover}>
          {!book.coverUrl && <Ionicons name="book-outline" size={18} color={colors.paper} accessible={false} />}
        </BookCover>
        <View style={styles.activityCopy}>
          <Text style={[styles.activityName, { color: text }]}>Finalizou um Livro</Text>
          <Text style={[styles.activityBook, { color: muted }]}>{book.title}</Text>
          {completion.notes?.trim() ? <Text numberOfLines={2} style={[styles.activityDescription, { color: text }]}>{completion.notes.trim()}</Text> : null}
          <View style={styles.activitySummary}>
            {completion.rating && <RatingStars rating={completion.rating} color={accent} />}
            <Text style={[styles.activitySummaryText, { color: muted }]}>
              {completion.rating ? '· ' : ''}{formatActivityDate(completion.date, completion.createdAt)}
            </Text>
          </View>
        </View>
      </Pressable>
      <View style={styles.activityActions}>
        <ActivityAction accessibilityLabel="Compartilhar conclusão" color={accent} icon="share-outline" onPress={() => open('share')} />
        <ActivityAction accessibilityLabel="Editar conclusão" color={muted} icon="create-outline" onPress={() => open('edit')} />
      </View>
    </View>
  );
}

function ActivityRow({
  session,
  isNight,
  onOpen,
  onShare,
  onEdit,
  onDelete,
}: {
  session: ReadingSession;
  isNight: boolean;
  onOpen: () => void;
  onShare: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const text = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const destructive = isNight ? darkTheme.danger : colors.danger;
  const title = session.name.trim() || 'Sessão de leitura';
  const date = new Date(readingSessionDate(session)).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });
  const pages = `${session.pagesRead} ${session.pagesRead === 1 ? 'página lida' : 'páginas lidas'}`;
  const duration = session.durationSeconds === undefined ? undefined : formatReadingDuration(session.durationSeconds);
  const timeLabel = readingTimeLabel(session);

  return (
    <View style={[styles.activityRow, { borderBottomColor: isNight ? darkTheme.border : colors.line }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${session.bookTitle}, ${date}, ${pages}, ${timeLabel}${duration ? `, ${duration}` : ''}`}
        accessibilityHint="Abre o resumo da sessão"
        onPress={onOpen}
        style={({ pressed }) => [styles.activityPost, pressed && styles.entryCardPressed]}
      >
        <BookCover bookId={session.bookId} color={session.coverColor} coverUrl={session.coverUrl} style={styles.activityCover}>
          <Ionicons name="book-outline" size={18} color={colors.paper} accessible={false} />
        </BookCover>
        <View style={styles.activityCopy}>
          <Text style={[styles.activityName, { color: text }]}>{title}</Text>
          <Text numberOfLines={2} style={[styles.activityBook, { color: muted }]}>{session.bookTitle}</Text>
          {session.description?.trim() ? (
            <Text numberOfLines={2} ellipsizeMode="tail" style={[styles.activityDescription, { color: text }]}>{session.description.trim()}</Text>
          ) : null}
          <View style={styles.activitySummary}>
            {duration && (
              <View style={styles.activityStat}>
                <Ionicons name="time-outline" color={muted} size={14} accessible={false} />
                <Text style={[styles.activitySummaryText, { color: muted }]}>{duration} ·</Text>
              </View>
            )}
            <Text style={[styles.activitySummaryText, { color: accent }]}>{pages}</Text>
            <Text style={[styles.activitySummaryText, { color: muted }]}>· {formatActivityDate(session.readingDate, session.source === 'timer' ? session.endedAt : undefined)}</Text>
          </View>
        </View>
      </Pressable>
      <View style={styles.activityActions}>
        <ActivityAction accessibilityLabel="Compartilhar sessão" color={accent} icon="share-outline" onPress={onShare} />
        <ActivityAction accessibilityLabel="Editar sessão" color={muted} icon="create-outline" onPress={onEdit} />
        <ActivityAction accessibilityLabel="Excluir sessão" color={destructive} icon="trash-outline" onPress={onDelete} />
      </View>
    </View>
  );
}

function ActivityAction({
  accessibilityLabel,
  color,
  icon,
  onPress,
}: {
  accessibilityLabel: string;
  color: string;
  icon: 'share-outline' | 'create-outline' | 'trash-outline';
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.activityAction, pressed && styles.entryCardPressed]}
    >
      <Ionicons color={color} name={icon} size={19} />
    </Pressable>
  );
}

const tabTransition = FadeIn.duration(90).reduceMotion(ReduceMotion.System);
const styles = StyleSheet.create({
  comingSoon: { marginTop: 12, padding: 28, gap: 12, alignItems: 'center', borderRadius: radii.large, borderCurve: 'continuous' },
  header: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: typography.editorial, fontSize: 30, lineHeight: 40, color: colors.ink },
  activityStat: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 5 },
  screen: { flex: 1, backgroundColor: colors.cream },
  darkScreen: { backgroundColor: darkTheme.bg },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', gap: 16, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 24 },
  darkTitle: { color: darkTheme.text },
  entryCardPressed: { opacity: 0.86 },
  activityList: { marginHorizontal: -20 },
  activityRow: { paddingTop: 14, paddingBottom: 4, paddingHorizontal: 20, borderBottomWidth: 1 },
  activityPost: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  activityCover: { width: 42, height: 61, borderRadius: radii.small, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  activityCopy: { flex: 1, minWidth: 0, gap: 4 },
  activityName: { fontFamily: typography.editorial, fontSize: 20, lineHeight: 26, flexShrink: 1 },
  activityBook: { fontSize: 13, lineHeight: 19 },
  activityDescription: { fontSize: 14, lineHeight: 21, marginVertical: 3 },
  activitySummary: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 5, rowGap: 4, marginTop: 2 },
  activitySummaryText: { flexShrink: 1, fontSize: 12, lineHeight: 18, fontVariant: ['tabular-nums'] },
  activityActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginLeft: 44, maxWidth: 280 },
  activityAction: { ...controls.iconButton },
});
