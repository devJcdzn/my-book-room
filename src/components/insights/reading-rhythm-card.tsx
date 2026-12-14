import { useAppTheme } from '@/src/app-theme';
import { TactileTopSheen, tactileReliefStyle } from '@/src/components/tactile-card';
import { StyleSheet, Text, View } from 'react-native';

import { radii, typography } from '@/src/theme';

const WEEKDAY_LETTERS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
const WEEKDAY_NAMES = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];

const formatDecimal = (value: number | null) =>
  value === null ? '—' : value.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

const formatCompactDuration = (seconds: number) => {
  if (!seconds) return '';
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))} s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}min` : `${h}h`;
};

export function ReadingRhythmCard({
  pagesPerSession,
  avgSessionSeconds,
  reliablePagesPerHour,
  currentStreak,
  bestStreak,
  completedCount,
  averageRating,
  weekdayCounts,
  peakWeekdayIndex,
  peakHour,
  night,
}: {
  pagesPerSession: number | null;
  avgSessionSeconds: number;
  reliablePagesPerHour: number | null;
  currentStreak: number;
  bestStreak: number;
  completedCount: number;
  averageRating: number | null;
  weekdayCounts: number[];
  peakWeekdayIndex: number;
  peakHour: number | null;
  night: boolean;
}) {
  const { colors, darkTheme } = useAppTheme();
  const surface = night ? darkTheme.surface : colors.paper;
  const ink = night ? darkTheme.text : colors.ink;
  const muted = night ? darkTheme.textMuted : colors.muted;
  const accent = night ? darkTheme.selectionText : colors.sageDark;
  const highlight = night ? '#E09A67' : '#BD643E';
  const border = night ? darkTheme.borderSubtle : colors.line;
  const idleBar = night ? 'rgba(246, 239, 229, 0.08)' : 'rgba(50, 37, 31, 0.08)';

  const maxWeekday = Math.max(0, ...weekdayCounts);
  const durationNote = formatCompactDuration(avgSessionSeconds);
  const habitCaption = peakHour !== null
    ? `Horário comum · ${peakHour}h`
    : peakWeekdayIndex >= 0
      ? `Mais ativo às ${WEEKDAY_NAMES[peakWeekdayIndex]}s`
      : null;

  return (
    <View style={[styles.card, { backgroundColor: surface }, tactileReliefStyle(night, { borderColor: border })]}>
      <TactileTopSheen isNight={night} />
      <View style={styles.headerRow}>
        <Text accessibilityRole="header" style={[styles.heading, { color: ink }]}>
          Ritmo e constância
        </Text>
        {habitCaption ? (
          <Text numberOfLines={1} style={[styles.headerNote, { color: muted }]}>
            {habitCaption}
          </Text>
        ) : null}
      </View>

      {/* Clean, airy 2x2 editorial metrics — zero uppercase eyebrows */}
      <View style={styles.grid}>
        <View style={styles.gridRow}>
          <View style={styles.cell}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.cellValue, { color: ink }]}>
              {pagesPerSession !== null ? `${formatDecimal(pagesPerSession)} págs` : '—'}
            </Text>
            <Text numberOfLines={1} style={[styles.cellLabel, { color: muted }]}>
              {durationNote ? `por sessão · ${durationNote}` : 'por sessão'}
            </Text>
          </View>
          <View style={[styles.verticalRule, { backgroundColor: border }]} />
          <View style={styles.cell}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.cellValue, { color: ink }]}>
              {reliablePagesPerHour !== null ? `${Math.round(reliablePagesPerHour)} pág/h` : '—'}
            </Text>
            <Text numberOfLines={1} style={[styles.cellLabel, { color: muted }]}>
              {reliablePagesPerHour !== null ? 'velocidade média' : 'ritmo (2+ min)'}
            </Text>
          </View>
        </View>

        <View style={[styles.horizontalRule, { backgroundColor: border }]} />

        <View style={styles.gridRow}>
          <View style={styles.cell}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.cellValue, { color: currentStreak > 0 ? accent : ink }]}>
              {currentStreak} {currentStreak === 1 ? 'dia' : 'dias'}
            </Text>
            <Text numberOfLines={1} style={[styles.cellLabel, { color: muted }]}>
              {bestStreak > 0 ? `sequência · recorde ${bestStreak}` : 'sequência atual'}
            </Text>
          </View>
          <View style={[styles.verticalRule, { backgroundColor: border }]} />
          <View style={styles.cell}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.cellValue, { color: ink }]}>
              {completedCount} {completedCount === 1 ? 'livro' : 'livros'}
            </Text>
            <Text numberOfLines={1} style={[styles.cellLabel, { color: muted }]}>
              {averageRating !== null ? `concluídos · ${formatDecimal(averageRating)} ★` : 'concluídos'}
            </Text>
          </View>
        </View>
      </View>

      {/* Quiet 7-day cadence strip — no eyebrow header */}
      {maxWeekday > 0 ? (
        <View style={[styles.cadenceSection, { borderTopColor: border }]}>
          <View style={styles.weekdayBars}>
            {weekdayCounts.map((count, idx) => {
              const isPeak = idx === peakWeekdayIndex && count > 0;
              const barHeight = count > 0 ? Math.max(8, Math.round((count / maxWeekday) * 28)) : 4;
              return (
                <View key={idx} style={styles.weekdayCol}>
                  <View style={styles.weekdayTrack}>
                    <View
                      style={[
                        styles.weekdayBar,
                        {
                          height: barHeight,
                          backgroundColor: count > 0 ? (isPeak ? highlight : accent) : idleBar,
                          opacity: count > 0 ? (isPeak ? 1 : 0.72) : 1,
                        },
                      ]}
                    />
                  </View>
                  <Text
                    style={[
                      styles.weekdayLetter,
                      { color: isPeak ? ink : muted },
                      isPeak && styles.weekdayLetterActive,
                    ]}
                  >
                    {WEEKDAY_LETTERS[idx]}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 18,
    gap: 16,
    borderRadius: radii.large,
    borderCurve: 'continuous',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 10,
  },
  heading: {
    fontFamily: typography.editorial,
    fontSize: 22,
    flexShrink: 0,
  },
  headerNote: {
    fontSize: 12,
    flexShrink: 1,
    textAlign: 'right',
  },
  grid: {
    gap: 14,
  },
  gridRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  cell: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  verticalRule: {
    width: StyleSheet.hairlineWidth,
    marginHorizontal: 14,
  },
  horizontalRule: {
    height: StyleSheet.hairlineWidth,
  },
  cellValue: {
    fontFamily: typography.editorial,
    fontSize: 24,
    lineHeight: 29,
    fontVariant: ['tabular-nums'],
  },
  cellLabel: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  cadenceSection: {
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  weekdayBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  weekdayCol: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  weekdayTrack: {
    height: 30,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  weekdayBar: {
    width: '50%',
    maxWidth: 16,
    borderRadius: 4,
  },
  weekdayLetter: {
    fontSize: 11,
    fontWeight: '500',
  },
  weekdayLetterActive: {
    fontWeight: '700',
  },
});
