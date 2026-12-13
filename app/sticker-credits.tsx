import { decorModel } from '@/src/types/room-decor';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/src/components/screen-header';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, darkTheme, radii, typography } from '@/src/theme';
import { resolveAmbience } from '@/src/types/ambience';
import {
  GENRES,
  getCreditBalance,
  getCreditTypeLabel,
  STICKER_PACKS,
  type Genre,
  type RewardRecord,
  type StickerRedemption,
} from '@/src/utils/sticker-rewards';

type HistoryEvent = {
  id: string;
  date: string;
  kind: 'earned' | 'redeemed';
  reward?: RewardRecord;
  redemption?: StickerRedemption;
};

const formatDate = (date: string) =>
  new Intl.DateTimeFormat('pt-BR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(date));

function creditWord(count: number): string {
  return count === 1 ? 'crédito' : 'créditos';
}

export default function StickerCreditsScreen() {
  const insets = useSafeAreaInsets();
  const rewards = useLibraryStore((state) => state.stickerRewards);
  const redemptions = useLibraryStore((state) => state.stickerRedemptions);
  const migrationSummary = useLibraryStore((state) => state.stickerCreditMigrationSummary);
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);
  const night = resolveAmbience(ambienceMode) === 'night';

  const bg = night ? darkTheme.bg : colors.cream;
  const ink = night ? darkTheme.text : colors.ink;
  const muted = night ? darkTheme.textMuted : colors.muted;
  const surface = night ? darkTheme.surface : colors.paper;
  const border = night ? darkTheme.border : colors.line;
  const accent = night ? darkTheme.selectionText : colors.sageDark;

  const balance = useMemo(
    () => getCreditBalance(rewards, redemptions),
    [rewards, redemptions],
  );
  const rewardsById = useMemo(
    () => new Map(rewards.map((reward) => [reward.workId, reward])),
    [rewards],
  );
  const spentOn = useMemo(() => {
    const map = new Map<string, StickerRedemption>();
    for (const redemption of redemptions) {
      for (const creditId of redemption.creditIds) map.set(creditId, redemption);
    }
    return map;
  }, [redemptions]);

  const events = useMemo<HistoryEvent[]>(
    () =>
      [
        ...rewards
          .filter((reward) => reward.earned)
          .map((reward) => ({
            id: `earned:${reward.workId}`,
            date: reward.date,
            kind: 'earned' as const,
            reward,
          })),
        ...redemptions.map((redemption) => ({
          id: `redeemed:${redemption.id}`,
          date: redemption.date,
          kind: 'redeemed' as const,
          redemption,
        })),
      ].sort((a, b) => Date.parse(b.date) - Date.parse(a.date) || a.id.localeCompare(b.id)),
    [rewards, redemptions],
  );

  const balanceRows = useMemo(() => {
    const rows: { key: string; title: string; subtitle?: string; count: number }[] = [];
    if (balance.universal > 0) {
      rows.push({
        key: 'universal',
        title: 'Universal',
        subtitle: 'Aceito em stickers e decorações',
        count: balance.universal,
      });
    }
    for (const [genre, label] of Object.entries(GENRES)) {
      const count = balance.specific[genre as Genre] ?? 0;
      if (count > 0) {
        rows.push({
          key: `specific:${genre}`,
          title: label,
          count,
        });
      }
    }
    for (const item of balance.mixed) {
      rows.push({
        key: `mixed:${item.genres.join('+')}`,
        title: item.genres.map((genre) => GENRES[genre]).join(' ou '),
        subtitle: 'Válido para qualquer um desses gêneros',
        count: item.count,
      });
    }
    return rows;
  }, [balance]);

  const openLibrary = () => {
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
    router.push('/(tabs)/books');
  };

  return (
    <View style={[styles.screen, { backgroundColor: bg }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style={night ? 'light' : 'dark'} />
      <ScreenHeader
        title="Créditos"
        isNight={night}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/sticker-rewards'))}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 20) + 32 },
        ]}
      >
        {/* Hero Balance Card */}
        <View style={[styles.heroCard, { backgroundColor: surface, borderColor: border }]}>
          <Text style={[styles.balanceNumber, { color: ink }]}>{balance.total}</Text>
          <Text style={[styles.balanceLabel, { color: ink }]}>
            {balance.total === 1 ? 'crédito disponível' : 'créditos disponíveis'}
          </Text>
          <Text style={[styles.balanceHint, { color: muted }]}>
            Cada livro concluído gera 1 crédito para resgatar stickers e decorações.
          </Text>
        </View>

        {/* Breakdown by Credit Type */}
        <View style={styles.sectionBlock}>
          <Text style={[styles.sectionTitle, { color: ink }]}>Saldo por tipo</Text>
          {balanceRows.length > 0 ? (
            <View style={[styles.insetCard, { backgroundColor: surface, borderColor: border }]}>
              {balanceRows.map((row, index) => (
                <View
                  key={row.key}
                  style={[
                    styles.balanceRow,
                    index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border },
                  ]}
                >
                  <View style={styles.balanceRowCopy}>
                    <Text style={[styles.rowTitle, { color: ink }]}>{row.title}</Text>
                    {row.subtitle ? (
                      <Text style={[styles.rowSubtitle, { color: muted }]}>{row.subtitle}</Text>
                    ) : null}
                  </View>
                  <Text style={[styles.rowCount, { color: accent }]}>{row.count}</Text>
                </View>
              ))}
            </View>
          ) : (
            <View style={[styles.insetCard, { backgroundColor: surface, borderColor: border }]}>
              <View style={styles.emptyBalanceBlock}>
                <Text style={[styles.emptyBalanceText, { color: muted }]}>
                  Você não tem créditos disponíveis no momento.
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={openLibrary}
                style={({ pressed }) => [
                  styles.libraryLinkRow,
                  { borderTopColor: border },
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name="library-outline" size={17} color={accent} accessible={false} />
                <Text style={[styles.libraryLinkText, { color: accent }]}>Ir para a biblioteca</Text>
                <Ionicons name="chevron-forward" size={15} color={muted} accessible={false} />
              </Pressable>
            </View>
          )}
        </View>

        {/* History Section */}
        <View style={styles.sectionBlock}>
          <View style={styles.historyHeading}>
            <Text style={[styles.sectionTitle, { color: ink }]}>Histórico</Text>
            <Text style={[styles.description, { color: muted }]}>
              Créditos ganhos nas suas leituras e usados nos resgates.
            </Text>
          </View>

          {migrationSummary ? (
            <View style={[styles.migrationCard, { backgroundColor: surface, borderColor: border }]}>
              <Ionicons name="information-circle-outline" size={18} color={accent} accessible={false} />
              <Text style={[styles.migrationText, { color: muted }]}>
                Seus conjuntos anteriores foram preservados na atualização para créditos (
                {migrationSummary.creditsCompensated}{' '}
                {migrationSummary.creditsCompensated === 1
                  ? 'crédito compensado'
                  : 'créditos compensados'}
                ).
              </Text>
            </View>
          ) : null}

          {events.length > 0 ? (
            <View style={[styles.timelineCard, { backgroundColor: surface, borderColor: border }]}>
              {events.map((event, index) => {
                const isLast = index === events.length - 1;
                if (event.kind === 'earned' && event.reward) {
                  const redemption = spentOn.get(event.reward.workId);
                  const packName = redemption?.targetType === 'decoration' ? decorModel(redemption.packId)?.name : STICKER_PACKS.find((pack) => pack.id === redemption?.packId)?.name;
                  return (
                    <View key={event.id} style={styles.eventRow}>
                      <View style={styles.rail}>
                        <View style={[styles.dot, { backgroundColor: accent }]} />
                        {!isLast ? <View style={[styles.line, { backgroundColor: border }]} /> : null}
                      </View>
                      <View style={[styles.eventBody, isLast && styles.eventBodyLast]}>
                        <View style={styles.eventHeading}>
                          <View style={styles.eventCopy}>
                            <Text style={[styles.eventTitle, { color: ink }]}>
                              {event.reward.title || 'Leitura concluída'}
                            </Text>
                            <Text style={[styles.eventDetail, { color: muted }]}>
                              {getCreditTypeLabel(event.reward)}
                              {redemption && packName ? ` · Usado em ${packName}` : ' · Disponível'}
                            </Text>
                          </View>
                          <Text style={[styles.amount, { color: accent }]}>+1</Text>
                        </View>
                        <Text style={[styles.date, { color: muted }]}>{formatDate(event.date)}</Text>
                      </View>
                    </View>
                  );
                }

                const redemption = event.redemption!;
                const pack = redemption.targetType === 'decoration' ? decorModel(redemption.packId) : STICKER_PACKS.find((item) => item.id === redemption.packId);
                const sourceCredits = redemption.creditIds
                  .map((creditId) => rewardsById.get(creditId))
                  .filter((reward): reward is RewardRecord => Boolean(reward));
                const usedCount = redemption.creditIds.length;
                const amount = usedCount > 0 ? `-${usedCount}` : '';

                return (
                  <View key={event.id} style={styles.eventRow}>
                    <View style={styles.rail}>
                      <View style={[styles.dot, styles.redeemDot, { borderColor: accent }]} />
                      {!isLast ? <View style={[styles.line, { backgroundColor: border }]} /> : null}
                    </View>
                    <View style={[styles.eventBody, isLast && styles.eventBodyLast]}>
                      <View style={styles.eventHeading}>
                        <View style={styles.eventCopy}>
                          <Text style={[styles.eventTitle, { color: ink }]}>
                            {pack?.name ?? 'Conjunto liberado'}
                          </Text>
                          <Text style={[styles.eventDetail, { color: muted }]}>
                            {redemption.targetType === 'seasonal' ? 'Presente gratuito de Natal' : usedCount > 0
                              ? `Liberado com ${usedCount} ${creditWord(usedCount)}`
                              : 'Conjunto preservado na atualização'}
                          </Text>
                        </View>
                        {amount ? (
                          <Text style={[styles.amount, { color: ink }]}>{amount}</Text>
                        ) : null}
                      </View>
                      {sourceCredits.map((credit) => (
                        <Text key={credit.workId} style={[styles.source, { color: muted }]}>
                          {getCreditTypeLabel(credit)} · {credit.title || 'Leitura concluída'}
                        </Text>
                      ))}
                      {redemption.waivedCredits ? (
                        <Text style={[styles.source, { color: accent }]}>
                          {redemption.waivedCredits}{' '}
                          {redemption.waivedCredits === 1
                            ? 'crédito compensado'
                            : 'créditos compensados'}{' '}
                          na atualização
                        </Text>
                      ) : null}
                      <Text style={[styles.date, { color: muted }]}>{formatDate(event.date)}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : (
            <View style={[styles.emptyHistoryCard, { backgroundColor: surface, borderColor: border }]}>
              <Text style={[styles.emptyHistory, { color: muted }]}>
                Conclua sua primeira leitura para começar a acumular créditos.
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 620,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 14,
    gap: 22,
  },
  heroCard: {
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 22,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 4,
  },
  balanceNumber: {
    fontFamily: typography.editorial,
    fontSize: 52,
    lineHeight: 60,
    fontVariant: ['tabular-nums'],
  },
  balanceLabel: {
    fontSize: 15.5,
    fontWeight: '600',
    lineHeight: 21,
  },
  balanceHint: {
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 4,
    maxWidth: 290,
  },
  sectionBlock: {
    gap: 10,
  },
  sectionTitle: {
    fontFamily: typography.editorial,
    fontSize: 21,
    lineHeight: 27,
    paddingHorizontal: 2,
  },
  insetCard: {
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  balanceRow: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  balanceRowCopy: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  rowSubtitle: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  rowCount: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  emptyBalanceBlock: {
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  emptyBalanceText: {
    fontSize: 14,
    lineHeight: 20,
  },
  libraryLinkRow: {
    minHeight: 46,
    paddingHorizontal: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  libraryLinkText: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '600',
  },
  historyHeading: {
    gap: 3,
    paddingHorizontal: 2,
  },
  description: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  migrationCard: {
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  migrationText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
  },
  timelineCard: {
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  eventRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
  },
  rail: {
    width: 14,
    alignItems: 'center',
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: radii.full,
    marginTop: 5,
  },
  redeemDot: {
    backgroundColor: 'transparent',
    borderWidth: 2,
  },
  line: {
    position: 'absolute',
    top: 16,
    bottom: 0,
    width: StyleSheet.hairlineWidth,
  },
  eventBody: {
    flex: 1,
    gap: 4,
    paddingBottom: 20,
  },
  eventBodyLast: {
    paddingBottom: 2,
  },
  eventHeading: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  eventCopy: {
    flex: 1,
    gap: 2,
  },
  eventTitle: {
    fontSize: 14.5,
    lineHeight: 20,
    fontWeight: '600',
  },
  eventDetail: {
    fontSize: 13,
    lineHeight: 18,
  },
  amount: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  source: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  date: {
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },
  emptyHistoryCard: {
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
  },
  emptyHistory: {
    fontSize: 14,
    lineHeight: 20,
  },
  pressed: { opacity: 0.72 },
});
