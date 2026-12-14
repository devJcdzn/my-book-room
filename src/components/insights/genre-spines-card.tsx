import { useAppTheme } from '@/src/app-theme';
import { TactileTopSheen, tactileReliefStyle } from '@/src/components/tactile-card';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { controls, radii, typography } from '@/src/theme';
import type { GenreBreakdownResult } from '@/src/utils/reading-insights';
import type { Genre } from '@/src/utils/sticker-rewards';

const GENRE_PALETTE: Record<Genre, { light: [string, string]; dark: [string, string] }> = {
  adventure: { light: ['#C2763B', '#A9612C'], dark: ['#DE955B', '#C47D44'] },
  fantasy: { light: ['#7B6094', '#664D7E'], dark: ['#A98EC4', '#9276AE'] },
  romance: { light: ['#B8646C', '#9F5058'], dark: ['#DA8B92', '#C2747C'] },
  dystopia: { light: ['#4C747E', '#3D6069'], dark: ['#7EAAB5', '#67939E'] },
  science_fiction: { light: ['#50698C', '#405675'], dark: ['#84A1CA', '#6E8AB3'] },
  mystery: { light: ['#4D6C5B', '#3E594A'], dark: ['#7FA790', '#69917A'] },
  horror: { light: ['#8A4850', '#733A41'], dark: ['#BE757E', '#A55E67'] },
  contemporary: { light: ['#B68C3B', '#9E772E'], dark: ['#D9B262', '#C19A4B'] },
  nonfiction: { light: ['#657457', '#536149'], dark: ['#95A884', '#7F936E'] },
};

const MAX_SPINES_PER_ROW = 26;
const SPINE_HEIGHTS = [24, 21, 26, 22, 25, 20, 24, 23, 26, 21];

export function GenreSpinesCard({
  periodBreakdown,
  allTimeBreakdown,
  periodLabel,
  night,
}: {
  periodBreakdown: GenreBreakdownResult;
  allTimeBreakdown: GenreBreakdownResult;
  periodLabel: string;
  night: boolean;
}) {
  const { colors, darkTheme } = useAppTheme();
  const [scope, setScope] = useState<'period' | 'all'>(() =>
    periodBreakdown.items.length > 0 ? 'period' : 'all',
  );
  const [expanded, setExpanded] = useState(false);

  const activeScope = scope === 'period' && periodBreakdown.items.length === 0 && allTimeBreakdown.items.length > 0
    ? 'all'
    : scope;
  const data = activeScope === 'period' ? periodBreakdown : allTimeBreakdown;

  const surface = night ? darkTheme.surface : colors.paper;
  const ink = night ? darkTheme.text : colors.ink;
  const muted = night ? darkTheme.textMuted : colors.muted;
  const accent = night ? darkTheme.selectionText : colors.sageDark;
  const border = night ? darkTheme.borderSubtle : colors.line;
  const shelfLine = night ? 'rgba(246, 239, 229, 0.14)' : 'rgba(50, 37, 31, 0.12)';
  const bandTint = night ? 'rgba(255, 248, 238, 0.34)' : 'rgba(255, 252, 246, 0.42)';

  const maxCount = data.items[0]?.count ?? 0;
  const booksPerSpine = maxCount > MAX_SPINES_PER_ROW ? Math.ceil(maxCount / MAX_SPINES_PER_ROW) : 1;
  const visibleItems = expanded ? data.items : data.items.slice(0, 3);
  const hasMore = data.items.length > 3;

  return (
    <View style={[styles.card, { backgroundColor: surface }, tactileReliefStyle(night, { borderColor: border })]}>
      <TactileTopSheen isNight={night} />
      <View style={styles.headerRow}>
        <Text accessibilityRole="header" style={[styles.heading, { color: ink }]}>
          Seus gêneros
        </Text>
        <View style={styles.scopeSwitch}>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: activeScope === 'period' }}
            disabled={periodBreakdown.items.length === 0}
            onPress={() => {
              if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
              setScope('period');
            }}
            style={[
              styles.scopeTab,
              activeScope === 'period' && { borderBottomColor: accent },
              periodBreakdown.items.length === 0 && styles.scopeDisabled,
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.scopeLabel,
                { color: activeScope === 'period' ? accent : muted },
                activeScope === 'period' && styles.scopeLabelActive,
              ]}
            >
              {periodLabel}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: activeScope === 'all' }}
            onPress={() => {
              if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
              setScope('all');
            }}
            style={[
              styles.scopeTab,
              activeScope === 'all' && { borderBottomColor: accent },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.scopeLabel,
                { color: activeScope === 'all' ? accent : muted },
                activeScope === 'all' && styles.scopeLabelActive,
              ]}
            >
              Sempre
            </Text>
          </Pressable>
        </View>
      </View>

      {data.items.length === 0 ? (
        <Text style={[styles.emptyBody, { color: muted }]}>
          Defina gêneros nos seus livros ao concluir uma leitura ou na página do livro para ver sua estante por gênero.
        </Text>
      ) : (
        <View style={styles.rows}>
          {visibleItems.map((item, rowIndex) => {
            const pair = GENRE_PALETTE[item.id]?.[night ? 'dark' : 'light'] ?? ['#657457', '#536149'];
            const spineCount = Math.max(1, Math.min(MAX_SPINES_PER_ROW, Math.ceil(item.count / booksPerSpine)));
            return (
              <View key={item.id} style={styles.genreRow}>
                <View style={styles.genreMeta}>
                  <View style={styles.genreTitleWrap}>
                    <View style={[styles.genreDot, { backgroundColor: pair[0] }]} />
                    <Text numberOfLines={1} style={[styles.genreName, { color: ink }]}>
                      {item.label}
                    </Text>
                  </View>
                  <Text style={[styles.genreCount, { color: muted }]}>
                    {item.count} {item.count === 1 ? 'livro' : 'livros'}
                  </Text>
                </View>

                <View style={styles.spineShelfWrap}>
                  <View style={styles.spinesRow}>
                    {Array.from({ length: spineCount }, (_, idx) => {
                      const height = SPINE_HEIGHTS[(rowIndex * 3 + idx * 7) % SPINE_HEIGHTS.length];
                      const spineColor = idx % 2 === 0 ? pair[0] : pair[1];
                      return (
                        <View
                          key={idx}
                          style={[
                            styles.spine,
                            {
                              height,
                              backgroundColor: spineColor,
                            },
                          ]}
                        >
                          <View style={[styles.spineBand, { backgroundColor: bandTint }]} />
                        </View>
                      );
                    })}
                  </View>
                  <View style={[styles.shelfHairline, { backgroundColor: shelfLine }]} />
                </View>
              </View>
            );
          })}

          {hasMore ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                setExpanded((prev) => !prev);
              }}
              style={({ pressed }) => [
                styles.expandBtn,
                { borderTopColor: border },
                pressed && controls.buttonPressed,
              ]}
            >
              <Text style={[styles.expandLabel, { color: accent }]}>
                {expanded ? 'Mostrar menos' : `Ver todos os ${data.items.length} gêneros`}
              </Text>
              <Ionicons
                name={expanded ? 'chevron-up' : 'chevron-down'}
                size={15}
                color={accent}
                accessible={false}
              />
            </Pressable>
          ) : null}

          <Text style={[styles.footnote, { color: muted }]}>
            {booksPerSpine > 1 ? `Cada lombada vale ${booksPerSpine} livros · ` : ''}
            {data.categorizedBooks} de {data.totalBooksInScope} {data.totalBooksInScope === 1 ? 'livro' : 'livros'} com gênero definido.
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 18,
    gap: 14,
    borderRadius: radii.large,
    borderCurve: 'continuous',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  heading: {
    fontFamily: typography.editorial,
    fontSize: 22,
    flexShrink: 1,
  },
  scopeSwitch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    flexShrink: 0,
  },
  scopeTab: {
    paddingVertical: 4,
    borderBottomWidth: 1.5,
    borderBottomColor: 'transparent',
  },
  scopeDisabled: {
    opacity: 0.36,
  },
  scopeLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  scopeLabelActive: {
    fontWeight: '700',
  },
  emptyBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  rows: {
    gap: 14,
  },
  genreRow: {
    gap: 7,
  },
  genreMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  genreTitleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minWidth: 0,
  },
  genreDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  genreName: {
    fontSize: 14,
    fontWeight: '600',
    flexShrink: 1,
  },
  genreCount: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  spineShelfWrap: {
    gap: 0,
  },
  spinesRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
    minHeight: 26,
    paddingHorizontal: 2,
  },
  spine: {
    width: 7,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    paddingTop: 4,
    alignItems: 'center',
  },
  spineBand: {
    width: '68%',
    height: 1.5,
    borderRadius: 1,
  },
  shelfHairline: {
    height: 1.5,
    borderRadius: 1,
  },
  expandBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  expandLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  footnote: {
    fontSize: 12,
    lineHeight: 17,
  },
});
