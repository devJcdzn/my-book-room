import { useAppTheme } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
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
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { DecorUnlock } from '@/src/components/celebrations/decor-unlock';
import {
  ExLibrisPosterBackdrop,
  safeRgba,
  TactileCloseButton,
  useDialogCardEntrance,
} from '@/src/components/celebrations/event-dialog-chrome';
import { StickerPackUnlock } from '@/src/components/celebrations/sticker-pack-unlock';
import {
  getCelebrationWorld,
  resolveDecorWorld,
  resolveStickerPackWorld,
  resolveWorldTone,
  type WorldTone,
} from '@/src/components/celebrations/theme-worlds';
import { UnlockRevealStage } from '@/src/components/celebrations/unlock-reveal-stage';
import { PrimaryButton } from '@/src/components/primary-button';
import { DECOR_PREVIEWS } from '@/src/components/room/room-decor-assets';
import { STICKER_ASSETS } from '@/src/components/sticker-assets';
import { TactileCard, tactileReliefStyle } from '@/src/components/tactile-card';
import { TransitionModal } from '@/src/components/transition-modal';
import { trackEvent } from '@/src/services/analytics';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, radii, typography } from '@/src/theme';
import { decorModel, type DecorModel } from '@/src/types/room-decor';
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
  openMilestone: (id) =>
    set({
      snoozed: false,
      manualMilestoneId: id,
      previewMilestoneId: undefined,
      previewForceBonus: false,
    }),
  openPreview: (id, forceBonus = false) => {
    if (!__DEV__) return;
    set({
      previewMilestoneId: id,
      previewForceBonus: forceBonus,
      manualMilestoneId: undefined,
    });
  },
  closeManual: () =>
    set({
      manualMilestoneId: undefined,
      previewMilestoneId: undefined,
      previewForceBonus: false,
    }),
  snooze: () =>
    set({
      snoozed: true,
      manualMilestoneId: undefined,
      previewMilestoneId: undefined,
      previewForceBonus: false,
    }),
}));

type CelebrationTarget =
  | { kind: 'decoration'; model: DecorModel; eyebrow: string; preview?: boolean }
  | { kind: 'sticker_pack'; pack: StickerPack; eyebrow: string; preview?: boolean }
  | { kind: 'bonus_choice'; milestone: ReadingMilestone; preview?: boolean };

function resolveOptionTone(
  option: MilestoneOption | undefined,
  milestoneId: MilestoneId,
  night: boolean,
): WorldTone {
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

function MilestoneChoiceCard({
  option,
  owned,
  selected,
  optionTone,
  softFill,
  border,
  ink,
  muted,
  night,
  reducedMotion,
  onSelect,
}: {
  option: MilestoneOption;
  owned: boolean;
  selected: boolean;
  optionTone: WorldTone;
  softFill: string;
  border: string;
  ink: string;
  muted: string;
  night: boolean;
  reducedMotion: boolean;
  onSelect: () => void;
}) {
  const scale = useSharedValue(selected ? 1.015 : 0.985);

  useEffect(() => {
    const target = owned ? 1 : selected ? 1.015 : 0.985;
    if (reducedMotion) {
      scale.set(1);
      return;
    }
    scale.set(
      withSpring(target, {
        damping: 16,
        stiffness: 240,
        mass: 0.72,
        reduceMotion: ReduceMotion.System,
      }),
    );
  }, [owned, reducedMotion, scale, selected]);

  const cardMotion = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const glowBg = safeRgba(
    optionTone.secondaryAccent || optionTone.accent,
    night ? 0.22 : 0.16,
    optionTone.glow,
  );

  return (
    <Animated.View style={[styles.choiceWrap, cardMotion]}>
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ selected, disabled: owned }}
        disabled={owned}
        onPress={onSelect}
        style={({ pressed }) => [
          styles.choiceCard,
          tactileReliefStyle(night, {
            borderColor: selected ? optionTone.accent : border,
            compact: true,
          }),
          {
            backgroundColor: selected ? optionTone.selectionBg : softFill,
            borderWidth: selected ? 1.5 : StyleSheet.hairlineWidth,
            opacity: owned ? 0.58 : 1,
          },
          selected && styles.choiceCardSelected,
          pressed && !owned && styles.choiceCardPressed,
        ]}
      >
        <View style={styles.choiceTopRow}>
          {owned ? (
            <View style={[styles.ownedPill, { borderColor: border }]}>
              <Text style={[styles.ownedTag, { color: muted }]}>Já tem</Text>
            </View>
          ) : selected ? (
            <View style={[styles.checkSquircle, { backgroundColor: optionTone.accent }]}>
              <Ionicons
                name="checkmark"
                size={13}
                color={night ? '#1A1613' : '#FAF5EE'}
                accessible={false}
              />
            </View>
          ) : (
            <View style={[styles.emptySquircle, { borderColor: border }]} />
          )}
        </View>

        <OptionPreview option={option} selected={selected} glowColor={glowBg} />

        <View style={styles.choiceTextBlock}>
          <Text numberOfLines={2} style={[styles.choiceTitle, { color: ink }]}>
            {option.title}
          </Text>
          <Text numberOfLines={2} style={[styles.choiceSubtitle, { color: muted }]}>
            {option.subtitle}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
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

  const surface = night ? darkTheme.surface : colors.paper;
  const border = night ? darkTheme.border : colors.line;
  const ink = night ? darkTheme.text : colors.ink;
  const accent = night ? darkTheme.selectionText : colors.sageDark;
  const badgeBg = night ? darkTheme.selection : colors.sageSoft;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Escolher recompensa do marco ${nextPending.title}`}
      onPress={() => {
        if (Platform.OS === 'ios') void Haptics.selectionAsync();
        openMilestone(nextPending.id);
      }}
      style={({ pressed }) => [styles.bannerWrap, pressed && styles.bannerPressed]}
    >
      <TactileCard
        compact
        isNight={night}
        radius={18}
        backgroundColor={surface}
        borderColor={border}
        style={styles.banner}
      >
        <View
          style={[
            styles.bannerBadge,
            { backgroundColor: badgeBg },
            tactileReliefStyle(night, { borderColor: border, compact: true }),
          ]}
        >
          <Ionicons name="gift-outline" size={18} color={accent} accessible={false} />
        </View>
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
      </TactileCard>
    </Pressable>
  );
}

export function MilestoneRewardModal() {
  const { colors, darkTheme, isNight: night } = useAppTheme();
  const pathname = usePathname();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const reducedMotion = Boolean(useReducedMotion());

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

  const {
    snoozed,
    manualMilestoneId,
    previewMilestoneId,
    previewForceBonus,
    closeManual,
    snooze,
  } = useMilestonePrompt();
  const isPreview = Boolean(__DEV__ && previewMilestoneId);
  const [selectedOptionId, setSelectedOptionId] = useState<string>();
  const [celebrating, setCelebrating] = useState<CelebrationTarget>();
  const [headerSize, setHeaderSize] = useState(() => ({
    width: Math.min(windowWidth - 32, 404),
    height: 176,
  }));

  const pendingCelebrationRef = useRef<CelebrationTarget | undefined>(undefined);
  const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const promptedRef = useRef<string | null>(null);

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

  const activeMilestone: ReadingMilestone | undefined =
    isPreview && previewMilestoneId
      ? MILESTONE_BY_ID[previewMilestoneId]
      : manualMilestoneId
        ? !claimedMilestones[manualMilestoneId]
          ? MILESTONE_BY_ID[manualMilestoneId]
          : undefined
        : autoVisible
          ? nextPending
          : undefined;

  const dialogVisible = Boolean(activeMilestone);
  const { cardAnimatedStyle, backdropAnimatedStyle } = useDialogCardEntrance(
    dialogVisible,
    reducedMotion,
  );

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

  const optionStates = useMemo(() => {
    if (!activeMilestone) return [];
    return activeMilestone.options.map((option) => ({
      option,
      owned: isPreview
        ? Boolean(previewForceBonus)
        : isMilestoneOptionOwned(option, rewards, redemptions),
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
        pendingCelebrationRef.current = {
          kind: 'bonus_choice',
          milestone: activeMilestone,
          preview: true,
        };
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
        <Animated.View style={[styles.overlay, backdropAnimatedStyle]} accessibilityViewIsModal>
          <Pressable
            accessible={false}
            onPress={handleDismissDialog}
            style={StyleSheet.absoluteFill}
          />

          {activeMilestone ? (
            <Animated.View
              style={[
                styles.dialogCard,
                tactileReliefStyle(night, { borderColor: border, flatShadow: true }),
                {
                  backgroundColor: surface,
                  maxHeight: windowHeight * 0.88,
                },
                cardAnimatedStyle,
              ]}
            >
              {/* Reactive Ex-Libris Skia Poster Header */}
              <View
                style={styles.posterHeader}
                onLayout={(event) => {
                  const nextW = Math.round(event.nativeEvent.layout.width);
                  const nextH = Math.round(event.nativeEvent.layout.height);
                  if (
                    nextW > 0 &&
                    nextH > 0 &&
                    (nextW !== headerSize.width || nextH !== headerSize.height)
                  ) {
                    setHeaderSize({ width: nextW, height: nextH });
                  }
                }}
              >
                <ExLibrisPosterBackdrop
                  width={headerSize.width}
                  height={headerSize.height}
                  tone={activeTone}
                  isNight={night}
                  reducedMotion={reducedMotion}
                />

                <View style={styles.headerTopRow}>
                  <Text style={styles.stampText}>{activeMilestone.eyebrow.toUpperCase()}</Text>
                  <TactileCloseButton
                    variant="poster"
                    isNight={night}
                    accessibilityLabel="Escolher depois"
                    onPress={handleDismissDialog}
                  />
                </View>

                <View style={styles.headerCopy}>
                  <Text accessibilityRole="header" style={styles.headerTitle}>
                    {activeMilestone.title}
                  </Text>
                  <Text style={styles.headerSubtitle}>{activeMilestone.description}</Text>
                </View>
              </View>

              {/* Tactile Choice Stage */}
              <ScrollView
                bounces={false}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.dialogBody}
              >
                {bothOwned ? (
                  <TactileCard
                    compact
                    isNight={night}
                    radius={20}
                    backgroundColor={softFill}
                    borderColor={safeRgba(activeTone.accent, 0.38, border)}
                    style={styles.bonusBox}
                  >
                    <View
                      style={[
                        styles.bonusSquircle,
                        { backgroundColor: activeTone.selectionBg },
                        tactileReliefStyle(night, { borderColor: border, compact: true }),
                      ]}
                    >
                      <Ionicons name="gift-outline" size={24} color={activeTone.accent} accessible={false} />
                    </View>
                    <Text style={[styles.bonusTitle, { color: ink }]}>
                      Você já tem estas duas peças
                    </Text>
                    <Text style={[styles.bonusCopy, { color: muted }]}>
                      Como reconhecimento por este marco, você ganha +1 escolha livre para resgatar qualquer objeto 3D ou pacote de stickers.
                    </Text>
                  </TactileCard>
                ) : (
                  <>
                    <Text style={[styles.promptLead, { color: muted }]}>
                      Escolha 1 presente para desbloquear agora
                    </Text>

                    <View style={styles.choiceGrid}>
                      {optionStates.map(({ option, owned, tone: optionTone }) => (
                        <MilestoneChoiceCard
                          key={option.id}
                          option={option}
                          owned={owned}
                          selected={selectedEntry?.option.id === option.id}
                          optionTone={optionTone}
                          softFill={softFill}
                          border={border}
                          ink={ink}
                          muted={muted}
                          night={night}
                          reducedMotion={reducedMotion}
                          onSelect={() => {
                            if (Platform.OS === 'ios') void Haptics.selectionAsync();
                            setSelectedOptionId(option.id);
                          }}
                        />
                      ))}
                    </View>

                    <Text style={[styles.reassurance, { color: muted }]}>
                      A outra opção continua disponível para resgatar depois com suas leituras.
                    </Text>
                  </>
                )}

                <View style={styles.dialogFooter}>
                  <PrimaryButton
                    label={confirmLabel}
                    backgroundColor={activeTone.actionBg}
                    textColor={activeTone.actionText}
                    isNight={night}
                    onPress={handleConfirm}
                  />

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
        </Animated.View>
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
  bannerWrap: {
    marginBottom: 12,
  },
  bannerPressed: {
    opacity: 0.92,
    transform: [{ translateY: 1 }],
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  bannerBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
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
    backgroundColor: 'rgba(18, 15, 13, 0.62)',
  },
  dialogCard: {
    width: '100%',
    maxWidth: 404,
    borderRadius: 28,
    boxShadow: '0px 24px 54px rgba(0, 0, 0, 0.34)',
  },
  posterHeader: {
    minHeight: 168,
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
    gap: 12,
  },
  stampText: {
    flex: 1,
    color: '#EAD5A2',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  headerCopy: {
    gap: 6,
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
    color: 'rgba(250, 243, 231, 0.86)',
  },
  dialogBody: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 18,
    gap: 14,
  },
  promptLead: {
    fontSize: 13.5,
    fontWeight: '500',
    textAlign: 'center',
  },
  choiceGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  choiceWrap: {
    flex: 1,
  },
  choiceCard: {
    flex: 1,
    minHeight: 228,
    borderRadius: 20,
    paddingHorizontal: 11,
    paddingTop: 11,
    paddingBottom: 14,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  choiceCardSelected: {
    boxShadow: '0px 8px 20px rgba(0, 0, 0, 0.12)',
  },
  choiceCardPressed: {
    opacity: 0.9,
    transform: [{ translateY: 1 }],
  },
  choiceTopRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    minHeight: 22,
  },
  checkSquircle: {
    width: 22,
    height: 22,
    borderRadius: 8,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptySquircle: {
    width: 22,
    height: 22,
    borderRadius: 8,
    borderCurve: 'continuous',
    borderWidth: 1.5,
  },
  ownedPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  ownedTag: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  previewStage: {
    width: '100%',
    height: 104,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewHalo: {
    position: 'absolute',
    width: 88,
    height: 88,
    borderRadius: 44,
  },
  decorPreview: {
    width: 100,
    height: 100,
  },
  stickerPreviewCluster: {
    height: 94,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickerPreviewImg: {
    width: 54,
    height: 54,
    marginHorizontal: -10,
  },
  stickerPreviewLeft: {
    transform: [{ rotate: '-10deg' }, { translateY: 6 }],
  },
  stickerPreviewCenter: {
    width: 66,
    height: 66,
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
    paddingHorizontal: 20,
    paddingVertical: 22,
    alignItems: 'center',
    gap: 10,
  },
  bonusSquircle: {
    width: 50,
    height: 50,
    borderRadius: 16,
    borderCurve: 'continuous',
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
