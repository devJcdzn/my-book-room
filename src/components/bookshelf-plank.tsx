import {
  Blur,
  Canvas,
  Circle,
  Group,
  Line,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  RoundedRect,
  Skia,
  vec,
} from '@shopify/react-native-skia';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import {
  resolveShelfPlankColors,
  type LibraryLightingMode,
  type LibraryPaletteAdaptMode,
} from '@/src/library-palette';
import { useLibraryStore } from '@/src/store/library-store';
import { resolveSceneAmbience, type SceneAmbience } from '@/src/types/ambience';

type PlankSize = 'regular' | 'compact' | 'mini';

const DIMENSIONS: Record<PlankSize, { top: number; front: number; shadow: number; radius: number; inset: number }> = {
  regular: { top: 10, front: 15, shadow: 16, radius: 4, inset: 7 },
  compact: { top: 6, front: 10, shadow: 10, radius: 3, inset: 4 },
  mini: { top: 3, front: 6, shadow: 5, radius: 2, inset: 2 },
};

export function BookshelfPlank({
  isNight,
  ambience,
  backgroundId,
  shelfStyleId,
  lightingMode,
  adaptMode,
  showFairyLights,
  lightsOn,
  animated = true,
  size = 'regular',
  style,
}: {
  isNight?: boolean;
  ambience?: SceneAmbience;
  backgroundId?: string;
  shelfStyleId?: string;
  lightingMode?: LibraryLightingMode;
  adaptMode?: LibraryPaletteAdaptMode;
  showFairyLights?: boolean;
  lightsOn?: boolean;
  animated?: boolean;
  size?: PlankSize;
  style?: StyleProp<ViewStyle>;
}) {
  const storeBackgroundId = useLibraryStore((state) => state.libraryBackgroundId);
  const storeShelfStyleId = useLibraryStore((state) => state.libraryShelfStyleId);
  const storeWallpaperId = useLibraryStore((state) => state.libraryWallpaperId);
  const storeFairyLights = useLibraryStore((state) => state.libraryFairyLights);
  const storeLightsOn = useLibraryStore((state) => state.libraryLightsOn);
  const storeLightingMode = useLibraryStore((state) => state.libraryLightingMode);
  const storeAdaptMode = useLibraryStore((state) => state.libraryPaletteAdaptMode);
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);

  const effectiveFairyLights =
    showFairyLights ?? (size === 'regular' && (storeFairyLights || storeWallpaperId === 'fairylights'));
  const effectiveLightsOn = lightsOn ?? storeLightsOn;

  const resolvedAmbience = ambience ?? (isNight !== undefined ? (isNight ? 'night' : 'day') : resolveSceneAmbience(ambienceMode));
  const plank = resolveShelfPlankColors(
    backgroundId ?? storeBackgroundId,
    shelfStyleId ?? storeShelfStyleId,
    resolvedAmbience,
    {
      adaptMode: adaptMode ?? storeAdaptMode,
      lightingMode: lightingMode ?? storeLightingMode,
    },
  );
  const dim = DIMENSIONS[size];
  const totalHeight = dim.top + dim.front + dim.shadow;

  const shimmer = useSharedValue(1);
  const lightFade = useSharedValue(effectiveLightsOn ? 1 : 0);
  const shouldTwinkle = animated && !reduceMotion && effectiveFairyLights && effectiveLightsOn && size !== 'mini';

  useEffect(() => {
    lightFade.value = animated && !reduceMotion
      ? withTiming(effectiveLightsOn ? 1 : 0, { duration: 300, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System })
      : (effectiveLightsOn ? 1 : 0);
  }, [lightFade, effectiveLightsOn, animated, reduceMotion]);

  useEffect(() => {
    if (!shouldTwinkle) {
      shimmer.value = 1;
      return;
    }
    shimmer.value = withRepeat(
      withTiming(0.68, { duration: 2200, easing: Easing.inOut(Easing.sin), reduceMotion: ReduceMotion.System }),
      -1,
      true,
    );
  }, [shimmer, shouldTwinkle]);

  const steadyGlowStyle = useAnimatedStyle(() => ({
    opacity: lightFade.value,
  }));

  const shimmerStyle = useAnimatedStyle(() => ({
    opacity: lightFade.value * shimmer.value,
  }));

  const topPlanePath = useMemo(() => {
    if (width <= 0) return null;
    const p = Skia.Path.Make();
    p.moveTo(dim.inset, 0);
    p.lineTo(width - dim.inset, 0);
    p.lineTo(width, dim.top);
    p.lineTo(0, dim.top);
    p.close();
    return p;
  }, [width, dim.inset, dim.top]);

  const frontY = dim.top;
  const shadowY = dim.top + dim.front;

  const fairyGarland = useMemo(() => {
    if (!effectiveFairyLights || width <= 0) return null;
    const swags = size === 'mini' ? 2 : 5;
    const startX = width * 0.04;
    const endX = width * 0.96;
    const span = (endX - startX) / swags;
    const sag = size === 'mini' ? 3 : 6.5;
    const baseY = shadowY - 0.5;

    const wire = Skia.Path.Make();
    wire.moveTo(startX, baseY);
    for (let i = 0; i < swags; i += 1) {
      const x0 = startX + i * span;
      const x1 = x0 + span;
      wire.quadTo(x0 + span * 0.5, baseY + sag, x1, baseY);
    }

    const bulbs: { x: number; y: number; group: 0 | 1 }[] = [];
    const perSwag = size === 'mini' ? 2 : 3;
    let index = 0;
    for (let i = 0; i < swags; i += 1) {
      const x0 = startX + i * span;
      for (let j = 1; j <= perSwag; j += 1) {
        const t = j / (perSwag + 1);
        const x = x0 + t * span;
        const y = 2 * (1 - t) * t * (baseY + sag) + ((1 - t) * (1 - t) + t * t) * baseY;
        bulbs.push({ x, y, group: (index % 2) as 0 | 1 });
        index += 1;
      }
    }

    return { wire, bulbs };
  }, [effectiveFairyLights, width, size, shadowY]);

  const isDarkTone = isNight ?? resolvedAmbience === 'night';

  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      onLayout={(event) => {
        const w = event.nativeEvent.layout.width;
        if (w > 0 && Math.abs(w - width) > 1) setWidth(w);
      }}
      style={[styles.container, { height: totalHeight }, style]}
    >
      {width > 0 && topPlanePath ? (
        <>
          <Canvas style={{ width, height: totalHeight }}>
            {/* Smooth gradient cast shadow onto the wall underneath */}
            <Rect x={dim.inset * 0.5} y={shadowY - 1} width={Math.max(1, width - dim.inset)} height={dim.shadow + 1}>
              <LinearGradient
                start={vec(width * 0.5, shadowY)}
                end={vec(width * 0.5, shadowY + dim.shadow)}
                colors={[plank.shadow, 'rgba(0, 0, 0, 0)']}
              />
            </Rect>

            {/* Architectural brackets underneath regular shelves */}
            {size === 'regular' ? (
              <>
                <RoundedRect
                  x={width * 0.08}
                  y={shadowY - 1}
                  width={10}
                  height={dim.shadow * 0.55}
                  r={2}
                  color={plank.front}
                />
                <RoundedRect
                  x={width * 0.92 - 10}
                  y={shadowY - 1}
                  width={10}
                  height={dim.shadow * 0.55}
                  r={2}
                  color={plank.front}
                />
              </>
            ) : null}

            {/* 3D perspective top plane where books sit */}
            <Path path={topPlanePath}>
              <LinearGradient
                start={vec(width * 0.5, 0)}
                end={vec(width * 0.5, dim.top)}
                colors={[plank.front, plank.top]}
              />
            </Path>

            {/* Back wall ambient occlusion crease */}
            <Line
              p1={vec(dim.inset, 0.5)}
              p2={vec(width - dim.inset, 0.5)}
              strokeWidth={1}
              color="rgba(0, 0, 0, 0.14)"
            />

            {/* Front beveled face */}
            <RoundedRect x={0} y={frontY} width={width} height={dim.front} r={dim.radius}>
              <LinearGradient
                start={vec(width * 0.5, frontY)}
                end={vec(width * 0.5, frontY + dim.front)}
                colors={[plank.front, plank.front]}
              />
            </RoundedRect>

            {/* Bottom-lip shading on front face */}
            <RoundedRect x={0} y={frontY} width={width} height={dim.front} r={dim.radius}>
              <LinearGradient
                start={vec(width * 0.5, frontY)}
                end={vec(width * 0.5, frontY + dim.front)}
                colors={['rgba(255, 255, 255, 0.05)', 'rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.18)']}
                positions={[0, 0.45, 1]}
              />
            </RoundedRect>

            {/* Wood grain streaks */}
            {plank.woodGrain && size !== 'mini' ? (
              <>
                <Line
                  p1={vec(width * 0.06, frontY + dim.front * 0.34)}
                  p2={vec(width * 0.42, frontY + dim.front * 0.34)}
                  strokeWidth={0.9}
                  color="rgba(25, 12, 5, 0.14)"
                />
                <Line
                  p1={vec(width * 0.52, frontY + dim.front * 0.62)}
                  p2={vec(width * 0.91, frontY + dim.front * 0.62)}
                  strokeWidth={0.9}
                  color="rgba(25, 12, 5, 0.12)"
                />
                <Line
                  p1={vec(width * 0.18, frontY + dim.front * 0.48)}
                  p2={vec(width * 0.48, frontY + dim.front * 0.48)}
                  strokeWidth={0.7}
                  color="rgba(255, 245, 232, 0.10)"
                />
              </>
            ) : null}

            {/* Crisp front-top edge highlight */}
            <Line
              p1={vec(2, frontY + 0.5)}
              p2={vec(width - 2, frontY + 0.5)}
              strokeWidth={1}
              color={plank.rim}
            />

            {/* Garland wire + unlit glass bulbs on the base plank */}
            {fairyGarland ? (
              <Group>
                <Path
                  path={fairyGarland.wire}
                  style="stroke"
                  strokeWidth={size === 'mini' ? 0.7 : 0.9}
                  color="rgba(45, 32, 24, 0.48)"
                />
                {fairyGarland.bulbs.map((bulb, idx) => (
                  <Circle
                    key={`bulb-base-${idx}`}
                    cx={bulb.x}
                    cy={bulb.y}
                    r={size === 'mini' ? 1.0 : 1.5}
                    color="rgba(226, 214, 198, 0.65)"
                  />
                ))}
              </Group>
            ) : null}
          </Canvas>

          {/* Smooth fade-in/fade-out warm glow passes for fairy lights */}
          {fairyGarland ? (
            <>
              <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, steadyGlowStyle]}>
                <Canvas style={{ width, height: totalHeight }}>
                  {fairyGarland.bulbs
                    .filter((bulb) => bulb.group === 0)
                    .map((bulb, idx) => (
                      <BulbGlow
                        key={`bulb-a-${idx}`}
                        x={bulb.x}
                        y={bulb.y}
                        size={size}
                        isDarkTone={isDarkTone}
                      />
                    ))}
                </Canvas>
              </Animated.View>
              <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, shimmerStyle]}>
                <Canvas style={{ width, height: totalHeight }}>
                  {fairyGarland.bulbs
                    .filter((bulb) => bulb.group === 1)
                    .map((bulb, idx) => (
                      <BulbGlow
                        key={`bulb-b-${idx}`}
                        x={bulb.x}
                        y={bulb.y}
                        size={size}
                        isDarkTone={isDarkTone}
                      />
                    ))}
                </Canvas>
              </Animated.View>
            </>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

function BulbGlow({
  x,
  y,
  size,
  isDarkTone,
}: {
  x: number;
  y: number;
  size: PlankSize;
  isDarkTone: boolean;
}) {
  const haloRadius = size === 'mini' ? 3.8 : size === 'compact' ? 5.5 : 7.8;
  return (
    <Group>
      <Circle cx={x} cy={y} r={haloRadius}>
        <RadialGradient
          c={vec(x, y)}
          r={haloRadius}
          colors={[
            isDarkTone ? 'rgba(255, 214, 130, 0.88)' : 'rgba(255, 204, 114, 0.68)',
            'rgba(255, 188, 92, 0)',
          ]}
        />
      </Circle>
      <Circle cx={x} cy={y} r={size === 'mini' ? 1.4 : 2.3} color="#FFD27D">
        <Blur blur={size === 'mini' ? 1 : 1.5} />
      </Circle>
      <Circle cx={x} cy={y} r={size === 'mini' ? 0.9 : 1.3} color="#FFF9E6" />
    </Group>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
});
