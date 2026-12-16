import { useAppTheme } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Canvas, Circle, RadialGradient, vec } from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/src/components/book-cover';
import { RatingStars } from '@/src/components/book-rating';
import { ShareBookJournalModal } from '@/src/components/books/share-book-journal-modal';
import { safeRgba } from '@/src/components/celebrations/event-dialog-chrome';
import { TourHint, useTourStep } from '@/src/components/onboarding-tour';
import { PrimaryButton } from '@/src/components/primary-button';
import { ReadingEmptyState } from '@/src/components/reading-empty-state';
import { ScreenHeader } from '@/src/components/screen-header';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import { StickerRow } from '@/src/components/sticker-picker';
import { TactileActionButton, TactileCard, tactileReliefStyle } from '@/src/components/tactile-card';
import {
  computeBookJournalSummary,
  deriveCoverAccentHex,
  type BookJournalSortOrder,
} from '@/src/services/share-book-journal';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, getReadingNotePalette, radii, typography } from '@/src/theme';
import { TOUR } from '@/src/utils/onboarding';
import { localDateKey } from '@/src/utils/reading-days';
import { READING_NOTE_COLORS } from '@/src/utils/reading-note';
import { formatReadingDuration, readingTimeLabel } from '@/src/utils/reading-session';

type JournalFilter = 'all' | 'notes' | 'sessions';

const monthLabelFmt = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
const dayLabelFmt = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' });
const fullDateFmt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full' });

function formatMonthHeading(date: Date): string {
  const formatted = monthLabelFmt.format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

const FILTER_TABS = [
  { id: 'all', label: 'Tudo' },
  { id: 'notes', label: 'Memórias' },
  { id: 'sessions', label: 'Sessões' },
] as const;

export default function BookJournal() {
  const { colors, darkTheme, isNight: night } = useAppTheme();
  const { bookId } = useLocalSearchParams<{ bookId: string }>();
  const book = useLibraryStore((state) => state.books.find((item) => item.id === bookId));
  const sessions = useLibraryStore((state) => state.readingSessions);
  const folders = useLibraryStore((state) => state.readingFolders);
  const insets = useSafeAreaInsets();

  const [filter, setFilter] = useState<JournalFilter>('all');
  const [sortOrder, setSortOrder] = useState<BookJournalSortOrder>('recent');
  const [shareVisible, setShareVisible] = useState(false);
  const [heroSize, setHeroSize] = useState({ width: 0, height: 0 });

  const bg = night ? darkTheme.bg : colors.cream;
  const surface = night ? darkTheme.surface : colors.paper;
  const surfaceStrong = night ? darkTheme.surfaceElevated : colors.softFill;
  const text = night ? darkTheme.text : colors.ink;
  const muted = night ? darkTheme.textMuted : colors.muted;
  const accent = night ? darkTheme.selectionText : colors.sageDark;
  const badgeBg = night ? darkTheme.selection : colors.sageSoft;
  const border = night ? darkTheme.border : colors.line;
  const danger = night ? darkTheme.danger : colors.danger;

  const entries = useMemo(() => {
    const raw = [
      ...sessions
        .filter((session) => session.bookId === book?.id)
        .map((session) => ({
          kind: 'session' as const,
          day: session.readingDate,
          timestamp: session.createdAt,
          session,
        })),
      ...(book?.readingEntries ?? []).map((note, index) => ({
        kind: 'note' as const,
        day: localDateKey(new Date(note.createdAt)),
        timestamp: note.createdAt,
        note,
        color: note.color ?? READING_NOTE_COLORS[index % READING_NOTE_COLORS.length],
      })),
      ...(book?.completions ?? []).map((completion) => ({
        kind: 'completion' as const,
        day: completion.date,
        timestamp: completion.createdAt ?? '',
        completion,
      })),
    ];
    return raw.sort((a, b) => {
      const cmp = a.day.localeCompare(b.day) || a.timestamp.localeCompare(b.timestamp);
      return sortOrder === 'recent' ? -cmp : cmp;
    });
  }, [book, sessions, sortOrder]);

  const filteredEntries = useMemo(() => {
    if (filter === 'notes') return entries.filter((item) => item.kind === 'note');
    if (filter === 'sessions') return entries.filter((item) => item.kind === 'session');
    return entries;
  }, [entries, filter]);

  const summary = useMemo(
    () => (book ? computeBookJournalSummary(book, sessions) : undefined),
    [book, sessions],
  );

  const coverWashColor = useMemo(() => {
    if (!book) return undefined;
    const hex = deriveCoverAccentHex(book.dominantCoverColor ?? book.coverColor, night);
    return safeRgba(hex, night ? 0.18 : 0.14, 'rgba(130, 100, 80, 0.14)');
  }, [book, night]);

  const tourStep = useTourStep();
  const [guidedVisit] = useState(tourStep === TOUR.diary);
  useEffect(() => {
    if (tourStep === TOUR.diary && book && useLibraryStore.getState().activeBookId === book.id) {
      useLibraryStore.getState().setOnboardingStep(TOUR.finish);
    }
  }, [tourStep, book]);

  const handleOpenNewMemory = () => {
    if (!book) return;
    if (Platform.OS === 'ios') void Haptics.selectionAsync();
    router.push({ pathname: '/diary/note', params: { bookId: book.id } });
  };

  const handleOpenReadingLog = () => {
    if (!book) return;
    if (Platform.OS === 'ios') void Haptics.selectionAsync();
    router.push({ pathname: '/reading-log', params: { bookId: book.id } });
  };

  return (
    <View style={[styles.screen, { backgroundColor: bg }]}>
      <ScreenHeader
        title="Diário do livro"
        isNight={night}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/books'))}
        right={
          book ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Compartilhar diário de leitura"
              onPress={() => {
                if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                setShareVisible(true);
              }}
              style={({ pressed }) => [
                styles.shareButton,
                { backgroundColor: surface },
                tactileReliefStyle(night, { borderColor: border, compact: true }),
                pressed && styles.buttonPressed,
              ]}
            >
              <Ionicons name="share-outline" size={19} color={text} accessible={false} />
            </Pressable>
          ) : undefined
        }
      />

      {guidedVisit ? (
        <View style={styles.guidedBanner}>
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
        </View>
      ) : null}

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: book ? 28 : insets.bottom + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {book && summary ? (
          <TactileCard
            isNight={night}
            radius={24}
            backgroundColor={surface}
            borderColor={border}
            style={styles.heroCard}
          >
            <View
              style={styles.heroInner}
              onLayout={(e) => {
                const w = Math.round(e.nativeEvent.layout.width);
                const h = Math.round(e.nativeEvent.layout.height);
                if (w > 0 && h > 0 && (w !== heroSize.width || h !== heroSize.height)) {
                  setHeroSize({ width: w, height: h });
                }
              }}
            >
              {coverWashColor && heroSize.width > 0 && heroSize.height > 0 ? (
                <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
                  <Circle cx={heroSize.width * 0.18} cy={46} r={Math.max(heroSize.width * 0.56, 180)}>
                    <RadialGradient
                      c={vec(heroSize.width * 0.18, 46)}
                      r={Math.max(heroSize.width * 0.56, 180)}
                      colors={[coverWashColor, 'rgba(0,0,0,0)']}
                      positions={[0, 1]}
                    />
                  </Circle>
                </Canvas>
              ) : null}

              <View style={styles.heroTopRow}>
                <View style={styles.heroCoverFrame}>
                  <BookCover
                    bookId={book.id}
                    color={book.coverColor}
                    coverUrl={book.coverUrl}
                    artwork={book.artwork}
                    style={styles.heroCover}
                  />
                </View>

                <View style={styles.heroCopy}>
                  <Text
                    accessibilityRole="header"
                    numberOfLines={2}
                    style={[styles.bookTitle, { color: text }]}
                  >
                    {book.title}
                  </Text>
                  <Text numberOfLines={1} style={[styles.bookAuthor, { color: muted }]}>
                    {book.author}
                  </Text>

                  <View style={styles.heroMetaRow}>
                    <View style={[styles.statusBadge, { backgroundColor: badgeBg }]}>
                      <Text style={[styles.statusBadgeText, { color: accent }]}>
                        {summary.statusLabel}
                      </Text>
                    </View>
                    {summary.dateRangeLabel ? (
                      <Text numberOfLines={1} style={[styles.dateRange, { color: muted }]}>
                        {summary.dateRangeLabel}
                      </Text>
                    ) : null}
                    {summary.rating ? (
                      <View style={styles.inlineRating}>
                        <Ionicons name="star" size={12} color={accent} accessible={false} />
                        <Text style={[styles.inlineRatingText, { color: text }]}>
                          {summary.rating.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </View>

              {book.totalPages > 0 ? (
                <View style={styles.heroProgressWrap}>
                  <View style={styles.heroProgressTextRow}>
                    <Text style={[styles.heroProgressLabel, { color: muted }]}>
                      {book.totalPages ? `${summary.pagesRead} / ${book.totalPages} págs` : 'Progresso'}
                    </Text>
                    <Text style={[styles.heroProgressPct, { color: accent }]}>
                      {summary.progressPercent}%
                    </Text>
                  </View>
                  <View style={[styles.progressTrack, { backgroundColor: surfaceStrong }]}>
                    <View
                      style={[
                        styles.progressFill,
                        { backgroundColor: accent, width: `${summary.progressPercent}%` },
                      ]}
                    />
                  </View>
                </View>
              ) : null}

              <View style={[styles.metricsStrip, { borderTopColor: border }]}>
                <View style={styles.metricCell}>
                  <Text style={[styles.metricValue, { color: text }]}>{summary.totalSessions}</Text>
                  <Text style={[styles.metricLabel, { color: muted }]}>
                    {summary.totalSessions === 1 ? 'Sessão' : 'Sessões'}
                  </Text>
                </View>
                <View style={[styles.metricDivider, { backgroundColor: border }]} />
                <View style={styles.metricCell}>
                  <Text numberOfLines={1} style={[styles.metricValue, { color: text }]}>
                    {summary.totalDurationSeconds > 0
                      ? formatReadingDuration(summary.totalDurationSeconds)
                      : '—'}
                  </Text>
                  <Text style={[styles.metricLabel, { color: muted }]}>Tempo lido</Text>
                </View>
                <View style={[styles.metricDivider, { backgroundColor: border }]} />
                <View style={styles.metricCell}>
                  <Text style={[styles.metricValue, { color: text }]}>{summary.totalMemories}</Text>
                  <Text style={[styles.metricLabel, { color: muted }]}>
                    {summary.totalMemories === 1 ? 'Memória' : 'Memórias'}
                  </Text>
                </View>
              </View>

              {summary.totalEntries > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    if (Platform.OS === 'ios') void Haptics.selectionAsync();
                    setShareVisible(true);
                  }}
                  style={({ pressed }) => [
                    styles.heroShareRow,
                    { borderTopColor: border },
                    pressed && controls.buttonPressed,
                  ]}
                >
                  <Ionicons name="share-outline" size={16} color={accent} accessible={false} />
                  <Text style={[styles.heroShareText, { color: accent }]}>
                    Compartilhar Story do diário
                  </Text>
                  <Ionicons name="chevron-forward" size={15} color={accent} accessible={false} />
                </Pressable>
              ) : null}
            </View>
          </TactileCard>
        ) : null}

        {book && entries.length > 0 ? (
          <View style={styles.filterSection}>
            <SegmentedTabs
              items={FILTER_TABS}
              selected={filter}
              onSelect={setFilter}
              isNight={night}
              accentColor={accent}
            />
            <View style={styles.utilityRow}>
              <Text style={[styles.countText, { color: muted }]}>
                {filteredEntries.length}{' '}
                {filteredEntries.length === 1 ? 'registro' : 'registros'}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  sortOrder === 'recent'
                    ? 'Ordenado por mais recentes. Toque para ver do início ao fim'
                    : 'Ordenado do início ao fim. Toque para ver mais recentes'
                }
                onPress={() => {
                  if (Platform.OS === 'ios') void Haptics.selectionAsync();
                  setSortOrder((prev) => (prev === 'recent' ? 'chronological' : 'recent'));
                }}
                style={({ pressed }) => [
                  styles.sortPill,
                  { backgroundColor: surface },
                  tactileReliefStyle(night, { borderColor: border, compact: true }),
                  pressed && styles.buttonPressed,
                ]}
              >
                <Ionicons name="swap-vertical-outline" size={14} color={accent} accessible={false} />
                <Text style={[styles.sortLabel, { color: text }]}>
                  {sortOrder === 'recent' ? 'Mais recentes' : 'Do início ao fim'}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {!book ? (
          <ReadingEmptyState
            isNight={night}
            emblemIcon="book-outline"
            title="Livro indisponível"
            description="Este livro não foi encontrado na sua biblioteca."
          />
        ) : !entries.length ? (
          <ReadingEmptyState
            isNight={night}
            emblemIcon="book-outline"
            title="Seu diário ainda está vazio"
            description="Registre uma sessão de leitura ou guarde uma memória para acompanhar sua jornada com este livro."
            label="Nova memória"
            icon="add-outline"
            onPress={handleOpenNewMemory}
          />
        ) : !filteredEntries.length ? (
          <ReadingEmptyState
            isNight={night}
            emblemIcon={filter === 'notes' ? 'bookmark-outline' : 'time-outline'}
            title={
              filter === 'notes'
                ? 'Nenhuma memória neste livro ainda'
                : 'Nenhuma sessão registrada ainda'
            }
            description={
              filter === 'notes'
                ? 'Guarde citações, pensamentos e stickers enquanto lê.'
                : 'Registre uma leitura ou mude para Tudo para ver seus outros registros.'
            }
            label={filter === 'notes' ? 'Nova memória' : 'Ver tudo'}
            icon={filter === 'notes' ? 'add-outline' : 'layers-outline'}
            onPress={filter === 'notes' ? handleOpenNewMemory : () => setFilter('all')}
          />
        ) : null}

        <View style={styles.timeline}>
          {filteredEntries.map((entry, index) => {
            const day = new Date(`${entry.day}T12:00:00`);
            const previous = filteredEntries[index - 1]?.day;
            const newDay = previous !== entry.day;
            const newMonth = previous?.slice(0, 7) !== entry.day.slice(0, 7);
            const folder =
              entry.kind === 'note'
                ? folders.find((item) => item.id === entry.note.folderId)
                : undefined;
            const tint = entry.kind === 'note' ? getReadingNotePalette(entry.color) : undefined;
            const dotColor = entry.kind === 'note' ? tint?.accent ?? accent : accent;

            return (
              <View
                key={
                  entry.kind === 'session'
                    ? `session-${entry.session.id}`
                    : entry.kind === 'note'
                      ? `note-${entry.note.id}`
                      : `completion-${entry.completion.id}`
                }
              >
                {newMonth ? (
                  <Text accessibilityRole="header" style={[styles.month, { color: muted }]}>
                    {formatMonthHeading(day)}
                  </Text>
                ) : null}

                <View style={styles.row}>
                  <View
                    style={styles.day}
                    accessible={newDay}
                    accessibilityLabel={newDay ? fullDateFmt.format(day) : undefined}
                  >
                    {newDay ? (
                      <>
                        <Text style={[styles.dayNumber, { color: text }]}>{day.getDate()}</Text>
                        <Text style={[styles.weekday, { color: muted }]}>
                          {dayLabelFmt.format(day).replace(/\.$/, '')}
                        </Text>
                      </>
                    ) : null}
                  </View>

                  <View style={[styles.rail, { borderColor: border }]}>
                    <View
                      pointerEvents="none"
                      style={[
                        styles.railDot,
                        { backgroundColor: dotColor, borderColor: bg },
                      ]}
                    />

                    {entry.kind === 'session' ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() =>
                          router.push({
                            pathname: '/reading-session',
                            params: { sessionId: entry.session.id, returnTo: 'book-journal' },
                          })
                        }
                        style={({ pressed }) => [pressed && styles.buttonPressed]}
                      >
                        <TactileCard
                          compact
                          isNight={night}
                          radius={18}
                          backgroundColor={surface}
                          borderColor={border}
                          style={styles.entryCard}
                        >
                          <View style={styles.cardHeaderRow}>
                            <View
                              style={[
                                styles.entryBadge,
                                { backgroundColor: badgeBg },
                              ]}
                            >
                              <Ionicons name="time-outline" size={15} color={accent} accessible={false} />
                            </View>
                            <Text numberOfLines={1} style={[styles.entryTitle, { color: text }]}>
                              {entry.session.name}
                            </Text>
                            <Ionicons name="chevron-forward" size={15} color={muted} accessible={false} />
                          </View>

                          <Text style={[styles.sessionMeta, { color: muted }]}>
                            {entry.session.endingPercent !== undefined ? `${entry.session.startingPercent}% → ${entry.session.endingPercent}%` : entry.session.pagesRead === 1
                              ? '1 página lida'
                              : `${entry.session.pagesRead} páginas lidas`}
                            {entry.session.endingPage > entry.session.startingPage
                              ? ` · p. ${entry.session.startingPage}–${entry.session.endingPage}`
                              : ''}
                            {' · '}
                            {entry.session.durationSeconds === undefined ? (
                              'Tempo não informado'
                            ) : (
                              <Text
                                accessibilityLabel={`${formatReadingDuration(entry.session.durationSeconds)}, ${readingTimeLabel(entry.session)}`}
                              >
                                {formatReadingDuration(entry.session.durationSeconds)}
                              </Text>
                            )}
                          </Text>

                          {entry.session.description?.trim() ? (
                            <View style={[styles.quoteBlock, { borderLeftColor: accent }]}>
                              <Text numberOfLines={3} style={[styles.quoteText, { color: text }]}>
                                {entry.session.description.trim()}
                              </Text>
                            </View>
                          ) : null}
                        </TactileCard>
                      </Pressable>
                    ) : entry.kind === 'completion' ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() =>
                          router.push({
                            pathname: '/book-completion-activity',
                            params: { bookId, completionId: entry.completion.id },
                          })
                        }
                        style={({ pressed }) => [pressed && styles.buttonPressed]}
                      >
                        <TactileCard
                          compact
                          isNight={night}
                          radius={18}
                          backgroundColor={surface}
                          borderColor={accent}
                          style={styles.entryCard}
                        >
                          <View style={styles.cardHeaderRow}>
                            <View
                              style={[
                                styles.entryBadge,
                                { backgroundColor: badgeBg },
                              ]}
                            >
                              <Ionicons
                                name="checkmark-circle-outline"
                                size={15}
                                color={accent}
                                accessible={false}
                              />
                            </View>
                            <Text style={[styles.completionTitle, { color: text }]}>
                              Leitura concluída
                            </Text>
                            {book?.isFavorite ? (
                              <Ionicons name="heart" size={14} color={danger} accessible={false} />
                            ) : null}
                            <Ionicons name="chevron-forward" size={15} color={muted} accessible={false} />
                          </View>

                          {entry.completion.rating ? (
                            <RatingStars rating={entry.completion.rating} color={accent} size={16} />
                          ) : null}

                          {entry.completion.notes?.trim() ? (
                            <View style={[styles.quoteBlock, { borderLeftColor: accent }]}>
                              <Text numberOfLines={4} style={[styles.quoteText, { color: text }]}>
                                {entry.completion.notes.trim()}
                              </Text>
                            </View>
                          ) : null}
                        </TactileCard>
                      </Pressable>
                    ) : (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() =>
                          router.push({
                            pathname: '/diary/note',
                            params: { bookId: bookId!, entryId: entry.note.id, color: entry.color },
                          })
                        }
                        style={({ pressed }) => [pressed && styles.buttonPressed]}
                      >
                        <View
                          style={[
                            styles.memoryCard,
                            { backgroundColor: tint?.surface ?? surface },
                            tactileReliefStyle(false, { borderColor: tint?.border ?? border, compact: true }),
                          ]}
                        >
                          <View style={styles.cardHeaderRow}>
                            <View
                              style={[
                                styles.entryBadge,
                                {
                                  backgroundColor: 'rgba(255, 255, 255, 0.42)',
                                  borderColor: tint?.border ?? border,
                                  borderWidth: StyleSheet.hairlineWidth,
                                },
                              ]}
                            >
                              <Ionicons
                                name="bookmark-outline"
                                size={14}
                                color={tint?.accent ?? accent}
                                accessible={false}
                              />
                            </View>
                            <Text
                              numberOfLines={1}
                              style={[styles.entryTitle, { color: tint?.text ?? text }]}
                            >
                              {entry.note.title || 'Memória'}
                            </Text>
                            {entry.note.isFavorite ? (
                              <Ionicons
                                name="star"
                                size={14}
                                color={tint?.accent ?? accent}
                                accessible={false}
                              />
                            ) : null}
                            {entry.note.page !== undefined ? (
                              <Text style={[styles.memoryPage, { color: tint?.muted ?? muted }]}>
                                p. {entry.note.page}
                              </Text>
                            ) : null}
                          </View>

                          <Text numberOfLines={6} style={[styles.memoryText, { color: tint?.text ?? text }]}>
                            {entry.note.text}
                          </Text>

                          <StickerRow ids={entry.note.stickerIds} size={54} gap={10} scrapbook />

                          {folder || Boolean(entry.note.tags?.length) ? (
                            <View style={styles.tags}>
                              {folder ? (
                                <View
                                  style={[
                                    styles.tag,
                                    { borderColor: tint?.border ?? border },
                                  ]}
                                >
                                  <Ionicons
                                    name="folder-outline"
                                    size={12}
                                    color={tint?.muted ?? muted}
                                    accessible={false}
                                  />
                                  <Text style={[styles.tagText, { color: tint?.text ?? text }]}>
                                    {folder.name}
                                  </Text>
                                </View>
                              ) : null}
                              {entry.note.tags?.map((tag) => (
                                <View
                                  key={tag}
                                  style={[
                                    styles.tag,
                                    { borderColor: tint?.border ?? border },
                                  ]}
                                >
                                  <Text style={[styles.tagText, { color: tint?.text ?? text }]}>
                                    #{tag}
                                  </Text>
                                </View>
                              ))}
                            </View>
                          ) : null}
                        </View>
                      </Pressable>
                    )}
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>

      {book ? (
        <View
          style={[
            styles.bottomDock,
            {
              backgroundColor: bg,
              borderTopColor: border,
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <PrimaryButton
            icon="add"
            label="Nova memória"
            isNight={night}
            onPress={handleOpenNewMemory}
            style={styles.dockPrimary}
          />
          {book.status !== 'completed' ? (
            <TactileActionButton
              icon="create-outline"
              label="Sessão"
              isNight={night}
              onPress={handleOpenReadingLog}
              style={styles.dockSecondary}
            />
          ) : null}
        </View>
      ) : null}

      {book ? (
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
  shareButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPressed: {
    opacity: 0.88,
    transform: [{ translateY: 1 }],
  },
  guidedBanner: {
    marginHorizontal: 20,
    marginBottom: 12,
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 6,
    gap: 16,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  heroCard: {
    overflow: 'hidden',
  },
  heroInner: {
    padding: 16,
    gap: 14,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  heroCoverFrame: {
    borderRadius: 8,
    borderCurve: 'continuous',
    overflow: 'hidden',
    boxShadow: '0px 6px 14px rgba(18, 12, 8, 0.22)',
  },
  heroCover: {
    width: 64,
    height: 96,
    borderRadius: 8,
  },
  heroCopy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  bookTitle: {
    fontFamily: typography.editorial,
    fontSize: 22,
    lineHeight: 27,
  },
  bookAuthor: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  heroMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radii.full,
  },
  statusBadgeText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  dateRange: {
    fontSize: 12,
    fontWeight: '500',
  },
  inlineRating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  inlineRatingText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  heroProgressWrap: {
    gap: 6,
  },
  heroProgressTextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroProgressLabel: {
    fontSize: 12.5,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  heroProgressPct: {
    fontSize: 12.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    height: 4.5,
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radii.full,
  },
  metricsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
  },
  metricCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  metricDivider: {
    width: StyleSheet.hairlineWidth,
    height: 26,
  },
  metricValue: {
    fontFamily: typography.editorial,
    fontSize: 20,
    lineHeight: 25,
    fontVariant: ['tabular-nums'],
  },
  metricLabel: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  heroShareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
  },
  heroShareText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  filterSection: {
    gap: 10,
  },
  utilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  countText: {
    fontSize: 12.5,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  sortPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 12,
  },
  sortLabel: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  timeline: {
    gap: 2,
  },
  month: {
    marginLeft: 57,
    marginTop: 6,
    marginBottom: 10,
    fontSize: 13,
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
  },
  day: {
    width: 44,
    alignItems: 'flex-start',
    paddingTop: 10,
    paddingRight: 6,
    gap: 1,
  },
  dayNumber: {
    fontFamily: typography.editorial,
    fontSize: 23,
    lineHeight: 26,
    fontVariant: ['tabular-nums'],
  },
  weekday: {
    fontSize: 10.5,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  rail: {
    flex: 1,
    borderLeftWidth: StyleSheet.hairlineWidth,
    paddingLeft: 13,
    paddingBottom: 12,
  },
  railDot: {
    position: 'absolute',
    left: -4,
    top: 16,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    borderWidth: 1.5,
  },
  entryCard: {
    padding: 13,
    gap: 8,
  },
  memoryCard: {
    borderRadius: 18,
    padding: 13,
    gap: 9,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  entryBadge: {
    width: 28,
    height: 28,
    borderRadius: 9,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  entryTitle: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '600',
  },
  completionTitle: {
    flex: 1,
    fontFamily: typography.editorial,
    fontSize: 17,
    lineHeight: 22,
  },
  sessionMeta: {
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  quoteBlock: {
    borderLeftWidth: 2,
    paddingLeft: 10,
    marginTop: 2,
  },
  quoteText: {
    fontSize: 14,
    lineHeight: 20,
  },
  memoryPage: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  memoryText: {
    fontFamily: typography.editorial,
    fontSize: 19,
    lineHeight: 27,
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    maxWidth: '100%',
  },
  tagText: {
    fontSize: 12,
    flexShrink: 1,
  },
  bottomDock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  dockPrimary: {
    flex: 1.25,
  },
  dockSecondary: {
    flex: 0.85,
    minHeight: 48,
  },
});
