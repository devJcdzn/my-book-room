import { useAppTheme } from '@/src/app-theme';
import * as Haptics from 'expo-haptics';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { radii } from '@/src/theme';
import type { InsightsPeriod } from '@/src/utils/reading-insights';

export type InsightsMetricKey = 'totalPages' | 'totalSeconds' | 'sessionCount';

const WEEKDAY_SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const MONTH_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

const capitalize = (text: string) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : '');

const formatCompactValue = (value: number, metric: InsightsMetricKey) => {
  if (value <= 0) return '';
  if (metric === 'totalSeconds') {
    if (value < 60) return `${Math.round(value)}s`;
    const mins = Math.round(value / 60);
    if (mins < 60) return `${mins}m`;
    const hours = value / 3600;
    return `${hours.toLocaleString('pt-BR', { maximumFractionDigits: hours >= 10 ? 0 : 1 })}h`;
  }
  if (value >= 1000) {
    return `${(value / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}k`;
  }
  return String(Math.round(value));
};

type ColumnBucket = {
  key: string;
  label: string;
  fullLabel: string;
  value: number;
};

export function StackedBooksChart({
  values,
  dates,
  period,
  metric,
  night,
  formatValue,
}: {
  values: number[];
  dates: string[];
  period: InsightsPeriod;
  metric: InsightsMetricKey;
  night: boolean;
  formatValue: (value: number) => string;
}) {
  const { colors, darkTheme } = useAppTheme();
  const columns = useMemo<ColumnBucket[]>(() => {
    if (period === 'year') {
      return values.map((value, index) => {
        const date = dates[index] ? new Date(`${dates[index]}T12:00:00`) : new Date(2026, index, 1);
        const fullLabel = capitalize(date.toLocaleDateString('pt-BR', { month: 'long' }));
        return {
          key: `y-${index}`,
          label: MONTH_SHORT[index] ?? '',
          fullLabel,
          value,
        };
      });
    }
    if (period === 'week') {
      return values.map((value, index) => {
        const date = dates[index] ? new Date(`${dates[index]}T12:00:00`) : undefined;
        const fullLabel = date
          ? capitalize(date.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'short' }))
          : WEEKDAY_SHORT[index] ?? '';
        return {
          key: `w-${index}`,
          label: WEEKDAY_SHORT[index] ?? '',
          fullLabel,
          value,
        };
      });
    }
    // For Month view (28-31 days), group into crisp 5-6 day clusters so stacked book piles stay tactile and legible,
    // while preserving exact day ranges and champion callout.
    const clusters: ColumnBucket[] = [];
    const totalDays = values.length;
    const chunkSize = totalDays <= 28 ? 4 : 5;
    for (let startIdx = 0; startIdx < totalDays; startIdx += chunkSize) {
      const endIdx = Math.min(totalDays - 1, startIdx + chunkSize - 1);
      let sum = 0;
      let peakDayIdx = startIdx;
      let peakDayVal = -1;
      for (let i = startIdx; i <= endIdx; i += 1) {
        sum += values[i] ?? 0;
        if ((values[i] ?? 0) > peakDayVal) {
          peakDayVal = values[i] ?? 0;
          peakDayIdx = i;
        }
      }
      const startDay = startIdx + 1;
      const endDay = endIdx + 1;
      const singleActiveDay = sum > 0 && peakDayVal === sum;
      const peakDate = dates[peakDayIdx] ? new Date(`${dates[peakDayIdx]}T12:00:00`) : undefined;
      const fullLabel = singleActiveDay && peakDate
        ? peakDate.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })
        : `Dias ${startDay}–${endDay}`;
      clusters.push({
        key: `m-${startDay}-${endDay}`,
        label: startDay === endDay ? `${startDay}` : `${startDay}–${endDay}`,
        fullLabel,
        value: sum,
      });
    }
    return clusters;
  }, [values, dates, period]);

  const max = Math.max(0, ...columns.map((c) => c.value));
  const peakIndex = max > 0 ? columns.findIndex((c) => c.value === max) : -1;
  const [selectedIndex, setSelectedIndex] = useState<number>();
  const activeIndex =
    selectedIndex !== undefined && columns[selectedIndex]?.value > 0
      ? selectedIndex
      : peakIndex;

  const ink = night ? darkTheme.text : colors.ink;
  const muted = night ? darkTheme.textMuted : colors.muted;
  const shelfColor = night ? '#5A4A3E' : '#C6B39D';
  const gridLine = night ? 'rgba(246, 239, 229, 0.06)' : 'rgba(50, 37, 31, 0.06)';
  const baseBookFill = night ? '#6E8262' : '#6F8062';
  const baseBookAlt = night ? '#5F7254' : '#5E6F52';
  const peakBookFill = night ? '#E09A67' : '#BD643E';
  const peakBookAlt = night ? '#CC8552' : '#A65432';
  const pageEdge = night ? 'rgba(246, 239, 229, 0.34)' : 'rgba(255, 250, 242, 0.58)';

  const maxBooksInPile = period === 'year' ? 11 : 12;
  // Avoid drawing a giant 12-book tower when the total count is tiny (e.g., 1 session or 2 pages)
  const effectiveMaxPile = metric === 'totalSeconds'
    ? (max < 120 ? 3 : max < 600 ? 6 : maxBooksInPile)
    : Math.min(maxBooksInPile, Math.max(1, Math.round(max)));
  const activeColumn = activeIndex >= 0 ? columns[activeIndex] : undefined;
  const isViewingPeak = activeIndex === peakIndex;

  if (max <= 0) {
    return (
      <View style={styles.emptyChart}>
        <Text style={[styles.emptyText, { color: muted }]}>
          {metric === 'totalSeconds'
            ? 'As sessões deste período não têm tempo registrado.'
            : 'Nenhum avanço registrado neste período.'}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Book-pile stage */}
      <View style={styles.stage}>
        {/* Subtle horizontal ruling lines like a ledger/notebook */}
        <View pointerEvents="none" style={styles.gridLines}>
          <View style={[styles.gridRule, { backgroundColor: gridLine }]} />
          <View style={[styles.gridRule, { backgroundColor: gridLine }]} />
          <View style={[styles.gridRule, { backgroundColor: gridLine }]} />
        </View>

        <View style={styles.columnsRow}>
          {columns.map((col, idx) => {
            const isSelected = idx === activeIndex;
            const isPeak = idx === peakIndex;
            const ratio = col.value / max;
            const bookCount = col.value > 0 ? Math.max(1, Math.round(ratio * effectiveMaxPile)) : 0;
            const compactVal = formatCompactValue(col.value, metric);
            const showTopVal = col.value > 0 && (period !== 'year' || isSelected || isPeak || columns.length <= 12);

            return (
              <Pressable
                key={col.key}
                accessibilityRole="button"
                accessibilityLabel={`${col.fullLabel}: ${formatValue(col.value)}`}
                accessibilityState={{ selected: isSelected }}
                disabled={col.value <= 0}
                onPress={() => {
                  if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                  setSelectedIndex(idx);
                }}
                style={styles.columnSlot}
              >
                <View style={styles.topLabelWrap}>
                  {showTopVal ? (
                    <Text
                      allowFontScaling={false}
                      numberOfLines={1}
                      style={[
                        styles.topValue,
                        period === 'year' && styles.topValueCompact,
                        { color: isSelected ? (isPeak ? peakBookFill : ink) : muted },
                        isSelected && styles.topValueActive,
                      ]}
                    >
                      {compactVal}
                    </Text>
                  ) : null}
                </View>

                <View style={styles.pileArea}>
                  {bookCount > 0 ? (
                    <View style={styles.pile}>
                      {Array.from({ length: bookCount }, (_, bookIdx) => {
                        // Subtle organic width jitter per stacked flat book so it feels like a real pile
                        const widthTrim = ((idx * 7 + bookIdx * 5) % 3) * 2;
                        const fill = isSelected
                          ? (bookIdx % 2 === 0 ? peakBookFill : peakBookAlt)
                          : (bookIdx % 2 === 0 ? baseBookFill : baseBookAlt);
                        return (
                          <View
                            key={bookIdx}
                            style={[
                              styles.flatBook,
                              period === 'year' && styles.flatBookSlim,
                              {
                                backgroundColor: fill,
                                marginHorizontal: widthTrim > 0 ? Math.min(2, widthTrim / 2) : 0,
                                opacity: isSelected ? 1 : 0.86,
                              },
                            ]}
                          >
                            <View style={[styles.flatBookPages, { backgroundColor: pageEdge }]} />
                          </View>
                        );
                      })}
                    </View>
                  ) : (
                    <View style={[styles.emptyTick, { backgroundColor: gridLine }]} />
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Warm wooden shelf baseline */}
        <View style={[styles.shelfBaseline, { backgroundColor: shelfColor }]} />

        {/* X-axis labels */}
        <View style={styles.axisRow}>
          {columns.map((col, idx) => {
            const isSelected = idx === activeIndex;
            return (
              <Text
                key={col.key}
                allowFontScaling={false}
                numberOfLines={1}
                style={[
                  styles.axisLabel,
                  period === 'year' && styles.axisLabelYear,
                  { color: isSelected ? ink : muted },
                  isSelected && styles.axisLabelActive,
                ]}
              >
                {col.label}
              </Text>
            );
          })}
        </View>
      </View>

      {/* Natural editorial takeaway line */}
      {activeColumn ? (
        <View style={styles.takeawayRow}>
          <View style={[styles.takeawayDot, { backgroundColor: peakBookFill }]} />
          <Text accessibilityLiveRegion="polite" style={[styles.takeawayText, { color: muted }]}>
            <Text style={{ color: ink, fontWeight: '600' }}>{activeColumn.fullLabel}</Text>
            {isViewingPeak
              ? (period === 'year' ? ' foi o mês campeão: ' : ' foi o destaque: ')
              : ' · '}
            <Text style={{ color: ink, fontWeight: '600' }}>{formatValue(activeColumn.value)}</Text>
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  stage: {
    paddingTop: 4,
  },
  gridLines: {
    position: 'absolute',
    top: 26,
    left: 0,
    right: 0,
    height: 112,
    justifyContent: 'space-between',
  },
  gridRule: {
    height: StyleSheet.hairlineWidth,
  },
  columnsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 4,
    paddingHorizontal: 2,
  },
  columnSlot: {
    flex: 1,
    alignItems: 'center',
    minWidth: 0,
  },
  topLabelWrap: {
    height: 18,
    justifyContent: 'flex-end',
    marginBottom: 4,
  },
  topValue: {
    fontSize: 10,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  topValueCompact: {
    fontSize: 8.5,
  },
  topValueActive: {
    fontWeight: '700',
  },
  pileArea: {
    height: 116,
    width: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  pile: {
    width: '100%',
    maxWidth: 32,
    gap: 2,
    justifyContent: 'flex-end',
  },
  flatBook: {
    height: 7.5,
    borderRadius: 2,
    overflow: 'hidden',
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingRight: 1.5,
  },
  flatBookSlim: {
    height: 7,
  },
  flatBookPages: {
    width: 3,
    height: '62%',
    borderRadius: 1,
  },
  emptyTick: {
    width: 10,
    height: 2,
    borderRadius: 1,
    marginBottom: 2,
  },
  shelfBaseline: {
    height: 3,
    borderRadius: radii.full,
    marginTop: 2,
  },
  axisRow: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 7,
    paddingHorizontal: 2,
  },
  axisLabel: {
    flex: 1,
    fontSize: 11,
    textAlign: 'center',
  },
  axisLabelYear: {
    fontSize: 9.5,
  },
  axisLabelActive: {
    fontWeight: '700',
  },
  takeawayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 2,
  },
  takeawayDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  takeawayText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  emptyChart: {
    paddingVertical: 20,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
    textAlign: 'center',
  },
});
