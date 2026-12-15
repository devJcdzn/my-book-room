import { useAppTheme } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  Canvas,
  Circle,
  Group,
  Image as SkiaImage,
  Line,
  Oval,
  Path,
  RadialGradient,
  Rect,
  Skia,
  useImage,
  vec,
} from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import {
  buildBookplateGlintPath,
  mixHex,
  safeRgba,
  TactileCloseButton,
} from '@/src/components/celebrations/event-dialog-chrome';
import { getCelebrationWorld, resolveWorldTone } from '@/src/components/celebrations/theme-worlds';
import { PrimaryButton } from '@/src/components/primary-button';
import { TactileCard } from '@/src/components/tactile-card';
import { TransitionModal } from '@/src/components/transition-modal';
import {
  PAID_COLLECTIONS,
  useCollectionPurchases,
  type PaidCollection,
} from '@/src/services/collection-access';
import { controls, typography } from '@/src/theme';
import { COLLECTION_SHOWCASES } from './room-collection-assets';

const STARS = [
  { x: 0.12, y: 0.29 },
  { x: 0.23, y: 0.18 },
  { x: 0.34, y: 0.22 },
  { x: 0.4, y: 0.12 },
  { x: 0.75, y: 0.14 },
  { x: 0.86, y: 0.23 },
  { x: 0.8, y: 0.34 },
  { x: 0.91, y: 0.4 },
];

type ParticleSeed = { angle: number; dist: number; size: number; diamond: boolean };

const REVEAL_PARTICLES: readonly ParticleSeed[] = Array.from({ length: 14 }, (_, i) => ({
  angle: (i / 14) * Math.PI * 2 - Math.PI / 2,
  dist: 0.36 + (i % 3) * 0.08,
  size: i % 2 === 0 ? 5.2 : 2.2,
  diamond: i % 2 === 0,
}));

function computeCollectionParticle(
  seed: ParticleSeed,
  burst: number,
  size: number,
) {
  'worklet';
  const ease = 1 - (1 - burst) ** 3;
  const cx = size / 2;
  const cy = size / 2;
  const r = size * seed.dist * ease;
  const scale = burst < 0.2 ? burst / 0.2 : Math.max(0, 1 - (burst - 0.2) / 0.8);
  return [
    { translateX: cx + Math.cos(seed.angle) * r },
    { translateY: cy + Math.sin(seed.angle) * r + burst * burst * 10 },
    { scale: Math.max(0, scale) },
  ];
}

function collectionMotifs(size: number) {
  const ticks = Skia.PathBuilder.Make();
  for (let i = 0; i < 48; i++) {
    const angle = (i * Math.PI) / 24;
    const inner = size * (i % 4 === 0 ? 0.425 : 0.443);
    const outer = size * 0.46;
    ticks.moveTo(size / 2 + Math.cos(angle) * inner, size / 2 + Math.sin(angle) * inner);
    ticks.lineTo(size / 2 + Math.cos(angle) * outer, size / 2 + Math.sin(angle) * outer);
  }
  const constellation = Skia.PathBuilder.Make();
  for (const points of [
    [
      [0.12, 0.29],
      [0.23, 0.18],
      [0.34, 0.22],
      [0.4, 0.12],
    ],
    [
      [0.75, 0.14],
      [0.86, 0.23],
      [0.8, 0.34],
      [0.91, 0.4],
    ],
  ]) {
    points.forEach(([x, y], i) => {
      if (i === 0) constellation.moveTo(x * size, y * size);
      else constellation.lineTo(x * size, y * size);
    });
  }
  const steam = Skia.PathBuilder.Make();
  for (const x of [0.43, 0.5, 0.57]) {
    steam.moveTo(size * x, size * 0.87);
    steam.cubicTo(
      size * (x - 0.035),
      size * 0.83,
      size * (x + 0.035),
      size * 0.8,
      size * x,
      size * 0.76,
    );
  }
  const cup = Skia.PathBuilder.Make();
  cup.moveTo(size * 0.41, size * 0.89);
  cup.cubicTo(size * 0.42, size * 0.97, size * 0.58, size * 0.97, size * 0.59, size * 0.89);
  cup.close();
  const leaf = Skia.PathBuilder.Make();
  leaf.moveTo(size * 0.13, size * 0.24);
  leaf.cubicTo(size * 0.1, size * 0.17, size * 0.21, size * 0.15, size * 0.2, size * 0.14);
  leaf.cubicTo(size * 0.23, size * 0.21, size * 0.18, size * 0.26, size * 0.13, size * 0.24);
  leaf.close();

  const teaPath = Skia.PathBuilder.Make();
  teaPath.moveTo(size * 0.21, size * 0.2);
  teaPath.cubicTo(size * 0.1, size * 0.1, size * 0.56, size * 0.06, size * 0.76, size * 0.22);
  teaPath.cubicTo(size * 0.98, size * 0.48, size * 0.82, size * 0.9, size * 0.42, size * 0.88);

  return {
    ticks: ticks.detach(),
    constellation: constellation.detach(),
    steam: steam.detach(),
    cup: cup.detach(),
    leaf: leaf.detach(),
    teaStroke: teaPath.detach(),
  };
}

function UnlockScene({
  collection,
  onClose,
  onCustomize,
}: {
  collection: PaidCollection;
  onClose: () => void;
  onCustomize: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const size = Math.min(width - 48, height * 0.43, 392);
  const { isNight, reading } = useAppTheme();
  const observatory = collection === 'observatory';
  const world = useMemo(
    () => getCelebrationWorld(observatory ? 'observatory' : 'teahouse'),
    [observatory],
  );
  const tone = useMemo(() => resolveWorldTone(world, isNight), [isNight, world]);

  const ink = tone.ink;
  const accent = tone.accent;
  const glowTint = safeRgba(
    mixHex(tone.secondaryAccent, '#FBE2A4', 0.4),
    isNight ? 0.26 : 0.22,
    tone.glow,
  );
  const ornamentRule = safeRgba(accent, isNight ? 0.34 : 0.28, reading.border);
  const motifs = useMemo(() => collectionMotifs(size), [size]);
  const diamondPath = useMemo(() => buildBookplateGlintPath(5.2), []);
  const image = useImage(COLLECTION_SHOWCASES[collection][0]);
  const reducedMotion = Boolean(useReducedMotion());

  const progress = useSharedValue(reducedMotion ? 1 : 0);
  const burst = useSharedValue(0);
  const sheen = useSharedValue(reducedMotion ? 1 : 0);
  const ambient = useSharedValue(0);

  const playAnimation = useCallback(() => {
    cancelAnimation(progress);
    cancelAnimation(burst);
    cancelAnimation(sheen);
    cancelAnimation(ambient);

    progress.set(reducedMotion ? 1 : 0);
    burst.set(0);
    sheen.set(reducedMotion ? 1 : 0);
    ambient.set(0);
    if (reducedMotion) return;

    if (process.env.EXPO_OS === 'ios') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    progress.set(withTiming(1, { duration: 1900, easing: Easing.out(Easing.cubic) }));
    burst.set(
      withDelay(360, withTiming(1, { duration: 920, easing: Easing.out(Easing.cubic) })),
    );
    sheen.set(
      withDelay(540, withTiming(1, { duration: 580, easing: Easing.out(Easing.cubic) })),
    );
    ambient.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: 3600, easing: Easing.inOut(Easing.sin) }),
          withTiming(0, { duration: 3600, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
        false,
      ),
    );
  }, [ambient, burst, progress, reducedMotion, sheen]);

  useEffect(() => {
    if (!image) return;
    playAnimation();
    const hapticTimer = setTimeout(() => {
      if (process.env.EXPO_OS === 'ios') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    }, reducedMotion ? 0 : 780);
    return () => {
      clearTimeout(hapticTimer);
      cancelAnimation(progress);
      cancelAnimation(burst);
      cancelAnimation(sheen);
      cancelAnimation(ambient);
    };
  }, [ambient, burst, image, playAnimation, progress, reducedMotion, sheen]);

  const reveal = useDerivedValue(() => {
    const t = Math.min(1, progress.value * (observatory ? 1.7 : 2.0));
    return 1 - (1 - t) ** 3;
  });

  const roomTransform = useDerivedValue(() => {
    const floatY = reducedMotion ? 0 : (ambient.get() - 0.5) * 6;
    return [
      { translateY: (1 - reveal.value) * 12 + floatY },
      { scale: 0.94 + reveal.value * 0.06 },
    ];
  });

  const orbitTransform = useDerivedValue(() => [
    {
      rotate:
        (1 - (1 - progress.value) ** 3) * 0.18 +
        (reducedMotion ? 0 : (ambient.get() - 0.5) * 0.05),
    },
  ]);

  const decorationOpacity = useDerivedValue(
    () => 0.28 + Math.sin(progress.value * Math.PI) * 0.18,
  );

  const panelOpen = useDerivedValue(() => {
    const t = Math.min(1, progress.value * 2);
    return t * t * (3 - 2 * t);
  });
  const panelOpacity = useDerivedValue(() => 0.85 * (1 - panelOpen.value));
  const leftPanel = useDerivedValue(() => [{ translateX: -size * 0.45 * panelOpen.value }]);
  const rightPanel = useDerivedValue(() => [{ translateX: size * 0.45 * panelOpen.value }]);

  const steamTransform = useDerivedValue(() => [
    {
      translateY:
        -progress.value * 7 - (reducedMotion ? 0 : (ambient.get() - 0.5) * 6),
    },
  ]);

  const leafTransform = useDerivedValue(() => [
    {
      translateY:
        progress.value * 12 + (reducedMotion ? 0 : (0.5 - ambient.get()) * 7),
    },
    { translateX: Math.sin(progress.value * Math.PI) * 6 },
  ]);

  const burstOpacity = useDerivedValue(() =>
    burst.get() > 0.01 && burst.get() < 0.99 ? 0.82 : 0,
  );

  const p0 = useDerivedValue(() => computeCollectionParticle(REVEAL_PARTICLES[0], burst.get(), size));
  const p1 = useDerivedValue(() => computeCollectionParticle(REVEAL_PARTICLES[1], burst.get(), size));
  const p2 = useDerivedValue(() => computeCollectionParticle(REVEAL_PARTICLES[2], burst.get(), size));
  const p3 = useDerivedValue(() => computeCollectionParticle(REVEAL_PARTICLES[3], burst.get(), size));
  const p4 = useDerivedValue(() => computeCollectionParticle(REVEAL_PARTICLES[4], burst.get(), size));
  const p5 = useDerivedValue(() => computeCollectionParticle(REVEAL_PARTICLES[5], burst.get(), size));
  const p6 = useDerivedValue(() => computeCollectionParticle(REVEAL_PARTICLES[6], burst.get(), size));
  const p7 = useDerivedValue(() => computeCollectionParticle(REVEAL_PARTICLES[7], burst.get(), size));
  const p8 = useDerivedValue(() => computeCollectionParticle(REVEAL_PARTICLES[8], burst.get(), size));
  const p9 = useDerivedValue(() => computeCollectionParticle(REVEAL_PARTICLES[9], burst.get(), size));
  const p10 = useDerivedValue(() => computeCollectionParticle(REVEAL_PARTICLES[10], burst.get(), size));
  const p11 = useDerivedValue(() => computeCollectionParticle(REVEAL_PARTICLES[11], burst.get(), size));
  const p12 = useDerivedValue(() => computeCollectionParticle(REVEAL_PARTICLES[12], burst.get(), size));
  const p13 = useDerivedValue(() => computeCollectionParticle(REVEAL_PARTICLES[13], burst.get(), size));
  const particleTransforms = [p0, p1, p2, p3, p4, p5, p6, p7, p8, p9, p10, p11, p12, p13];

  const sheenStyle = useAnimatedStyle(() => {
    const p = sheen.get();
    if (reducedMotion || p <= 0.01 || p >= 0.99) return { opacity: 0 };
    return {
      opacity: Math.sin(p * Math.PI) * (isNight ? 0.24 : 0.36),
      transform: [{ translateX: -size + p * size * 2 }, { rotate: '22deg' }],
    };
  });

  const copyStyle = useAnimatedStyle(() => {
    const t = Math.min(1, progress.value * 1.45);
    return {
      opacity: t,
      transform: [{ translateY: (1 - t) * 14 }],
    };
  });

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: reading.background }]}>
      <StatusBar style={isNight ? 'light' : 'dark'} />
      <View style={styles.top}>
        <TactileCloseButton variant="surface" isNight={isNight} onPress={onClose} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Rever animação de ${PAID_COLLECTIONS[collection].name}`}
          onPress={playAnimation}
        >
          <TactileCard
            isNight={isNight}
            radius={26}
            backgroundColor={tone.stageBg}
            borderColor={reading.border}
            style={[styles.artwork, { width: size, height: size }]}
          >
            <Canvas style={{ width: size, height: size }} accessibilityElementsHidden>
              {/* Soft Studio Radial Glow */}
              <Group opacity={reveal}>
                <Circle cx={size / 2} cy={size / 2} r={size * 0.46}>
                  <RadialGradient
                    c={vec(size / 2, size / 2)}
                    r={size * 0.46}
                    colors={[glowTint, 'rgba(0,0,0,0)']}
                    positions={[0, 1]}
                  />
                </Circle>
              </Group>

              {/* Engraved Ex-Libris corner marks */}
              <Line p1={vec(16, 16)} p2={vec(28, 16)} color={ornamentRule} strokeWidth={1} />
              <Line p1={vec(16, 16)} p2={vec(16, 28)} color={ornamentRule} strokeWidth={1} />
              <Line p1={vec(size - 16, size - 16)} p2={vec(size - 28, size - 16)} color={ornamentRule} strokeWidth={1} />
              <Line p1={vec(size - 16, size - 16)} p2={vec(size - 16, size - 28)} color={ornamentRule} strokeWidth={1} />

              <Group opacity={decorationOpacity}>
                {observatory ? (
                  <Group origin={{ x: size / 2, y: size / 2 }} transform={orbitTransform}>
                    <Oval
                      x={size * 0.08}
                      y={size * 0.24}
                      width={size * 0.84}
                      height={size * 0.52}
                      color={accent}
                      style="stroke"
                      strokeWidth={1.2}
                    />
                    <Oval
                      x={size * 0.23}
                      y={size * 0.08}
                      width={size * 0.54}
                      height={size * 0.84}
                      color={accent}
                      style="stroke"
                      strokeWidth={1}
                    />
                    <Circle
                      cx={size / 2}
                      cy={size / 2}
                      r={size * 0.46}
                      color={accent}
                      style="stroke"
                      strokeWidth={0.7}
                    />
                    <Path path={motifs.ticks} color={accent} style="stroke" strokeWidth={1} />
                    <Path
                      path={motifs.constellation}
                      color={accent}
                      style="stroke"
                      strokeWidth={1.1}
                      end={reveal}
                    />
                    <Circle cx={size * 0.96} cy={size / 2} r={3.5} color={accent} />
                    {STARS.map((star, i) => (
                      <Circle
                        key={i}
                        cx={size * star.x}
                        cy={size * star.y}
                        r={i % 2 ? 2.5 : 1.8}
                        color={accent}
                      />
                    ))}
                  </Group>
                ) : (
                  <>
                    <Path
                      path={motifs.teaStroke}
                      start={0}
                      end={reveal}
                      style="stroke"
                      strokeWidth={1.5}
                      strokeCap="round"
                      color={accent}
                    />
                    <Group transform={leafTransform}>
                      <Path path={motifs.leaf} color={accent} />
                      <Oval x={size * 0.83} y={size * 0.64} width={6} height={14} color={accent} />
                    </Group>
                    <Path path={motifs.cup} color={ink} style="stroke" strokeWidth={1.4} />
                    <Group transform={steamTransform}>
                      <Path
                        path={motifs.steam}
                        color={accent}
                        style="stroke"
                        strokeWidth={1.3}
                        strokeCap="round"
                        end={reveal}
                      />
                    </Group>
                  </>
                )}
              </Group>

              <Group
                opacity={reveal}
                origin={{ x: size / 2, y: size / 2 }}
                transform={roomTransform}
              >
                <SkiaImage image={image} x={0} y={0} width={size} height={size} fit="contain" />
              </Group>

              <Group opacity={burstOpacity}>
                {REVEAL_PARTICLES.map((seed, idx) => (
                  <Group key={`cp-${idx}`} transform={particleTransforms[idx]}>
                    {seed.diamond ? (
                      <Path path={diamondPath} color={accent} />
                    ) : (
                      <Circle cx={0} cy={0} r={seed.size} color={accent} />
                    )}
                  </Group>
                ))}
              </Group>

              {!observatory ? (
                <Group opacity={panelOpacity}>
                  {[leftPanel, rightPanel].map((transform, side) => (
                    <Group key={side} transform={transform}>
                      <Rect
                        x={size * (0.08 + side * 0.42)}
                        y={size * 0.16}
                        width={size * 0.42}
                        height={size * 0.66}
                        color={reading.surfaceAlt}
                      />
                      <Rect
                        x={size * (0.08 + side * 0.42)}
                        y={size * 0.16}
                        width={size * 0.42}
                        height={size * 0.66}
                        color={accent}
                        style="stroke"
                        strokeWidth={1.5}
                      />
                      {[1, 2].map((i) => (
                        <Rect
                          key={i}
                          x={size * (0.08 + side * 0.42 + i * 0.14)}
                          y={size * 0.16}
                          width={1}
                          height={size * 0.66}
                          color={accent}
                        />
                      ))}
                      {[1, 2, 3, 4].map((i) => (
                        <Rect
                          key={i}
                          x={size * (0.08 + side * 0.42)}
                          y={size * (0.16 + i * 0.132)}
                          width={size * 0.42}
                          height={1}
                          color={accent}
                        />
                      ))}
                    </Group>
                  ))}
                </Group>
              ) : null}
            </Canvas>

            {/* Diagonal specular sheen sweep */}
            <Animated.View pointerEvents="none" style={[styles.sheenBand, sheenStyle]} />
          </TactileCard>
        </Pressable>

        {!reducedMotion ? (
          <Pressable
            accessibilityRole="button"
            onPress={playAnimation}
            style={({ pressed }) => [styles.replayBtn, pressed && controls.buttonPressed]}
          >
            <Ionicons name="refresh-outline" size={14} color={reading.muted} accessible={false} />
            <Text style={[styles.replayText, { color: reading.muted }]}>Rever animação</Text>
          </Pressable>
        ) : null}

        <Animated.View style={[styles.copy, copyStyle]}>
          <View style={styles.eyebrowRow}>
            <View style={[styles.eyebrowRule, { backgroundColor: ornamentRule }]} />
            <Text style={[styles.eyebrowText, { color: accent }]}>COLEÇÃO DESBLOQUEADA</Text>
            <View style={[styles.eyebrowRule, { backgroundColor: ornamentRule }]} />
          </View>
          <Text accessibilityRole="header" style={[styles.title, { color: ink }]}>
            {PAID_COLLECTIONS[collection].name}
          </Text>
          <Text style={[styles.description, { color: reading.muted }]}>
            {observatory
              ? 'Experimente os móveis e acabamentos do Observatório na sua sala.'
              : 'Experimente os móveis e acabamentos da Casa de Chá na sua sala.'}
          </Text>
        </Animated.View>
      </ScrollView>

      <View style={styles.footer}>
        <PrimaryButton
          label="Personalizar com a coleção"
          backgroundColor={tone.actionBg}
          textColor={tone.actionText}
          isNight={isNight}
          onPress={onCustomize}
        />
      </View>
    </SafeAreaView>
  );
}

export function CollectionUnlock({
  preview,
  onPreviewClose,
}: {
  preview?: PaidCollection;
  onPreviewClose?: () => void;
} = {}) {
  const unlocked = useCollectionPurchases((state) => state.unlocked);
  const collection = preview ?? unlocked[0];
  const close = () => {
    if (preview) onPreviewClose?.();
    else useCollectionPurchases.setState((state) => ({ unlocked: state.unlocked.slice(1) }));
  };
  return (
    <TransitionModal visible={Boolean(collection)} presentationStyle="fullScreen" onRequestClose={close}>
      <SafeAreaProvider>
        {collection ? (
          <UnlockScene
            key={collection}
            collection={collection}
            onClose={close}
            onCustomize={() => {
              close();
              if (!preview) {
                router.navigate({ pathname: '/', params: { unlockedCollection: collection } });
              }
            }}
          />
        ) : null}
      </SafeAreaProvider>
    </TransitionModal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 24 },
  top: { alignItems: 'flex-end', paddingTop: 8 },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    paddingVertical: 12,
  },
  artwork: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheenBand: {
    position: 'absolute',
    width: 72,
    height: '140%',
    backgroundColor: 'rgba(255, 250, 240, 0.72)',
  },
  replayBtn: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: -4,
  },
  replayText: { fontSize: 12.5, fontWeight: '500' },
  copy: { alignItems: 'center', gap: 8 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  eyebrowRule: { width: 20, height: StyleSheet.hairlineWidth },
  eyebrowText: { fontSize: 11, fontWeight: '700', letterSpacing: 1.3 },
  title: { fontFamily: typography.editorial, fontSize: 34, lineHeight: 42, textAlign: 'center' },
  description: { fontSize: 15, lineHeight: 22, textAlign: 'center', maxWidth: 330 },
  footer: { paddingVertical: 12 },
});
