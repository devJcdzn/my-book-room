import { insightsMonthOffset } from '@/src/utils/notifications';
import { PlusPreview, useOpenPlus } from '@/src/components/plus-cta';
import { useCollectionPurchases } from '@/src/services/collection-access';
import type { Book, BookCompletion, ReadingSession } from '@/src/types/book';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { InsightsShareSheet } from '@/src/components/insights-share-sheet';
import { MonthlyWrappedBanner, WrappedHistoryLink } from '@/src/components/wrapped/monthly-wrapped-banner';
import { useMonthlyWrappedAvailability } from '@/src/hooks/use-monthly-wrapped-banner';
import { LibrarySheet } from '@/src/components/library-sheet';
import { BookCover } from '@/src/components/book-cover';
import { ReadingCoverCalendar } from '@/src/components/reading-cover-calendar';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import { ScreenHeader } from '@/src/components/screen-header';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, controls, darkTheme, radii, typography } from '@/src/theme';
import { resolveAmbience } from '@/src/types/ambience';
import { displayReadingDate, localDateKey } from '@/src/utils/reading-days';
import { estimateRemainingReadingSeconds, getReadingInsights, type InsightsPeriod } from '@/src/utils/reading-insights';
import { formatReadingDuration } from '@/src/utils/reading-session';

const periods = [
  { id: 'week', label: 'Semana' },
  { id: 'month', label: 'Mês' },
  { id: 'year', label: 'Ano' },
] as const;
const tabTransition = FadeIn.duration(90).reduceMotion(ReduceMotion.System);
const number = (value: number | null) => value === null ? '—' : value.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const capitalizeFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const formatShortWeekRange = (first: Date, last: Date) => {
  const shortMonth = (date: Date) =>
    new Intl.DateTimeFormat('pt-BR', { month: 'short' }).format(date).replace(/\.$/, '').toLowerCase();
  const sameMonth = first.getMonth() === last.getMonth() && first.getFullYear() === last.getFullYear();
  if (sameMonth) return `${first.getDate()} – ${last.getDate()} de ${shortMonth(last)}.`;
  return `${first.getDate()} de ${shortMonth(first)}. – ${last.getDate()} de ${shortMonth(last)}.`;
};

export default function ReadingInsightsScreen() {
  const { month } = useLocalSearchParams<{ month?: string }>();
  const plus = useCollectionPurchases(state => state.plus);
  const openPlus = useOpenPlus('share');
  const wrappedAvailability = useMonthlyWrappedAvailability();
  const [sharing, setSharing] = useState(false);
  const [period, setPeriod] = useState<InsightsPeriod>('month');
  const [selectedDay, setSelectedDay] = useState<string>();
  const [selectedBookId, setSelectedBookId] = useState<string>();
  const [offset, setOffset] = useState(() => insightsMonthOffset(month) ?? 0);
  const [previousMonth, setPreviousMonth] = useState(month);
  if (previousMonth !== month) {
    setPreviousMonth(month);
    const selected = insightsMonthOffset(month);
    if (selected !== undefined) { setPeriod('month'); setOffset(selected); }
  }
  const [activityView, setActivityView] = useState<'map' | 'covers'>('covers');
  const [annualMonth, setAnnualMonth] = useState<number>();
  const sessions = useLibraryStore(state => state.readingSessions);
  const books = useLibraryStore(state => state.books);
  const night = resolveAmbience(useLibraryStore(state => state.ambienceMode)) === 'night';
  const insets = useSafeAreaInsets();
  const [todayKey, setTodayKey] = useState(() => localDateKey(new Date()));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timer);
      const now = new Date();
      setTodayKey(localDateKey(now));
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = setTimeout(refresh, midnight.getTime() - now.getTime());
    };
    refresh();
    const listener = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => { clearTimeout(timer); listener.remove(); };
  }, []);
  const { current, previous, start, today, days, buckets, byDay } = useMemo(
    () => getReadingInsights(sessions, period, new Date(`${todayKey}T12:00:00`), offset),
    [sessions, period, offset, todayKey],
  );
  const surface = night ? darkTheme.surface : colors.paper;
  const ink = night ? darkTheme.text : colors.ink;
  const muted = night ? darkTheme.textMuted : colors.muted;
  const accent = night ? darkTheme.selectionText : colors.sageDark;
  const tint = night ? darkTheme.selection : colors.sageSoft;
  const panel = [styles.panel, { backgroundColor: surface }];
  const firstDate = new Date(`${start}T12:00:00`);
  const lastDate = new Date(`${days.at(-1)}T12:00:00`);
  const periodLabel = period === 'week'
    ? formatShortWeekRange(firstDate, lastDate)
    : capitalizeFirst(firstDate.toLocaleDateString('pt-BR', period === 'year' ? { year: 'numeric' } : { month: 'long', year: 'numeric' }));
  const completionsByDay = useMemo(() => {
    const result = new Map<string, { book: Book; completion: BookCompletion }[]>();
    for (const book of books) {
      for (const completion of book.completions ?? []) {
        const entries = result.get(completion.date) ?? [];
        entries.push({ book, completion });
        result.set(completion.date, entries);
      }
    }
    return result;
  }, [books]);
  const annualMonths = days.filter(day => day.endsWith('-01'));
  const currentMonth = Number(today.slice(5, 7)) - 1;
  const lastAvailableMonth = offset === 0 ? currentMonth : 11;
  const monthIndex = Math.min(annualMonth ?? (offset === 0 ? currentMonth : 0), lastAvailableMonth);
  const monthLabel = capitalizeFirst(new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(new Date(2020, monthIndex, 1)));
  const visibleDays = period === 'year'
    ? days.filter(day => day.slice(0, 7) === annualMonths[monthIndex]?.slice(0, 7)) : days;
  const dayCompletions = selectedDay ? completionsByDay.get(selectedDay) ?? [] : [];
  const dailyBooks = new Map<string, { book: ReadingSession; pages: number; seconds: number; sessions: ReadingSession[] }>();
  let dailyPages = 0;
  let dailySeconds = 0;
  for (const session of (selectedDay ? byDay.get(selectedDay) : undefined) ?? []) {
    const item = dailyBooks.get(session.bookId) ?? { book: session, pages: 0, seconds: 0, sessions: [] };
    const seconds = session.durationSeconds ?? 0;
    item.pages += session.pagesRead;
    item.seconds += seconds;
    item.sessions.push(session);
    dailyBooks.set(session.bookId, item);
    dailyPages += session.pagesRead;
    dailySeconds += seconds;
  }
  const selectedBook = selectedBookId ? dailyBooks.get(selectedBookId) : undefined;
  const closeDay = () => {
    setSelectedBookId(undefined);
    setSelectedDay(undefined);
  };
  const readingTotal = (pages: number, seconds: number) =>
    `${pages} ${pages === 1 ? 'página' : 'páginas'} · ${seconds > 0 ? formatReadingDuration(seconds) : 'Tempo não informado'}`;
  const dayLabel = selectedDay
    ? new Date(`${selectedDay}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })
    : '';
  const estimates = useMemo(() => books.filter(book => book.status === 'reading').flatMap(book => {
    const seconds = estimateRemainingReadingSeconds(book, sessions);
    const remaining = book.totalPages - book.currentPage;
    return seconds === null ? [] : [{ book, seconds, remaining }];
  }), [books, sessions]);

  return (
    <View style={{ flex: 1, backgroundColor: night ? darkTheme.bg : colors.cream }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader title="Insights" isNight={night} onBack={() => router.canGoBack() ? router.back() : router.replace('/')}
        rightWidth={controls.iconButton.width * 2 + 4}
        right={(
          <View style={{ flexDirection: 'row', gap: 4 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Metas de leitura" onPress={() => router.push('/reading-goals')}
            style={({ pressed }) => [controls.iconButton, { backgroundColor: surface }, pressed && controls.buttonPressed]}>
            <Ionicons name="flag-outline" size={21} color={accent} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Compartilhar retrospectiva"
            onPress={() => plus ? setSharing(true) : openPlus()}
            style={({ pressed }) => [controls.iconButton, { backgroundColor: surface }, pressed && controls.buttonPressed]}>
            <Ionicons name="share-outline" size={21} color={accent} />
          </Pressable>
          </View>
        )} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        {(() => {
          const viewedMonth = period === 'month' && offset < 0 ? start.slice(0, 7) : null;
          const viewedMonthHasWrapped =
            Boolean(viewedMonth) && wrappedAvailability.availableMonths.includes(viewedMonth!);
          const bannerMonth = viewedMonthHasWrapped
            ? viewedMonth
            : wrappedAvailability.hasPreviousMonthWrapped
              ? wrappedAvailability.previousMonthKey
              : null;
          const showArchiveLink =
            wrappedAvailability.availableMonths.length > 0 &&
            (!bannerMonth || wrappedAvailability.availableMonths.length > 1);

          if (!bannerMonth && !showArchiveLink) return null;

          return (
            <View style={{ gap: 10 }}>
              {bannerMonth ? (
                <MonthlyWrappedBanner
                  monthKey={bannerMonth}
                  isNight={night}
                  isNew={
                    wrappedAvailability.showBanner &&
                    bannerMonth === wrappedAvailability.previousMonthKey
                  }
                />
              ) : null}
              {showArchiveLink ? (
                <WrappedHistoryLink
                  variant="insights"
                  isNight={night}
                  availableCount={wrappedAvailability.availableMonths.length}
                />
              ) : null}
            </View>
          );
        })()}
        <View style={[styles.filters, { backgroundColor: surface }]}>
          <SegmentedTabs items={periods} selected={period} onSelect={value => { if (value !== period) { setOffset(0); setPeriod(value); setAnnualMonth(undefined); } }} isNight={night} />
          <View style={styles.periodNavigation}>
            <Pressable accessibilityRole="button" accessibilityLabel="Período anterior" onPress={() => setOffset(value => value - 1)}
              style={({ pressed }) => [controls.iconButton, { backgroundColor: surface }, pressed && controls.buttonPressed]}>
              <Ionicons name="chevron-back" color={ink} size={20} />
            </Pressable>
            <Text
              accessibilityRole="header"
              accessibilityLiveRegion="polite"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
              style={[styles.periodLabel, { color: ink }]}
            >
              {periodLabel}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Próximo período" disabled={offset === 0}
              onPress={() => setOffset(value => Math.min(0, value + 1))}
              style={({ pressed }) => [controls.iconButton, { backgroundColor: surface }, offset === 0 && controls.buttonDisabled, pressed && controls.buttonPressed]}>
              <Ionicons name="chevron-forward" color={ink} size={20} />
            </Pressable>
          </View>
        </View>
        <Animated.View key={`${period}:${offset}`} entering={tabTransition} style={styles.sections}>
          <View style={[...panel, styles.primaryPanel]}>
            <Text style={[styles.heading, { color: ink }]}>Tempo de leitura</Text>
            <Text style={[styles.display, { color: ink }]}>{current.totalSeconds ? formatReadingDuration(current.totalSeconds) : '—'}</Text>
            <Text style={{ color: muted }}>{current.totalSeconds
              ? `${formatReadingDuration(current.timedSeconds)} cronometrados · ${formatReadingDuration(current.manualSeconds)} informados`
              : 'Nenhum tempo registrado neste período.'}</Text>
            <Trend values={buckets.map(bucket => bucket.totalSeconds)} accent={accent} tint={tint}
              label="Distribuição do tempo de leitura" period={period} muted={muted} />
            {(current.totalSeconds > 0 || previous.totalSeconds > 0) && <Comparison
              values={[current.totalSeconds, previous.totalSeconds]} format={formatReadingDuration}
              accent={accent} tint={tint} muted={muted}
            />}
            {current.hours.some(count => count > 0) && (
              <Text style={{ color: muted }}>Início mais frequente no cronômetro · {current.hours.indexOf(Math.max(...current.hours))}h</Text>
            )}
          </View>
          <PlusPreview locked={!plus} night={night} title="Atividade" calendar label="Desbloquear calendário de atividade com Nookly+"
            style={[...panel, { borderColor: tint }, styles.activityPanel]}>
            <View style={styles.activityHeading}>
              <View style={styles.sessionCopy}>
                <Text style={[styles.heading, { color: ink }]}>Atividade</Text>
                <Text style={{ color: muted }}>{current.activity.size} {current.activity.size === 1 ? 'dia de leitura' : 'dias de leitura'}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={activityView === 'covers' ? 'Mostrar mapa de atividade' : 'Mostrar capas'}
                onPress={() => setActivityView(value => value === 'covers' ? 'map' : 'covers')}
                style={({ pressed }) => [controls.iconButton, { backgroundColor: tint }, pressed && controls.buttonPressed]}>
                <Ionicons name={activityView === 'covers' ? 'grid-outline' : 'book-outline'} size={19} color={accent} />
              </Pressable>
            </View>
            {period === 'year' && (
              <View style={styles.periodNavigation}>
                <Pressable accessibilityRole="button" accessibilityLabel="Mês anterior" disabled={monthIndex === 0}
                  onPress={() => setAnnualMonth(monthIndex - 1)}
                  style={({ pressed }) => [controls.iconButton, { backgroundColor: tint }, monthIndex === 0 && controls.buttonDisabled, pressed && controls.buttonPressed]}>
                  <Ionicons name="chevron-back" size={20} color={accent} />
                </Pressable>
                <Text accessibilityLiveRegion="polite" style={[styles.periodLabel, styles.monthLabel, { color: ink }]}>{monthLabel}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Próximo mês" disabled={monthIndex === lastAvailableMonth}
                  onPress={() => setAnnualMonth(monthIndex + 1)}
                  style={({ pressed }) => [controls.iconButton, { backgroundColor: tint }, monthIndex === lastAvailableMonth && controls.buttonDisabled, pressed && controls.buttonPressed]}>
                  <Ionicons name="chevron-forward" size={20} color={accent} />
                </Pressable>
              </View>
            )}
            {activityView === 'covers' ? (
              <ReadingCoverCalendar days={visibleDays} books={books} byDay={byDay} completedByDay={completionsByDay} today={today} night={night} onSelect={setSelectedDay} />
            ) : (
              <>
                <View style={styles.heatmap}>
                  {visibleDays.map(day => {
                    const count = current.activity.get(day) ?? 0;
                    const future = day > today;
                    const conclusions = completionsByDay.get(day)?.length ?? 0;
                    return <Pressable key={day} accessibilityRole="button" disabled={future}
                      accessibilityLabel={`${displayReadingDate(day)}, ${count} ${count === 1 ? 'sessão' : 'sessões'}${conclusions ? `, ${conclusions} ${conclusions === 1 ? 'conclusão' : 'conclusões'}` : ''}`}
                      onPress={() => setSelectedDay(day)}
                      style={({ pressed }) => [styles.heatmapTarget, pressed && controls.buttonPressed]}>
                      <View style={[styles.cell, {
                        backgroundColor: future ? 'transparent' : count ? accent : tint,
                        borderColor: day === today || conclusions ? accent : future ? muted : 'transparent',
                        opacity: future ? 0.35 : count ? Math.min(1, 0.52 + count * 0.16) : 1,
                      }]}>
                        {conclusions > 0 && <View style={[styles.completionDot, { backgroundColor: count ? surface : accent }]} />}
                      </View>
                    </Pressable>;
                  })}
                </View>
                <View style={styles.legend}>
                  <Text style={[styles.legendText, { color: muted }]}>Menos</Text>
                  <View style={[styles.cell, { backgroundColor: tint }]} />
                  <View style={[styles.cell, { backgroundColor: accent, opacity: 0.68 }]} />
                  <View style={[styles.cell, { backgroundColor: accent }]} />
                  <Text style={[styles.legendText, { color: muted }]}>Mais</Text>
                  <View style={[styles.cell, { borderColor: accent }]}>
                    <View style={[styles.completionDot, { backgroundColor: accent }]} />
                  </View>
                  <Text style={[styles.legendText, { color: muted }]}>Conclusão</Text>
                </View>
              </>
            )}
          </PlusPreview>
          <View style={panel}>
            <Text style={[styles.heading, { color: ink }]}>Ritmo de leitura</Text>
            <Text style={[styles.display, { color: ink }]}>{number(current.pagesPerHour)}{current.pagesPerHour !== null ? ' pág/h' : ''}</Text>
            <Text style={{ color: muted }}>{number(current.pagesPerSession)} páginas por sessão</Text>
            <Trend values={buckets.map(bucket => bucket.pagesPerHour)} accent={accent} tint={tint}
              label="Variação do ritmo de leitura" period={period} muted={muted} />
            {current.pagesPerHour !== null || previous.pagesPerHour !== null ? <Comparison
              values={[current.pagesPerHour, previous.pagesPerHour]} format={value => `${number(value)} pág/h`}
              accent={accent} tint={tint} muted={muted}
            /> : <Text style={{ color: muted }}>O ritmo usa sessões com tempo e avanço em páginas.</Text>}
          </View>
          {(estimates.length > 0 || !plus) && <PlusPreview locked={!plus} night={night}
            title="Tempo para terminar" label="Desbloquear tempo para terminar com Nookly+" style={[...panel, !plus && { minHeight: 144 }]}>
            <Text accessibilityRole="header" style={[styles.heading, { color: ink }]}>Tempo para terminar</Text>
            {estimates.map(({ book, seconds, remaining }, index) => (
              <Pressable key={book.id} accessibilityRole="button" accessibilityHint="Abre o progresso do livro"
                onPress={() => router.navigate({ pathname: '/book-progress', params: { bookId: book.id } })}
                style={({ pressed }) => [styles.estimate, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: tint }, pressed && controls.buttonPressed]}>
                <BookCover color={book.coverColor} coverUrl={book.coverUrl} artwork={book.artwork} style={styles.estimateCover} />
                <View style={styles.sessionCopy}>
                  <Text style={[styles.estimateTitle, { color: ink }]}>{book.title}</Text>
                  <Text style={[styles.estimateTime, { color: accent }]}>≈ {formatReadingDuration(Math.max(1, Math.round(seconds)))}</Text>
                  <Text style={{ color: muted }}>{remaining} {remaining === 1 ? 'página restante' : 'páginas restantes'}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={muted} />
              </Pressable>
            ))}
            <Text style={[styles.legendText, { color: muted }]}>Estimativa com base no seu ritmo de leitura.</Text>
          </PlusPreview>}
        </Animated.View>
      </ScrollView>
      {plus && sharing && <InsightsShareSheet initialPeriod={period} initialOffset={offset} sessions={sessions} books={books}
        night={night} onClose={() => setSharing(false)} />}
      {selectedDay && (
        <LibrarySheet visible height={510}
          title={selectedBook ? selectedBook.book.bookTitle : dayLabel} onClose={closeDay}
          backgroundColor={surface} textColor={ink} mutedColor={muted}
          header={selectedBook ? (
            <Pressable accessibilityRole="button" onPress={() => setSelectedBookId(undefined)} style={styles.dayBack}>
              <Ionicons name="chevron-back" size={18} color={accent} />
              <Text style={{ color: accent }}>Voltar para {displayReadingDate(selectedDay)}</Text>
            </Pressable>
          ) : (
            <View style={[styles.dayTotal, { backgroundColor: tint }]}>
              <Text style={{ color: ink, fontWeight: '600' }}>{readingTotal(dailyPages, dailySeconds)}</Text>
            </View>
          )}>
          <View style={styles.dayDetails}>
            {selectedBook ? selectedBook.sessions.map(session => (
              <View key={session.id} style={[styles.session, { backgroundColor: tint }]}>
                <View style={styles.sessionCopy}>
                  <Text style={{ color: ink }}>{session.name.trim() || 'Sessão de leitura'}</Text>
                  <Text style={{ color: muted }}>{readingTotal(session.pagesRead, session.durationSeconds ?? 0)}</Text>
                </View>
              </View>
            )) : (
              <>
                {dailyBooks.size === 0 && dayCompletions.length === 0 &&
                  <Text style={{ color: muted }}>Nenhuma atividade registrada neste dia.</Text>}
                {[...dailyBooks].map(([id, { book, pages, seconds }]) => (
                  <Pressable key={id} accessibilityRole="button" accessibilityHint="Mostra as sessões deste livro"
                    onPress={() => setSelectedBookId(id)}
                    style={({ pressed }) => [styles.session, { backgroundColor: tint }, pressed && controls.buttonPressed]}>
                    <BookCover bookId={id} color={book.coverColor} coverUrl={book.coverUrl} style={styles.sessionCover} />
                    <View style={styles.sessionCopy}>
                      <Text style={{ color: ink }}>{book.bookTitle}</Text>
                      <Text style={{ color: muted }}>{readingTotal(pages, seconds)}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={17} color={muted} />
                  </Pressable>
                ))}
                {dayCompletions.map(({ book, completion }) => (
                  <Pressable key={`${book.id}:${completion.id}`} accessibilityRole="button" accessibilityHint="Abre os detalhes da conclusão"
                    onPress={() => {
                      closeDay();
                      router.push({ pathname: '/book-completion-activity', params: { bookId: book.id, completionId: completion.id } });
                    }}
                    style={({ pressed }) => [styles.session, { backgroundColor: tint }, pressed && controls.buttonPressed]}>
                    <BookCover color={book.coverColor} coverUrl={book.coverUrl} artwork={book.artwork} style={styles.sessionCover} />
                    <View style={styles.sessionCopy}>
                      <Text style={{ color: ink }}>Conclusão de livro</Text>
                      <Text style={{ color: muted }}>{book.title}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={17} color={muted} />
                  </Pressable>
                ))}
              </>
            )}
          </View>
        </LibrarySheet>
      )}
    </View>
  );
}

function Trend({ values, accent, tint, label, period, muted }: {
  values: (number | null)[]; accent: string; tint: string; label: string; period: InsightsPeriod; muted: string;
}) {
  const max = Math.max(0, ...values.map(value => value ?? 0));
  if (!max) return null;
  const markers = period === 'year' ? { 0: 'Jan', 3: 'Abr', 6: 'Jul', 9: 'Out', 11: 'Dez' }
    : period === 'week' ? { 0: 'Seg', 2: 'Qua', 4: 'Sex', 6: 'Dom' }
    : { 0: '1', 9: '10', 19: '20', [values.length - 1]: String(values.length) };
  return (
    <View accessible accessibilityLabel={label} style={styles.trend}>
      <View style={[styles.bars, { borderBottomColor: tint }]}>
        {values.map((value, index) => <View key={index} style={styles.barSlot}>
          {value ? <View style={[styles.bar, { height: `${Math.max(3, value / max * 100)}%`, backgroundColor: accent }]} /> : null}
        </View>)}
      </View>
      <View style={styles.axis}>
        {Object.entries(markers).map(([index, marker]) => {
          const position = Number(index) / Math.max(1, values.length - 1);
          return (
            <View key={index} style={[styles.axisMarker, { left: `${position * 100}%`, marginLeft: -32 * position }]}>
              <Text style={[styles.legendText, { color: muted, textAlign: position === 0 ? 'left' : position === 1 ? 'right' : 'center' }]}>{marker}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function Comparison({ values, format, accent, tint, muted }: {
  values: readonly (number | null)[];
  format: (value: number) => string;
  accent: string;
  tint: string;
  muted: string;
}) {
  const max = Math.max(1, ...values.map(value => value ?? 0));
  return (
    <View style={styles.comparison}>
      {['Período exibido', 'Período anterior'].map((label, index) => {
        const value = values[index];
        return (
          <View key={label} style={styles.barRow}>
            <View style={styles.barCaption}>
              <Text style={{ color: muted }}>{label}</Text>
              <Text style={{ color: muted }}>{value == null ? '—' : format(value)}</Text>
            </View>
            <View style={[styles.track, { backgroundColor: tint }]}>
              <View style={[styles.track, { backgroundColor: accent, opacity: index === 0 ? 1 : 0.55, width: `${(value ?? 0) / max * 100}%` }]} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 8, gap: 14 },
  periodNavigation: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6, paddingHorizontal: 2 },
  periodLabel: { flex: 1, textAlign: 'center', fontFamily: typography.editorial, fontSize: 19, lineHeight: 26 },
  filters: { paddingHorizontal: 10, paddingBottom: 6, gap: 4, borderRadius: radii.large, borderCurve: 'continuous' },
  primaryPanel: { gap: 10 },
  session: { flexDirection: 'row', gap: 10, alignItems: 'center', borderRadius: radii.medium, padding: 8 },
  sessionCover: { width: 32, height: 46, borderRadius: 4 },
  sessionCopy: { flex: 1, gap: 3 },
  trend: { gap: 6, marginTop: 8 },
  bars: { height: 100, flexDirection: 'row', gap: 2, borderBottomWidth: 1 },
  axis: { flexDirection: 'row', minHeight: 16 },
  axisMarker: { width: 32, position: 'relative', marginRight: -32 },
  barSlot: { flex: 1, justifyContent: 'flex-end' },
  bar: { borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  sections: { gap: 14 },
  activityPanel: { borderWidth: StyleSheet.hairlineWidth, gap: 8 },
  comparison: { gap: 10, marginTop: 7 },
  barRow: { gap: 5 },
  barCaption: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 5 },
  track: { height: 6, borderRadius: radii.full },
  panel: { padding: 18, gap: 8, borderRadius: radii.large, borderCurve: 'continuous' },
  heading: { fontFamily: typography.editorial, fontSize: 22 },
  display: { fontFamily: typography.editorial, fontSize: 36, fontVariant: ['tabular-nums'] },
  dayTotal: { padding: 12, marginBottom: 8, borderRadius: radii.medium },
  dayBack: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  completionDot: { width: 4, height: 4, borderRadius: 2 },
  dayDetails: { gap: 8, paddingTop: 6 },
  heatmap: { flexDirection: 'row', flexWrap: 'wrap', paddingVertical: 4 },
  heatmapTarget: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  cell: { alignItems: 'center', justifyContent: 'center', width: 10, height: 10, borderRadius: 2, borderWidth: 1, borderColor: 'transparent' },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendText: { fontSize: 11 },
  activityHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  monthLabel: { fontSize: 18 },
  estimate: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  estimateCover: { width: 48, height: 70, borderRadius: 6 },
  estimateTime: { fontFamily: typography.editorial, fontSize: 24, fontVariant: ['tabular-nums'] },
  estimateTitle: { fontSize: 15, fontWeight: '600' },
});
