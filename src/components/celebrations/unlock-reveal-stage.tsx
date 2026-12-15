import Ionicons from '@expo/vector-icons/Ionicons';
import {
  Canvas,
  Circle,
  Group,
  Line,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Skia,
  vec,
} from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { Image, type ImageSource } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  buildBookplateGlintPath,
  mixHex,
  parseHex,
  safeRgba,
  TactileCloseButton,
} from '@/src/components/celebrations/event-dialog-chrome';
import type { WorldTone } from '@/src/components/celebrations/theme-worlds';
import { PrimaryButton } from '@/src/components/primary-button';
import { controls, typography } from '@/src/theme';

const RAY_COUNT = 12;
const ANTICIPATION_MS = 1050;
const SPOTLIGHT_HOLD_MS = 460;

type DustSeed = {
  xFrac: number;
  startYFrac: number;
  driftX: number;
  speed: number;
  radius: number;
  alpha: number;
};

// 12 delicate ascending literary dust motes during Act 1 anticipation
const DUST_SEEDS: readonly DustSeed[] = [
  { xFrac: 0.14, startYFrac: 0.72, driftX: 8, speed: 0.24, radius: 2.0, alpha: 0.42 },
  { xFrac: 0.24, startYFrac: 0.62, driftX: -10, speed: 0.31, radius: 1.5, alpha: 0.34 },
  { xFrac: 0.32, startYFrac: 0.78, driftX: 6, speed: 0.27, radius: 2.2, alpha: 0.38 },
  { xFrac: 0.41, startYFrac: 0.68, driftX: -7, speed: 0.35, radius: 1.6, alpha: 0.44 },
  { xFrac: 0.58, startYFrac: 0.74, driftX: 9, speed: 0.29, radius: 1.8, alpha: 0.36 },
  { xFrac: 0.67, startYFrac: 0.64, driftX: -8, speed: 0.33, radius: 2.1, alpha: 0.40 },
  { xFrac: 0.76, startYFrac: 0.76, driftX: 11, speed: 0.25, radius: 1.5, alpha: 0.32 },
  { xFrac: 0.85, startYFrac: 0.66, driftX: -9, speed: 0.30, radius: 2.0, alpha: 0.38 },
  { xFrac: 0.21, startYFrac: 0.46, driftX: 7, speed: 0.22, radius: 1.4, alpha: 0.28 },
  { xFrac: 0.36, startYFrac: 0.38, driftX: -6, speed: 0.26, radius: 1.7, alpha: 0.30 },
  { xFrac: 0.64, startYFrac: 0.40, driftX: 7, speed: 0.25, radius: 1.6, alpha: 0.30 },
  { xFrac: 0.80, startYFrac: 0.48, driftX: -8, speed: 0.23, radius: 1.4, alpha: 0.28 },
];

type BurstParticleSeed = {
  angle: number;
  dist: number;
  size: number;
  kind: 'diamond' | 'dot';
  spin: number;
  tone: 'gold' | 'accent';
};

// 20 celebratory organic bookplate particles bursting radially on Act 2
const BURST_PARTICLES: readonly BurstParticleSeed[] = Array.from({ length: 20 }, (_, i) => {
  const baseAngle = (i / 20) * Math.PI * 2 - Math.PI / 2;
  const jitter = ((i % 3) - 1) * 0.14;
  return {
    angle: baseAngle + jitter,
    dist: 112 + (i % 4) * 28,
    size: i % 3 === 0 ? 6.8 : i % 2 === 0 ? 4.8 : 2.6,
    kind: i % 2 === 0 ? 'diamond' : 'dot',
    spin: (i % 2 === 0 ? 1 : -1) * (0.6 + (i % 3) * 0.35),
    tone: i % 3 === 1 ? 'accent' : 'gold',
  };
});

type GlintSeed = {
  angle: number;
  dist: number;
  size: number;
  kind: 'diamond' | 'dot';
  driftPhase: number;
};

// Asymmetric refined resting bookplate glints in Act 3
const GLINT_SEEDS: readonly GlintSeed[] = [
  { angle: -2.28, dist: 142, size: 7.2, kind: 'diamond', driftPhase: 1 },
  { angle: -1.18, dist: 158, size: 3.0, kind: 'dot', driftPhase: -1 },
  { angle: -0.52, dist: 148, size: 6.2, kind: 'diamond', driftPhase: 1 },
  { angle: 0.28, dist: 164, size: 2.8, kind: 'dot', driftPhase: -1 },
  { angle: 2.38, dist: 152, size: 6.8, kind: 'diamond', driftPhase: -1 },
  { angle: 2.94, dist: 138, size: 2.8, kind: 'dot', driftPhase: 1 },
];

function computeDustTransform(
  seed: DustSeed,
  p: number,
  width: number,
  height: number,
) {
  'worklet';
  const x = seed.xFrac * width + Math.sin(p * Math.PI * 1.4) * seed.driftX;
  const y = (seed.startYFrac - p * seed.speed) * height;
  return [{ translateX: x }, { translateY: y }];
}

function computeBurstTransform(
  seed: BurstParticleSeed,
  b: number,
  stageCenterX: number,
  stageCenterY: number,
  settleOffset: number,
) {
  'worklet';
  const easeOut = 1 - (1 - b) ** 3;
  const x = stageCenterX + Math.cos(seed.angle) * seed.dist * easeOut;
  const y =
    stageCenterY -
    settleOffset +
    Math.sin(seed.angle) * seed.dist * easeOut +
    b * b * 18;
  const scale = b < 0.22 ? b / 0.22 : Math.max(0, 1 - (b - 0.22) / 0.78);
  return [
    { translateX: x },
    { translateY: y },
    { rotate: b * seed.spin },
    { scale: Math.max(0, scale) },
  ];
}

function computeGlintTransform(
  angle: number,
  dist: number,
  driftPhase: number,
  stageCenterX: number,
  stageCenterY: number,
  r: number,
  s: number,
  f: number,
) {
  'worklet';
  const clampedR = Math.max(0, Math.min(1.12, r));
  const burst = 0.22 + clampedR * 0.84;
  return [
    { translateX: stageCenterX + Math.cos(angle) * dist * burst },
    {
      translateY:
        stageCenterY - s * 22 + Math.sin(angle) * dist * burst + (f - 0.5) * 8 * driftPhase,
    },
    { scale: Math.max(0, Math.min(1, r * 1.15)) },
  ];
}

function buildSunburstPath(radius: number) {
  const path = Skia.Path.Make();
  const wedgeAngle = (Math.PI * 2) / (RAY_COUNT * 2);
  for (let i = 0; i < RAY_COUNT; i++) {
    const start = i * wedgeAngle * 2;
    const end = start + wedgeAngle * 0.92;
    path.moveTo(0, 0);
    path.lineTo(Math.cos(start) * radius, Math.sin(start) * radius);
    path.lineTo(Math.cos(end) * radius, Math.sin(end) * radius);
    path.close();
  }
  return path;
}

function buildChargeCirclePath(radius: number) {
  const path = Skia.Path.Make();
  path.addCircle(0, 0, radius);
  return path;
}

function resolveStagePalette(tone: WorldTone, isNight: boolean) {
  const baseAccent = parseHex(tone.accent) ? tone.accent : '#536149';
  const secondary = parseHex(tone.secondaryAccent) ? tone.secondaryAccent : '#C4923E';

  // Act 1: Deep atmospheric atelier anticipation backdrop
  const anticipationBg = isNight
    ? mixHex(baseAccent, '#110E0C', 0.74)
    : mixHex(baseAccent, '#191412', 0.54);
  const anticipationGlow = safeRgba(
    mixHex(secondary, '#FBE2A4', 0.45),
    isNight ? 0.34 : 0.40,
    'rgba(245, 210, 140, 0.35)',
  );
  const chargeRingColor = safeRgba(
    mixHex(secondary, '#FAF0D6', 0.60),
    0.58,
    'rgba(250, 240, 214, 0.58)',
  );
  const dustColor = mixHex(secondary, '#FAF0D6', 0.65);
  const silhouetteTint = mixHex(anticipationBg, '#090706', 0.64);

  // Act 2 & 3: Warm studio atmosphere + feathered volumetric sunburst
  const revealBase = isNight
    ? mixHex(baseAccent, '#181411', 0.80)
    : mixHex(tone.stageBg, '#F6EDD9', 0.58);
  const sunburstCenter = isNight ? mixHex(secondary, '#5E4728', 0.44) : '#FFF9EB';
  const sunburstMid = isNight
    ? mixHex(baseAccent, '#262018', 0.70)
    : mixHex(secondary, '#F4DFB0', 0.64);
  const rayPeak = safeRgba(
    mixHex(secondary, '#F7DF9C', isNight ? 0.45 : 0.35),
    isNight ? 0.32 : 0.40,
    'rgba(235, 198, 120, 0.34)',
  );
  const rayMid = safeRgba(
    mixHex(secondary, '#E8C57B', 0.5),
    isNight ? 0.13 : 0.17,
    'rgba(220, 180, 105, 0.15)',
  );
  const rayFade = safeRgba(secondary, 0, 'rgba(220, 180, 105, 0)');

  // Engraved medallion & bookplate ticks
  const medallionStroke = safeRgba(
    mixHex(secondary, '#FAF0D6', 0.4),
    isNight ? 0.26 : 0.30,
    'rgba(214, 184, 122, 0.28)',
  );
  const glintColor = isNight
    ? mixHex(secondary, '#F8E3AE', 0.55)
    : mixHex(baseAccent, '#B88435', 0.55);
  const burstAccentColor = isNight
    ? mixHex(baseAccent, '#FAF0D6', 0.45)
    : mixHex(baseAccent, '#5E4320', 0.25);

  const revealInk = isNight ? '#FAF3E7' : '#2A201A';
  const revealMuted = isNight ? '#CBC0B0' : '#594A3F';
  const eyebrowText = isNight
    ? mixHex(secondary, '#F3DBA0', 0.55)
    : mixHex(baseAccent, '#5A3E1B', 0.42);
  const ornamentRule = safeRgba(eyebrowText, isNight ? 0.34 : 0.28, 'rgba(180, 150, 95, 0.3)');

  const contactShadowCore = isNight ? 'rgba(0, 0, 0, 0.34)' : 'rgba(64, 46, 26, 0.16)';
  const contactShadowMid = isNight ? 'rgba(0, 0, 0, 0.12)' : 'rgba(64, 46, 26, 0.05)';

  return {
    anticipationBg,
    anticipationGlow,
    chargeRingColor,
    dustColor,
    silhouetteTint,
    revealBase,
    sunburstCenter,
    sunburstMid,
    rayPeak,
    rayMid,
    rayFade,
    medallionStroke,
    glintColor,
    burstAccentColor,
    revealInk,
    revealMuted,
    eyebrowText,
    ornamentRule,
    contactShadowCore,
    contactShadowMid,
    actionBg: tone.actionBg,
    actionText: tone.actionText,
    bloomPeak: isNight ? 'rgba(251, 234, 208, 0.42)' : 'rgba(255, 252, 244, 0.72)',
    bloomMid: isNight ? 'rgba(247, 223, 172, 0.16)' : 'rgba(255, 246, 224, 0.32)',
    ringColor: isNight ? '#F7DFAC' : '#FFF8E4',
    bottomFadeTop: isNight ? 'rgba(24, 20, 17, 0)' : 'rgba(246, 237, 217, 0)',
    bottomFadeEnd: isNight ? 'rgba(24, 20, 17, 0.90)' : 'rgba(246, 237, 217, 0.92)',
  };
}

export type UnlockRevealAction = {
  label: string;
  onPress: () => void;
};

export function UnlockRevealStage({
  tone,
  isNight,
  eyebrow,
  title,
  description,
  heroImage,
  renderRevealedHero,
  primaryAction,
  secondaryAction,
  onClose,
  playKey = 0,
  headerBadge,
  onReplay,
  replayLabel = 'Rever animação',
}: {
  tone: WorldTone;
  isNight: boolean;
  eyebrow: string;
  title: string;
  description: string;
  heroImage?: ImageSource | number;
  renderRevealedHero?: (revealed: boolean) => ReactNode;
  primaryAction: UnlockRevealAction;
  secondaryAction?: UnlockRevealAction;
  onClose?: () => void;
  playKey?: number;
  headerBadge?: ReactNode;
  onReplay?: () => void;
  replayLabel?: string;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();

  const [revealedPlayKey, setRevealedPlayKey] = useState<number | null>(null);
  const revealed = Boolean(reducedMotion) || revealedPlayKey === playKey;
  const revealTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hapticTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  // Shared UI-thread clocks (Reanimated v4 .get()/.set())
  const anticipation = useSharedValue(0);
  const silhouetteScale = useSharedValue(reducedMotion ? 1 : 0.28);
  const silhouetteSquash = useSharedValue(0);
  const silhouetteSway = useSharedValue(0);
  const reveal = useSharedValue(reducedMotion ? 1 : 0);
  const revealCut = useSharedValue(reducedMotion ? 1 : 0);
  const heroLeap = useSharedValue(0);
  const heroTilt = useSharedValue(0);
  const sheenProgress = useSharedValue(reducedMotion ? 1 : 0);
  const bloom = useSharedValue(0);
  const burst = useSharedValue(0);
  const ring = useSharedValue(0);
  const ringSecondary = useSharedValue(0);
  const raysSpin = useSharedValue(0);
  const settle = useSharedValue(reducedMotion ? 1 : 0);
  const ambientFloat = useSharedValue(0);

  const stageCenterX = width / 2;
  const stageCenterY = Math.min(height * 0.40, 336);
  const sunburstRadius = Math.hypot(width, height) * 0.82;

  const sunburstPath = useMemo(() => buildSunburstPath(sunburstRadius), [sunburstRadius]);
  const chargeOuterPath = useMemo(() => buildChargeCirclePath(108), []);
  const chargeInnerPath = useMemo(() => buildChargeCirclePath(94), []);
  const burstDiamondPath = useMemo(() => buildBookplateGlintPath(6.5), []);
  const glintPaths = useMemo(
    () => GLINT_SEEDS.map((g) => (g.kind === 'diamond' ? buildBookplateGlintPath(g.size) : null)),
    [],
  );

  const palette = useMemo(() => resolveStagePalette(tone, isNight), [isNight, tone]);

  const clearTimers = useCallback(() => {
    if (revealTimeoutRef.current) {
      clearTimeout(revealTimeoutRef.current);
      revealTimeoutRef.current = null;
    }
    for (const timer of hapticTimersRef.current) clearTimeout(timer);
    hapticTimersRef.current = [];
  }, []);

  const scheduleBurstValues = useCallback(
    (delayMs: number) => {
      const wrap = <T,>(anim: T): T => (delayMs > 0 ? (withDelay(delayMs, anim as never) as T) : anim);

      revealCut.set(wrap(withTiming(1, { duration: 100, easing: Easing.out(Easing.quad) })));

      reveal.set(
        wrap(
          withSpring(1, {
            damping: 11,
            stiffness: 185,
            mass: 0.74,
            reduceMotion: ReduceMotion.System,
          }),
        ),
      );

      heroLeap.set(
        wrap(
          withSequence(
            withTiming(-26, { duration: 170, easing: Easing.out(Easing.cubic) }),
            withSpring(0, { damping: 12, stiffness: 150, mass: 0.78 }),
          ),
        ),
      );

      heroTilt.set(
        wrap(
          withSequence(
            withTiming(-1, { duration: 120, easing: Easing.out(Easing.quad) }),
            withSpring(0, { damping: 10, stiffness: 155, mass: 0.72 }),
          ),
        ),
      );

      bloom.set(
        wrap(
          withSequence(
            withTiming(1, { duration: 90, easing: Easing.out(Easing.quad) }),
            withTiming(0, { duration: 420, easing: Easing.out(Easing.cubic) }),
          ),
        ),
      );

      burst.set(wrap(withTiming(1, { duration: 880, easing: Easing.out(Easing.cubic) })));

      ring.set(wrap(withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) })));
      ringSecondary.set(
        withDelay(delayMs + 85, withTiming(1, { duration: 680, easing: Easing.out(Easing.cubic) })),
      );

      sheenProgress.set(
        withDelay(delayMs + 140, withTiming(1, { duration: 540, easing: Easing.out(Easing.cubic) })),
      );

      settle.set(
        withDelay(
          delayMs + SPOTLIGHT_HOLD_MS,
          withTiming(1, {
            duration: 460,
            easing: Easing.out(Easing.cubic),
            reduceMotion: ReduceMotion.System,
          }),
        ),
      );

      raysSpin.set(
        wrap(
          withRepeat(
            withTiming(Math.PI * 2, { duration: 30000, easing: Easing.linear }),
            -1,
            false,
          ),
        ),
      );

      ambientFloat.set(
        withDelay(
          delayMs + 340,
          withRepeat(
            withSequence(
              withTiming(1, { duration: 2100, easing: Easing.inOut(Easing.sin) }),
              withTiming(0, { duration: 2100, easing: Easing.inOut(Easing.sin) }),
            ),
            -1,
            false,
          ),
        ),
      );
    },
    [
      ambientFloat,
      bloom,
      burst,
      heroLeap,
      heroTilt,
      raysSpin,
      reveal,
      revealCut,
      ring,
      ringSecondary,
      settle,
      sheenProgress,
    ],
  );

  const handleSkipToReveal = useCallback(() => {
    if (revealed) return;
    clearTimers();
    setRevealedPlayKey(playKey);
    if (Platform.OS === 'ios') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    cancelAnimation(anticipation);
    cancelAnimation(silhouetteScale);
    cancelAnimation(silhouetteSquash);
    cancelAnimation(silhouetteSway);
    cancelAnimation(reveal);
    cancelAnimation(revealCut);
    cancelAnimation(heroLeap);
    cancelAnimation(heroTilt);
    cancelAnimation(sheenProgress);
    cancelAnimation(bloom);
    cancelAnimation(burst);
    cancelAnimation(ring);
    cancelAnimation(ringSecondary);
    cancelAnimation(raysSpin);
    cancelAnimation(settle);
    cancelAnimation(ambientFloat);

    silhouetteSway.set(0);
    silhouetteSquash.set(0);
    ring.set(0);
    ringSecondary.set(0);
    burst.set(0);
    sheenProgress.set(0);
    scheduleBurstValues(0);
  }, [
    ambientFloat,
    anticipation,
    bloom,
    burst,
    clearTimers,
    heroLeap,
    heroTilt,
    playKey,
    raysSpin,
    reveal,
    revealCut,
    revealed,
    ring,
    ringSecondary,
    scheduleBurstValues,
    settle,
    sheenProgress,
    silhouetteScale,
    silhouetteSquash,
    silhouetteSway,
  ]);

  useEffect(() => {
    clearTimers();
    cancelAnimation(anticipation);
    cancelAnimation(silhouetteScale);
    cancelAnimation(silhouetteSquash);
    cancelAnimation(silhouetteSway);
    cancelAnimation(reveal);
    cancelAnimation(revealCut);
    cancelAnimation(heroLeap);
    cancelAnimation(heroTilt);
    cancelAnimation(sheenProgress);
    cancelAnimation(bloom);
    cancelAnimation(burst);
    cancelAnimation(ring);
    cancelAnimation(ringSecondary);
    cancelAnimation(raysSpin);
    cancelAnimation(settle);
    cancelAnimation(ambientFloat);

    if (reducedMotion) {
      anticipation.set(1);
      silhouetteScale.set(1);
      reveal.set(1);
      revealCut.set(1);
      heroLeap.set(0);
      sheenProgress.set(1);
      bloom.set(0);
      burst.set(1);
      ring.set(1);
      ringSecondary.set(1);
      settle.set(1);
      return clearTimers;
    }

    anticipation.set(0);
    silhouetteScale.set(0.28);
    silhouetteSquash.set(0);
    silhouetteSway.set(0);
    reveal.set(0);
    revealCut.set(0);
    heroLeap.set(24);
    heroTilt.set(0);
    sheenProgress.set(0);
    bloom.set(0);
    burst.set(0);
    ring.set(0);
    ringSecondary.set(0);
    raysSpin.set(0);
    settle.set(0);
    ambientFloat.set(0);

    // Act 1 (~1.05s): Converging light, rising dust motes, Ex-Libris ring tracing & pre-burst squash
    anticipation.set(withTiming(1, { duration: ANTICIPATION_MS, easing: Easing.out(Easing.cubic) }));

    silhouetteScale.set(
      withSequence(
        withTiming(1.04, {
          duration: ANTICIPATION_MS - 210,
          easing: Easing.bezier(0.22, 0.78, 0.36, 1),
        }),
        withTiming(0.86, {
          duration: 210,
          easing: Easing.inOut(Easing.cubic),
        }),
      ),
    );

    silhouetteSquash.set(
      withDelay(
        ANTICIPATION_MS - 210,
        withTiming(1, { duration: 210, easing: Easing.inOut(Easing.cubic) }),
      ),
    );

    silhouetteSway.set(
      withSequence(
        withTiming(-0.6, { duration: 260, easing: Easing.inOut(Easing.sin) }),
        withTiming(0.7, { duration: 280, easing: Easing.inOut(Easing.sin) }),
        withTiming(-0.45, { duration: 250, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 240, easing: Easing.out(Easing.cubic) }),
      ),
    );

    scheduleBurstValues(ANTICIPATION_MS);

    if (Platform.OS === 'ios') {
      hapticTimersRef.current.push(
        setTimeout(() => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light), 300),
        setTimeout(() => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium), ANTICIPATION_MS - 220),
        setTimeout(() => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success), ANTICIPATION_MS),
      );
    }

    revealTimeoutRef.current = setTimeout(() => {
      setRevealedPlayKey(playKey);
    }, ANTICIPATION_MS);

    return () => {
      clearTimers();
      cancelAnimation(anticipation);
      cancelAnimation(silhouetteScale);
      cancelAnimation(silhouetteSquash);
      cancelAnimation(silhouetteSway);
      cancelAnimation(reveal);
      cancelAnimation(revealCut);
      cancelAnimation(heroLeap);
      cancelAnimation(heroTilt);
      cancelAnimation(sheenProgress);
      cancelAnimation(bloom);
      cancelAnimation(burst);
      cancelAnimation(ring);
      cancelAnimation(ringSecondary);
      cancelAnimation(raysSpin);
      cancelAnimation(settle);
      cancelAnimation(ambientFloat);
    };
  }, [
    ambientFloat,
    anticipation,
    bloom,
    burst,
    clearTimers,
    heroLeap,
    heroTilt,
    playKey,
    raysSpin,
    reducedMotion,
    reveal,
    revealCut,
    ring,
    ringSecondary,
    scheduleBurstValues,
    settle,
    sheenProgress,
    silhouetteScale,
    silhouetteSquash,
    silhouetteSway,
  ]);

  // Skia derived values
  const act1Opacity = useDerivedValue(() => Math.max(0, 1 - revealCut.get() * 1.6));
  const act1SpotlightRadius = useDerivedValue(() => 70 + anticipation.get() * 170);
  const chargeRingEnd = useDerivedValue(() => Math.min(1, anticipation.get() * 1.12));
  const chargeInnerEnd = useDerivedValue(() => Math.max(0, Math.min(1, (anticipation.get() - 0.14) * 1.25)));
  const revealBgOpacity = useDerivedValue(() => revealCut.get());

  const raysTransform = useDerivedValue(() => {
    const r = Math.max(0, Math.min(1.06, reveal.get()));
    const scale = 0.24 + r * 0.76;
    return [
      { translateX: stageCenterX },
      { translateY: stageCenterY - settle.get() * 22 },
      { rotate: raysSpin.get() },
      { scale },
    ];
  });
  const raysOpacity = useDerivedValue(() => Math.max(0, Math.min(1, reveal.get())));

  const medallionCenter = useDerivedValue(() => vec(stageCenterX, stageCenterY - settle.get() * 22));
  const medallionOuterR = useDerivedValue(() => 108 + Math.max(0, Math.min(1.08, reveal.get())) * 22);
  const medallionInnerR = useDerivedValue(() => 94 + Math.max(0, Math.min(1.08, reveal.get())) * 20);
  const medallionOpacity = useDerivedValue(() => Math.max(0, Math.min(1, reveal.get() * 0.9)));
  const medallionGroupTransform = useDerivedValue(() => [
    { translateX: stageCenterX },
    { translateY: stageCenterY - settle.get() * 22 },
  ]);

  const shadowTransform = useDerivedValue(() => {
    const r = revealCut.get();
    const sc = silhouetteScale.get();
    const bob = reducedMotion ? 0 : (ambientFloat.get() - 0.5) * 8;
    const growth = r > 0.1 ? 0.9 + Math.min(1, reveal.get()) * 0.14 - bob * 0.008 : 0.36 + sc * 0.52;
    return [
      { translateX: stageCenterX },
      { translateY: stageCenterY + 104 - settle.get() * 20 },
      { scaleX: growth },
      { scaleY: growth * 0.24 },
    ];
  });
  const shadowOpacity = useDerivedValue(() => {
    const r = revealCut.get();
    const sc = silhouetteScale.get();
    return r > 0.1 ? Math.min(1, reveal.get()) * 0.85 : Math.min(0.68, 0.22 + sc * 0.42);
  });
  const shadowGradientCenter = useMemo(() => vec(0, 0), []);

  const bloomCenter = useDerivedValue(() => vec(stageCenterX, stageCenterY - settle.get() * 22));
  const bloomRadius = useDerivedValue(() => 80 + bloom.get() * Math.max(width, height) * 0.72);
  const bloomOpacity = useDerivedValue(() => bloom.get());

  const ringRadius = useDerivedValue(() => 34 + ring.get() * Math.max(width, height) * 0.52);
  const ringOpacity = useDerivedValue(() => (1 - ring.get()) * (ring.get() > 0.01 ? 0.52 : 0));
  const ringSecondaryRadius = useDerivedValue(() => 24 + ringSecondary.get() * Math.max(width, height) * 0.58);
  const ringSecondaryOpacity = useDerivedValue(() => (1 - ringSecondary.get()) * (ringSecondary.get() > 0.01 ? 0.24 : 0));
  const ringCenter = useDerivedValue(() => vec(stageCenterX, stageCenterY - settle.get() * 22));

  const glowCenter = useDerivedValue(() => vec(stageCenterX, stageCenterY - settle.get() * 22));
  const glowRadius = useDerivedValue(() => Math.max(width, height) * 0.72);
  const rayGradientCenter = useMemo(() => vec(0, 0), []);
  const rayGradientRadius = sunburstRadius * 0.78;

  // 12 Act 1 ascending dust motes
  const d0 = useDerivedValue(() => computeDustTransform(DUST_SEEDS[0], anticipation.get(), width, height));
  const d1 = useDerivedValue(() => computeDustTransform(DUST_SEEDS[1], anticipation.get(), width, height));
  const d2 = useDerivedValue(() => computeDustTransform(DUST_SEEDS[2], anticipation.get(), width, height));
  const d3 = useDerivedValue(() => computeDustTransform(DUST_SEEDS[3], anticipation.get(), width, height));
  const d4 = useDerivedValue(() => computeDustTransform(DUST_SEEDS[4], anticipation.get(), width, height));
  const d5 = useDerivedValue(() => computeDustTransform(DUST_SEEDS[5], anticipation.get(), width, height));
  const d6 = useDerivedValue(() => computeDustTransform(DUST_SEEDS[6], anticipation.get(), width, height));
  const d7 = useDerivedValue(() => computeDustTransform(DUST_SEEDS[7], anticipation.get(), width, height));
  const d8 = useDerivedValue(() => computeDustTransform(DUST_SEEDS[8], anticipation.get(), width, height));
  const d9 = useDerivedValue(() => computeDustTransform(DUST_SEEDS[9], anticipation.get(), width, height));
  const d10 = useDerivedValue(() => computeDustTransform(DUST_SEEDS[10], anticipation.get(), width, height));
  const d11 = useDerivedValue(() => computeDustTransform(DUST_SEEDS[11], anticipation.get(), width, height));
  const dustTransforms = [d0, d1, d2, d3, d4, d5, d6, d7, d8, d9, d10, d11];

  // 20 Act 2 celebratory organic burst particles
  const bp0 = useDerivedValue(() => computeBurstTransform(BURST_PARTICLES[0], burst.get(), stageCenterX, stageCenterY, settle.get() * 22));
  const bp1 = useDerivedValue(() => computeBurstTransform(BURST_PARTICLES[1], burst.get(), stageCenterX, stageCenterY, settle.get() * 22));
  const bp2 = useDerivedValue(() => computeBurstTransform(BURST_PARTICLES[2], burst.get(), stageCenterX, stageCenterY, settle.get() * 22));
  const bp3 = useDerivedValue(() => computeBurstTransform(BURST_PARTICLES[3], burst.get(), stageCenterX, stageCenterY, settle.get() * 22));
  const bp4 = useDerivedValue(() => computeBurstTransform(BURST_PARTICLES[4], burst.get(), stageCenterX, stageCenterY, settle.get() * 22));
  const bp5 = useDerivedValue(() => computeBurstTransform(BURST_PARTICLES[5], burst.get(), stageCenterX, stageCenterY, settle.get() * 22));
  const bp6 = useDerivedValue(() => computeBurstTransform(BURST_PARTICLES[6], burst.get(), stageCenterX, stageCenterY, settle.get() * 22));
  const bp7 = useDerivedValue(() => computeBurstTransform(BURST_PARTICLES[7], burst.get(), stageCenterX, stageCenterY, settle.get() * 22));
  const bp8 = useDerivedValue(() => computeBurstTransform(BURST_PARTICLES[8], burst.get(), stageCenterX, stageCenterY, settle.get() * 22));
  const bp9 = useDerivedValue(() => computeBurstTransform(BURST_PARTICLES[9], burst.get(), stageCenterX, stageCenterY, settle.get() * 22));
  const bp10 = useDerivedValue(() => computeBurstTransform(BURST_PARTICLES[10], burst.get(), stageCenterX, stageCenterY, settle.get() * 22));
  const bp11 = useDerivedValue(() => computeBurstTransform(BURST_PARTICLES[11], burst.get(), stageCenterX, stageCenterY, settle.get() * 22));
  const bp12 = useDerivedValue(() => computeBurstTransform(BURST_PARTICLES[12], burst.get(), stageCenterX, stageCenterY, settle.get() * 22));
  const bp13 = useDerivedValue(() => computeBurstTransform(BURST_PARTICLES[13], burst.get(), stageCenterX, stageCenterY, settle.get() * 22));
  const bp14 = useDerivedValue(() => computeBurstTransform(BURST_PARTICLES[14], burst.get(), stageCenterX, stageCenterY, settle.get() * 22));
  const bp15 = useDerivedValue(() => computeBurstTransform(BURST_PARTICLES[15], burst.get(), stageCenterX, stageCenterY, settle.get() * 22));
  const bp16 = useDerivedValue(() => computeBurstTransform(BURST_PARTICLES[16], burst.get(), stageCenterX, stageCenterY, settle.get() * 22));
  const bp17 = useDerivedValue(() => computeBurstTransform(BURST_PARTICLES[17], burst.get(), stageCenterX, stageCenterY, settle.get() * 22));
  const bp18 = useDerivedValue(() => computeBurstTransform(BURST_PARTICLES[18], burst.get(), stageCenterX, stageCenterY, settle.get() * 22));
  const bp19 = useDerivedValue(() => computeBurstTransform(BURST_PARTICLES[19], burst.get(), stageCenterX, stageCenterY, settle.get() * 22));
  const burstTransforms = [
    bp0, bp1, bp2, bp3, bp4, bp5, bp6, bp7, bp8, bp9,
    bp10, bp11, bp12, bp13, bp14, bp15, bp16, bp17, bp18, bp19,
  ];
  const burstGroupOpacity = useDerivedValue(() => (burst.get() > 0.01 && burst.get() < 0.99 ? 0.9 : 0));

  // 6 resting bookplate glints in Act 3
  const glintsOpacity = useDerivedValue(() =>
    Math.max(0, Math.min(1, reveal.get() * 1.4)) * (isNight ? 0.58 : 0.48),
  );
  const glint0 = useDerivedValue(() => computeGlintTransform(GLINT_SEEDS[0].angle, GLINT_SEEDS[0].dist, GLINT_SEEDS[0].driftPhase, stageCenterX, stageCenterY, reveal.get(), settle.get(), ambientFloat.get()));
  const glint1 = useDerivedValue(() => computeGlintTransform(GLINT_SEEDS[1].angle, GLINT_SEEDS[1].dist, GLINT_SEEDS[1].driftPhase, stageCenterX, stageCenterY, reveal.get(), settle.get(), ambientFloat.get()));
  const glint2 = useDerivedValue(() => computeGlintTransform(GLINT_SEEDS[2].angle, GLINT_SEEDS[2].dist, GLINT_SEEDS[2].driftPhase, stageCenterX, stageCenterY, reveal.get(), settle.get(), ambientFloat.get()));
  const glint3 = useDerivedValue(() => computeGlintTransform(GLINT_SEEDS[3].angle, GLINT_SEEDS[3].dist, GLINT_SEEDS[3].driftPhase, stageCenterX, stageCenterY, reveal.get(), settle.get(), ambientFloat.get()));
  const glint4 = useDerivedValue(() => computeGlintTransform(GLINT_SEEDS[4].angle, GLINT_SEEDS[4].dist, GLINT_SEEDS[4].driftPhase, stageCenterX, stageCenterY, reveal.get(), settle.get(), ambientFloat.get()));
  const glint5 = useDerivedValue(() => computeGlintTransform(GLINT_SEEDS[5].angle, GLINT_SEEDS[5].dist, GLINT_SEEDS[5].driftPhase, stageCenterX, stageCenterY, reveal.get(), settle.get(), ambientFloat.get()));
  const glintTransforms = [glint0, glint1, glint2, glint3, glint4, glint5];

  // Hero animated styles
  const silhouetteStyle = useAnimatedStyle(() => {
    const s = silhouetteScale.get();
    const sq = silhouetteSquash.get();
    const cut = revealCut.get();
    const scaleX = s * (1 + sq * 0.12);
    const scaleY = s * (1 - sq * 0.11);
    return {
      opacity: Math.max(0, 1 - cut * 3.2),
      transform: [
        { translateY: (1 - Math.min(1, s)) * 34 + sq * 9 },
        { scaleX },
        { scaleY },
        { rotate: `${silhouetteSway.get() * 4}deg` },
      ],
    };
  });

  const revealedHeroStyle = useAnimatedStyle(() => {
    const r = reveal.get();
    const s = settle.get();
    const leap = heroLeap.get();
    const tilt = heroTilt.get();
    const bob = reducedMotion ? 0 : (ambientFloat.get() - 0.5) * 7;
    return {
      opacity: Math.max(0, Math.min(1, revealCut.get() * 2.4)),
      transform: [
        { translateY: leap - s * 20 + bob },
        { scale: Math.max(0.32, 0.36 + r * 0.64) },
        { rotate: `${tilt * 6}deg` },
      ],
    };
  });

  const sheenStyle = useAnimatedStyle(() => {
    const p = sheenProgress.get();
    if (reducedMotion || p <= 0.01 || p >= 0.99) {
      return { opacity: 0 };
    }
    return {
      opacity: Math.sin(p * Math.PI) * (isNight ? 0.32 : 0.48),
      transform: [
        { translateX: -190 + p * 380 },
        { rotate: '22deg' },
      ],
    };
  });

  const topChromeStyle = useAnimatedStyle(() => ({
    opacity: settle.get(),
    transform: [{ translateY: (1 - settle.get()) * -8 }],
  }));

  const eyebrowStyle = useAnimatedStyle(() => {
    const p = Math.min(1, settle.get() * 1.65);
    return {
      opacity: p,
      transform: [{ translateY: (1 - p) * 12 }],
    };
  });

  const titleStyle = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(1, (settle.get() - 0.14) * 1.45));
    return {
      opacity: p,
      transform: [{ translateY: (1 - p) * 16 }],
    };
  });

  const actionsStyle = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(1, (settle.get() - 0.28) * 1.5));
    return {
      opacity: p,
      transform: [{ translateY: (1 - p) * 20 }],
    };
  });

  const stageBottomGradientStart = useMemo(() => vec(0, height * 0.56), [height]);
  const stageBottomGradientEnd = useMemo(() => vec(0, height), [height]);
  const act1Center = useMemo(() => vec(stageCenterX, stageCenterY), [stageCenterX, stageCenterY]);

  return (
    <Pressable
      disabled={revealed}
      onPress={handleSkipToReveal}
      style={[styles.root, { backgroundColor: palette.anticipationBg }]}
    >
      <StatusBar style={!revealed || isNight ? 'light' : 'dark'} />

      {/* Single 60fps GPU Skia Canvas */}
      <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
        {/* Act 1: Converging atelier spotlight, Ex-Libris tracing ring & rising dust */}
        <Rect x={0} y={0} width={width} height={height} color={palette.anticipationBg} />
        <Group opacity={act1Opacity}>
          <Circle c={act1Center} r={act1SpotlightRadius}>
            <RadialGradient
              c={act1Center}
              r={240}
              colors={[palette.anticipationGlow, 'rgba(0,0,0,0)']}
              positions={[0, 1]}
            />
          </Circle>

          <Group transform={[{ translateX: stageCenterX }, { translateY: stageCenterY }]}>
            <Path
              path={chargeOuterPath}
              color={palette.chargeRingColor}
              style="stroke"
              strokeWidth={1.3}
              strokeCap="round"
              end={chargeRingEnd}
            />
            <Path
              path={chargeInnerPath}
              color={palette.chargeRingColor}
              style="stroke"
              strokeWidth={0.75}
              strokeCap="round"
              opacity={0.65}
              end={chargeInnerEnd}
            />
          </Group>

          {DUST_SEEDS.map((seed, idx) => (
            <Group key={`dust-${idx}`} transform={dustTransforms[idx]} opacity={seed.alpha}>
              <Circle cx={0} cy={0} r={seed.radius} color={palette.dustColor} />
            </Group>
          ))}
        </Group>

        {/* Act 2 & 3: Luminous studio atmosphere + feathered radial sunburst */}
        <Group opacity={revealBgOpacity}>
          <Rect x={0} y={0} width={width} height={height} color={palette.revealBase} />
          <Rect x={0} y={0} width={width} height={height}>
            <RadialGradient
              c={glowCenter}
              r={glowRadius}
              colors={[palette.sunburstCenter, palette.sunburstMid, palette.revealBase]}
              positions={[0, 0.38, 1]}
            />
          </Rect>

          <Group transform={raysTransform} opacity={raysOpacity}>
            <Path path={sunburstPath}>
              <RadialGradient
                c={rayGradientCenter}
                r={rayGradientRadius}
                colors={[palette.rayPeak, palette.rayMid, palette.rayFade]}
                positions={[0, 0.48, 1]}
              />
            </Path>
          </Group>

          {/* Engraved Ex-Libris double medallion & 4 cardinal hairlines */}
          <Group opacity={medallionOpacity}>
            <Circle
              c={medallionCenter}
              r={medallionOuterR}
              color={palette.medallionStroke}
              style="stroke"
              strokeWidth={1}
            />
            <Circle
              c={medallionCenter}
              r={medallionInnerR}
              color={palette.medallionStroke}
              style="stroke"
              strokeWidth={0.6}
              opacity={0.6}
            />
            <Group transform={medallionGroupTransform}>
              <Line p1={vec(0, -138)} p2={vec(0, -124)} color={palette.medallionStroke} strokeWidth={0.9} />
              <Line p1={vec(0, 124)} p2={vec(0, 138)} color={palette.medallionStroke} strokeWidth={0.9} />
              <Line p1={vec(-138, 0)} p2={vec(-124, 0)} color={palette.medallionStroke} strokeWidth={0.9} />
              <Line p1={vec(124, 0)} p2={vec(138, 0)} color={palette.medallionStroke} strokeWidth={0.9} />
            </Group>
          </Group>

          {/* Act 2: 20 radial bookplate burst particles */}
          <Group opacity={burstGroupOpacity}>
            {BURST_PARTICLES.map((seed, idx) => {
              const color = seed.tone === 'gold' ? palette.glintColor : palette.burstAccentColor;
              return (
                <Group key={`burst-${idx}`} transform={burstTransforms[idx]}>
                  {seed.kind === 'diamond' ? (
                    <Path path={burstDiamondPath} color={color} />
                  ) : (
                    <Circle cx={0} cy={0} r={seed.size} color={color} />
                  )}
                </Group>
              );
            })}
          </Group>

          {/* Act 3: Asymmetric bookplate glints & dust motes */}
          <Group opacity={glintsOpacity}>
            {GLINT_SEEDS.map((glint, idx) => {
              const path = glintPaths[idx];
              return (
                <Group key={`glint-${idx}`} transform={glintTransforms[idx]}>
                  {path ? (
                    <Path path={path} color={palette.glintColor} />
                  ) : (
                    <Circle cx={0} cy={0} r={glint.size} color={palette.glintColor} opacity={0.75} />
                  )}
                </Group>
              );
            })}
          </Group>

          {/* Soft bottom gradient for clean editorial legibility */}
          <Rect x={0} y={height * 0.56} width={width} height={height * 0.44}>
            <LinearGradient
              start={stageBottomGradientStart}
              end={stageBottomGradientEnd}
              colors={[palette.bottomFadeTop, palette.bottomFadeEnd]}
            />
          </Rect>
        </Group>

        {/* Elliptically-feathered contact shadow */}
        <Group transform={shadowTransform} opacity={shadowOpacity}>
          <Circle cx={0} cy={0} r={76}>
            <RadialGradient
              c={shadowGradientCenter}
              r={76}
              colors={[palette.contactShadowCore, palette.contactShadowMid, 'rgba(0,0,0,0)']}
              positions={[0, 0.48, 1]}
            />
          </Circle>
        </Group>

        {/* Dual expanding shockwave rings */}
        <Circle
          c={ringCenter}
          r={ringRadius}
          color={palette.ringColor}
          style="stroke"
          strokeWidth={3.5}
          opacity={ringOpacity}
        />
        <Circle
          c={ringCenter}
          r={ringSecondaryRadius}
          color={palette.ringColor}
          style="stroke"
          strokeWidth={14}
          opacity={ringSecondaryOpacity}
        />

        {/* Warm radial bloom on cut (replaces flat white flash) */}
        <Group opacity={bloomOpacity}>
          <Circle c={bloomCenter} r={bloomRadius}>
            <RadialGradient
              c={bloomCenter}
              r={Math.max(width, height) * 0.72}
              colors={[palette.bloomPeak, palette.bloomMid, 'rgba(0,0,0,0)']}
              positions={[0, 0.42, 1]}
            />
          </Circle>
        </Group>
      </Canvas>

      {/* Top chrome */}
      <Animated.View
        pointerEvents={revealed ? 'box-none' : 'none'}
        style={[styles.topBar, { paddingTop: insets.top + 8 }, topChromeStyle]}
      >
        <View style={styles.topSlot}>{headerBadge ?? null}</View>
        {onClose ? (
          <TactileCloseButton variant="surface" isNight={isNight} onPress={onClose} />
        ) : null}
      </Animated.View>

      {/* Center Stage: Silhouette anticipation -> Full-color elastic hero + specular sheen */}
      <View style={styles.stageWrap} pointerEvents="box-none">
        <View style={styles.heroSlot}>
          {heroImage ? (
            <Animated.View
              pointerEvents="none"
              style={[StyleSheet.absoluteFill, styles.heroLayer, silhouetteStyle]}
            >
              <Image
                source={heroImage}
                contentFit="contain"
                tintColor={palette.silhouetteTint}
                style={styles.heroImage}
                accessible={false}
              />
            </Animated.View>
          ) : null}

          <Animated.View style={[StyleSheet.absoluteFill, styles.heroLayer, revealedHeroStyle]}>
            {renderRevealedHero ? (
              renderRevealedHero(revealed)
            ) : heroImage ? (
              <Image
                source={heroImage}
                contentFit="contain"
                style={styles.heroImage}
                accessibilityLabel={title}
              />
            ) : null}

            {/* Diagonal specular sheen sweep across hero stage */}
            <View pointerEvents="none" style={styles.sheenMask}>
              <Animated.View style={[styles.sheenBand, sheenStyle]} />
            </View>
          </Animated.View>
        </View>
      </View>

      {/* Act 3: Editorial Copy & Tactile Actions */}
      <View
        pointerEvents={revealed ? 'box-none' : 'none'}
        style={[styles.footerWrap, { paddingBottom: Math.max(insets.bottom, 22) }]}
      >
        <View style={styles.copyBlock}>
          <Animated.View style={[styles.eyebrowRow, eyebrowStyle]}>
            <View style={[styles.eyebrowRule, { backgroundColor: palette.ornamentRule }]} />
            <Text style={[styles.eyebrowText, { color: palette.eyebrowText }]}>
              {eyebrow.toUpperCase()}
            </Text>
            <View style={[styles.eyebrowRule, { backgroundColor: palette.ornamentRule }]} />
          </Animated.View>

          <Animated.View style={[styles.titleWrap, titleStyle]}>
            <Text accessibilityRole="header" style={[styles.title, { color: palette.revealInk }]}>
              {title}
            </Text>
            <Text style={[styles.description, { color: palette.revealMuted }]}>{description}</Text>
          </Animated.View>

          {onReplay && !reducedMotion ? (
            <Animated.View style={titleStyle}>
              <Pressable
                accessibilityRole="button"
                onPress={onReplay}
                style={({ pressed }) => [styles.replayBtn, pressed && controls.buttonPressed]}
              >
                <Ionicons name="refresh-outline" size={14} color={palette.revealMuted} accessible={false} />
                <Text style={[styles.replayText, { color: palette.revealMuted }]}>{replayLabel}</Text>
              </Pressable>
            </Animated.View>
          ) : null}
        </View>

        <Animated.View style={[styles.actions, actionsStyle]}>
          <PrimaryButton
            label={primaryAction.label}
            onPress={primaryAction.onPress}
            backgroundColor={palette.actionBg}
            textColor={palette.actionText}
            isNight={isNight}
          />
          {secondaryAction ? (
            <Pressable
              accessibilityRole="button"
              onPress={secondaryAction.onPress}
              style={({ pressed }) => [styles.secondaryButton, pressed && controls.buttonPressed]}
            >
              <Text style={[styles.secondaryLabel, { color: palette.revealMuted }]}>
                {secondaryAction.label}
              </Text>
            </Pressable>
          ) : null}
        </Animated.View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 5,
  },
  topSlot: {
    flex: 1,
    alignItems: 'flex-start',
  },
  stageWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  heroSlot: {
    width: 276,
    height: 276,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroLayer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroImage: {
    width: 236,
    height: 236,
  },
  sheenMask: {
    position: 'absolute',
    width: 248,
    height: 248,
    borderRadius: 124,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheenBand: {
    width: 68,
    height: 320,
    backgroundColor: 'rgba(255, 250, 240, 0.7)',
    borderRadius: 34,
  },
  footerWrap: {
    paddingHorizontal: 24,
    paddingTop: 8,
    gap: 18,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  copyBlock: {
    alignItems: 'center',
    gap: 10,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  eyebrowRule: {
    width: 20,
    height: StyleSheet.hairlineWidth,
  },
  eyebrowText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.35,
    textAlign: 'center',
  },
  titleWrap: {
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontFamily: typography.editorial,
    fontSize: 33,
    lineHeight: 39,
    textAlign: 'center',
  },
  description: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 330,
  },
  replayBtn: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 10,
  },
  replayText: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  actions: {
    gap: 8,
  },
  secondaryButton: {
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryLabel: {
    fontSize: 15,
    fontWeight: '500',
  },
});
