import { useAppTheme } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Canvas, Circle, RadialGradient, vec } from '@shopify/react-native-skia';
import { MenuView, type MenuAction } from '@expo/ui/community/menu';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DecorUnlock } from '@/src/components/celebrations/decor-unlock';
import {
  PendingMilestoneBanner,
  useMilestonePrompt,
} from '@/src/components/celebrations/milestone-reward-modal';
import { StickerPackUnlock } from '@/src/components/celebrations/sticker-pack-unlock';
import {
  getCelebrationWorld,
  resolveDecorWorld,
  resolveStickerPackWorld,
  resolveWorldTone,
} from '@/src/components/celebrations/theme-worlds';
import { ChristmasGiftSheet } from '@/src/components/christmas-gift-sheet';
import { LibrarySheet } from '@/src/components/library-sheet';
import { PrimaryButton } from '@/src/components/primary-button';
import { ReadingEmptyState } from '@/src/components/reading-empty-state';
import { DECOR_PREVIEWS } from '@/src/components/room/room-decor-assets';
import { ScreenHeader } from '@/src/components/screen-header';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import { STICKER_ASSETS } from '@/src/components/sticker-assets';
import { StickerRow } from '@/src/components/sticker-picker';
import { refreshStickerCatalog } from '@/src/services/sticker-catalog';
import { useLibraryStore } from '@/src/store/library-store';
import { radii, typography } from '@/src/theme';
import {
  DECOR_MODELS,
  DECOR_UTILITIES,
  decorModel,
  decorUtility,
  ownsDecor,
  type DecorModel,
  type DecorUtility,
} from '@/src/types/room-decor';
import {
  evaluateMilestones,
  getMilestoneProgress,
  isMilestoneOptionOwned,
  READING_MILESTONES,
  type MilestoneId,
  type MilestoneOption,
} from '@/src/utils/reading-milestones';
import { hexToRgba } from '@/src/utils/book-details-palette';
import {
  GENRES,
  getPackCost,
  getStickerProgress,
  getStickerRedemptionPlan,
  matchesReaderGenres,
  STARTER_STICKER_PACK_ID,
  STICKER_PACKS,
  type Genre,
  type StickerPack,
} from '@/src/utils/sticker-rewards';

const FRAME_PREVIEW = require('@/assets/room-previews/frame.webp');

type ScreenTab = 'milestones' | 'stickers' | 'decor';
type OwnershipFilter = 'all' | 'unlocked' | 'locked';

const TABS = [
  { id: 'milestones', label: 'Marcos' },
  { id: 'stickers', label: 'Stickers' },
  { id: 'decor', label: 'Sala 3D' },
] as const;

const FILTER_LABELS: Record<OwnershipFilter, string> = {
  all: 'Todos',
  unlocked: 'Liberados',
  locked: 'Bloqueados',
};

const DECOR_FILTER_LABELS: Record<OwnershipFilter, string> = {
  all: 'Todas',
  unlocked: 'Liberadas',
  locked: 'Bloqueadas',
};

function formatGenreNames(genres: Genre[]): string {
  const names = genres.map((genre) => GENRES[genre]);
  if (names.length <= 1) return names[0] ?? 'Geral';
  return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
}

function formatShortDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');
}

function choiceCountLabel(count: number): string {
  return count === 1 ? '1 escolha livre' : `${count} escolhas livres`;
}

function placementDescription(placement: DecorModel['placement']): string {
  if (placement === 'wall') return 'Peça para pendurar na parede da sua sala.';
  if (placement === 'support') return 'Peça para apoiar em mesas, estantes ou no pedestal.';
  return 'Peça para posicionar no chão da sua sala.';
}

const MILESTONE_SHORT_GOALS: Record<string, string> = {
  first_session: 'Primeira sessão',
  reading_days_3: '3 dias de leitura',
  memories_3: '3 memórias no Diário',
  annual_goal: 'Meta anual',
};

function resolveMilestoneWorldTone(milestoneId: MilestoneId, night: boolean, option?: MilestoneOption) {
  if (option?.kind === 'decoration') {
    const model = decorModel(option.targetId);
    if (model) return resolveWorldTone(resolveDecorWorld(model.collection, model.genres), night);
  }
  if (option?.kind === 'sticker_pack') {
    const pack = STICKER_PACKS.find((item) => item.id === option.targetId);
    if (pack) return resolveWorldTone(resolveStickerPackWorld(pack.id, pack.genres), night);
  }
  const fallbackId =
    milestoneId === 'first_session'
      ? 'mare-mitologica'
      : milestoneId === 'reading_days_3'
        ? 'mare-mitologica'
        : milestoneId === 'memories_3'
          ? 'estudo-encantado'
          : 'observatory';
  return resolveWorldTone(getCelebrationWorld(fallbackId), night);
}

function safeRgba(color: string, alpha: number, fallback: string) {
  return /^#[\da-f]{6}$/i.test(color) ? hexToRgba(color, alpha) : fallback;
}

function MilestoneOptionThumb({
  option,
  size = 40,
  muted = false,
}: {
  option: MilestoneOption;
  size?: number;
  muted?: boolean;
}) {
  const opacityStyle = muted ? { opacity: 0.68 } : undefined;
  if (option.kind === 'decoration') {
    const src = DECOR_PREVIEWS[option.targetId];
    return src ? (
      <Image
        source={src}
        contentFit="contain"
        style={[{ width: size, height: size }, opacityStyle]}
        accessible={false}
      />
    ) : null;
  }
  const pack = STICKER_PACKS.find((item) => item.id === option.targetId);
  const firstSticker = pack?.stickers[0];
  const src = firstSticker ? STICKER_ASSETS[firstSticker.id] : undefined;
  return src ? (
    <Image
      source={src}
      contentFit="contain"
      style={[{ width: size * 0.9, height: size * 0.9 }, opacityStyle]}
      accessible={false}
    />
  ) : null;
}

export default function StickerRewardsScreen() {
  const { colors, darkTheme, isNight: night } = useAppTheme();
  const params = useLocalSearchParams<{ tab?: string }>();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const books = useLibraryStore((state) => state.books);
  const readingSessions = useLibraryStore((state) => state.readingSessions);
  const readingDays = useLibraryStore((state) => state.readingDays);
  const annualGoal = useLibraryStore((state) => state.profile.annualGoal);
  const onboardingFrameUnlocked = useLibraryStore((state) => state.onboardingFrameUnlocked);
  const claimedMilestones = useLibraryStore((state) => state.claimedMilestones);
  const rewards = useLibraryStore((state) => state.stickerRewards);
  const redemptions = useLibraryStore((state) => state.stickerRedemptions);
  const redeemStickerPack = useLibraryStore((state) => state.redeemStickerPack);
  const redeemRoomDecor = useLibraryStore((state) => state.redeemRoomDecor);
  const openMilestone = useMilestonePrompt((state) => state.openMilestone);

  const initialTab: ScreenTab =
    params.tab === 'stickers' || params.tab === 'decor' || params.tab === 'milestones'
      ? params.tab
      : 'milestones';

  const [tab, setTab] = useState<ScreenTab>(initialTab);
  const [showGift, setShowGift] = useState(false);

  // Stickers filters & sheet state
  const [packFilter, setPackFilter] = useState<OwnershipFilter>('all');
  const [genreFilter, setGenreFilter] = useState<Genre | null>(null);
  const [selectedPackId, setSelectedPackId] = useState<string>();
  const [celebratingPack, setCelebratingPack] = useState<StickerPack>();
  const pendingPackRef = useRef<StickerPack | undefined>(undefined);
  const [packError, setPackError] = useState('');
  const [packs, setPacks] = useState(STICKER_PACKS);

  // 3D Decor filters & sheet state
  const [decorFilter, setDecorFilter] = useState<OwnershipFilter>('all');
  const [utilityFilter, setUtilityFilter] = useState<DecorUtility | null>(null);
  const [selectedDecorId, setSelectedDecorId] = useState<string>();
  const [celebratingDecor, setCelebratingDecor] = useState<DecorModel>();
  const pendingDecorRef = useRef<DecorModel | undefined>(undefined);
  const [decorError, setDecorError] = useState('');

  useEffect(() => {
    let active = true;
    void refreshStickerCatalog().then((catalog) => {
      if (active) setPacks(catalog);
    });
    return () => {
      active = false;
    };
  }, []);

  // Android safe handoff from sheet close -> reveal animation
  const flushPendingPack = useCallback(() => {
    const next = pendingPackRef.current;
    if (!next) return;
    pendingPackRef.current = undefined;
    setCelebratingPack(next);
  }, []);

  const flushPendingDecor = useCallback(() => {
    const next = pendingDecorRef.current;
    if (!next) return;
    pendingDecorRef.current = undefined;
    setCelebratingDecor(next);
  }, []);

  useEffect(() => {
    if (selectedPackId || Platform.OS === 'ios' || !pendingPackRef.current) return;
    const frame = requestAnimationFrame(flushPendingPack);
    return () => cancelAnimationFrame(frame);
  }, [flushPendingPack, selectedPackId]);

  useEffect(() => {
    if (selectedDecorId || Platform.OS === 'ios' || !pendingDecorRef.current) return;
    const frame = requestAnimationFrame(flushPendingDecor);
    return () => cancelAnimationFrame(frame);
  }, [flushPendingDecor, selectedDecorId]);

  const bg = night ? darkTheme.bg : colors.cream;
  const ink = night ? darkTheme.text : colors.ink;
  const muted = night ? darkTheme.textMuted : colors.muted;
  const surface = night ? darkTheme.surface : colors.paper;
  const wash = night ? darkTheme.surfaceElevated : colors.softFill;
  const border = night ? darkTheme.border : colors.line;
  const subtleBorder = night ? darkTheme.border : colors.lineSubtle;
  const accent = night ? darkTheme.selectionText : colors.sageDark;
  const dangerColor = night ? darkTheme.danger : colors.danger;

  const progress = useMemo(
    () => getStickerProgress(rewards, redemptions, packs),
    [rewards, redemptions, packs],
  );
  const { unlockedPackIds, creditBalance } = progress;

  // Milestones evaluation
  const milestoneSummary = useMemo(
    () =>
      evaluateMilestones({
        books,
        readingSessions,
        readingDays,
        annualGoal,
        claimedMilestones,
      }),
    [annualGoal, books, claimedMilestones, readingDays, readingSessions],
  );
  const totalMilestonesCount = READING_MILESTONES.length + 1;
  const completedMilestonesCount =
    milestoneSummary.claimed.length + (onboardingFrameUnlocked ? 1 : 0);

  // Single focal milestone ID (first ready-to-claim, else first upcoming) — never duplicated
  const focalMilestoneId = useMemo(() => {
    if (milestoneSummary.nextPending) return milestoneSummary.nextPending.id;
    return READING_MILESTONES.find((item) => !claimedMilestones[item.id])?.id;
  }, [claimedMilestones, milestoneSummary.nextPending]);

  // Stickers memos
  const { totalStickers, unlockedStickers } = useMemo(() => {
    let total = 0;
    let unlocked = 0;
    for (const pack of packs) {
      total += pack.stickers.length;
      if (unlockedPackIds.has(pack.id)) unlocked += pack.stickers.length;
    }
    return { totalStickers: total, unlockedStickers: unlocked };
  }, [packs, unlockedPackIds]);

  const packPlans = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getStickerRedemptionPlan>>();
    for (const pack of packs) {
      if (pack.campaign || unlockedPackIds.has(pack.id) || pack.id === STARTER_STICKER_PACK_ID) {
        continue;
      }
      map.set(pack.id, getStickerRedemptionPlan(pack, rewards, redemptions));
    }
    return map;
  }, [packs, unlockedPackIds, rewards, redemptions]);

  const availableGenres = useMemo(() => {
    const list: Genre[] = [];
    for (const pack of packs) {
      for (const genre of pack.genres) {
        if (!list.includes(genre)) list.push(genre);
      }
    }
    return list;
  }, [packs]);

  const packFilterMenuActions = useMemo<MenuAction[]>(
    () => [
      {
        id: 'status-group',
        title: 'Exibir',
        displayInline: true,
        subactions: (['all', 'unlocked', 'locked'] as const).map((status) => ({
          id: `status:${status}`,
          title: FILTER_LABELS[status],
          state: packFilter === status && !genreFilter ? 'on' : 'off',
        })),
      },
      {
        id: 'genre-group',
        title: 'Por gênero',
        displayInline: true,
        subactions: availableGenres.map((genre) => ({
          id: `genre:${genre}`,
          title: GENRES[genre],
          state: genreFilter === genre ? 'on' : 'off',
        })),
      },
    ],
    [availableGenres, genreFilter, packFilter],
  );

  const handlePackFilterAction = (eventId: string) => {
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
    if (eventId.startsWith('status:')) {
      setPackFilter(eventId.slice('status:'.length) as OwnershipFilter);
      setGenreFilter(null);
      return;
    }
    if (eventId.startsWith('genre:')) {
      const next = eventId.slice('genre:'.length) as Genre;
      setPackFilter('all');
      setGenreFilter((prev) => (prev === next ? null : next));
    }
  };

  const activePackFilterLabel = genreFilter ? GENRES[genreFilter] : FILTER_LABELS[packFilter];
  const hasActivePackFilter = Boolean(genreFilter || packFilter !== 'all');

  const filteredPacks = useMemo(
    () =>
      packs
        .filter((pack) => {
          const isUnlocked = unlockedPackIds.has(pack.id);
          if (packFilter === 'unlocked' && !isUnlocked) return false;
          if (packFilter === 'locked' && isUnlocked) return false;
          if (genreFilter && !pack.genres.includes(genreFilter)) return false;
          return true;
        })
        .sort((a, b) => {
          const aCampaign = Number(Boolean(a.campaign));
          const bCampaign = Number(Boolean(b.campaign));
          if (bCampaign !== aCampaign) return bCampaign - aCampaign;
          const aReady = Number(Boolean(packPlans.get(a.id)?.complete));
          const bReady = Number(Boolean(packPlans.get(b.id)?.complete));
          return bReady - aReady;
        }),
    [packs, unlockedPackIds, packFilter, genreFilter, packPlans],
  );

  const readerGenres = useMemo(
    () => rewards.flatMap((reward) => reward.genres),
    [rewards],
  );

  // 3D Decor collectibles memos (unlockable + seasonal; free default supports stay in room editor)
  const collectibleDecors = useMemo(
    () => DECOR_MODELS.filter((model) => model.cost > 0 || Boolean(model.campaign)),
    [],
  );

  const unlockedDecorCount = useMemo(
    () => collectibleDecors.filter((model) => ownsDecor(model.id, redemptions)).length,
    [collectibleDecors, redemptions],
  );

  const decorFilterMenuActions = useMemo<MenuAction[]>(
    () => [
      {
        id: 'decor-status',
        title: 'Exibir',
        displayInline: true,
        subactions: (['all', 'unlocked', 'locked'] as const).map((status) => ({
          id: `status:${status}`,
          title: DECOR_FILTER_LABELS[status],
          state: decorFilter === status && !utilityFilter ? 'on' : 'off',
        })),
      },
      {
        id: 'decor-utility',
        title: 'Por lugar na sala',
        displayInline: true,
        subactions: (Object.keys(DECOR_UTILITIES) as DecorUtility[]).map((utility) => ({
          id: `utility:${utility}`,
          title: DECOR_UTILITIES[utility],
          state: utilityFilter === utility ? 'on' : 'off',
        })),
      },
    ],
    [decorFilter, utilityFilter],
  );

  const handleDecorFilterAction = (eventId: string) => {
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
    if (eventId.startsWith('status:')) {
      setDecorFilter(eventId.slice('status:'.length) as OwnershipFilter);
      setUtilityFilter(null);
      return;
    }
    if (eventId.startsWith('utility:')) {
      const next = eventId.slice('utility:'.length) as DecorUtility;
      setDecorFilter('all');
      setUtilityFilter((prev) => (prev === next ? null : next));
    }
  };

  const activeDecorFilterLabel = utilityFilter
    ? DECOR_UTILITIES[utilityFilter]
    : DECOR_FILTER_LABELS[decorFilter];
  const hasActiveDecorFilter = Boolean(utilityFilter || decorFilter !== 'all');

  const filteredDecors = useMemo(
    () =>
      collectibleDecors
        .filter((model) => {
          const owned = ownsDecor(model.id, redemptions);
          if (decorFilter === 'unlocked' && !owned) return false;
          if (decorFilter === 'locked' && owned) return false;
          if (utilityFilter && decorUtility(model) !== utilityFilter) return false;
          return true;
        })
        .sort((a, b) => {
          const aOwned = Number(ownsDecor(a.id, redemptions));
          const bOwned = Number(ownsDecor(b.id, redemptions));
          if (aOwned !== bOwned) return aOwned - bOwned; // show unlockable first when browsing
          const aMatch = Number(matchesReaderGenres(a.genres, readerGenres));
          const bMatch = Number(matchesReaderGenres(b.genres, readerGenres));
          return bMatch - aMatch;
        }),
    [collectibleDecors, decorFilter, readerGenres, redemptions, utilityFilter],
  );

  // Active sheet targets
  const selectedPack = packs.find((pack) => pack.id === selectedPackId);
  const selectedPackUnlocked = Boolean(selectedPack && unlockedPackIds.has(selectedPack.id));
  const selectedPackPlan =
    selectedPack && !selectedPackUnlocked
      ? getStickerRedemptionPlan(selectedPack, rewards, redemptions)
      : undefined;

  const selectedDecor = selectedDecorId ? decorModel(selectedDecorId) : undefined;
  const selectedDecorOwned = Boolean(selectedDecor && ownsDecor(selectedDecor.id, redemptions));
  const selectedDecorPlan =
    selectedDecor && !selectedDecorOwned && !selectedDecor.campaign
      ? getStickerRedemptionPlan(selectedDecor, rewards, redemptions)
      : undefined;

  const handleRedeemPack = () => {
    if (!selectedPack || selectedPackUnlocked || !selectedPackPlan?.complete) return;
    setPackError('');
    if (redeemStickerPack(selectedPack.id)) {
      pendingPackRef.current = selectedPack;
      setSelectedPackId(undefined);
      return;
    }
    setPackError('Seu saldo mudou. Confira suas escolhas e tente novamente.');
  };

  const handleRedeemDecor = () => {
    if (!selectedDecor || selectedDecorOwned || !selectedDecorPlan?.complete) return;
    setDecorError('');
    if (redeemRoomDecor(selectedDecor.id)) {
      pendingDecorRef.current = selectedDecor;
      setSelectedDecorId(undefined);
      return;
    }
    setDecorError('Seu saldo mudou. Confira suas escolhas e tente novamente.');
  };

  const openCredits = () => {
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
    router.push('/sticker-credits');
  };

  return (
    <View style={[styles.screen, { backgroundColor: bg }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style={night ? 'light' : 'dark'} />

      <ScreenHeader
        title="Mimos"
        isNight={night}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'))}
        rightWidth={64}
        right={(
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${choiceCountLabel(creditBalance.total)}. Ver histórico de escolhas.`}
            onPress={openCredits}
            style={({ pressed }) => [
              styles.creditButton,
              { backgroundColor: surface, borderColor: border },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="ticket-outline" size={15} color={accent} accessible={false} />
            <Text style={[styles.creditCount, { color: ink }]}>
              {creditBalance.total > 99 ? '99+' : creditBalance.total}
            </Text>
          </Pressable>
        )}
      />

      <SegmentedTabs
        items={TABS}
        selected={tab}
        onSelect={(value) => setTab(value as ScreenTab)}
        isNight={night}
        style={{ marginHorizontal: 20, marginBottom: 8 }}
      />

      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 24) + 28 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View
          key={tab}
          entering={FadeIn.duration(110).reduceMotion(ReduceMotion.System)}
          style={styles.stage}
        >
          {/* TAB 1: MARCOS (minimalista, sem caixas aninhadas e sem duplicação) */}
          {tab === 'milestones' ? (
            <>
              <View style={styles.milestonesTopBar}>
                <Text style={[styles.milestonesCount, { color: ink }]}>
                  {completedMilestonesCount} de {totalMilestonesCount} marcos
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={openCredits}
                  style={({ pressed }) => [styles.milestonesCreditsLink, pressed && styles.pressed]}
                >
                  <Text style={[styles.milestonesCreditsText, { color: accent }]}>
                    {creditBalance.total > 0
                      ? choiceCountLabel(creditBalance.total)
                      : 'Ver escolhas'}
                  </Text>
                  <Ionicons name="chevron-forward" size={14} color={accent} accessible={false} />
                </Pressable>
              </View>

              <View style={styles.milestonesList}>
                {/* Marco 1 · Boas-vindas (Quadro na parede) */}
                <View style={[styles.compactRow, { borderBottomColor: subtleBorder }]}>
                  <Image
                    source={FRAME_PREVIEW}
                    contentFit="contain"
                    style={[
                      styles.compactArt,
                      !onboardingFrameUnlocked && styles.mutedArt,
                    ]}
                    accessible={false}
                  />
                  <View style={styles.compactCopy}>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.compactTitle,
                        { color: onboardingFrameUnlocked ? ink : muted },
                      ]}
                    >
                      Quadro na parede
                    </Text>
                    <Text numberOfLines={1} style={[styles.compactSub, { color: muted }]}>
                      {onboardingFrameUnlocked ? 'Boas-vindas' : 'Ao concluir a apresentação'}
                    </Text>
                  </View>
                  {onboardingFrameUnlocked ? (
                    <Ionicons name="checkmark" size={17} color={accent} accessible={false} />
                  ) : null}
                </View>

                {/* Marcos 2 a 5 — cada um aparece uma única vez */}
                {READING_MILESTONES.map((milestone, idx) => {
                  const isLast = idx === READING_MILESTONES.length - 1;
                  const claimed = claimedMilestones[milestone.id];
                  const isReady =
                    !claimed && milestoneSummary.pending.some((item) => item.id === milestone.id);
                  const isFocal = !claimed && (isReady || focalMilestoneId === milestone.id);
                  const detail = getMilestoneProgress(milestone.id, {
                    books,
                    readingSessions,
                    readingDays,
                    annualGoal,
                  });
                  const bothOwned = milestone.options.every((opt) =>
                    isMilestoneOptionOwned(opt, rewards, redemptions),
                  );
                  const chosenOption = claimed
                    ? milestone.options.find((opt) => opt.id === claimed.choiceId)
                    : undefined;
                  const goalName = MILESTONE_SHORT_GOALS[milestone.id] ?? milestone.title;

                  // Active or Ready milestone: bespoke thematic warm paper card
                  if (isFocal) {
                    const cardTone = resolveMilestoneWorldTone(milestone.id, night, milestone.options[0]);
                    const cardWidth = Math.min(width - 40, 580);
                    const glowColor = safeRgba(
                      cardTone.secondaryAccent || cardTone.accent,
                      night ? 0.22 : 0.18,
                      cardTone.glow,
                    );
                    const tintBg = safeRgba(
                      cardTone.stageBg,
                      night ? 0.45 : 0.62,
                      surface,
                    );

                    return (
                      <View
                        key={milestone.id}
                        style={[
                          styles.activeCard,
                          {
                            backgroundColor: surface,
                            borderColor: isReady
                              ? cardTone.accent
                              : safeRgba(cardTone.accent, night ? 0.34 : 0.24, subtleBorder),
                            borderWidth: isReady ? 1.5 : StyleSheet.hairlineWidth,
                          },
                        ]}
                      >
                        {/* Soft thematic atmospheric wash behind the bare illustrations */}
                        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: tintBg, opacity: night ? 0.36 : 0.48 }]} />
                        <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
                          <Circle c={vec(cardWidth * 0.5, 118)} r={126}>
                            <RadialGradient
                              c={vec(cardWidth * 0.5, 118)}
                              r={126}
                              colors={[glowColor, 'rgba(0,0,0,0)']}
                              positions={[0, 1]}
                            />
                          </Circle>
                        </Canvas>

                        <View style={styles.activeHead}>
                          <Text style={[styles.activeTitle, { color: ink }]}>{goalName}</Text>
                          {isReady ? (
                            <Text style={[styles.activeStatus, { color: cardTone.accent }]}>Pronto</Text>
                          ) : detail.needsGoal ? (
                            <Pressable
                              accessibilityRole="button"
                              onPress={() => {
                                if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                                router.push('/reading-goals');
                              }}
                              style={({ pressed }) => [styles.goalTap, pressed && styles.pressed]}
                            >
                              <Text style={[styles.activeStatus, { color: cardTone.accent }]}>
                                Definir meta
                              </Text>
                              <Ionicons name="chevron-forward" size={14} color={cardTone.accent} accessible={false} />
                            </Pressable>
                          ) : (
                            <Text style={[styles.activeFraction, { color: cardTone.accent }]}>
                              {detail.label}
                            </Text>
                          )}
                        </View>

                        {bothOwned ? (
                          <Text style={[styles.activeNote, { color: muted }]}>
                            Você já tem estas duas peças — este marco libera +1 escolha livre.
                          </Text>
                        ) : (
                          <View style={styles.activeDuo}>
                            {milestone.options.map((option) => (
                              <View key={option.id} style={styles.activeOption}>
                                <MilestoneOptionThumb option={option} size={68} />
                                <Text numberOfLines={2} style={[styles.activeOptionName, { color: ink }]}>
                                  {option.title}
                                </Text>
                              </View>
                            ))}
                          </View>
                        )}

                        {isReady ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Escolher presente do marco ${milestone.title}`}
                            onPress={() => {
                              if (process.env.EXPO_OS === 'ios') {
                                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                              }
                              openMilestone(milestone.id);
                            }}
                            style={({ pressed }) => [
                              styles.thematicClaimBtn,
                              { backgroundColor: cardTone.actionBg },
                              pressed && styles.pressed,
                            ]}
                          >
                            <Text style={[styles.thematicClaimLabel, { color: cardTone.actionText }]}>
                              {bothOwned ? 'Receber +1 escolha livre' : 'Escolher presente'}
                            </Text>
                          </Pressable>
                        ) : !detail.needsGoal ? (
                          <View
                            style={[
                              styles.thinTrack,
                              { backgroundColor: safeRgba(cardTone.accent, night ? 0.2 : 0.16, wash) },
                            ]}
                          >
                            <View
                              style={[
                                styles.thinFill,
                                {
                                  backgroundColor: cardTone.accent,
                                  width: `${Math.round(Math.max(0.06, Math.min(1, detail.ratio)) * 100)}%`,
                                },
                              ]}
                            />
                          </View>
                        ) : null}
                      </View>
                    );
                  }

                  // Completed milestone: quiet single line with bare chosen art & world accent check
                  if (claimed) {
                    const dateStr = formatShortDate(claimed.date);
                    const doneTone = resolveMilestoneWorldTone(milestone.id, night, chosenOption);
                    return (
                      <View
                        key={milestone.id}
                        style={[
                          styles.compactRow,
                          !isLast && { borderBottomColor: subtleBorder },
                          isLast && styles.compactRowLast,
                        ]}
                      >
                        <View style={styles.compactArtSlot}>
                          {chosenOption ? (
                            <MilestoneOptionThumb option={chosenOption} size={42} />
                          ) : (
                            <Ionicons name="gift-outline" size={20} color={doneTone.accent} accessible={false} />
                          )}
                        </View>
                        <View style={styles.compactCopy}>
                          <Text numberOfLines={1} style={[styles.compactTitleEditorial, { color: ink }]}>
                            {claimed.kind === 'bonus_choice'
                              ? '+1 escolha livre'
                              : chosenOption?.title ?? goalName}
                          </Text>
                          <Text numberOfLines={1} style={[styles.compactSub, { color: muted }]}>
                            {dateStr ? `${goalName} · ${dateStr}` : goalName}
                          </Text>
                        </View>
                        <Ionicons name="checkmark" size={17} color={doneTone.accent} accessible={false} />
                      </View>
                    );
                  }

                  // Upcoming milestone: quiet single line with bare miniature previews
                  const upcomingInner = (
                    <>
                      <View style={styles.compactCopy}>
                        <Text numberOfLines={1} style={[styles.compactTitle, { color: muted }]}>
                          {goalName}
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.compactSub,
                            { color: detail.needsGoal ? accent : muted },
                          ]}
                        >
                          {detail.needsGoal ? 'Definir meta anual' : detail.label}
                        </Text>
                      </View>
                      <View style={styles.upcomingPair}>
                        <MilestoneOptionThumb option={milestone.options[0]} size={30} muted />
                        <MilestoneOptionThumb option={milestone.options[1]} size={30} muted />
                      </View>
                    </>
                  );

                  if (detail.needsGoal) {
                    return (
                      <Pressable
                        key={milestone.id}
                        accessibilityRole="button"
                        onPress={() => {
                          if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                          router.push('/reading-goals');
                        }}
                        style={({ pressed }) => [
                          styles.compactRow,
                          !isLast && { borderBottomColor: subtleBorder },
                          isLast && styles.compactRowLast,
                          pressed && styles.pressed,
                        ]}
                      >
                        {upcomingInner}
                      </Pressable>
                    );
                  }

                  return (
                    <View
                      key={milestone.id}
                      style={[
                        styles.compactRow,
                        !isLast && { borderBottomColor: subtleBorder },
                        isLast && styles.compactRowLast,
                      ]}
                    >
                      {upcomingInner}
                    </View>
                  );
                })}
              </View>
            </>
          ) : null}

          {/* TAB 2: STICKERS */}
          {tab === 'stickers' ? (
            <>
              <PendingMilestoneBanner night={night} />

              <View style={styles.toolbar}>
                <Text style={[styles.toolbarCount, { color: muted }]}>
                  {unlockedStickers} de {totalStickers} stickers
                </Text>

                <MenuView
                  title="Filtrar coleção"
                  colorScheme={night ? 'dark' : 'light'}
                  actions={packFilterMenuActions}
                  onPressAction={({ nativeEvent }) => handlePackFilterAction(nativeEvent.event)}
                >
                  <View
                    accessible
                    accessibilityRole="button"
                    accessibilityLabel={`Filtrar stickers: ${activePackFilterLabel}`}
                    style={styles.filterTrigger}
                  >
                    <Text
                      style={[
                        styles.filterTriggerText,
                        { color: hasActivePackFilter ? accent : muted },
                      ]}
                    >
                      {activePackFilterLabel}
                    </Text>
                    <Ionicons
                      name="chevron-down"
                      size={14}
                      color={hasActivePackFilter ? accent : muted}
                      accessible={false}
                    />
                  </View>
                </MenuView>
              </View>

              {filteredPacks.length === 0 ? (
                <ReadingEmptyState
                  isNight={night}
                  compact
                  emblemIcon="albums-outline"
                  title={
                    packFilter === 'locked'
                      ? 'Coleção completa'
                      : packFilter === 'unlocked'
                        ? 'Nenhum conjunto liberado'
                        : 'Nenhum conjunto encontrado'
                  }
                  description={
                    genreFilter
                      ? `Não há conjuntos nesta seleção para ${GENRES[genreFilter]}.`
                      : packFilter === 'locked'
                        ? 'Você já desbloqueou todos os conjuntos disponíveis.'
                        : 'Conclua leituras para ganhar escolhas livres e liberar novos stickers.'
                  }
                  label={hasActivePackFilter ? 'Ver todos' : undefined}
                  onPress={
                    hasActivePackFilter
                      ? () => {
                          if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                          setPackFilter('all');
                          setGenreFilter(null);
                        }
                      : undefined
                  }
                />
              ) : (
                <View style={styles.packList}>
                  {filteredPacks.map((pack) => {
                    const isStarter = pack.id === STARTER_STICKER_PACK_ID;
                    const isUnlocked = unlockedPackIds.has(pack.id);
                    const cost = getPackCost(pack);
                    const plan = packPlans.get(pack.id);
                    const canRedeem = Boolean(plan?.complete);
                    const genreTag = pack.campaign ? 'Natal' : formatGenreNames(pack.genres);

                    return (
                      <Pressable
                        key={pack.id}
                        accessibilityRole="button"
                        accessibilityLabel={`${pack.name}, ${pack.stickers.length} stickers`}
                        onPress={() => {
                          if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                          if (pack.campaign) {
                            setShowGift(true);
                            return;
                          }
                          setPackError('');
                          setSelectedPackId(pack.id);
                        }}
                        style={({ pressed }) => [styles.packSection, pressed && styles.pressed]}
                      >
                        <View style={styles.packHeading}>
                          <View style={styles.packTitleCol}>
                            <Text numberOfLines={1} style={[styles.packName, { color: ink }]}>
                              {pack.name}
                            </Text>
                            <Text numberOfLines={1} style={[styles.packMeta, { color: muted }]}>
                              {genreTag} · {pack.stickers.length} stickers
                            </Text>
                          </View>

                          {isUnlocked ? (
                            <Ionicons name="checkmark" size={17} color={accent} accessible={false} />
                          ) : pack.campaign ? (
                            <View style={styles.cueRow}>
                              <Text style={[styles.cueText, { color: accent }]}>Presente</Text>
                              <Ionicons name="chevron-forward" size={14} color={accent} accessible={false} />
                            </View>
                          ) : canRedeem ? (
                            <View style={styles.cueRow}>
                              <Text style={[styles.cueText, { color: accent }]}>Liberar</Text>
                              <Ionicons name="chevron-forward" size={14} color={accent} accessible={false} />
                            </View>
                          ) : (
                            <View style={styles.cueRow}>
                              <Ionicons name="lock-closed-outline" size={13} color={muted} accessible={false} />
                              {!isStarter ? (
                                <Text style={[styles.lockCost, { color: muted }]}>
                                  {cost} escolha
                                </Text>
                              ) : null}
                            </View>
                          )}
                        </View>

                        <View
                          style={[
                            styles.stickerSheet,
                            { backgroundColor: surface, borderColor: subtleBorder },
                            !pack.campaign && !isUnlocked && !canRedeem && styles.dimmedCard,
                          ]}
                        >
                          <StickerRow
                            ids={pack.stickers.map((sticker) => sticker.id)}
                            size={50}
                            gap={12}
                            scrapbook
                          />
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </>
          ) : null}

          {/* TAB 3: SALA 3D */}
          {tab === 'decor' ? (
            <>
              <PendingMilestoneBanner night={night} />

              <View style={styles.toolbar}>
                <Text style={[styles.toolbarCount, { color: muted }]}>
                  {unlockedDecorCount} de {collectibleDecors.length} peças
                </Text>

                <MenuView
                  title="Filtrar peças da sala"
                  colorScheme={night ? 'dark' : 'light'}
                  actions={decorFilterMenuActions}
                  onPressAction={({ nativeEvent }) => handleDecorFilterAction(nativeEvent.event)}
                >
                  <View
                    accessible
                    accessibilityRole="button"
                    accessibilityLabel={`Filtrar peças da sala: ${activeDecorFilterLabel}`}
                    style={styles.filterTrigger}
                  >
                    <Text
                      style={[
                        styles.filterTriggerText,
                        { color: hasActiveDecorFilter ? accent : muted },
                      ]}
                    >
                      {activeDecorFilterLabel}
                    </Text>
                    <Ionicons
                      name="chevron-down"
                      size={14}
                      color={hasActiveDecorFilter ? accent : muted}
                      accessible={false}
                    />
                  </View>
                </MenuView>
              </View>

              {filteredDecors.length === 0 ? (
                <ReadingEmptyState
                  isNight={night}
                  compact
                  emblemIcon="cube-outline"
                  title={
                    decorFilter === 'locked'
                      ? 'Todas as peças liberadas'
                      : decorFilter === 'unlocked'
                        ? 'Nenhuma peça liberada ainda'
                        : 'Nenhuma peça encontrada'
                  }
                  description={
                    utilityFilter
                      ? `Não há peças nesta seleção para ${DECOR_UTILITIES[utilityFilter].toLowerCase()}.`
                      : decorFilter === 'locked'
                        ? 'Você já desbloqueou todas as peças da sala.'
                        : 'Conclua leituras ou avance nos marcos para liberar peças para o seu cantinho.'
                  }
                  label={hasActiveDecorFilter ? 'Ver todas' : undefined}
                  onPress={
                    hasActiveDecorFilter
                      ? () => {
                          if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                          setDecorFilter('all');
                          setUtilityFilter(null);
                        }
                      : undefined
                  }
                />
              ) : (
                <View style={styles.decorGrid}>
                  {filteredDecors.map((model) => {
                    const owned = ownsDecor(model.id, redemptions);
                    const isCampaign = Boolean(model.campaign);
                    const canRedeem = !owned && !isCampaign && creditBalance.total >= 1;
                    const matches = !owned && !isCampaign && matchesReaderGenres(model.genres, readerGenres);
                    const preview = DECOR_PREVIEWS[model.id];

                    return (
                      <Pressable
                        key={model.id}
                        accessibilityRole="button"
                        accessibilityLabel={`${model.name}, ${model.collection}`}
                        onPress={() => {
                          if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                          if (isCampaign && !owned) {
                            setShowGift(true);
                            return;
                          }
                          setDecorError('');
                          setSelectedDecorId(model.id);
                        }}
                        style={({ pressed }) => [
                          styles.decorCard,
                          { backgroundColor: surface, borderColor: subtleBorder },
                          !owned && !canRedeem && !isCampaign && styles.dimmedCard,
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={styles.decorCardTop}>
                          <Text numberOfLines={1} style={[styles.decorCollection, { color: muted }]}>
                            {DECOR_UTILITIES[decorUtility(model)]}
                          </Text>
                          {owned ? (
                            <Ionicons name="checkmark" size={16} color={accent} accessible={false} />
                          ) : isCampaign ? (
                            <Ionicons name="gift-outline" size={15} color={accent} accessible={false} />
                          ) : canRedeem ? (
                            <Text style={[styles.decorReadyText, { color: accent }]}>Liberar</Text>
                          ) : (
                            <Ionicons name="lock-closed-outline" size={13} color={muted} accessible={false} />
                          )}
                        </View>

                        <View style={styles.decorThumbWrap}>
                          {preview ? (
                            <Image
                              source={preview}
                              contentFit="contain"
                              style={styles.decorThumb}
                              accessible={false}
                            />
                          ) : null}
                        </View>

                        <View style={styles.decorCopy}>
                          <Text numberOfLines={2} style={[styles.decorName, { color: ink }]}>
                            {model.name}
                          </Text>
                          <Text numberOfLines={1} style={[styles.decorSub, { color: matches ? accent : muted }]}>
                            {matches ? 'Combina com você' : model.collection}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </>
          ) : null}
        </Animated.View>
      </ScrollView>

      {/* STICKER PACK DETAIL SHEET */}
      <LibrarySheet
        visible={Boolean(selectedPack)}
        title={selectedPack?.name ?? ''}
        description={
          selectedPack
            ? `${formatGenreNames(selectedPack.genres)} · ${selectedPack.stickers.length} stickers`
            : undefined
        }
        height={Math.min(height * 0.72, 480)}
        backgroundColor={surface}
        textColor={ink}
        mutedColor={muted}
        onClose={() => {
          setSelectedPackId(undefined);
          setPackError('');
        }}
        onDismiss={flushPendingPack}
        footer={
          selectedPack ? (
            selectedPackUnlocked ? (
              <PrimaryButton
                label="Usar no Diário"
                isNight={night}
                onPress={() => {
                  setSelectedPackId(undefined);
                  router.navigate('/(tabs)/diary');
                }}
              />
            ) : selectedPackPlan?.complete ? (
              <PrimaryButton
                label="Liberar com 1 escolha"
                isNight={night}
                onPress={handleRedeemPack}
              />
            ) : (
              <PrimaryButton
                label="Ver meus marcos"
                isNight={night}
                onPress={() => {
                  setSelectedPackId(undefined);
                  setTab('milestones');
                }}
              />
            )
          ) : null
        }
      >
        {selectedPack ? (
          <View style={styles.sheetBody}>
            <View style={[styles.sheetShowcase, { backgroundColor: wash }]}>
              <StickerRow
                ids={selectedPack.stickers.map((sticker) => sticker.id)}
                size={60}
                gap={14}
                scrapbook
              />
            </View>

            {selectedPackUnlocked ? (
              <Text style={[styles.sheetCopy, { color: muted }]}>
                Este conjunto já está liberado e disponível nas suas anotações do Diário.
              </Text>
            ) : selectedPackPlan?.complete ? (
              <Text style={[styles.sheetCopy, { color: muted }]}>
                Usará 1 das suas {choiceCountLabel(creditBalance.total)}. Você libera todos os {selectedPack.stickers.length} stickers deste conjunto para sempre.
              </Text>
            ) : (
              <Text style={[styles.sheetCopy, { color: muted }]}>
                Você ainda não tem escolhas livres disponíveis. Conclua um livro para ganhar 1 escolha livre ou avance nos Marcos.
              </Text>
            )}

            {packError ? (
              <Text style={[styles.errorText, { color: dangerColor }]}>{packError}</Text>
            ) : null}
          </View>
        ) : null}
      </LibrarySheet>

      {/* 3D DECOR DETAIL SHEET */}
      <LibrarySheet
        visible={Boolean(selectedDecor)}
        title={selectedDecor?.name ?? ''}
        description={
          selectedDecor
            ? `${selectedDecor.collection} · ${DECOR_UTILITIES[decorUtility(selectedDecor)]}`
            : undefined
        }
        height={Math.min(height * 0.72, 480)}
        backgroundColor={surface}
        textColor={ink}
        mutedColor={muted}
        onClose={() => {
          setSelectedDecorId(undefined);
          setDecorError('');
        }}
        onDismiss={flushPendingDecor}
        footer={
          selectedDecor ? (
            selectedDecorOwned ? (
              <PrimaryButton
                label="Abrir sala 3D"
                isNight={night}
                onPress={() => {
                  setSelectedDecorId(undefined);
                  router.navigate('/(tabs)');
                }}
              />
            ) : selectedDecorPlan?.complete ? (
              <PrimaryButton
                label="Liberar com 1 escolha"
                isNight={night}
                onPress={handleRedeemDecor}
              />
            ) : (
              <PrimaryButton
                label="Ver meus marcos"
                isNight={night}
                onPress={() => {
                  setSelectedDecorId(undefined);
                  setTab('milestones');
                }}
              />
            )
          ) : null
        }
      >
        {selectedDecor ? (
          <View style={styles.sheetBody}>
            <View style={[styles.sheetShowcase, { backgroundColor: wash }]}>
              {DECOR_PREVIEWS[selectedDecor.id] ? (
                <Image
                  source={DECOR_PREVIEWS[selectedDecor.id]}
                  contentFit="contain"
                  style={styles.sheetDecorImage}
                  accessibilityLabel={selectedDecor.name}
                />
              ) : null}
            </View>

            <Text style={[styles.sheetCopy, { color: muted }]}>
              {selectedDecorOwned
                ? `${placementDescription(selectedDecor.placement)} Abra o editor da sala para posicioná-la.`
                : selectedDecorPlan?.complete
                  ? `${placementDescription(selectedDecor.placement)} Usará 1 das suas ${choiceCountLabel(creditBalance.total)}.`
                  : `${placementDescription(selectedDecor.placement)} Conclua um livro para ganhar 1 escolha livre ou avance nos Marcos.`}
            </Text>

            {decorError ? (
              <Text style={[styles.errorText, { color: dangerColor }]}>{decorError}</Text>
            ) : null}
          </View>
        ) : null}
      </LibrarySheet>

      <StickerPackUnlock
        pack={celebratingPack}
        isNight={night}
        onClose={() => setCelebratingPack(undefined)}
        onUseInDiary={() => {
          setCelebratingPack(undefined);
          router.navigate('/(tabs)/diary');
        }}
      />

      <DecorUnlock
        model={celebratingDecor}
        isNight={night}
        ownedCount={unlockedDecorCount}
        totalCount={collectibleDecors.length}
        onClose={() => setCelebratingDecor(undefined)}
        onPlace={() => {
          setCelebratingDecor(undefined);
          router.navigate('/(tabs)');
        }}
      />

      <ChristmasGiftSheet
        visible={showGift}
        night={night}
        onClose={() => setShowGift(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  creditButton: {
    minHeight: 36,
    paddingHorizontal: 11,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  creditCount: {
    fontSize: 13.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  content: {
    width: '100%',
    maxWidth: 620,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 14,
  },
  stage: {
    gap: 14,
  },
  milestonesTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 2,
  },
  milestonesCount: {
    fontFamily: typography.editorial,
    fontSize: 20,
    lineHeight: 26,
  },
  milestonesCreditsLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingVertical: 4,
  },
  milestonesCreditsText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  milestonesList: {
    gap: 2,
  },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  compactRowLast: {
    borderBottomWidth: 0,
  },
  compactArtSlot: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactArt: {
    width: 42,
    height: 42,
  },
  mutedArt: {
    opacity: 0.45,
  },
  compactCopy: {
    flex: 1,
    gap: 2,
  },
  compactTitle: {
    fontSize: 15.5,
    fontWeight: '500',
    lineHeight: 20,
  },
  compactTitleEditorial: {
    fontFamily: typography.editorial,
    fontSize: 17.5,
    lineHeight: 22,
  },
  compactSub: {
    fontSize: 13,
    lineHeight: 18,
  },
  upcomingPair: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  activeCard: {
    marginVertical: 10,
    borderRadius: 22,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 16,
    overflow: 'hidden',
  },
  thematicClaimBtn: {
    minHeight: 48,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  thematicClaimLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  activeHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
  },
  activeTitle: {
    fontFamily: typography.editorial,
    fontSize: 21,
    lineHeight: 27,
    flexShrink: 1,
  },
  activeFraction: {
    fontSize: 13,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  activeStatus: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  goalTap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  activeNote: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  activeDuo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-evenly',
    gap: 12,
    paddingVertical: 4,
  },
  activeOption: {
    flex: 1,
    alignItems: 'center',
    gap: 8,
  },
  activeOptionName: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 17,
    textAlign: 'center',
  },
  thinTrack: {
    height: 3.5,
    borderRadius: 999,
    overflow: 'hidden',
  },
  thinFill: {
    height: '100%',
    borderRadius: 999,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 32,
  },
  toolbarCount: {
    fontSize: 13,
    fontWeight: '500',
    flex: 1,
  },
  filterTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingLeft: 10,
  },
  filterTriggerText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  packList: {
    gap: 18,
  },
  packSection: {
    gap: 8,
  },
  packHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 2,
  },
  packTitleCol: {
    flex: 1,
    gap: 2,
  },
  packName: {
    fontFamily: typography.editorial,
    fontSize: 19,
    lineHeight: 24,
  },
  packMeta: {
    fontSize: 12.5,
  },
  cueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  cueText: {
    fontSize: 13,
    fontWeight: '600',
  },
  lockCost: {
    fontSize: 12,
    fontWeight: '500',
  },
  stickerSheet: {
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 14,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  dimmedCard: {
    opacity: 0.62,
  },
  decorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  decorCard: {
    width: '48%',
    maxWidth: '48.6%',
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 13,
    gap: 8,
  },
  decorCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  decorCollection: {
    fontSize: 11,
    fontWeight: '500',
    flex: 1,
  },
  decorReadyText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  decorThumbWrap: {
    height: 92,
    alignItems: 'center',
    justifyContent: 'center',
  },
  decorThumb: {
    width: 86,
    height: 86,
  },
  decorCopy: {
    gap: 2,
  },
  decorName: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 18,
  },
  decorSub: {
    fontSize: 11.5,
  },
  sheetBody: {
    gap: 14,
    paddingTop: 8,
  },
  sheetShowcase: {
    borderRadius: 20,
    borderCurve: 'continuous',
    paddingVertical: 20,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 148,
  },
  sheetDecorImage: {
    width: 136,
    height: 136,
  },
  sheetCopy: {
    fontSize: 14,
    lineHeight: 21,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '500',
  },
  pressed: {
    opacity: 0.72,
  },
});
