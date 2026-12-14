import Ionicons from '@expo/vector-icons/Ionicons';
import {
  Canvas,
  Circle,
  Group,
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

import type { WorldTone } from '@/src/components/celebrations/theme-worlds';
import { controls, radii, typography } from '@/src/theme';
import { hexToRgba } from '@/src/utils/book-details-palette';

const RAY_COUNT = 16;
const ANTICIPATION_MS = 1680;
const SPOTLIGHT_HOLD_MS = 680;

type ColumnSpec = {
  xFrac: number;
  widthFrac: number;
  heightFrac: number;
  startY: number;
  speed: number;
  light: boolean;
  alpha: number;
};

// 9 tall vertical parallax light columns rising smoothly during Beat 1
const VERTICAL_COLUMNS: readonly ColumnSpec[] = [
  { xFrac: 0.02, widthFrac: 0.11, heightFrac: 0.56, startY: 0.88, speed: 1.55, light: false, alpha: 0.22 },
  { xFrac: 0.14, widthFrac: 0.08, heightFrac: 0.62, startY: 1.16, speed: 1.88, light: true, alpha: 0.19 },
  { xFrac: 0.24, widthFrac: 0.13, heightFrac: 0.54, startY: 0.56, speed: 1.48, light: true, alpha: 0.16 },
  { xFrac: 0.39, widthFrac: 0.09, heightFrac: 0.66, startY: 1.06, speed: 1.96, light: false, alpha: 0.24 },
  { xFrac: 0.50, widthFrac: 0.11, heightFrac: 0.50, startY: 0.46, speed: 1.68, light: true, alpha: 0.24 },
  { xFrac: 0.63, widthFrac: 0.08, heightFrac: 0.60, startY: 1.24, speed: 1.92, light: false, alpha: 0.20 },
  { xFrac: 0.72, widthFrac: 0.14, heightFrac: 0.58, startY: 0.74, speed: 1.52, light: true, alpha: 0.21 },
  { xFrac: 0.87, widthFrac: 0.07, heightFrac: 0.52, startY: 1.02, speed: 1.78, light: false, alpha: 0.22 },
  { xFrac: 0.93, widthFrac: 0.09, heightFrac: 0.60, startY: 0.62, speed: 1.62, light: true, alpha: 0.18 },
];

type GlintSeed = {
  angle: number;
  dist: number;
  size: number;
  kind: 'diamond' | 'dot';
  driftPhase: number;
};

// Asymmetric, refined literary dust motes & delicate bookplate glints (no clipart stars)
const GLINT_SEEDS: readonly GlintSeed[] = [
  { angle: -2.28, dist: 142, size: 7.5, kind: 'diamond', driftPhase: 1 },
  { angle: -1.18, dist: 158, size: 3.2, kind: 'dot', driftPhase: -1 },
  { angle: -0.52, dist: 148, size: 6.5, kind: 'diamond', driftPhase: 1 },
  { angle: 0.28, dist: 164, size: 2.8, kind: 'dot', driftPhase: -1 },
  { angle: 2.38, dist: 152, size: 7, kind: 'diamond', driftPhase: -1 },
  { angle: 2.94, dist: 138, size: 3, kind: 'dot', driftPhase: 1 },
];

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

function computeColumnY(
  startY: number,
  speed: number,
  heightFrac: number,
  progress: number,
  viewportHeight: number,
) {
  'worklet';
  const span = 1 + heightFrac;
  const raw = (startY - progress * speed) % span;
  const wrapped = raw < -heightFrac ? raw + span : raw;
  return wrapped * viewportHeight;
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
        stageCenterY - s * 24 + Math.sin(angle) * dist * burst + (f - 0.5) * 8 * driftPhase,
    },
    { scale: Math.max(0, Math.min(1, r * 1.15)) },
  ];
}

function buildSunburstPath(radius: number) {
  const path = Skia.Path.Make();
  const wedgeAngle = (Math.PI * 2) / (RAY_COUNT * 2);
  for (let i = 0; i < RAY_COUNT; i++) {
    const start = i * wedgeAngle * 2;
    const end = start + wedgeAngle;
    path.moveTo(0, 0);
    path.lineTo(Math.cos(start) * radius, Math.sin(start) * radius);
    path.lineTo(Math.cos(end) * radius, Math.sin(end) * radius);
    path.close();
  }
  return path;
}

function buildDelicateGlintPath(size: number) {
  const path = Skia.Path.Make();
  const inner = size * 0.22;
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

function resolveStagePalette(tone: WorldTone, isNight: boolean) {
  const baseAccent = parseHex(tone.accent) ? tone.accent : '#536149';
  const secondary = parseHex(tone.secondaryAccent) ? tone.secondaryAccent : '#C4923E';

  // Beat 1: Deep velvety thematic anticipation backdrop
  const anticipationBg = isNight
    ? mixHex(baseAccent, '#110E0C', 0.72)
    : mixHex(baseAccent, '#191412', 0.50);
  const columnLight = mixHex(baseAccent, '#FFF8E8', isNight ? 0.44 : 0.60);
  const columnDeep = mixHex(anticipationBg, '#070606', 0.46);
  const silhouetteTint = mixHex(anticipationBg, '#090706', 0.64);

  // Beat 2 & 3: Warm analogous atmosphere + soft-feathered radial sunburst rays (no muddy flat stripes)
  const revealBase = isNight
    ? mixHex(baseAccent, '#181411', 0.80)
    : mixHex(tone.stageBg, '#F6EDD9', 0.58);
  const sunburstCenter = isNight
    ? mixHex(secondary, '#5E4728', 0.44)
    : '#FFF9EB';
  const sunburstMid = isNight
    ? mixHex(baseAccent, '#262018', 0.70)
    : mixHex(secondary, '#F4DFB0', 0.64);
  const rayPeak = safeRgba(
    mixHex(secondary, '#F7DF9C', isNight ? 0.45 : 0.35),
    isNight ? 0.34 : 0.42,
    'rgba(235, 198, 120, 0.36)',
  );
  const rayMid = safeRgba(
    mixHex(secondary, '#E8C57B', 0.5),
    isNight ? 0.14 : 0.18,
    'rgba(220, 180, 105, 0.15)',
  );
  const rayFade = safeRgba(secondary, 0, 'rgba(220, 180, 105, 0)');

  // Delicate architectural bookplate halo & light motes
  const medallionStroke = safeRgba(
    mixHex(secondary, '#FAF0D6', 0.4),
    isNight ? 0.24 : 0.28,
    'rgba(214, 184, 122, 0.25)',
  );
  const glintColor = isNight
    ? mixHex(secondary, '#F8E3AE', 0.55)
    : mixHex(baseAccent, '#B88435', 0.55);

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
    columnLight,
    columnDeep,
    silhouetteTint,
    revealBase,
    sunburstCenter,
    sunburstMid,
    rayPeak,
    rayMid,
    rayFade,
    medallionStroke,
    glintColor,
    revealInk,
    revealMuted,
    eyebrowText,
    ornamentRule,
    contactShadowCore,
    contactShadowMid,
    actionBg: tone.actionBg,
    actionText: tone.actionText,
    flashColor: isNight ? '#FBEAD0' : '#FFFDF7',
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
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();

  const [revealedPlayKey, setRevealedPlayKey] = useState<number | null>(null);
  const revealed = Boolean(reducedMotion) || revealedPlayKey === playKey;
  const revealTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hapticTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  // Shared UI-thread clocks (Reanimated v4 .get()/.set()) — zero JS bridge stutter between beats
  const columnsProgress = useSharedValue(0);
  const silhouetteScale = useSharedValue(reducedMotion ? 1 : 0.22);
  const silhouetteSquash = useSharedValue(0);
  const silhouetteSway = useSharedValue(0);
  const reveal = useSharedValue(reducedMotion ? 1 : 0);
  const revealCut = useSharedValue(reducedMotion ? 1 : 0);
  const heroLeap = useSharedValue(0);
  const heroTilt = useSharedValue(0);
  const flash = useSharedValue(0);
  const ring = useSharedValue(0);
  const raysSpin = useSharedValue(0);
  const settle = useSharedValue(reducedMotion ? 1 : 0);
  const ambientFloat = useSharedValue(0);

  const stageCenterX = width / 2;
  const stageCenterY = Math.min(height * 0.40, 336);
  const sunburstRadius = Math.hypot(width, height) * 0.82;

  const sunburstPath = useMemo(() => buildSunburstPath(sunburstRadius), [sunburstRadius]);
  const glintPaths = useMemo(
    () => GLINT_SEEDS.map((g) => (g.kind === 'diamond' ? buildDelicateGlintPath(g.size) : null)),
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

      // Instant, seamless Skia backdrop cut right under the flash peak
      revealCut.set(wrap(withTiming(1, { duration: 110, easing: Easing.out(Easing.quad) })));

      // True physics spring pop (no piecewise kinks — natural overshoot ~1.16 -> 1.0)
      reveal.set(
        wrap(
          withSpring(1, {
            damping: 11,
            stiffness: 175,
            mass: 0.76,
            reduceMotion: ReduceMotion.System,
          }),
        ),
      );

      // Elastic upward launch with real velocity so the collectible floats cleanly into place
      heroLeap.set(
        wrap(
          withSequence(
            withTiming(-24, { duration: 185, easing: Easing.out(Easing.cubic) }),
            withSpring(0, { damping: 12, stiffness: 145, mass: 0.8 }),
          ),
        ),
      );

      heroTilt.set(
        wrap(
          withSequence(
            withTiming(-1, { duration: 130, easing: Easing.out(Easing.quad) }),
            withSpring(0, { damping: 10, stiffness: 150, mass: 0.72 }),
          ),
        ),
      );

      flash.set(
        wrap(
          withSequence(
            withTiming(1, { duration: 95, easing: Easing.out(Easing.quad) }),
            withTiming(0, { duration: 480, easing: Easing.out(Easing.cubic) }),
          ),
        ),
      );

      ring.set(
        wrap(withTiming(1, { duration: 600, easing: Easing.out(Easing.cubic) })),
      );

      settle.set(
        withDelay(
          delayMs + SPOTLIGHT_HOLD_MS,
          withTiming(1, {
            duration: 500,
            easing: Easing.out(Easing.cubic),
            reduceMotion: ReduceMotion.System,
          }),
        ),
      );

      raysSpin.set(
        wrap(
          withRepeat(
            withTiming(Math.PI * 2, { duration: 24000, easing: Easing.linear }),
            -1,
            false,
          ),
        ),
      );

      ambientFloat.set(
        withDelay(
          delayMs + 380,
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
    [ambientFloat, flash, heroLeap, heroTilt, raysSpin, reveal, revealCut, ring, settle],
  );

  const handleSkipToReveal = useCallback(() => {
    if (revealed) return;
    clearTimers();
    setRevealedPlayKey(playKey);
    if (Platform.OS === 'ios') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    cancelAnimation(silhouetteScale);
    cancelAnimation(silhouetteSquash);
    cancelAnimation(silhouetteSway);
    cancelAnimation(reveal);
    cancelAnimation(revealCut);
    cancelAnimation(heroLeap);
    cancelAnimation(heroTilt);
    cancelAnimation(flash);
    cancelAnimation(ring);
    cancelAnimation(raysSpin);
    cancelAnimation(settle);
    cancelAnimation(ambientFloat);

    silhouetteSway.set(0);
    silhouetteSquash.set(0);
    ring.set(0);
    scheduleBurstValues(0);
  }, [
    ambientFloat,
    clearTimers,
    flash,
    heroLeap,
    heroTilt,
    playKey,
    raysSpin,
    reveal,
    revealCut,
    revealed,
    ring,
    scheduleBurstValues,
    settle,
    silhouetteScale,
    silhouetteSquash,
    silhouetteSway,
  ]);

  useEffect(() => {
    clearTimers();
    cancelAnimation(columnsProgress);
    cancelAnimation(silhouetteScale);
    cancelAnimation(silhouetteSquash);
    cancelAnimation(silhouetteSway);
    cancelAnimation(reveal);
    cancelAnimation(revealCut);
    cancelAnimation(heroLeap);
    cancelAnimation(heroTilt);
    cancelAnimation(flash);
    cancelAnimation(ring);
    cancelAnimation(raysSpin);
    cancelAnimation(settle);
    cancelAnimation(ambientFloat);

    if (reducedMotion) {
      silhouetteScale.set(1);
      reveal.set(1);
      revealCut.set(1);
      heroLeap.set(0);
      flash.set(0);
      ring.set(1);
      settle.set(1);
      return clearTimers;
    }

    columnsProgress.set(0);
    silhouetteScale.set(0.22);
    silhouetteSquash.set(0);
    silhouetteSway.set(0);
    reveal.set(0);
    revealCut.set(0);
    heroLeap.set(28);
    heroTilt.set(0);
    flash.set(0);
    ring.set(0);
    raysSpin.set(0);
    settle.set(0);
    ambientFloat.set(0);

    // Beat 1 (~1.68s): Silky continuous columns + smooth organic zoom into pre-burst squash
    columnsProgress.set(
      withTiming(2.1, { duration: ANTICIPATION_MS + 180, easing: Easing.linear }),
    );

    silhouetteScale.set(
      withSequence(
        withTiming(1.06, {
          duration: ANTICIPATION_MS - 240,
          easing: Easing.bezier(0.22, 0.78, 0.36, 1),
        }),
        withTiming(0.84, {
          duration: 240,
          easing: Easing.inOut(Easing.cubic),
        }),
      ),
    );

    silhouetteSquash.set(
      withDelay(
        ANTICIPATION_MS - 250,
        withTiming(1, { duration: 250, easing: Easing.inOut(Easing.cubic) }),
      ),
    );

    silhouetteSway.set(
      withSequence(
        withTiming(-0.7, { duration: 360, easing: Easing.inOut(Easing.sin) }),
        withTiming(0.8, { duration: 360, easing: Easing.inOut(Easing.sin) }),
        withTiming(-0.6, { duration: 320, easing: Easing.inOut(Easing.sin) }),
        withTiming(0.45, { duration: 280, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 340, easing: Easing.out(Easing.cubic) }),
      ),
    );

    // Schedule Beat 2 & Beat 3 directly on UI thread so the cut has zero frame latency!
    scheduleBurstValues(ANTICIPATION_MS);

    if (Platform.OS === 'ios') {
      hapticTimersRef.current.push(
        setTimeout(() => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light), 420),
        setTimeout(() => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium), ANTICIPATION_MS - 240),
        setTimeout(() => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success), ANTICIPATION_MS),
      );
    }

    revealTimeoutRef.current = setTimeout(() => {
      setRevealedPlayKey(playKey);
    }, ANTICIPATION_MS);

    return () => {
      clearTimers();
      cancelAnimation(columnsProgress);
      cancelAnimation(silhouetteScale);
      cancelAnimation(silhouetteSquash);
      cancelAnimation(silhouetteSway);
      cancelAnimation(reveal);
      cancelAnimation(revealCut);
      cancelAnimation(heroLeap);
      cancelAnimation(heroTilt);
      cancelAnimation(flash);
      cancelAnimation(ring);
      cancelAnimation(raysSpin);
      cancelAnimation(settle);
      cancelAnimation(ambientFloat);
    };
  }, [
    ambientFloat,
    clearTimers,
    columnsProgress,
    flash,
    heroLeap,
    heroTilt,
    playKey,
    raysSpin,
    reducedMotion,
    reveal,
    revealCut,
    ring,
    scheduleBurstValues,
    settle,
    silhouetteScale,
    silhouetteSquash,
    silhouetteSway,
  ]);

  // Skia derived values
  const columnsOpacity = useDerivedValue(() => Math.max(0, 1 - revealCut.get() * 1.4));
  const revealBgOpacity = useDerivedValue(() => revealCut.get());

  const raysTransform = useDerivedValue(() => {
    const r = Math.max(0, Math.min(1.06, reveal.get()));
    const scale = 0.22 + r * 0.78;
    return [
      { translateX: stageCenterX },
      { translateY: stageCenterY - settle.get() * 24 },
      { rotate: raysSpin.get() },
      { scale },
    ];
  });
  const raysOpacity = useDerivedValue(() => Math.max(0, Math.min(1, reveal.get())));

  const medallionCenter = useDerivedValue(() => vec(stageCenterX, stageCenterY - settle.get() * 24));
  const medallionOuterR = useDerivedValue(() => 108 + Math.max(0, Math.min(1.08, reveal.get())) * 22);
  const medallionInnerR = useDerivedValue(() => 94 + Math.max(0, Math.min(1.08, reveal.get())) * 20);
  const medallionOpacity = useDerivedValue(() => Math.max(0, Math.min(1, reveal.get() * 0.9)));

  // True elliptically-feathered Skia shadow (squashed circular radial gradient -> zero hard edges)
  const shadowTransform = useDerivedValue(() => {
    const r = revealCut.get();
    const sc = silhouetteScale.get();
    const bob = reducedMotion ? 0 : (ambientFloat.get() - 0.5) * 8;
    const growth = r > 0.1 ? 0.9 + Math.min(1, reveal.get()) * 0.14 - bob * 0.008 : 0.36 + sc * 0.52;
    return [
      { translateX: stageCenterX },
      { translateY: stageCenterY + 104 - settle.get() * 22 },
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

  const flashOpacity = useDerivedValue(() => flash.get() * (isNight ? 0.46 : 0.68));
  const ringRadius = useDerivedValue(() => 28 + ring.get() * Math.max(width, height) * 0.56);
  const ringOpacity = useDerivedValue(() => (1 - ring.get()) * (ring.get() > 0.01 ? 0.48 : 0));
  const ringCenter = useDerivedValue(() => vec(stageCenterX, stageCenterY - settle.get() * 24));

  const glowCenter = useDerivedValue(() => vec(stageCenterX, stageCenterY - settle.get() * 24));
  const glowRadius = useDerivedValue(() => Math.max(width, height) * 0.72);
  const rayGradientCenter = useMemo(() => vec(0, 0), []);
  const rayGradientRadius = sunburstRadius * 0.78;

  // 9 looping vertical columns
  const col0Y = useDerivedValue(() =>
    computeColumnY(VERTICAL_COLUMNS[0].startY, VERTICAL_COLUMNS[0].speed, VERTICAL_COLUMNS[0].heightFrac, columnsProgress.get(), height),
  );
  const col1Y = useDerivedValue(() =>
    computeColumnY(VERTICAL_COLUMNS[1].startY, VERTICAL_COLUMNS[1].speed, VERTICAL_COLUMNS[1].heightFrac, columnsProgress.get(), height),
  );
  const col2Y = useDerivedValue(() =>
    computeColumnY(VERTICAL_COLUMNS[2].startY, VERTICAL_COLUMNS[2].speed, VERTICAL_COLUMNS[2].heightFrac, columnsProgress.get(), height),
  );
  const col3Y = useDerivedValue(() =>
    computeColumnY(VERTICAL_COLUMNS[3].startY, VERTICAL_COLUMNS[3].speed, VERTICAL_COLUMNS[3].heightFrac, columnsProgress.get(), height),
  );
  const col4Y = useDerivedValue(() =>
    computeColumnY(VERTICAL_COLUMNS[4].startY, VERTICAL_COLUMNS[4].speed, VERTICAL_COLUMNS[4].heightFrac, columnsProgress.get(), height),
  );
  const col5Y = useDerivedValue(() =>
    computeColumnY(VERTICAL_COLUMNS[5].startY, VERTICAL_COLUMNS[5].speed, VERTICAL_COLUMNS[5].heightFrac, columnsProgress.get(), height),
  );
  const col6Y = useDerivedValue(() =>
    computeColumnY(VERTICAL_COLUMNS[6].startY, VERTICAL_COLUMNS[6].speed, VERTICAL_COLUMNS[6].heightFrac, columnsProgress.get(), height),
  );
  const col7Y = useDerivedValue(() =>
    computeColumnY(VERTICAL_COLUMNS[7].startY, VERTICAL_COLUMNS[7].speed, VERTICAL_COLUMNS[7].heightFrac, columnsProgress.get(), height),
  );
  const col8Y = useDerivedValue(() =>
    computeColumnY(VERTICAL_COLUMNS[8].startY, VERTICAL_COLUMNS[8].speed, VERTICAL_COLUMNS[8].heightFrac, columnsProgress.get(), height),
  );
  const colYs = [col0Y, col1Y, col2Y, col3Y, col4Y, col5Y, col6Y, col7Y, col8Y];

  // 6 refined glints & dust motes
  const glintsOpacity = useDerivedValue(() =>
    Math.max(0, Math.min(1, reveal.get() * 1.4)) * (isNight ? 0.58 : 0.48),
  );

  const glint0 = useDerivedValue(() =>
    computeGlintTransform(GLINT_SEEDS[0].angle, GLINT_SEEDS[0].dist, GLINT_SEEDS[0].driftPhase, stageCenterX, stageCenterY, reveal.get(), settle.get(), ambientFloat.get()),
  );
  const glint1 = useDerivedValue(() =>
    computeGlintTransform(GLINT_SEEDS[1].angle, GLINT_SEEDS[1].dist, GLINT_SEEDS[1].driftPhase, stageCenterX, stageCenterY, reveal.get(), settle.get(), ambientFloat.get()),
  );
  const glint2 = useDerivedValue(() =>
    computeGlintTransform(GLINT_SEEDS[2].angle, GLINT_SEEDS[2].dist, GLINT_SEEDS[2].driftPhase, stageCenterX, stageCenterY, reveal.get(), settle.get(), ambientFloat.get()),
  );
  const glint3 = useDerivedValue(() =>
    computeGlintTransform(GLINT_SEEDS[3].angle, GLINT_SEEDS[3].dist, GLINT_SEEDS[3].driftPhase, stageCenterX, stageCenterY, reveal.get(), settle.get(), ambientFloat.get()),
  );
  const glint4 = useDerivedValue(() =>
    computeGlintTransform(GLINT_SEEDS[4].angle, GLINT_SEEDS[4].dist, GLINT_SEEDS[4].driftPhase, stageCenterX, stageCenterY, reveal.get(), settle.get(), ambientFloat.get()),
  );
  const glint5 = useDerivedValue(() =>
    computeGlintTransform(GLINT_SEEDS[5].angle, GLINT_SEEDS[5].dist, GLINT_SEEDS[5].driftPhase, stageCenterX, stageCenterY, reveal.get(), settle.get(), ambientFloat.get()),
  );
  const glintTransforms = [glint0, glint1, glint2, glint3, glint4, glint5];

  // Hero animated styles (pure continuous spring physics, zero piecewise kinks)
  const silhouetteStyle = useAnimatedStyle(() => {
    const s = silhouetteScale.get();
    const sq = silhouetteSquash.get();
    const cut = revealCut.get();
    const scaleX = s * (1 + sq * 0.14);
    const scaleY = s * (1 - sq * 0.13);
    return {
      opacity: Math.max(0, 1 - cut * 3),
      transform: [
        { translateY: (1 - Math.min(1, s)) * 38 + sq * 10 },
        { scaleX },
        { scaleY },
        { rotate: `${silhouetteSway.get() * 4.5}deg` },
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
      opacity: Math.max(0, Math.min(1, revealCut.get() * 2.2)),
      transform: [
        { translateY: leap - s * 22 + bob },
        { scale: Math.max(0.32, 0.36 + r * 0.64) },
        { rotate: `${tilt * 7.5}deg` },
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
    const p = Math.max(0, Math.min(1, (settle.get() - 0.30) * 1.5));
    return {
      opacity: p,
      transform: [{ translateY: (1 - p) * 20 }],
    };
  });

  const stageBottomGradientStart = useMemo(() => vec(0, height * 0.56), [height]);
  const stageBottomGradientEnd = useMemo(() => vec(0, height), [height]);

  return (
    <Pressable
      disabled={revealed}
      onPress={handleSkipToReveal}
      style={[styles.root, { backgroundColor: palette.anticipationBg }]}
    >
      <StatusBar style={!revealed || isNight ? 'light' : 'dark'} />

      {/* Single 60fps GPU Skia Canvas */}
      <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
        {/* Beat 1: Deep thematic backdrop & rising parallax columns */}
        <Rect x={0} y={0} width={width} height={height} color={palette.anticipationBg} />
        <Group opacity={columnsOpacity}>
          {VERTICAL_COLUMNS.map((col, idx) => (
            <Rect
              key={`col-${idx}`}
              x={col.xFrac * width}
              y={colYs[idx]}
              width={col.widthFrac * width}
              height={col.heightFrac * height}
              color={col.light ? palette.columnLight : palette.columnDeep}
              opacity={col.alpha}
            />
          ))}
        </Group>

        {/* Beat 2 & 3: Luminous warm atmosphere + radial-feathered sunburst rays */}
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

          {/* Soft-feathered rotating sunburst wedges (radiant near center, dissolving cleanly at edges) */}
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

          {/* Subtle engraved literary medallion frame behind the collectible */}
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
          </Group>

          {/* Delicate asymmetric light glints & dust motes */}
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

        {/* True elliptically-feathered contact shadow (zero hard edges) */}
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

        {/* Beat 2: Expanding impact shockwave ring */}
        <Circle
          c={ringCenter}
          r={ringRadius}
          color={palette.ringColor}
          style="stroke"
          strokeWidth={10}
          opacity={ringOpacity}
        />

        {/* Beat 2: Brief warm bloom flash */}
        <Group opacity={flashOpacity}>
          <Rect x={0} y={0} width={width} height={height} color={palette.flashColor} />
        </Group>
      </Canvas>

      {/* Top chrome */}
      <Animated.View
        pointerEvents={revealed ? 'box-none' : 'none'}
        style={[styles.topBar, { paddingTop: insets.top + 8 }, topChromeStyle]}
      >
        <View style={styles.topSlot}>{headerBadge ?? null}</View>
        {onClose ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fechar"
            hitSlop={10}
            onPress={onClose}
            style={({ pressed }) => [
              styles.closeButton,
              {
                backgroundColor: safeRgba(tone.surface, isNight ? 0.72 : 0.86, tone.surface),
                borderColor: tone.border,
              },
              pressed && controls.buttonPressed,
            ]}
          >
            <Ionicons name="close" size={19} color={palette.revealInk} accessible={false} />
          </Pressable>
        ) : null}
      </Animated.View>

      {/* Center Stage: Growing silhouette anticipation -> Full-color elastic hero */}
      <View style={styles.stageWrap} pointerEvents="box-none">
        <View style={styles.heroSlot}>
          {/* Beat 1 Silhouette */}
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

          {/* Beat 2 & 3 Revealed Artwork */}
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
          </Animated.View>
        </View>
      </View>

      {/* Beat 3: Staggered Editorial Reveal Copy & Personalized Thematic Action */}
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
        </View>

        <Animated.View style={[styles.actions, actionsStyle]}>
          <Pressable
            accessibilityRole="button"
            onPress={primaryAction.onPress}
            style={({ pressed }) => [
              styles.primaryButton,
              { backgroundColor: palette.actionBg },
              pressed && controls.buttonPressed,
            ]}
          >
            <Text style={[styles.primaryLabel, { color: palette.actionText }]}>
              {primaryAction.label}
            </Text>
          </Pressable>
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
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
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
  footerWrap: {
    paddingHorizontal: 24,
    paddingTop: 8,
    gap: 20,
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
  actions: {
    gap: 6,
  },
  primaryButton: {
    minHeight: 54,
    borderRadius: radii.full,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryLabel: {
    fontSize: 16,
    fontWeight: '600',
  },
  secondaryButton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryLabel: {
    fontSize: 15,
    fontWeight: '500',
  },
});
