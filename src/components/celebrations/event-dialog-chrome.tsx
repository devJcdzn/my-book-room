import { useAppTheme } from '@/src/app-theme';
import type { WorldTone } from '@/src/components/celebrations/theme-worlds';
import { tactileReliefStyle } from '@/src/components/tactile-card';
import { hexToRgba } from '@/src/utils/book-details-palette';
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
import { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View, type BoxShadowValue } from 'react-native';
import {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

export function parseHex(hex: string): [number, number, number] | null {
  const clean = hex.trim();
  if (!/^#[\da-f]{6}$/i.test(clean)) return null;
  return [
    parseInt(clean.slice(1, 3), 16),
    parseInt(clean.slice(3, 5), 16),
    parseInt(clean.slice(5, 7), 16),
  ];
}

export function mixHex(a: string, b: string, t: number): string {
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

export function safeRgba(color: string, alpha: number, fallback: string) {
  return /^#[\da-f]{6}$/i.test(color) ? hexToRgba(color, alpha) : fallback;
}

const POSTER_RAYS = 10;

function buildSoftRaysPath(radius: number) {
  const path = Skia.Path.Make();
  const wedge = (Math.PI * 2) / (POSTER_RAYS * 2);
  for (let i = 0; i < POSTER_RAYS; i++) {
    const start = i * wedge * 2 - Math.PI / 2;
    const end = start + wedge * 0.92;
    path.moveTo(0, 0);
    path.lineTo(Math.cos(start) * radius, Math.sin(start) * radius);
    path.lineTo(Math.cos(end) * radius, Math.sin(end) * radius);
    path.close();
  }
  return path;
}

export function buildBookplateGlintPath(size: number) {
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

export function ExLibrisPosterBackdrop({
  width,
  height,
  tone,
  isNight,
  reducedMotion = false,
}: {
  width: number;
  height: number;
  tone: WorldTone;
  isNight: boolean;
  reducedMotion?: boolean;
}) {
  const sway = useSharedValue(0);

  useEffect(() => {
    cancelAnimation(sway);
    sway.set(0);
    if (reducedMotion || width <= 0 || height <= 0) return;
    sway.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: 7000, easing: Easing.inOut(Easing.sin) }),
          withTiming(-1, { duration: 7000, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
        false,
      ),
    );
    return () => cancelAnimation(sway);
  }, [height, reducedMotion, sway, width]);

  const rayRadius = Math.max(width, height) * 1.15;
  const raysPath = useMemo(() => buildSoftRaysPath(rayRadius), [rayRadius]);
  const glintLg = useMemo(() => buildBookplateGlintPath(6), []);
  const glintSm = useMemo(() => buildBookplateGlintPath(4), []);

  const baseAccent = parseHex(tone.accent) ? tone.accent : '#536149';
  const secondary = parseHex(tone.secondaryAccent) ? tone.secondaryAccent : '#C4923E';
  const topBg = mixHex(baseAccent, '#17120F', isNight ? 0.72 : 0.58);
  const bottomBg = mixHex(baseAccent, '#17120F', isNight ? 0.62 : 0.48);
  const bloomColor = safeRgba(mixHex(secondary, '#FBE2A4', 0.48), 0.28, 'rgba(245, 210, 140, 0.28)');
  const rayPeak = safeRgba(mixHex(secondary, '#F7D994', 0.46), 0.22, 'rgba(245, 210, 140, 0.22)');
  const rayMid = safeRgba(mixHex(secondary, '#F7D994', 0.46), 0.08, 'rgba(245, 210, 140, 0.08)');
  const glintColor = mixHex(secondary, '#FAF0D6', 0.68);
  const archColor = safeRgba(glintColor, 0.18, 'rgba(250, 240, 214, 0.18)');
  const edgeHairline = safeRgba(glintColor, 0.22, 'rgba(250, 240, 214, 0.22)');

  const centerX = width * 0.5;
  const centerY = height * 1.04;
  const bloomRadius = Math.max(width * 0.68, height * 0.95, 220);

  const raysTransform = useDerivedValue(() => [
    { translateX: centerX },
    { translateY: centerY },
    { rotate: reducedMotion ? 0 : sway.get() * 0.03 },
  ]);

  const bgGradientStart = useMemo(() => vec(0, 0), []);
  const bgGradientEnd = useMemo(() => vec(0, height), [height]);
  const rayGradientOrigin = useMemo(() => vec(0, 0), []);

  if (width <= 0 || height <= 0) return null;

  return (
    <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Rect x={0} y={0} width={width} height={height}>
        <LinearGradient start={bgGradientStart} end={bgGradientEnd} colors={[topBg, bottomBg]} />
      </Rect>

      <Circle c={vec(centerX, centerY)} r={bloomRadius}>
        <RadialGradient
          c={vec(centerX, centerY)}
          r={bloomRadius}
          colors={[bloomColor, 'rgba(0,0,0,0)']}
          positions={[0, 1]}
        />
      </Circle>

      <Group transform={raysTransform}>
        <Path path={raysPath}>
          <RadialGradient
            c={rayGradientOrigin}
            r={rayRadius * 0.92}
            colors={[rayPeak, rayMid, 'rgba(0,0,0,0)']}
            positions={[0, 0.52, 1]}
          />
        </Path>
      </Group>

      {/* Engraved Ex-Libris concentric arcs in top-right corner */}
      <Circle
        cx={width - 28}
        cy={26}
        r={58}
        color={archColor}
        style="stroke"
        strokeWidth={0.85}
      />
      <Circle
        cx={width - 28}
        cy={26}
        r={72}
        color={archColor}
        style="stroke"
        strokeWidth={0.65}
        opacity={0.7}
      />

      {/* Asymmetric bookplate diamond glints & micro-dots */}
      <Group transform={[{ translateX: width - 58 }, { translateY: 64 }]} opacity={0.44}>
        <Path path={glintLg} color={glintColor} />
      </Group>
      <Group transform={[{ translateX: width - 88 }, { translateY: 42 }]} opacity={0.3}>
        <Path path={glintSm} color={glintColor} />
      </Group>
      <Circle cx={width - 42} cy={92} r={1.8} color={glintColor} opacity={0.28} />
      <Circle cx={28} cy={Math.max(24, height - 22)} r={1.6} color={glintColor} opacity={0.24} />

      <Line
        p1={vec(0, height - 0.5)}
        p2={vec(width, height - 0.5)}
        color={edgeHairline}
        strokeWidth={1}
      />
    </Canvas>
  );
}

export function TactileCloseButton({
  onPress,
  variant = 'surface',
  isNight: nightOverride,
  disabled = false,
  accessibilityLabel = 'Fechar',
}: {
  onPress: () => void;
  variant?: 'poster' | 'surface';
  isNight?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const { isNight: appNight, reading } = useAppTheme();
  const isNight = nightOverride ?? appNight;
  const poster = variant === 'poster';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      hitSlop={10}
      onPress={onPress}
      style={({ pressed }) => {
        if (poster) {
          const posterShadows: BoxShadowValue[] = [
            {
              offsetX: 0,
              offsetY: 1,
              blurRadius: 0,
              color: 'rgba(255, 250, 240, 0.20)',
              inset: true,
            },
            {
              offsetX: 0,
              offsetY: pressed ? -0.5 : -1.5,
              blurRadius: 0,
              color: 'rgba(0, 0, 0, 0.24)',
              inset: true,
            },
          ];
          return [
            styles.closeButton,
            styles.posterCloseButton,
            { boxShadow: posterShadows },
            pressed && !disabled && styles.closePressed,
            disabled && styles.closeDisabled,
          ];
        }

        return [
          styles.closeButton,
          { backgroundColor: reading.surface },
          tactileReliefStyle(isNight, { borderColor: reading.border, compact: true }),
          pressed && !disabled && styles.closePressed,
          disabled && styles.closeDisabled,
        ];
      }}
    >
      <Ionicons
        name="close"
        size={18}
        color={poster ? '#FAF3E7' : reading.text}
        accessible={false}
      />
    </Pressable>
  );
}

export function DialogInlineError({
  message,
  isNight: nightOverride,
}: {
  message: string;
  isNight?: boolean;
}) {
  const { colors, darkTheme, isNight: appNight } = useAppTheme();
  const isNight = nightOverride ?? appNight;
  const danger = isNight ? darkTheme.danger : colors.danger;
  const bg = safeRgba(danger, isNight ? 0.14 : 0.09, 'rgba(164, 52, 42, 0.10)');
  const border = safeRgba(danger, isNight ? 0.34 : 0.24, 'rgba(164, 52, 42, 0.25)');

  return (
    <View
      accessibilityRole="alert"
      style={[styles.errorBox, { backgroundColor: bg, borderColor: border }]}
    >
      <Ionicons name="alert-circle-outline" size={16} color={danger} accessible={false} />
      <Text style={[styles.errorText, { color: danger }]}>{message}</Text>
    </View>
  );
}

export function useDialogCardEntrance(visible: boolean, reducedMotion: boolean) {
  const cardScale = useSharedValue(reducedMotion ? 1 : 0.92);
  const cardOpacity = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    cancelAnimation(cardScale);
    cancelAnimation(cardOpacity);
    if (!visible) return;
    if (reducedMotion) {
      cardScale.set(1);
      cardOpacity.set(1);
      return;
    }
    cardScale.set(0.92);
    cardOpacity.set(0);
    cardOpacity.set(withTiming(1, { duration: 200, easing: Easing.out(Easing.quad) }));
    cardScale.set(
      withSpring(1, {
        damping: 18,
        stiffness: 250,
        mass: 0.78,
        reduceMotion: ReduceMotion.System,
      }),
    );
    return () => {
      cancelAnimation(cardScale);
      cancelAnimation(cardOpacity);
    };
  }, [cardOpacity, cardScale, reducedMotion, visible]);

  const cardAnimatedStyle = useAnimatedStyle(() => ({
    opacity: cardOpacity.get(),
    transform: [
      { scale: cardScale.get() },
      { translateY: (1 - cardOpacity.get()) * 14 },
    ],
  }));

  const backdropAnimatedStyle = useAnimatedStyle(() => ({
    opacity: cardOpacity.get(),
  }));

  return { cardAnimatedStyle, backdropAnimatedStyle };
}

const styles = StyleSheet.create({
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  posterCloseButton: {
    backgroundColor: 'rgba(250, 243, 231, 0.14)',
    borderColor: 'rgba(250, 243, 231, 0.24)',
  },
  closePressed: {
    opacity: 0.84,
    transform: [{ translateY: 1 }],
  },
  closeDisabled: {
    opacity: 0.45,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
});
