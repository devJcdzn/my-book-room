import { useAppTheme, makeThemeStyles } from '@/src/app-theme';
import { DiscoveryTip } from '@/src/components/onboarding-tour';
import { insightsMonthOffset } from '@/src/utils/notifications';
import type { Book, BookCompletion, ReadingSession } from '@/src/types/book';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/src/components/book-cover';
import { GenreSpinesCard } from '@/src/components/insights/genre-spines-card';
import { ReadingRhythmCard } from '@/src/components/insights/reading-rhythm-card';
import { StackedBooksChart, type InsightsMetricKey } from '@/src/components/insights/stacked-books-chart';
import { InsightsShareSheet } from '@/src/components/insights-share-sheet';
import { LibrarySheet } from '@/src/components/library-sheet';
import { ReadingCoverCalendar } from '@/src/components/reading-cover-calendar';
import { ScreenHeader } from '@/src/components/screen-header';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import { TactileTopSheen, tactileReliefStyle } from '@/src/components/tactile-card';
import { MonthlyWrappedBanner, WrappedHistoryLink } from '@/src/components/wrapped/monthly-wrapped-banner';
import { useMonthlyWrappedAvailability } from '@/src/hooks/use-monthly-wrapped-banner';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, radii, typography } from '@/src/theme';
import { displayReadingDate, localDateKey } from '@/src/utils/reading-days';
import {
  estimateRemainingReadingSeconds,
  getCompletedBooksSummary,
  getGenreBreakdown,
  getReadingInsights,
  getReadingStreaks,
  getReliablePagesPerHour,
  getWeekdayDistribution,
  type InsightsPeriod,
} from '@/src/utils/reading-insights';
import { formatReadingDuration } from '@/src/utils/reading-session';

const periods = [
  { id: 'week', label: 'Semana' },
  { id: 'month', label: 'Mês' },
  { id: 'year', label: 'Ano' },
] as const;

const tabTransition = FadeIn.duration(90).reduceMotion(ReduceMotion.System);
const capitalizeFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const formatShortWeekRange = (first: Date, last: Date) => {
  const shortMonth = (date: Date) =>
    new Intl.DateTimeFormat('pt-BR', { month: 'short' }).format(date).replace(/\.$/, '').toLowerCase();
  const sameMonth = first.getMonth() === last.getMonth() && first.getFullYear() === last.getFullYear();
  if (sameMonth) return `${first.getDate()} – ${last.getDate()} de ${shortMonth(last)}.`;
  return `${first.getDate()} de ${shortMonth(first)}. – ${last.getDate()} de ${shortMonth(last)}.`;
};

export default function ReadingInsightsScreen() {
  const { colors, darkTheme, isNight: night } = useAppTheme();
  const styles = useStyles();
  const { month } = useLocalSearchParams<{ month?: string }>();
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
  const [metric, setMetric] = useState<InsightsMetricKey>('totalPages');
  const [minutes, setMinutes] = useState(30);
  const [annualMonth, setAnnualMonth] = useState<number>();
  const sessions = useLibraryStore(state => state.readingSessions);
  const books = useLibraryStore(state => state.books);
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

  const {
    current,
    previous,
    start,
    end,
    today,
    days,
    buckets,
    byDay,
    lastOffset,
    lastReading,
    currentSessions,
  } = useMemo(
    () => getReadingInsights(sessions, period, new Date(`${todayKey}T12:00:00`), offset),
    [sessions, period, offset, todayKey],
  );

  const surface = night ? darkTheme.surface : colors.paper;
  const ink = night ? darkTheme.text : colors.ink;
  const muted = night ? darkTheme.textMuted : colors.muted;
  const accent = night ? darkTheme.selectionText : colors.sageDark;
  const tint = night ? darkTheme.selection : colors.sageSoft;
  const border = night ? darkTheme.border : colors.line;
  const subtleBorder = night ? darkTheme.borderSubtle : colors.line;
  const panel = [styles.panel, { backgroundColor: surface }, tactileReliefStyle(night, { borderColor: border })];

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

  const periodGenreBreakdown = useMemo(
    () => getGenreBreakdown(books, sessions, 'period', start, end),
    [books, sessions, start, end],
  );
  const allTimeGenreBreakdown = useMemo(
    () => getGenreBreakdown(books, sessions, 'all'),
    [books, sessions],
  );
  const streaks = useMemo(() => getReadingStreaks(sessions, todayKey), [sessions, todayKey]);
  const weekdays = useMemo(() => getWeekdayDistribution(currentSessions), [currentSessions]);
  const completedSummary = useMemo(
    () => getCompletedBooksSummary(books, start, end),
    [books, start, end],
  );

  const annualMonths = days.filter(day => day.endsWith('-01'));
  const currentMonth = Number(today.slice(5, 7)) - 1;
  const lastAvailableMonth = offset === 0 ? currentMonth : 11;
  const monthIndex = Math.min(annualMonth ?? (offset === 0 ? currentMonth : 0), lastAvailableMonth);
  const monthLabel = capitalizeFirst(new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(new Date(2020, monthIndex, 1)));
  const visibleDays = period === 'year'
    ? days.filter(day => day.slice(0, 7) === annualMonths[monthIndex]?.slice(0, 7))
    : days;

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

  const estimates = useMemo(() => books
    .filter(book => book.status === 'reading' && book.totalPages > book.currentPage)
    .map(book => ({ book, seconds: estimateRemainingReadingSeconds(book, sessions) })), [books, sessions]);

  const values = buckets.map(bucket => bucket[metric]);
  const lastLabel = lastReading && new Date(lastReading + 'T12:00:00').toLocaleDateString('pt-BR',
    period === 'year' ? { year: 'numeric' } : { month: 'long', year: 'numeric', day: period === 'week' ? 'numeric' : undefined });
  const hasForecast = estimates.some(item => item.seconds !== null);
  const previousLabel = { week: 'semana anterior', month: 'mês anterior', year: 'ano anterior' }[period];
  const shortPeriodScope = period === 'year' ? start.slice(0, 4) : period === 'month' ? 'Mês' : 'Semana';

  const unit = (value: number) => metric === 'totalSeconds' ? duration(value)
    : metric === 'totalPages' ? `${value.toLocaleString('pt-BR')} ${value === 1 ? 'página' : 'páginas'}`
    : `${value} ${value === 1 ? 'sessão' : 'sessões'}`;

  const previousMetricValue = previous[metric];
  const deltaPercent = previousMetricValue > 0
    ? Math.round(((current[metric] - previousMetricValue) / previousMetricValue) * 100)
    : null;

  const reliablePace = getReliablePagesPerHour(current.pacePages, current.paceSeconds);
  const avgSessionSeconds = current.sessionCount > 0 ? Math.round(current.totalSeconds / current.sessionCount) : 0;
  const peakHourCount = Math.max(...current.hours);
  const peakHour = peakHourCount > 1 ? current.hours.indexOf(peakHourCount) : null;

  const metricTabs: { id: InsightsMetricKey; value: string; label: string }[] = [
    {
      id: 'totalPages',
      value: current.totalPages.toLocaleString('pt-BR'),
      label: current.totalPages === 1 ? 'Página' : 'Páginas',
    },
    {
      id: 'totalSeconds',
      value: duration(current.totalSeconds),
      label: 'Tempo',
    },
    {
      id: 'sessionCount',
      value: current.sessionCount.toLocaleString('pt-BR'),
      label: current.sessionCount === 1 ? 'Sessão' : 'Sessões',
    },
  ];

  const calendarSubtitleParts = [
    current.activity.size > 0
      ? `${current.activity.size} ${current.activity.size === 1 ? 'dia de leitura' : 'dias de leitura'}${period === 'year' ? ' no ano' : ''}`
      : null,
    completedSummary.completedCount > 0
      ? `${completedSummary.completedCount} ${completedSummary.completedCount === 1 ? 'concluído' : 'concluídos'}`
      : null,
  ].filter(Boolean);

  return (
    <View style={{ flex: 1, backgroundColor: night ? darkTheme.bg : colors.cream }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader
        title="Insights"
        isNight={night}
        onBack={() => router.canGoBack() ? router.back() : router.replace('/')}
        rightWidth={controls.iconButton.width * 2 + 6}
        right={(
          <View style={styles.headerActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Metas de leitura"
              onPress={() => router.push('/reading-goals')}
              style={({ pressed }) => [
                controls.iconButton,
                styles.headerActionBtn,
                { backgroundColor: surface, borderColor: border },
                pressed && controls.buttonPressed,
              ]}
            >
              <Ionicons name="flag-outline" size={20} color={accent} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Compartilhar retrospectiva"
              onPress={() => setSharing(true)}
              style={({ pressed }) => [
                controls.iconButton,
                styles.headerActionBtn,
                { backgroundColor: surface, borderColor: border },
                pressed && controls.buttonPressed,
              ]}
            >
              <Ionicons name="share-outline" size={20} color={accent} />
            </Pressable>
          </View>
        )}
      />

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 28 }]} showsVerticalScrollIndicator={false}>
        {sessions.length > 0 && <DiscoveryTip area="insights" night={night}>Explore as capas no calendário, compare seu tempo de leitura e compartilhe os destaques da sua retrospectiva.</DiscoveryTip>}
        <View style={styles.filters}>
          <SegmentedTabs
            items={periods}
            selected={period}
            onSelect={value => {
              if (value !== period) {
                setOffset(0);
                setPeriod(value);
                setAnnualMonth(undefined);
              }
            }}
            isNight={night}
          />
          <View style={styles.periodNavigation}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Período anterior"
              onPress={() => setOffset(value => value - 1)}
              style={({ pressed }) => [
                controls.iconButton,
                styles.headerActionBtn,
                { backgroundColor: surface, borderColor: subtleBorder },
                pressed && controls.buttonPressed,
              ]}
            >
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
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Próximo período"
              disabled={offset === 0}
              onPress={() => setOffset(value => Math.min(0, value + 1))}
              style={({ pressed }) => [
                controls.iconButton,
                styles.headerActionBtn,
                { backgroundColor: surface, borderColor: subtleBorder },
                offset === 0 && controls.buttonDisabled,
                pressed && controls.buttonPressed,
              ]}
            >
              <Ionicons name="chevron-forward" color={ink} size={20} />
            </Pressable>
          </View>
        </View>

        <Animated.View key={`${period}:${offset}`} entering={tabTransition} style={styles.sections}>
          {/* 1. Páginas / Tempo / Sessões — Clean editorial underline metric tabs + Book-Pile Chart */}
          {current.sessionCount > 0 ? (
            <View style={panel}>
              <TactileTopSheen isNight={night} />
              <View accessibilityRole="tablist" style={[styles.metricTabsRow, { borderBottomColor: subtleBorder }]}>
                {metricTabs.map((item) => {
                  const selected = metric === item.id;
                  return (
                    <Pressable
                      key={item.id}
                      accessibilityRole="tab"
                      accessibilityState={{ selected }}
                      onPress={() => {
                        if (item.id !== metric && process.env.EXPO_OS === 'ios') {
                          void Haptics.selectionAsync();
                        }
                        setMetric(item.id);
                      }}
                      style={[
                        styles.metricTab,
                        selected && { borderBottomColor: accent },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.78}
                        style={[
                          styles.metricTabValue,
                          { color: selected ? ink : muted },
                        ]}
                      >
                        {item.value}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.metricTabLabel,
                          { color: selected ? accent : muted },
                          selected && styles.metricTabLabelActive,
                        ]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Animated.View key={metric} entering={tabTransition}>
                <StackedBooksChart
                  values={values}
                  dates={period === 'year' ? annualMonths : days}
                  period={period}
                  metric={metric}
                  night={night}
                  formatValue={unit}
                />
              </Animated.View>

              {deltaPercent !== null ? (
                <Text style={[styles.deltaCaption, { color: muted }]}>
                  {deltaPercent > 0 ? `+${deltaPercent}%` : `${deltaPercent}%`} em relação à {previousLabel}
                </Text>
              ) : null}
            </View>
          ) : (
            <View style={[...panel, styles.emptyPeriodCard]}>
              <TactileTopSheen isNight={night} />
              <Text style={[styles.emptyTitle, { color: ink }]}>Sem sessões neste período</Text>
              <Text style={[styles.body, { color: muted, textAlign: 'center' }]}>
                Suas pilhas de páginas e tempo aparecem aqui assim que você registrar uma leitura.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  if (lastOffset !== undefined) {
                    setAnnualMonth(Number(lastReading.slice(5, 7)) - 1);
                    setOffset(lastOffset);
                  } else if (offset < 0) {
                    setOffset(0);
                  } else {
                    router.navigate('/');
                  }
                }}
                style={({ pressed }) => [styles.shortcut, { backgroundColor: tint }, pressed && controls.buttonPressed]}
              >
                <Text numberOfLines={1} style={[styles.shortcutLabel, { color: accent }]}>
                  {lastOffset !== undefined
                    ? (period === 'week' ? 'Ver semana de ' : 'Ver leituras de ') + lastLabel
                    : offset < 0 ? 'Voltar ao período atual' : 'Ir para minha sala'}
                </Text>
                <Ionicons name="arrow-forward" size={15} color={accent} accessible={false} />
              </Pressable>
            </View>
          )}

          {/* 2. Ritmo e Constância */}
          {(current.sessionCount > 0 || completedSummary.completedCount > 0 || streaks.bestStreak > 0) ? (
            <ReadingRhythmCard
              pagesPerSession={current.pagesPerSession}
              avgSessionSeconds={avgSessionSeconds}
              reliablePagesPerHour={reliablePace}
              currentStreak={streaks.currentStreak}
              bestStreak={streaks.bestStreak}
              completedCount={completedSummary.completedCount}
              averageRating={completedSummary.averageRating}
              weekdayCounts={weekdays.counts}
              peakWeekdayIndex={weekdays.peakIndex}
              peakHour={peakHour}
              night={night}
            />
          ) : null}

          {/* 3. Seus Gêneros */}
          <GenreSpinesCard
            periodBreakdown={periodGenreBreakdown}
            allTimeBreakdown={allTimeGenreBreakdown}
            periodLabel={shortPeriodScope}
            night={night}
          />

          {/* 4. Calendário de leitura */}
          <View style={[...panel, styles.activityPanel, { borderColor: subtleBorder }]}>
            <TactileTopSheen isNight={night} />
            <View style={styles.cardHeaderStack}>
              <Text accessibilityRole="header" style={[styles.heading, { color: ink }]}>Calendário de leitura</Text>
              {calendarSubtitleParts.length > 0 ? (
                <Text style={[styles.cardSubtitle, { color: muted }]}>{calendarSubtitleParts.join(' · ')}</Text>
              ) : null}
            </View>
            {period === 'year' ? (
              <View style={styles.periodNavigation}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Mês anterior"
                  disabled={monthIndex === 0}
                  onPress={() => setAnnualMonth(monthIndex - 1)}
                  style={({ pressed }) => [controls.iconButton, { backgroundColor: tint }, monthIndex === 0 && controls.buttonDisabled, pressed && controls.buttonPressed]}
                >
                  <Ionicons name="chevron-back" size={20} color={accent} />
                </Pressable>
                <Text accessibilityLiveRegion="polite" style={[styles.periodLabel, styles.monthLabel, { color: ink }]}>{monthLabel}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Próximo mês"
                  disabled={monthIndex === lastAvailableMonth}
                  onPress={() => setAnnualMonth(monthIndex + 1)}
                  style={({ pressed }) => [controls.iconButton, { backgroundColor: tint }, monthIndex === lastAvailableMonth && controls.buttonDisabled, pressed && controls.buttonPressed]}
                >
                  <Ionicons name="chevron-forward" size={20} color={accent} />
                </Pressable>
              </View>
            ) : null}
            <ReadingCoverCalendar
              days={visibleDays}
              books={books}
              byDay={byDay}
              completedByDay={completionsByDay}
              today={today}
              night={night}
              onSelect={setSelectedDay}
            />
          </View>

          {/* 5. Tempo para terminar */}
          {estimates.length > 0 ? (
            <View style={panel}>
              <TactileTopSheen isNight={night} />
              <View style={styles.cardHeaderStack}>
                <Text accessibilityRole="header" style={[styles.heading, { color: ink }]}>Tempo para terminar</Text>
                {hasForecast ? (
                  <Text style={[styles.cardSubtitle, { color: muted }]}>Quanto tempo você quer ler por dia?</Text>
                ) : null}
              </View>
              {hasForecast ? (
                <View style={styles.minuteChipRow}>
                  {[15, 30, 45, 60].map(value => {
                    const selected = minutes === value;
                    return (
                      <Pressable
                        key={value}
                        accessibilityRole="button"
                        accessibilityLabel={`${value} minutos por dia`}
                        accessibilityState={{ selected }}
                        onPress={() => {
                          if (value !== minutes && process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                          setMinutes(value);
                        }}
                        style={({ pressed }) => [
                          styles.minuteChip,
                          {
                            backgroundColor: selected ? tint : 'transparent',
                            borderColor: selected ? accent : subtleBorder,
                          },
                          pressed && controls.buttonPressed,
                        ]}
                      >
                        <Text
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.85}
                          style={[
                            styles.minuteChipLabel,
                            { color: selected ? accent : muted },
                            selected && styles.minuteChipLabelActive,
                          ]}
                        >
                          {value} min
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
              {estimates.map(({ book, seconds }, index) => {
                const remaining = book.totalPages - book.currentPage;
                const pct = book.totalPages ? Math.min(100, Math.floor((book.currentPage / book.totalPages) * 100)) : 0;
                const count = seconds === null ? 0 : Math.ceil(seconds / (minutes * 60));
                const finish = new Date(today + 'T12:00:00');
                finish.setDate(finish.getDate() + count - 1);
                const finishLabel = count === 1 ? 'Hoje' : count === 2 ? 'Amanhã' : finish.toLocaleDateString('pt-BR', {
                  day: 'numeric',
                  month: 'long',
                  year: finish.getFullYear() === Number(today.slice(0, 4)) ? undefined : 'numeric',
                });
                return (
                  <Pressable
                    key={book.id}
                    accessibilityRole="button"
                    accessibilityHint="Abre o progresso do livro"
                    onPress={() => router.navigate({ pathname: '/book-progress', params: { bookId: book.id } })}
                    style={({ pressed }) => [
                      styles.estimate,
                      index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: subtleBorder },
                      pressed && controls.buttonPressed,
                    ]}
                  >
                    <View style={styles.boundBook}>
                      <BookCover color={book.coverColor} coverUrl={book.coverUrl} artwork={book.artwork} style={styles.estimateCover}>
                        <Text numberOfLines={4} style={styles.coverTitle}>{book.title}</Text>
                      </BookCover>
                      <View style={styles.ribbon}>
                        <Text allowFontScaling={false} numberOfLines={1} style={styles.percent}>
                          {book.totalPages ? `${pct}%` : '—'}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.sessionCopy}>
                      <Text numberOfLines={2} style={[styles.estimateTitle, { color: ink }]}>{book.title}</Text>
                      <Text style={[styles.estimateMeta, { color: muted }]}>
                        {remaining} {remaining === 1 ? 'página restante' : 'páginas restantes'}
                      </Text>
                      {seconds ? (
                        <Animated.View key={minutes} entering={tabTransition} accessibilityLiveRegion="polite">
                          <Text style={[styles.estimateTime, { color: accent }]}>{finishLabel}</Text>
                          <Text style={[styles.body, { color: ink }]}>
                            {count === 1 ? '1 dia' : `${count} dias`} · ≈ {duration(seconds)} no total
                          </Text>
                        </Animated.View>
                      ) : (
                        <Text style={[styles.estimateHint, { color: muted }]}>
                          Cronometre 2+ min com páginas neste livro para calibrar a previsão.
                        </Text>
                      )}
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={muted} />
                  </Pressable>
                );
              })}
              {hasForecast ? (
                <Text style={[styles.footnote, { color: muted }]}>
                  Estimativa baseada no seu ritmo real em cada livro, lendo todos os dias a partir de hoje.
                </Text>
              ) : null}
            </View>
          ) : null}
        </Animated.View>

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
      </ScrollView>

      {sharing ? (
        <InsightsShareSheet
          initialPeriod={period}
          initialOffset={offset}
          sessions={sessions}
          books={books}
          night={night}
          onClose={() => setSharing(false)}
        />
      ) : null}

      {selectedDay ? (
        <LibrarySheet
          visible
          height={510}
          title={selectedBook ? selectedBook.book.bookTitle : dayLabel}
          onClose={closeDay}
          backgroundColor={surface}
          borderColor={subtleBorder}
          textColor={ink}
          mutedColor={muted}
          header={selectedBook ? (
            <Pressable accessibilityRole="button" onPress={() => setSelectedBookId(undefined)} style={styles.dayBack}>
              <Ionicons name="chevron-back" size={18} color={accent} />
              <Text style={{ color: accent }}>Voltar para {displayReadingDate(selectedDay)}</Text>
            </Pressable>
          ) : (
            <View style={[styles.dayTotal, { backgroundColor: tint }]}>
              <Text style={{ color: ink, fontWeight: '600' }}>{readingTotal(dailyPages, dailySeconds)}</Text>
            </View>
          )}
        >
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
                {dailyBooks.size === 0 && dayCompletions.length === 0 ? (
                  <Text style={{ color: muted }}>Nenhuma atividade registrada neste dia.</Text>
                ) : null}
                {[...dailyBooks].map(([id, { book, pages, seconds }]) => (
                  <Pressable
                    key={id}
                    accessibilityRole="button"
                    accessibilityHint="Mostra as sessões deste livro"
                    onPress={() => setSelectedBookId(id)}
                    style={({ pressed }) => [styles.session, { backgroundColor: tint }, pressed && controls.buttonPressed]}
                  >
                    <BookCover bookId={id} color={book.coverColor} coverUrl={book.coverUrl} style={styles.sessionCover} />
                    <View style={styles.sessionCopy}>
                      <Text style={{ color: ink }}>{book.bookTitle}</Text>
                      <Text style={{ color: muted }}>{readingTotal(pages, seconds)}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={17} color={muted} />
                  </Pressable>
                ))}
                {dayCompletions.map(({ book, completion }) => (
                  <Pressable
                    key={`${book.id}:${completion.id}`}
                    accessibilityRole="button"
                    accessibilityHint="Abre os detalhes da conclusão"
                    onPress={() => {
                      closeDay();
                      router.push({ pathname: '/book-completion-activity', params: { bookId: book.id, completionId: completion.id } });
                    }}
                    style={({ pressed }) => [styles.session, { backgroundColor: tint }, pressed && controls.buttonPressed]}
                  >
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
      ) : null}
    </View>
  );
}

function duration(seconds: number) {
  if (!seconds) return '—';
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))} s`;
  const minutes = Math.round(seconds / 60);
  return [minutes >= 60 && `${Math.floor(minutes / 60)}h`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(' ');
}

const useStyles = makeThemeStyles(({ colors }) => StyleSheet.create({
  headerActions: { flexDirection: 'row', gap: 6 },
  headerActionBtn: { borderWidth: StyleSheet.hairlineWidth },
  content: { paddingHorizontal: 20, paddingTop: 8, gap: 14 },
  periodNavigation: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6, paddingHorizontal: 2 },
  periodLabel: { flex: 1, textAlign: 'center', fontFamily: typography.editorial, fontSize: 19, lineHeight: 26 },
  filters: { gap: 10 },
  sections: { gap: 14 },
  panel: { padding: 18, gap: 14, borderRadius: radii.large, borderCurve: 'continuous' },
  activityPanel: { borderWidth: StyleSheet.hairlineWidth, gap: 10 },
  cardHeaderStack: { gap: 3 },
  cardSubtitle: { fontSize: 13, lineHeight: 18 },
  heading: { fontFamily: typography.editorial, fontSize: 22 },
  metricTabsRow: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  metricTab: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 10,
    paddingHorizontal: 4,
    gap: 2,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    marginBottom: -StyleSheet.hairlineWidth,
  },
  metricTabValue: {
    fontFamily: typography.editorial,
    fontSize: 24,
    lineHeight: 30,
    fontVariant: ['tabular-nums'],
  },
  metricTabLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  metricTabLabelActive: {
    fontWeight: '700',
  },
  deltaCaption: {
    fontSize: 12,
    textAlign: 'center',
  },
  minuteChipRow: {
    flexDirection: 'row',
    gap: 8,
  },
  minuteChip: {
    flex: 1,
    minWidth: 0,
    minHeight: 36,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  minuteChipLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  minuteChipLabelActive: {
    fontWeight: '700',
  },
  emptyPeriodCard: {
    alignItems: 'center',
    paddingVertical: 22,
    gap: 8,
  },
  emptyTitle: {
    fontFamily: typography.editorial,
    fontSize: 20,
  },
  shortcut: {
    marginTop: 6,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    paddingHorizontal: 14,
    minHeight: 40,
    maxWidth: '100%',
    borderRadius: radii.full,
  },
  shortcutLabel: {
    fontWeight: '600',
    fontSize: 14,
    flexShrink: 1,
  },
  session: { flexDirection: 'row', gap: 10, alignItems: 'center', borderRadius: radii.medium, padding: 8 },
  sessionCover: { width: 32, height: 46, borderRadius: 4 },
  sessionCopy: { flex: 1, gap: 3 },
  body: { fontSize: 14, lineHeight: 20 },
  footnote: { fontSize: 12, lineHeight: 17 },
  dayTotal: { padding: 12, marginBottom: 8, borderRadius: radii.medium },
  dayBack: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  dayDetails: { gap: 8, paddingTop: 6 },
  monthLabel: { fontSize: 18 },
  estimate: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  boundBook: { transform: [{ rotate: '-3deg' }], marginHorizontal: 3, shadowColor: '#23180F', shadowOpacity: 0.22, shadowRadius: 5, shadowOffset: { width: 1, height: 5 } },
  estimateCover: { width: 76, height: 112, borderRadius: 5, justifyContent: 'center', padding: 7, borderRightWidth: 3, borderRightColor: '#DDD2BB' },
  coverTitle: { fontFamily: typography.editorial, fontSize: 11, textAlign: 'center', padding: 3, color: colors.ink, backgroundColor: colors.paper },
  ribbon: { position: 'absolute', bottom: 7, left: -3, backgroundColor: colors.sageDark, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 3, overflow: 'hidden' },
  percent: { fontWeight: '600', fontSize: 11, color: colors.paper, fontVariant: ['tabular-nums'] },
  estimateTime: { fontFamily: typography.editorial, fontSize: 24, marginTop: 4 },
  estimateTitle: { fontSize: 15.5, fontWeight: '600', lineHeight: 20 },
  estimateMeta: { fontSize: 13 },
  estimateHint: { fontSize: 13, lineHeight: 18, marginTop: 4 },
}));
