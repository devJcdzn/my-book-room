import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/src/components/book-cover';
import { ReadingEmptyState } from '@/src/components/reading-empty-state';
import { ScreenHeader } from '@/src/components/screen-header';
import { useMonthlyWrappedAvailability } from '@/src/hooks/use-monthly-wrapped-banner';
import {
  computeMonthlyWrapped,
  groupWrappedMonthsByYear,
  type MonthlyWrappedData,
} from '@/src/services/monthly-wrapped';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, controls, darkTheme, typography } from '@/src/theme';
import { resolveAmbience } from '@/src/types/ambience';
import { formatReadingDuration } from '@/src/utils/reading-session';

function summarizeMetrics(wrapped: MonthlyWrappedData): string {
  const parts: string[] = [];
  if (wrapped.totalPages > 0) {
    parts.push(`${wrapped.totalPages.toLocaleString('pt-BR')} págs`);
  }
  if (wrapped.totalSeconds > 0) {
    parts.push(formatReadingDuration(wrapped.totalSeconds));
  }
  if (wrapped.completedBooks.length > 0) {
    parts.push(
      `${wrapped.completedBooks.length} ${
        wrapped.completedBooks.length === 1 ? 'concluído' : 'concluídos'
      }`,
    );
  }
  if (parts.length === 0 && wrapped.memoriesCount > 0) {
    parts.push(
      `${wrapped.memoriesCount} ${wrapped.memoriesCount === 1 ? 'memória' : 'memórias'}`,
    );
  }
  if (parts.length === 0 && wrapped.activeDaysCount > 0) {
    parts.push(
      `${wrapped.activeDaysCount} ${wrapped.activeDaysCount === 1 ? 'dia ativo' : 'dias ativos'}`,
    );
  }
  return parts.join(' · ') || 'Atividade registrada';
}

export default function WrappedHistoryScreen() {
  const insets = useSafeAreaInsets();

  const books = useLibraryStore((state) => state.books);
  const sessions = useLibraryStore((state) => state.readingSessions);
  const profile = useLibraryStore((state) => state.profile);
  const readingDays = useLibraryStore((state) => state.readingDays);
  const legacyReadingDays = useLibraryStore((state) => state.legacyReadingDays);
  const readingHistoryVersion = useLibraryStore((state) => state.readingHistoryVersion);
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);

  const isNight = resolveAmbience(ambienceMode) === 'night';
  const pageBg = isNight ? darkTheme.bg : colors.cream;
  const surface = isNight ? darkTheme.surface : colors.paper;
  const softSurface = isNight ? darkTheme.surfaceElevated : colors.softFill;
  const ink = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const border = isNight ? darkTheme.border : colors.lineSubtle;
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const selection = isNight ? darkTheme.selection : colors.sageSoft;

  const availability = useMonthlyWrappedAvailability();

  const wrappedByMonth = useMemo(() => {
    const map = new Map<string, MonthlyWrappedData>();
    const input = {
      books,
      sessions,
      profile,
      readingDays,
      legacyReadingDays,
      readingHistoryVersion,
    };
    for (const monthKey of availability.availableMonths) {
      map.set(monthKey, computeMonthlyWrapped(input, monthKey));
    }
    return map;
  }, [
    availability.availableMonths,
    books,
    sessions,
    profile,
    readingDays,
    legacyReadingDays,
    readingHistoryVersion,
  ]);

  const yearGroups = useMemo(() => groupWrappedMonthsByYear(availability.availableMonths), [availability.availableMonths]);

  const openMonth = (monthKey: string) => {
    if (process.env.EXPO_OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({ pathname: '/monthly-wrapped', params: { month: monthKey } });
  };

  return (
    <View style={[styles.screen, { backgroundColor: pageBg }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style={isNight ? 'light' : 'dark'} />
      <ScreenHeader
        title="Retrospectivas"
        isNight={isNight}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 28 },
        ]}
      >
        {yearGroups.length > 0 ? (
          <View style={styles.archiveWrap}>
            {yearGroups.map((group) => (
              <View key={group.year} style={styles.yearSection}>
                <View style={styles.yearHeader}>
                  <Text accessibilityRole="header" style={[styles.yearTitle, { color: ink }]}>
                    {group.year}
                  </Text>
                  <Text style={[styles.yearCount, { color: muted }]}>
                    {group.months.length}{' '}
                    {group.months.length === 1 ? 'edição' : 'edições'}
                  </Text>
                </View>

                <View style={styles.monthList}>
                  {group.months.map((monthKey) => {
                    const data = wrappedByMonth.get(monthKey);
                    if (!data) return null;
                    return (
                      <Pressable
                        key={monthKey}
                        accessibilityRole="button"
                        accessibilityLabel={`Abrir retrospectiva de ${data.fullLabel}`}
                        onPress={() => openMonth(monthKey)}
                        style={({ pressed }) => [
                          styles.monthCard,
                          { backgroundColor: surface, borderColor: border },
                          pressed && controls.buttonPressed,
                        ]}
                      >
                        {data.featuredBook ? (
                          <View
                            style={[
                              styles.monthCoverFrame,
                              { backgroundColor: softSurface, borderColor: border },
                            ]}
                          >
                            <BookCover
                              bookId={data.featuredBook.book.id}
                              color={data.featuredBook.book.coverColor}
                              coverUrl={data.featuredBook.book.coverUrl}
                              artwork={data.featuredBook.book.artwork}
                              style={styles.monthCover}
                            />
                          </View>
                        ) : (
                          <View style={[styles.monthIconTile, { backgroundColor: selection }]}>
                            <Ionicons
                              name="sparkles-outline"
                              size={20}
                              color={accent}
                              accessible={false}
                            />
                          </View>
                        )}

                        <View style={styles.monthCopy}>
                          <Text style={[styles.monthTitle, { color: ink }]} numberOfLines={1}>
                            {data.monthName}{monthKey === availability.previousMonthKey && availability.seenMonth !== monthKey ? ' · Novo' : ''}
                          </Text>
                          <Text style={[styles.monthStatus, { color: accent }]} numberOfLines={1}>
                            {data.readingStatus.title}
                          </Text>
                          <Text style={[styles.monthMetrics, { color: muted }]} numberOfLines={2}>
                            {summarizeMetrics(data)}
                          </Text>
                        </View>

                        <Ionicons
                          name="chevron-forward"
                          size={18}
                          color={muted}
                          accessible={false}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}
          </View>
        ) : (
          /* Empty State when user has zero closed months with reading activity */
          <ReadingEmptyState
            isNight={isNight}
            emblemIcon="sparkles-outline"
            title="Sua primeira retrospectiva"
            description="Registre sessões, conclua livros ou salve memórias durante o mês. Todo dia 1º sua retrospectiva aparece aqui pronta para compartilhar."
            label="Ir para meus livros"
            icon="library-outline"
            onPress={() => router.navigate('/(tabs)/books')}
          />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 10,
    gap: 20,
  },
  archiveWrap: {
    gap: 18,
  },
  yearSection: {
    gap: 10,
  },
  yearHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  yearTitle: {
    fontFamily: typography.editorial,
    fontSize: 24,
    lineHeight: 30,
  },
  yearCount: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  monthList: {
    gap: 10,
  },
  monthCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 13,
    borderRadius: 22,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  monthCoverFrame: {
    padding: 2,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  monthCover: {
    width: 46,
    height: 66,
    borderRadius: 6,
  },
  monthIconTile: {
    width: 50,
    height: 70,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthCopy: {
    flex: 1,
    gap: 2,
  },
  monthTitle: {
    fontFamily: typography.editorial,
    fontSize: 20,
    lineHeight: 25,
  },
  monthStatus: {
    fontSize: 13,
    fontWeight: '600',
  },
  monthMetrics: {
    fontSize: 12.5,
    lineHeight: 17,
    fontVariant: ['tabular-nums'],
  },
});
