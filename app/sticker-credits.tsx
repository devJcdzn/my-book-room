import { useAppTheme } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { MenuView, type MenuAction } from '@expo/ui/community/menu';
import { Canvas, Circle, RadialGradient, vec } from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/src/components/book-cover';
import {
  getCelebrationWorld,
  resolveDecorWorld,
  resolveStickerPackWorld,
  resolveWorldTone,
} from '@/src/components/celebrations/theme-worlds';
import { ReadingEmptyState } from '@/src/components/reading-empty-state';
import { DECOR_PREVIEWS } from '@/src/components/room/room-decor-assets';
import { ScreenHeader } from '@/src/components/screen-header';
import { STICKER_ASSETS } from '@/src/components/sticker-assets';
import { useLibraryStore } from '@/src/store/library-store';
import { typography } from '@/src/theme';
import { decorModel } from '@/src/types/room-decor';
import { hexToRgba } from '@/src/utils/book-details-palette';
import {
  getCreditBalance,
  STICKER_PACKS,
  type RewardRecord,
  type StickerRedemption,
} from '@/src/utils/sticker-rewards';

type StatementFilter = 'all' | 'earned' | 'redeemed';

type HistoryEvent = {
  id: string;
  date: string;
  monthKey: string;
  monthLabel: string;
  kind: 'earned' | 'redeemed';
  reward?: RewardRecord;
  redemption?: StickerRedemption;
};

const MENU_ICONS = {
  'square.stack': 'layers-outline',
  'plus.circle': 'add-circle-outline',
  gift: 'gift-outline',
} as const;
type MenuSymbol = keyof typeof MENU_ICONS;

let androidMenuIcons: Promise<Partial<Record<MenuSymbol, MenuAction['image']>>> | undefined;
function loadAndroidMenuIcons() {
  return (androidMenuIcons ??= Promise.all(
    Object.entries(MENU_ICONS).map(async ([symbol, iconName]) => [
      symbol,
      await Ionicons.getImageSource(iconName, 24, 'black'),
    ]),
  ).then(Object.fromEntries));
}

function useAndroidMenuIcons() {
  const [icons, setIcons] = useState<Partial<Record<MenuSymbol, MenuAction['image']>>>({});
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    void loadAndroidMenuIcons()
      .then(setIcons)
      .catch(() => {
        androidMenuIcons = undefined;
      });
  }, []);
  return (symbol: MenuSymbol): MenuAction['image'] =>
    Platform.OS === 'android' ? icons[symbol] : symbol;
}

const FILTER_OPTIONS: readonly {
  id: StatementFilter;
  label: string;
  symbol: MenuSymbol;
}[] = [
  { id: 'all', label: 'Tudo', symbol: 'square.stack' },
  { id: 'earned', label: 'Ganhos', symbol: 'plus.circle' },
  { id: 'redeemed', label: 'Resgates', symbol: 'gift' },
];

const shortDateFmt = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });
const monthYearFmt = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
const monthOnlyFmt = new Intl.DateTimeFormat('pt-BR', { month: 'long' });

function formatDayMonth(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  return shortDateFmt.format(parsed).replace(/\s+de\s+/g, ' ').replace(/\./g, '');
}

function getMonthGroup(iso: string, currentYear: number): { key: string; label: string } {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return { key: 'unknown', label: 'Recentes' };
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const raw = year === currentYear ? monthOnlyFmt.format(parsed) : monthYearFmt.format(parsed);
  const label = raw.charAt(0).toUpperCase() + raw.slice(1);
  return { key: `${year}-${month}`, label };
}

function safeRgba(color: string, alpha: number, fallback: string) {
  return /^#[\da-f]{6}$/i.test(color) ? hexToRgba(color, alpha) : fallback;
}

export default function StickerCreditsScreen() {
  const { colors, darkTheme, isNight: night } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const iconFor = useAndroidMenuIcons();

  const books = useLibraryStore((state) => state.books);
  const rewards = useLibraryStore((state) => state.stickerRewards);
  const redemptions = useLibraryStore((state) => state.stickerRedemptions);

  const [filter, setFilter] = useState<StatementFilter>('all');

  const bg = night ? darkTheme.bg : colors.cream;
  const surface = night ? darkTheme.surface : colors.paper;
  const ink = night ? darkTheme.text : colors.ink;
  const muted = night ? darkTheme.textMuted : colors.muted;
  const subtleBorder = night ? darkTheme.border : colors.lineSubtle;
  const accent = night ? darkTheme.selectionText : colors.sageDark;
  const dotColor = night ? darkTheme.accent : colors.terracotta;

  const heroTone = useMemo(
    () => resolveWorldTone(getCelebrationWorld('teahouse'), night),
    [night],
  );
  const heroWidth = Math.min(width - 40, 580);
  const heroGlow = safeRgba(
    heroTone.secondaryAccent || heroTone.accent,
    night ? 0.22 : 0.16,
    heroTone.glow,
  );
  const heroTint = safeRgba(heroTone.stageBg, night ? 0.42 : 0.56, surface);

  const currentYear = new Date().getFullYear();

  const balance = useMemo(
    () => getCreditBalance(rewards, redemptions),
    [rewards, redemptions],
  );

  const booksByWorkKey = useMemo(() => {
    const map = new Map<string, (typeof books)[number]>();
    for (const book of books) {
      map.set(book.id, book);
      if (book.openLibraryWorkKey) map.set(book.openLibraryWorkKey, book);
    }
    return map;
  }, [books]);

  const spentOn = useMemo(() => {
    const map = new Map<string, StickerRedemption>();
    for (const redemption of redemptions) {
      for (const creditId of redemption.creditIds) map.set(creditId, redemption);
    }
    return map;
  }, [redemptions]);

  const earnedTotal = useMemo(
    () => rewards.filter((reward) => reward.earned).length,
    [rewards],
  );
  const spentTotal = useMemo(
    () => redemptions.reduce((sum, item) => sum + item.creditIds.length, 0),
    [redemptions],
  );
  const giftsTotal = useMemo(
    () => redemptions.filter((item) => item.creditIds.length === 0).length,
    [redemptions],
  );

  const events = useMemo<HistoryEvent[]>(
    () =>
      [
        ...rewards
          .filter((reward) => reward.earned)
          .map((reward) => {
            const month = getMonthGroup(reward.date, currentYear);
            return {
              id: `earned:${reward.workId}`,
              date: reward.date,
              monthKey: month.key,
              monthLabel: month.label,
              kind: 'earned' as const,
              reward,
            };
          }),
        ...redemptions.map((redemption) => {
          const month = getMonthGroup(redemption.date, currentYear);
          return {
            id: `redeemed:${redemption.id}`,
            date: redemption.date,
            monthKey: month.key,
            monthLabel: month.label,
            kind: 'redeemed' as const,
            redemption,
          };
        }),
      ].sort((a, b) => Date.parse(b.date) - Date.parse(a.date) || a.id.localeCompare(b.id)),
    [currentYear, redemptions, rewards],
  );

  const visibleEvents = useMemo(
    () => (filter === 'all' ? events : events.filter((item) => item.kind === filter)),
    [events, filter],
  );

  const groupedEvents = useMemo(() => {
    const groups: { key: string; label: string; items: HistoryEvent[] }[] = [];
    for (const event of visibleEvents) {
      const last = groups[groups.length - 1];
      if (last && last.key === event.monthKey) {
        last.items.push(event);
      } else {
        groups.push({ key: event.monthKey, label: event.monthLabel, items: [event] });
      }
    }
    return groups;
  }, [visibleEvents]);

  const filterMenuActions: MenuAction[] = FILTER_OPTIONS.map((option) => ({
    id: option.id,
    title: option.label,
    image: iconFor(option.symbol),
    imageColor: filter === option.id ? accent : undefined,
    state: filter === option.id ? 'on' : 'off',
  }));

  const isFiltered = filter !== 'all';

  const openLibrary = () => {
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
    router.push('/(tabs)/books');
  };

  return (
    <View style={[styles.screen, { backgroundColor: bg }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style={night ? 'light' : 'dark'} />

      <ScreenHeader
        title="Extrato"
        isNight={night}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/sticker-rewards'))}
        right={
          events.length > 0 ? (
            <MenuView
              colorScheme={night ? 'dark' : 'light'}
              actions={filterMenuActions}
              onPressAction={({ nativeEvent }) => {
                const next = nativeEvent.event as StatementFilter;
                if (next === filter) return;
                if (Platform.OS === 'ios') void Haptics.selectionAsync();
                setFilter(next);
              }}
            >
              <View
                accessible
                accessibilityRole="button"
                accessibilityLabel="Filtrar extrato"
                style={styles.headerFilterIcon}
              >
                <Ionicons
                  name="options-outline"
                  size={21}
                  color={isFiltered ? accent : ink}
                  accessible={false}
                />
                {isFiltered ? (
                  <View style={[styles.filterDot, { backgroundColor: dotColor }]} />
                ) : null}
              </View>
            </MenuView>
          ) : undefined
        }
      />

      <ScrollView
        contentInsetAdjustmentBehavior="never"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 20) + 32 },
        ]}
      >
        {/* Warm Atmospheric Editorial Balance Card */}
        <View
          style={[
            styles.balanceCard,
            {
              backgroundColor: surface,
              borderColor: safeRgba(heroTone.accent, night ? 0.30 : 0.22, subtleBorder),
            },
          ]}
        >
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: heroTint, opacity: night ? 0.34 : 0.44 },
            ]}
          />
          <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Circle c={vec(heroWidth * 0.84, 34)} r={118}>
              <RadialGradient
                c={vec(heroWidth * 0.84, 34)}
                r={118}
                colors={[heroGlow, 'rgba(0,0,0,0)']}
                positions={[0, 1]}
              />
            </Circle>
          </Canvas>

          <View style={styles.balanceHeroRow}>
            <Text style={[styles.balanceNumber, { color: ink }]}>{balance.total}</Text>
            <View style={styles.balanceCopyCol}>
              <Text style={[styles.balanceLabel, { color: ink }]}>
                {balance.total === 1 ? 'escolha livre' : 'escolhas livres'}
              </Text>
              <Text style={[styles.balanceSub, { color: muted }]}>
                {balance.total > 0
                  ? 'Prontas para Stickers ou Sala 3D'
                  : 'Conclua uma leitura para ganhar'}
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.balanceFooter,
              { borderTopColor: safeRgba(heroTone.accent, night ? 0.22 : 0.16, subtleBorder) },
            ]}
          >
            <View style={styles.balanceStats}>
              <Text style={[styles.statText, { color: muted }]}>
                <Text style={[styles.statNum, { color: ink }]}>{earnedTotal}</Text>{' '}
                {earnedTotal === 1 ? 'ganha' : 'ganhas'}
              </Text>
              <Text style={[styles.statDot, { color: muted }]}>·</Text>
              <Text style={[styles.statText, { color: muted }]}>
                <Text style={[styles.statNum, { color: ink }]}>{spentTotal}</Text>{' '}
                {spentTotal === 1 ? 'usada' : 'usadas'}
              </Text>
              {giftsTotal > 0 ? (
                <>
                  <Text style={[styles.statDot, { color: muted }]}>·</Text>
                  <Text style={[styles.statText, { color: muted }]}>
                    <Text style={[styles.statNum, { color: ink }]}>{giftsTotal}</Text>{' '}
                    {giftsTotal === 1 ? 'marco' : 'marcos'}
                  </Text>
                </>
              ) : null}
            </View>

            {balance.total === 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={openLibrary}
                style={({ pressed }) => [styles.libraryTap, pressed && styles.pressed]}
              >
                <Text style={[styles.libraryTapText, { color: accent }]}>Biblioteca</Text>
                <Ionicons name="chevron-forward" size={13} color={accent} accessible={false} />
              </Pressable>
            ) : null}
          </View>
        </View>

        {/* Active filter bar (only shown when filtered) */}
        {isFiltered ? (
          <View style={styles.activeFilterBar}>
            <Text style={[styles.activeFilterText, { color: muted }]}>
              Mostrando {filter === 'earned' ? 'ganhos' : 'resgates'}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                if (Platform.OS === 'ios') void Haptics.selectionAsync();
                setFilter('all');
              }}
              style={({ pressed }) => [styles.activeFilterClear, pressed && styles.pressed]}
            >
              <Text style={[styles.activeFilterClearText, { color: accent }]}>Limpar</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Month-grouped literary ledger */}
        {events.length === 0 ? (
          <ReadingEmptyState
            isNight={night}
            compact
            emblemIcon="book-outline"
            title="Extrato vazio"
            description="Quando você concluir um livro ou liberar um mimo, o registro aparece aqui."
            label="Ir para a biblioteca"
            onPress={openLibrary}
          />
        ) : visibleEvents.length === 0 ? (
          <View style={styles.emptyFiltered}>
            <Text style={[styles.emptyFilteredText, { color: muted }]}>
              {filter === 'earned'
                ? 'Nenhuma escolha ganha registrada ainda.'
                : 'Nenhum resgate registrado ainda.'}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                if (Platform.OS === 'ios') void Haptics.selectionAsync();
                setFilter('all');
              }}
              style={({ pressed }) => [styles.clearBtn, pressed && styles.pressed]}
            >
              <Text style={[styles.clearBtnText, { color: accent }]}>Mostrar tudo</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.groups}>
            {groupedEvents.map((group) => (
              <View key={group.key} style={styles.monthGroup}>
                <Text style={[styles.monthHeading, { color: muted }]}>{group.label}</Text>

                <View>
                  {group.items.map((event, index) => {
                    const isLast = index === group.items.length - 1;
                    const dayLabel = formatDayMonth(event.date);

                    if (event.kind === 'earned' && event.reward) {
                      const book =
                        booksByWorkKey.get(event.reward.bookId) ??
                        booksByWorkKey.get(event.reward.workId);
                      const isMilestoneBonus = event.reward.workId.startsWith('milestone:');
                      const usedIn = spentOn.get(event.reward.workId);
                      const usedName = usedIn
                        ? usedIn.targetType === 'decoration'
                          ? decorModel(usedIn.packId)?.name
                          : STICKER_PACKS.find((pack) => pack.id === usedIn.packId)?.name
                        : undefined;

                      const detailParts = [
                        isMilestoneBonus ? 'Bônus de marco' : 'Livro concluído',
                        usedName ? `usada em ${usedName}` : null,
                        dayLabel || null,
                      ].filter(Boolean);

                      const content = (
                        <>
                          <View style={styles.artSlot}>
                            {book ? (
                              <BookCover
                                bookId={book.id}
                                color={book.coverColor}
                                coverUrl={book.coverUrl}
                                artwork={book.artwork}
                                style={styles.bookThumb}
                              />
                            ) : (
                              <Ionicons
                                name={isMilestoneBonus ? 'gift-outline' : 'book-outline'}
                                size={20}
                                color={accent}
                                accessible={false}
                              />
                            )}
                          </View>

                          <View style={styles.rowCopy}>
                            <Text numberOfLines={1} style={[styles.rowTitle, { color: ink }]}>
                              {event.reward.title || 'Leitura concluída'}
                            </Text>
                            <Text numberOfLines={1} style={[styles.rowSub, { color: muted }]}>
                              {detailParts.join(' · ')}
                            </Text>
                          </View>

                          <Text style={[styles.delta, { color: accent }]}>+1</Text>
                        </>
                      );

                      if (book) {
                        return (
                          <Pressable
                            key={event.id}
                            accessibilityRole="button"
                            accessibilityLabel={`Abrir ${book.title}`}
                            onPress={() => {
                              if (Platform.OS === 'ios') void Haptics.selectionAsync();
                              router.push({
                                pathname: '/book-progress',
                                params: { bookId: book.id },
                              });
                            }}
                            style={({ pressed }) => [
                              styles.row,
                              !isLast && { borderBottomColor: subtleBorder },
                              isLast && styles.rowLast,
                              pressed && styles.pressed,
                            ]}
                          >
                            {content}
                          </Pressable>
                        );
                      }

                      return (
                        <View
                          key={event.id}
                          style={[
                            styles.row,
                            !isLast && { borderBottomColor: subtleBorder },
                            isLast && styles.rowLast,
                          ]}
                        >
                          {content}
                        </View>
                      );
                    }

                    const redemption = event.redemption!;
                    const isDecor = redemption.targetType === 'decoration';
                    const model = isDecor ? decorModel(redemption.packId) : undefined;
                    const pack = !isDecor
                      ? STICKER_PACKS.find((item) => item.id === redemption.packId)
                      : undefined;
                    const itemName = model?.name ?? pack?.name ?? 'Item liberado';
                    const previewSrc = isDecor
                      ? DECOR_PREVIEWS[redemption.packId]
                      : pack?.stickers[0]
                        ? STICKER_ASSETS[pack.stickers[0].id]
                        : undefined;
                    const usedCount = redemption.creditIds.length;

                    const itemTone = model
                      ? resolveWorldTone(resolveDecorWorld(model.collection, model.genres), night)
                      : pack
                        ? resolveWorldTone(resolveStickerPackWorld(pack.id, pack.genres), night)
                        : heroTone;

                    const originLabel =
                      redemption.targetType === 'seasonal'
                        ? 'Presente de Natal'
                        : redemption.milestoneId
                          ? 'Marco de leitura'
                          : usedCount > 0
                            ? isDecor
                              ? 'Peça da sala'
                              : 'Stickers'
                            : 'Preservado';

                    const detailParts = [originLabel, dayLabel || null].filter(Boolean);

                    return (
                      <View
                        key={event.id}
                        style={[
                          styles.row,
                          !isLast && { borderBottomColor: subtleBorder },
                          isLast && styles.rowLast,
                        ]}
                      >
                        <View style={styles.artSlot}>
                          {previewSrc ? (
                            <Image
                              source={previewSrc}
                              contentFit="contain"
                              style={styles.itemThumb}
                              accessible={false}
                            />
                          ) : (
                            <Ionicons
                              name={isDecor ? 'cube-outline' : 'albums-outline'}
                              size={20}
                              color={muted}
                              accessible={false}
                            />
                          )}
                        </View>

                        <View style={styles.rowCopy}>
                          <Text numberOfLines={1} style={[styles.rowTitle, { color: ink }]}>
                            {itemName}
                          </Text>
                          <Text numberOfLines={1} style={[styles.rowSub, { color: muted }]}>
                            {detailParts.join(' · ')}
                          </Text>
                        </View>

                        {usedCount > 0 ? (
                          <Text style={[styles.delta, { color: ink }]}>-{usedCount}</Text>
                        ) : (
                          <Ionicons
                            name="checkmark"
                            size={17}
                            color={itemTone.accent}
                            accessible={false}
                          />
                        )}
                      </View>
                    );
                  })}
                </View>
              </View>
            ))}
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
  headerFilterIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterDot: {
    position: 'absolute',
    top: 9,
    right: 8,
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  content: {
    width: '100%',
    maxWidth: 620,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    gap: 18,
  },
  balanceCard: {
    borderRadius: 22,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 14,
    overflow: 'hidden',
  },
  balanceHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  balanceNumber: {
    fontFamily: typography.editorial,
    fontSize: 46,
    lineHeight: 50,
    fontVariant: ['tabular-nums'],
  },
  balanceCopyCol: {
    flex: 1,
    gap: 2,
  },
  balanceLabel: {
    fontFamily: typography.editorial,
    fontSize: 20,
    lineHeight: 25,
  },
  balanceSub: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  balanceFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  balanceStats: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  statText: {
    fontSize: 13,
  },
  statNum: {
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  statDot: {
    fontSize: 13,
  },
  libraryTap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  libraryTapText: {
    fontSize: 13,
    fontWeight: '600',
  },
  activeFilterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: -6,
  },
  activeFilterText: {
    fontSize: 13,
    fontWeight: '500',
  },
  activeFilterClear: {
    paddingVertical: 4,
    paddingLeft: 10,
  },
  activeFilterClearText: {
    fontSize: 13,
    fontWeight: '600',
  },
  emptyFiltered: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 32,
  },
  emptyFilteredText: {
    fontSize: 14,
    textAlign: 'center',
  },
  clearBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  clearBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  groups: {
    gap: 18,
  },
  monthGroup: {
    gap: 4,
  },
  monthHeading: {
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 2,
    paddingBottom: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  artSlot: {
    width: 40,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookThumb: {
    width: 30,
    height: 42,
    borderRadius: 4,
  },
  itemThumb: {
    width: 40,
    height: 40,
  },
  rowCopy: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontFamily: typography.editorial,
    fontSize: 17,
    lineHeight: 22,
  },
  rowSub: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  delta: {
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    minWidth: 24,
    textAlign: 'right',
  },
  pressed: {
    opacity: 0.72,
  },
});
