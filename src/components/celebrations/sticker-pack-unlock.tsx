import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import {
  resolveStickerPackWorld,
  resolveWorldTone,
} from '@/src/components/celebrations/theme-worlds';
import { STICKER_ASSETS } from '@/src/components/sticker-assets';
import { TransitionModal } from '@/src/components/transition-modal';
import { controls, radii, typography } from '@/src/theme';
import type { StickerPack } from '@/src/utils/sticker-rewards';

const STICKER_FAN_SLOTS: readonly { x: number; y: number; rot: number; scale: number }[] = [
  { x: -84, y: -36, rot: -10, scale: 0.96 },
  { x: 84, y: -40, rot: 9, scale: 0.96 },
  { x: 0, y: -10, rot: -2, scale: 1.12 },
  { x: -70, y: 64, rot: 6, scale: 0.94 },
  { x: 72, y: 62, rot: -7, scale: 0.94 },
];

const FOUR_STICKER_SLOTS: readonly { x: number; y: number; rot: number; scale: number }[] = [
  { x: -70, y: -48, rot: -8, scale: 1.02 },
  { x: 70, y: -44, rot: 7, scale: 1.02 },
  { x: -64, y: 56, rot: 6, scale: 1 },
  { x: 66, y: 54, rot: -6, scale: 1 },
];

function StickerSpark({
  index,
  progress,
  color,
}: {
  index: number;
  progress: SharedValue<number>;
  color: string;
}) {
  const angle = (index / 12) * Math.PI * 2;
  const motion = useAnimatedStyle(() => {
    const value = progress.value;
    return {
      opacity: Math.sin(value * Math.PI),
      transform: [
        { translateX: Math.cos(angle) * (82 + value * 78) },
        { translateY: Math.sin(angle) * (92 + value * 68) - 16 + value * value * 16 },
        { rotate: `${index * 30 + value * 110}deg` },
        { scale: Math.sin(value * Math.PI) },
      ],
    };
  });

  return (
    <Animated.View pointerEvents="none" accessible={false} style={[styles.spark, motion]}>
      <Ionicons
        name={index % 3 ? 'sparkles' : 'ellipse'}
        size={index % 3 ? 13 : 5}
        color={color}
      />
    </Animated.View>
  );
}

function StickerFanItem({
  id,
  label,
  index,
  slot,
  playCount,
  ambient,
  reducedMotion,
}: {
  id: string;
  label: string;
  index: number;
  slot: { x: number; y: number; rot: number; scale: number };
  playCount: number;
  ambient: SharedValue<number>;
  reducedMotion: boolean;
}) {
  const source = STICKER_ASSETS[id];
  const progress = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    cancelAnimation(progress);
    if (reducedMotion) {
      progress.set(1);
      return;
    }
    progress.set(0);
    progress.set(
      withDelay(
        180 + index * 90,
        withSpring(1, { damping: 12, stiffness: 145, mass: 0.85 }),
      ),
    );
    return () => cancelAnimation(progress);
  }, [index, playCount, progress, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => {
    const p = progress.value;
    const floatY = reducedMotion
      ? 0
      : Math.sin(ambient.value * Math.PI * 2 + index * 1.25) * 4;
    const wobble = reducedMotion
      ? 0
      : Math.cos(ambient.value * Math.PI * 2 + index * 1.1) * 1.4;
    return {
      opacity: Math.min(1, p * 1.5),
      transform: [
        { translateX: slot.x * p },
        { translateY: slot.y * p + (1 - p) * 24 + floatY },
        { rotate: `${slot.rot * p + wobble}deg` },
        { scale: (0.3 + 0.7 * p) * slot.scale },
      ],
    };
  });

  if (!source) return null;

  return (
    <Animated.View style={[styles.stickerBubble, animatedStyle]}>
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
  onClose,
  onUseInDiary,
}: {
  pack: StickerPack;
  isNight: boolean;
  onClose: () => void;
  onUseInDiary?: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const [playCount, setPlayCount] = useState(0);

  const world = useMemo(
    () => resolveStickerPackWorld(pack.id, pack.genres),
    [pack.id, pack.genres],
  );
  const tone = useMemo(() => resolveWorldTone(world, isNight), [world, isNight]);

  const glow = useSharedValue(reducedMotion ? 1 : 0);
  const burst = useSharedValue(0);
  const ambient = useSharedValue(0);

  const startAnimations = useCallback(() => {
    [glow, burst, ambient].forEach(cancelAnimation);

    if (reducedMotion) {
      glow.set(1);
      burst.set(0);
      ambient.set(0);
      return;
    }

    glow.set(0);
    burst.set(0);
    ambient.set(0);

    if (process.env.EXPO_OS === 'ios') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }

    glow.set(withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) }));
    burst.set(withDelay(450, withTiming(1, { duration: 1150, easing: Easing.out(Easing.cubic) })));
    ambient.set(
      withRepeat(withTiming(1, { duration: 8500, easing: Easing.linear }), -1, false),
    );
  }, [ambient, burst, glow, reducedMotion]);

  const replaySequence = useCallback(() => {
    setPlayCount((n) => n + 1);
    startAnimations();
  }, [startAnimations]);

  useEffect(() => {
    startAnimations();
    const hapticTimer = setTimeout(() => {
      if (process.env.EXPO_OS === 'ios') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    }, reducedMotion ? 0 : 760);
    return () => {
      clearTimeout(hapticTimer);
      [glow, burst, ambient].forEach(cancelAnimation);
    };
  }, [startAnimations, reducedMotion, glow, burst, ambient]);

  const glowMotion = useAnimatedStyle(() => ({
    opacity: reducedMotion ? 0.16 : 0.16 * glow.value + 0.12 * Math.sin(burst.value * Math.PI),
    transform: [{ scale: 0.82 + glow.value * 0.18 + burst.value * 0.15 }],
  }));

  const slots = pack.stickers.length <= 4 ? FOUR_STICKER_SLOTS : STICKER_FAN_SLOTS;

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: tone.background }]}>
      <StatusBar style={tone.isDark ? 'light' : 'dark'} />

      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fechar"
          onPress={onClose}
          hitSlop={12}
          style={({ pressed }) => [
            styles.close,
            { backgroundColor: tone.surface, borderColor: tone.border },
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="close" size={21} color={tone.ink} accessible={false} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Rever animação do conjunto ${pack.name}`}
          onPress={replaySequence}
          style={styles.artwork}
        >
          <Animated.View
            pointerEvents="none"
            style={[styles.glow, { backgroundColor: tone.accent }, glowMotion]}
          />
          {!reducedMotion
            ? Array.from({ length: 12 }, (_, index) => (
                <StickerSpark
                  key={index}
                  index={index}
                  progress={burst}
                  color={index % 2 ? tone.accent : tone.secondaryAccent}
                />
              ))
            : null}

          <View pointerEvents="none" style={styles.fanCenter}>
            {pack.stickers.slice(0, 5).map((sticker, index) => (
              <StickerFanItem
                key={sticker.id}
                id={sticker.id}
                label={sticker.label}
                index={index}
                slot={slots[index] ?? STICKER_FAN_SLOTS[index % STICKER_FAN_SLOTS.length]}
                playCount={playCount}
                ambient={ambient}
                reducedMotion={reducedMotion}
              />
            ))}
          </View>
        </Pressable>

        {!reducedMotion ? (
          <Pressable accessibilityRole="button" onPress={replaySequence} style={styles.replay}>
            <Ionicons name="refresh-outline" size={16} color={tone.muted} />
            <Text style={[styles.replayText, { color: tone.muted }]}>Rever animação</Text>
          </Pressable>
        ) : null}

        <Animated.View
          entering={reducedMotion ? undefined : FadeIn.delay(580).duration(380)}
          style={styles.copy}
        >
          <Text accessibilityRole="header" style={[styles.title, { color: tone.ink }]}>
            {pack.name}
          </Text>
          <View style={[styles.status, { backgroundColor: tone.selectionBg }]}>
            <Ionicons name="checkmark-circle-outline" size={18} color={tone.accent} accessible={false} />
            <Text style={[styles.subtitle, { color: tone.accent }]}>
              Conjunto liberado · {pack.stickers.length} stickers
            </Text>
          </View>
          <Text style={[styles.description, { color: tone.muted }]}>
            {world.tagline}
          </Text>
        </Animated.View>
      </ScrollView>

      <View style={styles.footer}>
        {onUseInDiary ? (
          <Pressable
            accessibilityRole="button"
            onPress={onUseInDiary}
            style={({ pressed }) => [
              styles.button,
              { backgroundColor: tone.actionBg },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.buttonText, { color: tone.actionText }]}>
              Decorar uma memória
            </Text>
            <Ionicons name="arrow-forward" size={19} color={tone.actionText} accessible={false} />
          </Pressable>
        ) : null}

        <Pressable
          accessibilityRole="button"
          onPress={onClose}
          style={({ pressed }) => [
            onUseInDiary ? styles.secondaryButton : [styles.button, { backgroundColor: tone.actionBg }],
            pressed && styles.pressed,
          ]}
        >
          <Text
            style={
              onUseInDiary
                ? [styles.secondaryButtonText, { color: tone.muted }]
                : [styles.buttonText, { color: tone.actionText }]
            }
          >
            Continuar nos stickers
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

export function StickerPackUnlock({
  pack,
  isNight,
  onClose,
  onUseInDiary,
}: {
  pack?: StickerPack;
  isNight: boolean;
  onClose: () => void;
  onUseInDiary?: () => void;
}) {
  return (
    <TransitionModal visible={Boolean(pack)} presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaProvider>
        {pack ? (
          <StickerPackScene
            key={pack.id}
            pack={pack}
            isNight={isNight}
            onClose={onClose}
            onUseInDiary={onUseInDiary}
          />
        ) : null}
      </SafeAreaProvider>
    </TransitionModal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 24,
  },
  top: {
    alignItems: 'flex-end',
    paddingTop: 8,
  },
  close: {
    ...controls.iconButton,
    borderWidth: StyleSheet.hairlineWidth,
  },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    paddingVertical: 12,
  },
  artwork: {
    width: '100%',
    height: 284,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glow: {
    position: 'absolute',
    width: 248,
    height: 248,
    borderRadius: 124,
  },
  spark: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: 14,
    height: 14,
    marginLeft: -7,
    marginTop: -7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fanCenter: {
    width: 1,
    height: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickerBubble: {
    position: 'absolute',
    width: 86,
    height: 86,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#1E150F',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  stickerImage: {
    width: 84,
    height: 84,
  },
  replay: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: -12,
  },
  replayText: {
    fontSize: 12,
  },
  copy: {
    alignItems: 'center',
    gap: 10,
  },
  title: {
    fontFamily: typography.editorial,
    fontSize: 32,
    lineHeight: 40,
    textAlign: 'center',
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radii.full,
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    flexShrink: 1,
  },
  description: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 320,
  },
  footer: {
    gap: 6,
    paddingVertical: 10,
  },
  button: {
    ...controls.button,
    flexDirection: 'row',
    gap: 8,
  },
  buttonText: {
    ...controls.buttonText,
    flexShrink: 1,
    textAlign: 'center',
  },
  secondaryButton: {
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  pressed: controls.buttonPressed,
});
