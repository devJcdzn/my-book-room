import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/src/components/book-cover';
import { PrimaryButton } from '@/src/components/primary-button';
import { ScreenHeader } from '@/src/components/screen-header';
import { WrappedSwirlBackdrop } from '@/src/components/wrapped/wrapped-graphics';
import { useMonthlyWrappedAvailability } from '@/src/hooks/use-monthly-wrapped-banner';
import {
  computeMonthlyWrapped,
  groupWrappedMonthsByYear,
  type MonthlyWrappedData,
} from '@/src/services/monthly-wrapped';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, controls, darkTheme, radii, typography } from '@/src/theme';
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
  const { width: windowWidth } = useWindowDimensions();
  const [heroWidth, setHeroWidth] = useState(() => Math.max(280, windowWidth - 40));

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

  const featuredWrapped = availability.hasPreviousMonthWrapped
    ? wrappedByMonth.get(availability.previousMonthKey) ?? null
    : null;

  const archiveMonths = useMemo(() => {
    if (!featuredWrapped) return availability.availableMonths;
    return availability.availableMonths.filter((m) => m !== featuredWrapped.monthKey);
  }, [availability.availableMonths, featuredWrapped]);

  const yearGroups = useMemo(() => groupWrappedMonthsByYear(archiveMonths), [archiveMonths]);

  const openMonth = (monthKey: string) => {
    if (process.env.EXPO_OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({ pathname: '/monthly-wrapped', params: { month: monthKey } });
  };

  const isFeaturedUnseen =
    Boolean(featuredWrapped) && availability.seenMonth !== availability.previousMonthKey;

  return (
    <View style={[styles.screen, { backgroundColor: pageBg }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style={isNight ? 'light' : 'dark'} />
      <ScreenHeader
        title="Wrappeds"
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
        {/* Featured Previous Month Card (STRICTLY only when immediately previous month has activity) */}
        {featuredWrapped ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Abrir Wrapped de ${featuredWrapped.fullLabel}`}
            onPress={() => openMonth(featuredWrapped.monthKey)}
            onLayout={(event) => {
              const next = Math.round(event.nativeEvent.layout.width);
              if (next > 0 && next !== heroWidth) setHeroWidth(next);
            }}
            style={({ pressed }) => [styles.heroCard, pressed && controls.buttonPressed]}
          >
            <WrappedSwirlBackdrop
              width={heroWidth}
              height={244}
              stripeColor="#F3EFE6"
              ribbonColor="rgba(243, 239, 230, 0.22)"
              grainColor="#F3EFE6"
            />

            <View style={styles.heroTopRow}>
              <View style={styles.heroEditionPill}>
                <Text style={styles.heroEditionText}>
                  EDIÇÃO DE {featuredWrapped.monthName.toUpperCase()} · {featuredWrapped.year}
                </Text>
              </View>
              {isFeaturedUnseen ? (
                <View style={styles.heroNewBadge}>
                  <Text style={styles.heroNewText}>Novo</Text>
                </View>
              ) : null}
            </View>

            <View style={styles.heroBodyRow}>
              {featuredWrapped.featuredBook ? (
                <View style={styles.heroCoverFrame}>
                  <BookCover
                    bookId={featuredWrapped.featuredBook.book.id}
                    color={featuredWrapped.featuredBook.book.coverColor}
                    coverUrl={featuredWrapped.featuredBook.book.coverUrl}
                    artwork={featuredWrapped.featuredBook.book.artwork}
                    style={styles.heroCover}
                  />
                </View>
              ) : (
                <View style={styles.heroEmblem}>
                  <Ionicons name="sparkles" size={24} color="#9BA8F2" accessible={false} />
                </View>
              )}

              <View style={styles.heroCopy}>
                <Text style={styles.heroMonthTitle}>{featuredWrapped.monthName}</Text>
                <Text style={styles.heroStatusTitle} numberOfLines={1}>
                  {featuredWrapped.readingStatus.title}
                </Text>
                <Text style={styles.heroMetrics} numberOfLines={2}>
                  {summarizeMetrics(featuredWrapped)}
                </Text>
              </View>
            </View>

            <View style={styles.heroFooter}>
              <Text style={styles.heroCtaText}>Abrir retrospectiva</Text>
              <Ionicons name="arrow-forward" size={16} color="#171514" accessible={false} />
            </View>
          </Pressable>
        ) : availability.availableMonths.length > 0 ? (
          <View style={[styles.noticeCard, { backgroundColor: surface, borderColor: border }]}>
            <View style={[styles.noticeIcon, { backgroundColor: selection }]}>
              <Ionicons name="calendar-outline" size={18} color={accent} accessible={false} />
            </View>
            <View style={styles.noticeCopy}>
              <Text style={[styles.noticeTitle, { color: ink }]}>
                Sem Wrapped em {availability.previousMonthLabel.monthName}
              </Text>
              <Text style={[styles.noticeText, { color: muted }]}>
                Não houve leituras registradas no mês passado. Todo dia 1º um novo Wrapped é liberado quando há atividade no mês anterior.
              </Text>
            </View>
          </View>
        ) : null}

        {/* Past Wrappeds Grouped by Year */}
        {yearGroups.length > 0 ? (
          <View style={styles.archiveWrap}>
            {featuredWrapped ? (
              <Text style={[styles.sectionKicker, { color: muted }]}>EDIÇÕES ANTERIORES</Text>
            ) : null}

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
                        accessibilityLabel={`Abrir Wrapped de ${data.fullLabel}`}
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
                            {data.monthName}
                          </Text>
                          <Text style={[styles.monthStatus, { color: accent }]} numberOfLines={1}>
                            {data.readingStatus.title}
                          </Text>
                          <Text style={[styles.monthMetrics, { color: muted }]} numberOfLines={1}>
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
        ) : featuredWrapped ? (
          <View style={[styles.singleNote, { backgroundColor: surface, borderColor: border }]}>
            <Text style={[styles.singleNoteText, { color: muted }]}>
              Suas próximas retrospectivas mensais ficarão guardadas aqui a cada dia 1º para você rever quando quiser.
            </Text>
          </View>
        ) : (
          /* Empty State when user has zero closed months with reading activity */
          <View style={[styles.emptyCard, { backgroundColor: surface, borderColor: border }]}>
            <View style={[styles.emptyIconWell, { backgroundColor: selection }]}>
              <Ionicons name="sparkles-outline" size={28} color={accent} accessible={false} />
            </View>
            <Text accessibilityRole="header" style={[styles.emptyTitle, { color: ink }]}>
              Seu primeiro Wrapped vem aí
            </Text>
            <Text style={[styles.emptyCopy, { color: muted }]}>
              Registre sessões de leitura, conclua livros ou salve memórias durante o mês. Todo dia 1º sua retrospectiva do mês anterior aparece aqui pronta para compartilhar nos Stories.
            </Text>
            <View style={styles.emptyCta}>
              <PrimaryButton
                label="Ir para meus livros"
                isNight={isNight}
                onPress={() => router.navigate('/(tabs)/books')}
              />
            </View>
          </View>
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
  heroCard: {
    borderRadius: 26,
    borderCurve: 'continuous',
    backgroundColor: '#171514',
    padding: 18,
    gap: 16,
    overflow: 'hidden',
    boxShadow: '0px 10px 26px rgba(0, 0, 0, 0.16)',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heroEditionPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.full,
    backgroundColor: 'rgba(243, 239, 230, 0.14)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(243, 239, 230, 0.22)',
  },
  heroEditionText: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: '#F3EFE6',
  },
  heroNewBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radii.full,
    backgroundColor: '#9BA8F2',
  },
  heroNewText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#171514',
  },
  heroBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  heroCoverFrame: {
    padding: 3,
    borderRadius: 9,
    backgroundColor: '#F3EFE6',
    boxShadow: '0px 6px 14px rgba(0, 0, 0, 0.34)',
  },
  heroCover: {
    width: 60,
    height: 88,
    borderRadius: 6,
  },
  heroEmblem: {
    width: 60,
    height: 88,
    borderRadius: 10,
    backgroundColor: 'rgba(155, 168, 242, 0.16)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(155, 168, 242, 0.34)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCopy: {
    flex: 1,
    gap: 3,
  },
  heroMonthTitle: {
    fontFamily: typography.editorial,
    fontSize: 30,
    lineHeight: 35,
    color: '#F3EFE6',
  },
  heroStatusTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#9BA8F2',
  },
  heroMetrics: {
    fontSize: 13,
    lineHeight: 18,
    color: 'rgba(243, 239, 230, 0.78)',
    fontVariant: ['tabular-nums'],
  },
  heroFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 42,
    borderRadius: radii.full,
    backgroundColor: '#F3EFE6',
  },
  heroCtaText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#171514',
  },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 15,
    borderRadius: 22,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  noticeIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  noticeCopy: {
    flex: 1,
    gap: 3,
  },
  noticeTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  noticeText: {
    fontSize: 13,
    lineHeight: 19,
  },
  archiveWrap: {
    gap: 18,
  },
  sectionKicker: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 1,
    paddingHorizontal: 2,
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
  singleNote: {
    padding: 16,
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  singleNoteText: {
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
  },
  emptyCard: {
    marginTop: 18,
    padding: 24,
    borderRadius: 26,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: 12,
  },
  emptyIconWell: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  emptyTitle: {
    fontFamily: typography.editorial,
    fontSize: 24,
    lineHeight: 30,
    textAlign: 'center',
  },
  emptyCopy: {
    fontSize: 14.5,
    lineHeight: 21,
    textAlign: 'center',
  },
  emptyCta: {
    width: '100%',
    marginTop: 6,
  },
});
