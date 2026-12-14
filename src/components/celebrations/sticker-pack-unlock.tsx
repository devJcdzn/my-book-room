import { Image } from 'expo-image';
import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  resolveStickerPackWorld,
  resolveWorldTone,
} from '@/src/components/celebrations/theme-worlds';
import { UnlockRevealStage } from '@/src/components/celebrations/unlock-reveal-stage';
import { STICKER_ASSETS } from '@/src/components/sticker-assets';
import { TransitionModal } from '@/src/components/transition-modal';
import type { StickerPack } from '@/src/utils/sticker-rewards';

const FIVE_SLOTS: readonly { x: number; y: number; rot: number; scale: number }[] = [
  { x: -78, y: -36, rot: -10, scale: 0.94 },
  { x: 78, y: -38, rot: 9, scale: 0.94 },
  { x: 0, y: -6, rot: -2, scale: 1.12 },
  { x: -66, y: 58, rot: 6, scale: 0.92 },
  { x: 68, y: 56, rot: -7, scale: 0.92 },
];

const FOUR_SLOTS: readonly { x: number; y: number; rot: number; scale: number }[] = [
  { x: -64, y: -44, rot: -8, scale: 1 },
  { x: 64, y: -40, rot: 7, scale: 1 },
  { x: -58, y: 50, rot: 6, scale: 0.98 },
  { x: 60, y: 48, rot: -6, scale: 0.98 },
];

function FanSticker({
  id,
  label,
  index,
  slot,
  revealed,
  reducedMotion,
}: {
  id: string;
  label: string;
  index: number;
  slot: { x: number; y: number; rot: number; scale: number };
  revealed: boolean;
  reducedMotion: boolean;
}) {
  const source = STICKER_ASSETS[id];
  const progress = useSharedValue(reducedMotion && revealed ? 1 : 0);

  useEffect(() => {
    cancelAnimation(progress);
    if (!revealed) {
      progress.set(0);
      return;
    }
    if (reducedMotion) {
      progress.set(1);
      return;
    }
    progress.set(
      withDelay(
        index * 55,
        withSpring(1, {
          damping: 12,
          stiffness: 175,
          mass: 0.75,
          reduceMotion: ReduceMotion.System,
        }),
      ),
    );
    return () => cancelAnimation(progress);
  }, [index, progress, reducedMotion, revealed]);

  const motion = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: Math.min(1, p * 1.8),
      transform: [
        { translateX: slot.x * p },
        { translateY: slot.y * p + (1 - p) * 16 },
        { rotate: `${slot.rot * p}deg` },
        { scale: (0.4 + 0.6 * p) * slot.scale },
      ],
    };
  });

  if (!source) return null;

  return (
    <Animated.View style={[styles.stickerBubble, motion]}>
      <Image
        source={source}
        accessibilityLabel={label}
        contentFit="contain"
        style={styles.stickerImage}
      />
    </Animated.View>
  );
}

function StickerPackScene({
  pack,
  isNight,
  eyebrowOverride,
  onClose,
  onUseInDiary,
}: {
  pack: StickerPack;
  isNight: boolean;
  eyebrowOverride?: string;
  onClose: () => void;
  onUseInDiary?: () => void;
}) {
  const reducedMotion = Boolean(useReducedMotion());
  const world = useMemo(
    () => resolveStickerPackWorld(pack.id, pack.genres),
    [pack.id, pack.genres],
  );
  const tone = useMemo(() => resolveWorldTone(world, isNight), [world, isNight]);

  const visibleStickers = pack.stickers.slice(0, 5);
  const slots = visibleStickers.length <= 4 ? FOUR_SLOTS : FIVE_SLOTS;
  const centerpiece = visibleStickers[Math.floor(visibleStickers.length / 2)] ?? visibleStickers[0];
  const heroSource = centerpiece ? STICKER_ASSETS[centerpiece.id] : undefined;

  return (
    <UnlockRevealStage
      tone={tone}
      isNight={isNight}
      eyebrow={eyebrowOverride ?? `${pack.stickers.length} stickers liberados`}
      title={pack.name}
      description="Prontos para colar nas suas memórias e anotações do Diário."
      heroImage={heroSource}
      onClose={onClose}
      renderRevealedHero={(revealed) => (
        <View style={styles.fanStage}>
          {visibleStickers.map((sticker, idx) => (
            <FanSticker
              key={sticker.id}
              id={sticker.id}
              label={sticker.label}
              index={idx}
              slot={slots[idx] ?? slots[0]}
              revealed={revealed}
              reducedMotion={reducedMotion}
            />
          ))}
        </View>
      )}
      primaryAction={
        onUseInDiary
          ? { label: 'Usar no Diário', onPress: onUseInDiary }
          : { label: 'Continuar', onPress: onClose }
      }
      secondaryAction={onUseInDiary ? { label: 'Continuar', onPress: onClose } : undefined}
    />
  );
}

export function StickerPackUnlock({
  pack,
  isNight,
  eyebrowOverride,
  onClose,
  onUseInDiary,
}: {
  pack?: StickerPack;
  isNight: boolean;
  eyebrowOverride?: string;
  onClose: () => void;
  onUseInDiary?: () => void;
}) {
  return (
    <TransitionModal visible={Boolean(pack)} onRequestClose={onClose}>
      <SafeAreaProvider>
        {pack ? (
          <StickerPackScene
            key={pack.id}
            pack={pack}
            isNight={isNight}
            eyebrowOverride={eyebrowOverride}
            onClose={onClose}
            onUseInDiary={onUseInDiary}
          />
        ) : null}
      </SafeAreaProvider>
    </TransitionModal>
  );
}

const styles = StyleSheet.create({
  fanStage: {
    width: 248,
    height: 248,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickerBubble: {
    position: 'absolute',
    width: 82,
    height: 82,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickerImage: {
    width: 78,
    height: 78,
  },
});
