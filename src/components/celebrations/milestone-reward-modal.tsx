import { useAppTheme } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  Canvas,
  Circle,
  Group,
  Path,
  RadialGradient,
  Rect,
  Skia,
  vec,
} from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, usePathname } from 'expo-router';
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
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { DecorUnlock } from '@/src/components/celebrations/decor-unlock';
import { StickerPackUnlock } from '@/src/components/celebrations/sticker-pack-unlock';
import {
  getCelebrationWorld,
  resolveDecorWorld,
  resolveStickerPackWorld,
  resolveWorldTone,
  type WorldTone,
} from '@/src/components/celebrations/theme-worlds';
import { UnlockRevealStage } from '@/src/components/celebrations/unlock-reveal-stage';
import { DECOR_PREVIEWS } from '@/src/components/room/room-decor-assets';
import { STICKER_ASSETS } from '@/src/components/sticker-assets';
import { TransitionModal } from '@/src/components/transition-modal';
import { trackEvent } from '@/src/services/analytics';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, radii, typography } from '@/src/theme';
import { decorModel, type DecorModel } from '@/src/types/room-decor';
import { hexToRgba } from '@/src/utils/book-details-palette';
import {
  evaluateMilestones,
  isMilestoneOptionOwned,
  MILESTONE_BY_ID,
  shouldPromptMilestone,
  type MilestoneId,
  type MilestoneOption,
  type ReadingMilestone,
} from '@/src/utils/reading-milestones';
import { STICKER_PACKS, type StickerPack } from '@/src/utils/sticker-rewards';

export const useMilestonePrompt = create<{
  snoozed: boolean;
  manualMilestoneId?: MilestoneId;
  previewMilestoneId?: MilestoneId;
  previewForceBonus?: boolean;
  openMilestone: (id?: MilestoneId) => void;
  openPreview: (id: MilestoneId, forceBonus?: boolean) => void;
  closeManual: () => void;
  snooze: () => void;
}>((set) => ({
  snoozed: false,
  manualMilestoneId: undefined,
  previewMilestoneId: undefined,
  previewForceBonus: false,
  openMilestone: (id) => set({ snoozed: false, manualMilestoneId: id, previewMilestoneId: undefined, previewForceBonus: false }),
  openPreview: (id, forceBonus = false) => {
    if (!__DEV__) return;
    set({ previewMilestoneId: id, previewForceBonus: forceBonus, manualMilestoneId: undefined });
  },
  closeManual: () => set({ manualMilestoneId: undefined, previewMilestoneId: undefined, previewForceBonus: false }),
  snooze: () => set({ snoozed: true, manualMilestoneId: undefined, previewMilestoneId: undefined, previewForceBonus: false }),
}));

type CelebrationTarget =
  | { kind: 'decoration'; model: DecorModel; eyebrow: string; preview?: boolean }
  | { kind: 'sticker_pack'; pack: StickerPack; eyebrow: string; preview?: boolean }
  | { kind: 'bonus_choice'; milestone: ReadingMilestone; preview?: boolean };

const HEADER_HEIGHT = 158;
const HEADER_RAYS = 12;

function parseHex(hex: string): [number, number, number] | null {
  const clean = hex.trim();
  if (!/^#[\da-f]{6}$/i.test(clean)) return null;
  return [
    parseInt(clean.slice(1, 3), 16),
    parseInt(clean.slice(3, 5), 16),
    parseInt(clean.slice(5, 7), 16),
  ];
}

function mixHex(a: string, b: string, t: number): string {
  const rgbA = parseHex(a);
  const rgbB = parseHex(b);
  if (!rgbA || !rgbB) return a;
  const clamped = Math.max(0, Math.min(1, t));
  const toHex = (v: number) => Math.round(v).toString(16).padStart(2, '0');
  const r = rgbA[0] + (rgbB[0] - rgbA[0]) * clamped;
  const g = rgbA[1] + (rgbB[1] - rgbA[1]) * clamped;
  const bl = rgbA[2] + (rgbB[2] - rgbA[2]) * clamped;
  return `#${toHex(r)}${toHex(g)}${toHex(bl)}`;
}

function safeRgba(color: string, alpha: number, fallback: string) {
  return /^#[\da-f]{6}$/i.test(color) ? hexToRgba(color, alpha) : fallback;
}

function resolveOptionTone(option: MilestoneOption | undefined, milestoneId: MilestoneId, night: boolean): WorldTone {
  if (option?.kind === 'decoration') {
    const model = decorModel(option.targetId);
    if (model) {
      return resolveWorldTone(resolveDecorWorld(model.collection, model.genres), night);
    }
  }
  if (option?.kind === 'sticker_pack') {
    const pack = STICKER_PACKS.find((item) => item.id === option.targetId);
    if (pack) {
      return resolveWorldTone(resolveStickerPackWorld(pack.id, pack.genres), night);
    }
  }
  const fallbackWorldId =
    milestoneId === 'memories_3'
      ? 'estudo-encantado'
      : milestoneId === 'annual_goal'
        ? 'observatory'
        : milestoneId === 'reading_days_3'
          ? 'mare-mitologica'
          : 'teahouse';
  return resolveWorldTone(getCelebrationWorld(fallbackWorldId), night);
}

function buildHeaderSunburst(radius: number) {
  const path = Skia.Path.Make();
  const wedge = (Math.PI * 2) / (HEADER_RAYS * 2);
  for (let i = 0; i < HEADER_RAYS; i++) {
    const start = i * wedge * 2 - Math.PI / 2;
    const end = start + wedge;
    path.moveTo(0, 0);
    path.lineTo(Math.cos(start) * radius, Math.sin(start) * radius);
    path.lineTo(Math.cos(end) * radius, Math.sin(end) * radius);
    path.close();
  }
  return path;
}

function buildTinyStar(size: number) {
  const path = Skia.Path.Make();
  const inner = size * 0.34;
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4 - Math.PI / 2;
    const r = i % 2 === 0 ? size : inner;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) path.moveTo(x, y);
    else path.lineTo(x, y);
  }
  path.close();
  return path;
}

function ThematicDialogHeaderBackdrop({
  width,
  height,
  tone,
  night,
}: {
  width: number;
  height: number;
  tone: WorldTone;
  night: boolean;
}) {
  const sunburst = useMemo(() => buildHeaderSunburst(Math.max(width, height) * 1.1), [height, width]);
  const starLarge = useMemo(() => buildTinyStar(6.5), []);
  const starSmall = useMemo(() => buildTinyStar(4.5), []);

  const baseAccent = parseHex(tone.accent) ? tone.accent : '#536149';
  const secondary = parseHex(tone.secondaryAccent) ? tone.secondaryAccent : '#C4923E';
  const deepBg = mixHex(baseAccent, '#17120F', night ? 0.68 : 0.56);
  const glowColor = safeRgba(mixHex(secondary, '#FBE2A4', 0.5), 0.32, 'rgba(245, 210, 140, 0.3)');
  const rayColor = mixHex(secondary, '#F7D994', 0.45);
  const starColor = mixHex(secondary, '#FAF0D6', 0.65);

  const centerX = width * 0.5;
  const centerY = height * 1.08;

  return (
    <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Rect x={0} y={0} width={width} height={height} color={deepBg} />
      <Circle c={vec(centerX, centerY)} r={Math.max(width * 0.65, 220)}>
        <RadialGradient
          c={vec(centerX, centerY)}
          r={Math.max(width * 0.65, 220)}
          colors={[glowColor, 'rgba(0,0,0,0)']}
          positions={[0, 1]}
        />
      </Circle>
      <Group transform={[{ translateX: centerX }, { translateY: centerY }]} opacity={0.14}>
        <Path path={sunburst} color={rayColor} />
      </Group>
      <Group transform={[{ translateX: width - 54 }, { translateY: 66 }]} opacity={0.48}>
        <Path path={starLarge} color={starColor} />
      </Group>
      <Group transform={[{ translateX: width - 82 }, { translateY: 44 }]} opacity={0.32}>
        <Path path={starSmall} color={starColor} />
      </Group>
      <Group transform={[{ translateX: 28 }, { translateY: height - 22 }]} opacity={0.28}>
        <Path path={starSmall} color={starColor} />
      </Group>
    </Canvas>
  );
}

function OptionPreview({
  option,
  selected,
  glowColor,
}: {
  option: MilestoneOption;
  selected: boolean;
  glowColor: string;
}) {
  return (
    <View style={styles.previewStage}>
      <View
        pointerEvents="none"
        style={[
          styles.previewHalo,
          {
            backgroundColor: glowColor,
            opacity: selected ? 1 : 0.4,
            transform: [{ scale: selected ? 1.06 : 0.92 }],
          },
        ]}
      />
      {option.kind === 'decoration' ? (
        DECOR_PREVIEWS[option.targetId] ? (
          <Image
            source={DECOR_PREVIEWS[option.targetId]}
            contentFit="contain"
            style={styles.decorPreview}
            accessible={false}
          />
        ) : null
      ) : (
        <View style={styles.stickerPreviewCluster}>
          {(STICKER_PACKS.find((item) => item.id === option.targetId)?.stickers ?? [])
            .slice(0, 3)
            .map((sticker, index) => {
              const src = STICKER_ASSETS[sticker.id];
              if (!src) return null;
              return (
                <Image
                  key={sticker.id}
                  source={src}
                  contentFit="contain"
                  style={[
                    styles.stickerPreviewImg,
                    index === 0 && styles.stickerPreviewLeft,
                    index === 1 && styles.stickerPreviewCenter,
                    index === 2 && styles.stickerPreviewRight,
                  ]}
                  accessible={false}
                />
              );
            })}
        </View>
      )}
    </View>
  );
}

export function PendingMilestoneBanner({ night }: { night: boolean }) {
  const { colors, darkTheme } = useAppTheme();
  const books = useLibraryStore((s) => s.books);
  const readingSessions = useLibraryStore((s) => s.readingSessions);
  const readingDays = useLibraryStore((s) => s.readingDays);
  const annualGoal = useLibraryStore((s) => s.profile.annualGoal);
  const claimedMilestones = useLibraryStore((s) => s.claimedMilestones);
  const openMilestone = useMilestonePrompt((s) => s.openMilestone);

  const { pending, nextPending } = useMemo(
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

  if (!nextPending) return null;

  const surface = night ? darkTheme.selection : colors.sageSoft;
  const ink = night ? darkTheme.text : colors.ink;
  const accent = night ? darkTheme.selectionText : colors.sageDark;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Escolher recompensa do marco ${nextPending.title}`}
      onPress={() => {
        if (Platform.OS === 'ios') void Haptics.selectionAsync();
        openMilestone(nextPending.id);
      }}
      style={({ pressed }) => [
        styles.banner,
        { backgroundColor: surface },
        pressed && controls.buttonPressed,
      ]}
    >
      <Ionicons name="gift-outline" size={18} color={accent} accessible={false} />
      <View style={styles.bannerCopy}>
        <Text style={[styles.bannerTitle, { color: ink }]}>
          {pending.length === 1
            ? '1 recompensa pronta para escolher'
            : `${pending.length} recompensas prontas para escolher`}
        </Text>
        <Text numberOfLines={1} style={[styles.bannerSub, { color: accent }]}>
          {nextPending.title} · Toque para abrir
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={17} color={accent} accessible={false} />
    </Pressable>
  );
}

export function MilestoneRewardModal() {
  const { colors, darkTheme, isNight: night } = useAppTheme();
  const pathname = usePathname();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const reducedMotion = useReducedMotion();

  const hydrated = useLibraryStore((s) => s._hasHydrated);
  const onboardingStatus = useLibraryStore((s) => s.onboardingStatus);
  const onboardingRewardPending = useLibraryStore((s) => s.onboardingRewardPending);
  const books = useLibraryStore((s) => s.books);
  const readingSessions = useLibraryStore((s) => s.readingSessions);
  const readingDays = useLibraryStore((s) => s.readingDays);
  const annualGoal = useLibraryStore((s) => s.profile.annualGoal);
  const rewards = useLibraryStore((s) => s.stickerRewards);
  const redemptions = useLibraryStore((s) => s.stickerRedemptions);
  const claimedMilestones = useLibraryStore((s) => s.claimedMilestones);
  const claimMilestoneChoice = useLibraryStore((s) => s.claimMilestoneChoice);

  const { snoozed, manualMilestoneId, previewMilestoneId, previewForceBonus, closeManual, snooze } = useMilestonePrompt();
  const isPreview = Boolean(__DEV__ && previewMilestoneId);
  const [selectedOptionId, setSelectedOptionId] = useState<string>();
  const [celebrating, setCelebrating] = useState<CelebrationTarget>();
  const [headerWidth, setHeaderWidth] = useState(() => Math.min(windowWidth - 32, 396));

  const pendingCelebrationRef = useRef<CelebrationTarget | undefined>(undefined);
  const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const promptedRef = useRef<string | null>(null);

  const cardScale = useSharedValue(reducedMotion ? 1 : 0.92);
  const cardOpacity = useSharedValue(reducedMotion ? 1 : 0);

  const { nextPending } = useMemo(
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

  const autoVisible = shouldPromptMilestone({
    hydrated,
    onboardingStatus,
    onboardingRewardPending,
    pathname,
    hasPendingMilestone: Boolean(nextPending),
    snoozed: snoozed || Boolean(celebrating),
  });

  const activeMilestone: ReadingMilestone | undefined = isPreview && previewMilestoneId
    ? MILESTONE_BY_ID[previewMilestoneId]
    : manualMilestoneId
      ? (!claimedMilestones[manualMilestoneId] ? MILESTONE_BY_ID[manualMilestoneId] : undefined)
      : autoVisible
        ? nextPending
        : undefined;

  const dialogVisible = Boolean(activeMilestone);

  const flushPendingCelebration = useCallback(() => {
    const next = pendingCelebrationRef.current;
    if (!next) return;
    pendingCelebrationRef.current = undefined;
    if (fallbackTimerRef.current) {
      clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    setCelebrating(next);
  }, []);

  useEffect(() => {
    return () => {
      if (fallbackTimerRef.current) {
        clearTimeout(fallbackTimerRef.current);
      }
    };
  }, []);

  // Android doesn't reliably invoke Modal.onDismiss; flush celebration once the dialog hides.
  useEffect(() => {
    if (dialogVisible || Platform.OS === 'ios' || !pendingCelebrationRef.current) return;
    const frame = requestAnimationFrame(flushPendingCelebration);
    return () => cancelAnimationFrame(frame);
  }, [dialogVisible, flushPendingCelebration]);

  // Entrance motion for the themed dialog card
  useEffect(() => {
    if (!dialogVisible) return;
    if (reducedMotion) {
      cardScale.set(1);
      cardOpacity.set(1);
      return;
    }
    cardScale.set(0.92);
    cardOpacity.set(0);
    cardOpacity.set(withTiming(1, { duration: 220, easing: Easing.out(Easing.quad) }));
    cardScale.set(
      withSpring(1, {
        damping: 16,
        stiffness: 220,
        mass: 0.78,
        reduceMotion: ReduceMotion.System,
      }),
    );
  }, [cardOpacity, cardScale, dialogVisible, reducedMotion]);

  const cardAnimatedStyle = useAnimatedStyle(() => ({
    opacity: cardOpacity.get(),
    transform: [
      { scale: cardScale.get() },
      { translateY: (1 - cardOpacity.get()) * 16 },
    ],
  }));

  const optionStates = useMemo(() => {
    if (!activeMilestone) return [];
    return activeMilestone.options.map((option) => ({
      option,
      owned: isPreview ? Boolean(previewForceBonus) : isMilestoneOptionOwned(option, rewards, redemptions),
      tone: resolveOptionTone(option, activeMilestone.id, night),
    }));
  }, [activeMilestone, isPreview, night, previewForceBonus, redemptions, rewards]);

  const bothOwned = optionStates.length > 0 && optionStates.every((item) => item.owned);
  const selectedEntry = useMemo(() => {
    if (!activeMilestone || bothOwned) return undefined;
    const valid = optionStates.find((item) => item.option.id === selectedOptionId && !item.owned);
    if (valid) return valid;
    return optionStates.find((item) => !item.owned);
  }, [activeMilestone, bothOwned, optionStates, selectedOptionId]);

  const activeTone = useMemo(() => {
    if (!activeMilestone) return resolveWorldTone(getCelebrationWorld('teahouse'), night);
    if (selectedEntry) return selectedEntry.tone;
    return resolveOptionTone(undefined, activeMilestone.id, night);
  }, [activeMilestone, night, selectedEntry]);

  useEffect(() => {
    if (!activeMilestone || isPreview) return;
    if (promptedRef.current === activeMilestone.id) return;
    promptedRef.current = activeMilestone.id;
    trackEvent('milestone_prompted', { milestone_id: activeMilestone.id });
  }, [activeMilestone, isPreview]);

  const surface = night ? darkTheme.surface : colors.paper;
  const softFill = night ? darkTheme.surfaceElevated : colors.softFill;
  const border = night ? darkTheme.border : colors.line;
  const ink = night ? darkTheme.text : colors.ink;
  const muted = night ? darkTheme.textMuted : colors.muted;

  const bonusTone = useMemo(
    () => resolveWorldTone(getCelebrationWorld('teahouse'), night),
    [night],
  );

  const handleConfirm = () => {
    if (!activeMilestone) return;
    if (Platform.OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    if (isPreview) {
      if (bothOwned) {
        pendingCelebrationRef.current = { kind: 'bonus_choice', milestone: activeMilestone, preview: true };
      } else if (selectedEntry?.option.kind === 'decoration') {
        const model = decorModel(selectedEntry.option.targetId);
        if (model) {
          pendingCelebrationRef.current = {
            kind: 'decoration',
            model,
            eyebrow: activeMilestone.eyebrow,
            preview: true,
          };
        }
      } else if (selectedEntry?.option.kind === 'sticker_pack') {
        const pack = STICKER_PACKS.find((item) => item.id === selectedEntry.option.targetId);
        if (pack) {
          pendingCelebrationRef.current = {
            kind: 'sticker_pack',
            pack,
            eyebrow: activeMilestone.eyebrow,
            preview: true,
          };
        }
      }
      setSelectedOptionId(undefined);
      closeManual();
      if (Platform.OS === 'ios') {
        fallbackTimerRef.current = setTimeout(flushPendingCelebration, 420);
      }
      return;
    }

    const res = claimMilestoneChoice(activeMilestone.id, selectedEntry?.option.id);
    if (!res.ok) {
      closeManual();
      return;
    }

    if (res.kind === 'bonus_choice') {
      pendingCelebrationRef.current = { kind: 'bonus_choice', milestone: activeMilestone };
    } else if (res.kind === 'decoration') {
      const model = decorModel(res.option.targetId);
      if (model) {
        pendingCelebrationRef.current = {
          kind: 'decoration',
          model,
          eyebrow: activeMilestone.eyebrow,
        };
      }
    } else if (res.kind === 'sticker_pack') {
      const pack = STICKER_PACKS.find((item) => item.id === res.option.targetId);
      if (pack) {
        pendingCelebrationRef.current = {
          kind: 'sticker_pack',
          pack,
          eyebrow: activeMilestone.eyebrow,
        };
      }
    }

    setSelectedOptionId(undefined);
    closeManual();
    // Safety net in case iOS skips onDismiss under reduced motion
    if (Platform.OS === 'ios') {
      fallbackTimerRef.current = setTimeout(flushPendingCelebration, 420);
    }
  };

  const handleDismissDialog = () => {
    setSelectedOptionId(undefined);
    if (isPreview) {
      closeManual();
      return;
    }
    snooze();
  };

  const confirmLabel = bothOwned
    ? 'Receber +1 escolha livre'
    : selectedEntry && selectedEntry.option.title.length <= 20
      ? `Escolher ${selectedEntry.option.title}`
      : 'Escolher e liberar';

  return (
    <>
      <TransitionModal
        transparent
        visible={dialogVisible}
        onRequestClose={handleDismissDialog}
        onDismiss={flushPendingCelebration}
        statusBarTranslucent
      >
        <View style={styles.overlay} accessibilityViewIsModal>
          <Pressable accessible={false} onPress={handleDismissDialog} style={StyleSheet.absoluteFill} />

          {activeMilestone ? (
            <Animated.View
              style={[
                styles.dialogCard,
                {
                  backgroundColor: surface,
                  borderColor: border,
                  maxHeight: windowHeight * 0.88,
                },
                cardAnimatedStyle,
              ]}
            >
              {/* Bespoke Skia Thematic Poster Header */}
              <View
                style={styles.posterHeader}
                onLayout={(event) => {
                  const nextW = Math.round(event.nativeEvent.layout.width);
                  if (nextW > 0 && nextW !== headerWidth) setHeaderWidth(nextW);
                }}
              >
                <ThematicDialogHeaderBackdrop
                  width={headerWidth}
                  height={HEADER_HEIGHT}
                  tone={activeTone}
                  night={night}
                />

                <View style={styles.headerTopRow}>
                  <Text style={styles.stampText}>{activeMilestone.eyebrow.toUpperCase()}</Text>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Escolher depois"
                    hitSlop={10}
                    onPress={handleDismissDialog}
                    style={({ pressed }) => [styles.closeBtn, pressed && controls.buttonPressed]}
                  >
                    <Ionicons name="close" size={18} color="#FAF3E7" accessible={false} />
                  </Pressable>
                </View>

                <View style={styles.headerCopy}>
                  <Text accessibilityRole="header" style={styles.headerTitle}>
                    {activeMilestone.title}
                  </Text>
                  <Text style={styles.headerSubtitle}>{activeMilestone.description}</Text>
                </View>
              </View>

              {/* Generous Choice Stage */}
              <ScrollView
                bounces={false}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.dialogBody}
              >
                {bothOwned ? (
                  <View
                    style={[
                      styles.bonusBox,
                      {
                        backgroundColor: softFill,
                        borderColor: safeRgba(activeTone.accent, 0.35, border),
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.bonusIconCircle,
                        { backgroundColor: activeTone.selectionBg },
                      ]}
                    >
                      <Ionicons name="gift-outline" size={26} color={activeTone.accent} accessible={false} />
                    </View>
                    <Text style={[styles.bonusTitle, { color: ink }]}>
                      Você já tem estas duas peças
                    </Text>
                    <Text style={[styles.bonusCopy, { color: muted }]}>
                      Como reconhecimento por este marco, você ganha +1 escolha livre para resgatar qualquer objeto 3D ou pacote de stickers.
                    </Text>
                  </View>
                ) : (
                  <>
                    <Text style={[styles.promptLead, { color: muted }]}>
                      Escolha 1 presente para desbloquear agora
                    </Text>

                    <View style={styles.choiceGrid}>
                      {optionStates.map(({ option, owned, tone: optionTone }) => {
                        const selected = selectedEntry?.option.id === option.id;
                        const glowBg = safeRgba(
                          optionTone.secondaryAccent || optionTone.accent,
                          night ? 0.2 : 0.16,
                          optionTone.glow,
                        );
                        return (
                          <Pressable
                            key={option.id}
                            accessibilityRole="radio"
                            accessibilityState={{ selected, disabled: owned }}
                            disabled={owned}
                            onPress={() => {
                              if (Platform.OS === 'ios') void Haptics.selectionAsync();
                              setSelectedOptionId(option.id);
                            }}
                            style={({ pressed }) => [
                              styles.choiceCard,
                              {
                                backgroundColor: selected ? optionTone.selectionBg : softFill,
                                borderColor: selected ? optionTone.accent : border,
                                borderWidth: selected ? 2 : StyleSheet.hairlineWidth,
                                opacity: owned ? 0.56 : 1,
                              },
                              selected && styles.choiceCardSelected,
                              pressed && !owned && controls.buttonPressed,
                            ]}
                          >
                            <View style={styles.choiceTopRow}>
                              {owned ? (
                                <Text style={[styles.ownedTag, { color: muted }]}>Já tem</Text>
                              ) : selected ? (
                                <View
                                  style={[
                                    styles.checkCircle,
                                    { backgroundColor: optionTone.accent },
                                  ]}
                                >
                                  <Ionicons
                                    name="checkmark"
                                    size={13}
                                    color={night ? '#1A1613' : colors.paper}
                                    accessible={false}
                                  />
                                </View>
                              ) : (
                                <View style={[styles.emptyCircle, { borderColor: border }]} />
                              )}
                            </View>

                            <OptionPreview
                              option={option}
                              selected={selected}
                              glowColor={glowBg}
                            />

                            <View style={styles.choiceTextBlock}>
                              <Text numberOfLines={2} style={[styles.choiceTitle, { color: ink }]}>
                                {option.title}
                              </Text>
                              <Text numberOfLines={2} style={[styles.choiceSubtitle, { color: muted }]}>
                                {option.subtitle}
                              </Text>
                            </View>
                          </Pressable>
                        );
                      })}
                    </View>

                    <Text style={[styles.reassurance, { color: muted }]}>
                      A outra opção continua disponível para resgatar depois com suas leituras.
                    </Text>
                  </>
                )}

                {/* Thematic Footer CTA */}
                <View style={styles.dialogFooter}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={handleConfirm}
                    style={({ pressed }) => [
                      styles.confirmButton,
                      { backgroundColor: activeTone.actionBg },
                      pressed && controls.buttonPressed,
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[styles.confirmLabel, { color: activeTone.actionText }]}
                    >
                      {confirmLabel}
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    onPress={handleDismissDialog}
                    style={({ pressed }) => [styles.laterButton, pressed && controls.buttonPressed]}
                  >
                    <Text style={[styles.laterLabel, { color: muted }]}>
                      {isPreview ? 'Fechar prévia' : 'Escolher depois'}
                    </Text>
                  </Pressable>
                </View>
              </ScrollView>
            </Animated.View>
          ) : null}
        </View>
      </TransitionModal>

      <DecorUnlock
        model={celebrating?.kind === 'decoration' ? celebrating.model : undefined}
        eyebrowOverride={celebrating?.kind === 'decoration' ? celebrating.eyebrow : undefined}
        isNight={night}
        onClose={() => setCelebrating(undefined)}
        onPlace={
          celebrating?.preview
            ? undefined
            : () => {
                setCelebrating(undefined);
                router.navigate('/(tabs)');
              }
        }
      />

      <StickerPackUnlock
        pack={celebrating?.kind === 'sticker_pack' ? celebrating.pack : undefined}
        eyebrowOverride={celebrating?.kind === 'sticker_pack' ? celebrating.eyebrow : undefined}
        isNight={night}
        onClose={() => setCelebrating(undefined)}
        onUseInDiary={
          celebrating?.preview
            ? undefined
            : () => {
                setCelebrating(undefined);
                router.navigate('/(tabs)/diary');
              }
        }
      />

      <TransitionModal
        visible={celebrating?.kind === 'bonus_choice'}
        onRequestClose={() => setCelebrating(undefined)}
      >
        <SafeAreaProvider>
          {celebrating?.kind === 'bonus_choice' ? (
            <UnlockRevealStage
              tone={bonusTone}
              isNight={night}
              eyebrow={celebrating.milestone.eyebrow}
              title="+1 escolha livre"
              description="Use na sala 3D ou no álbum de stickers para liberar a peça que você quiser."
              heroImage={DECOR_PREVIEWS['study-reading-candle']}
              onClose={() => setCelebrating(undefined)}
              primaryAction={{
                label: 'Continuar',
                onPress: () => setCelebrating(undefined),
              }}
            />
          ) : null}
        </SafeAreaProvider>
      </TransitionModal>
    </>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radii.large,
    marginBottom: 12,
  },
  bannerCopy: {
    flex: 1,
    gap: 2,
  },
  bannerTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  bannerSub: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 24,
    backgroundColor: 'rgba(18, 15, 13, 0.64)',
  },
  dialogCard: {
    width: '100%',
    maxWidth: 404,
    borderRadius: 30,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    boxShadow: '0px 22px 48px rgba(0, 0, 0, 0.34)',
  },
  posterHeader: {
    minHeight: HEADER_HEIGHT,
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 20,
    justifyContent: 'space-between',
    gap: 14,
    overflow: 'hidden',
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stampText: {
    color: '#EAD5A2',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(250, 243, 231, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCopy: {
    gap: 5,
  },
  headerTitle: {
    fontFamily: typography.editorial,
    fontSize: 27,
    lineHeight: 33,
    color: '#FAF3E7',
  },
  headerSubtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(250, 243, 231, 0.84)',
  },
  dialogBody: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 20,
    gap: 14,
  },
  promptLead: {
    fontSize: 13.5,
    fontWeight: '500',
    textAlign: 'center',
  },
  choiceGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  choiceCard: {
    flex: 1,
    minHeight: 232,
    borderRadius: 22,
    borderCurve: 'continuous',
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 14,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  choiceCardSelected: {
    boxShadow: '0px 8px 20px rgba(0, 0, 0, 0.1)',
  },
  choiceTopRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    minHeight: 22,
  },
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
  },
  ownedTag: {
    fontSize: 11,
    fontWeight: '600',
  },
  previewStage: {
    width: '100%',
    height: 108,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewHalo: {
    position: 'absolute',
    width: 90,
    height: 90,
    borderRadius: 45,
  },
  decorPreview: {
    width: 104,
    height: 104,
  },
  stickerPreviewCluster: {
    height: 98,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickerPreviewImg: {
    width: 56,
    height: 56,
    marginHorizontal: -10,
  },
  stickerPreviewLeft: {
    transform: [{ rotate: '-10deg' }, { translateY: 6 }],
  },
  stickerPreviewCenter: {
    width: 68,
    height: 68,
    zIndex: 2,
    transform: [{ translateY: -4 }],
  },
  stickerPreviewRight: {
    transform: [{ rotate: '10deg' }, { translateY: 6 }],
  },
  choiceTextBlock: {
    alignItems: 'center',
    gap: 3,
  },
  choiceTitle: {
    fontFamily: typography.editorial,
    fontSize: 16.5,
    lineHeight: 21,
    textAlign: 'center',
  },
  choiceSubtitle: {
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
  },
  reassurance: {
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: 'center',
    paddingHorizontal: 8,
  },
  bonusBox: {
    borderRadius: 22,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 20,
    paddingVertical: 22,
    alignItems: 'center',
    gap: 10,
  },
  bonusIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bonusTitle: {
    fontFamily: typography.editorial,
    fontSize: 20,
    lineHeight: 26,
    textAlign: 'center',
  },
  bonusCopy: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  dialogFooter: {
    marginTop: 4,
    gap: 6,
  },
  confirmButton: {
    minHeight: 52,
    borderRadius: radii.full,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmLabel: {
    fontSize: 15.5,
    fontWeight: '600',
  },
  laterButton: {
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  laterLabel: {
    fontSize: 14.5,
    fontWeight: '500',
  },
});
