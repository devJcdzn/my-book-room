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
import { StyleSheet, View } from 'react-native';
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
  DEFAULT_WALLPAPER_EFFECT_ID,
  resolveLibraryAmbience,
  type LibraryWallpaperEffect,
} from '@/src/library-palette';
import { useLibraryStore } from '@/src/store/library-store';
import { resolveSceneAmbience, type SceneAmbience } from '@/src/types/ambience';

export function LibraryWallpaper({
  effectId,
  isDarkSurface,
  ambience,
  lightsOn,
  fairyLights,
  compact = false,
  animated = true,
}: {
  effectId?: LibraryWallpaperEffect['id'];
  isDarkSurface: boolean;
  ambience?: SceneAmbience;
  lightsOn?: boolean;
  fairyLights?: boolean;
  compact?: boolean;
  animated?: boolean;
}) {
  const storeEffectId = useLibraryStore((state) => state.libraryWallpaperId);
  const storeLightingMode = useLibraryStore((state) => state.libraryLightingMode);
  const storeLightsOn = useLibraryStore((state) => state.libraryLightsOn);
  const storeFairyLights = useLibraryStore((state) => state.libraryFairyLights);
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);

  const activeEffect = effectId ?? storeEffectId ?? DEFAULT_WALLPAPER_EFFECT_ID;
  const activeAmbience = ambience ?? resolveLibraryAmbience(resolveSceneAmbience(ambienceMode), storeLightingMode);
  const effectiveLightsOn = lightsOn ?? storeLightsOn;
  const effectiveFairyLights = fairyLights ?? (storeFairyLights || activeEffect === 'fairylights');
  const reduceMotion = useReducedMotion();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const { width, height } = size;

  const glowPulse = useSharedValue(1);
  const lightFade = useSharedValue(effectiveLightsOn ? 1 : 0);
  const hasGlowLayer = activeEffect === 'vignette' || activeEffect === 'fairylights' || effectiveFairyLights;
  const shouldAnimateGlow =
    animated && !compact && !reduceMotion && effectiveLightsOn && hasGlowLayer;

  useEffect(() => {
    lightFade.value = animated && !reduceMotion
      ? withTiming(effectiveLightsOn ? 1 : 0, { duration: 320, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System })
      : (effectiveLightsOn ? 1 : 0);
  }, [lightFade, effectiveLightsOn, animated, reduceMotion]);

  useEffect(() => {
    if (!shouldAnimateGlow) {
      glowPulse.value = 1;
      return;
    }
    glowPulse.value = withRepeat(
      withTiming(0.84, { duration: 3400, easing: Easing.inOut(Easing.sin), reduceMotion: ReduceMotion.System }),
      -1,
      true,
    );
  }, [glowPulse, shouldAnimateGlow]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: lightFade.value * glowPulse.value,
  }));

  const sunShafts = useMemo(() => {
    if (width <= 0 || height <= 0 || activeEffect !== 'sunbeam') return null;
    const shaft1 = Skia.Path.Make();
    shaft1.moveTo(width * 0.04, 0);
    shaft1.lineTo(width * 0.36, 0);
    shaft1.lineTo(width * 0.84, height);
    shaft1.lineTo(width * 0.42, height);
    shaft1.close();

    const shaft2 = Skia.Path.Make();
    shaft2.moveTo(width * 0.46, 0);
    shaft2.lineTo(width * 0.66, 0);
    shaft2.lineTo(width, height * 0.7);
    shaft2.lineTo(width * 0.9, height);
    shaft2.close();

    return { shaft1, shaft2 };
  }, [width, height, activeEffect]);

  const beamColors = useMemo(() => {
    if (activeAmbience === 'night') {
      return isDarkSurface
        ? ['rgba(186, 214, 255, 0.22)', 'rgba(158, 194, 250, 0.08)', 'rgba(0, 0, 0, 0)']
        : ['rgba(188, 212, 255, 0.44)', 'rgba(176, 204, 248, 0.16)', 'rgba(255, 255, 255, 0)'];
    }
    if (activeAmbience === 'sunset') {
      return isDarkSurface
        ? ['rgba(255, 190, 128, 0.24)', 'rgba(255, 166, 102, 0.09)', 'rgba(0, 0, 0, 0)']
        : ['rgba(255, 214, 162, 0.58)', 'rgba(255, 194, 134, 0.22)', 'rgba(255, 255, 255, 0)'];
    }
    return isDarkSurface
      ? ['rgba(255, 234, 196, 0.17)', 'rgba(255, 220, 170, 0.06)', 'rgba(0, 0, 0, 0)']
      : ['rgba(255, 253, 240, 0.62)', 'rgba(255, 248, 222, 0.24)', 'rgba(255, 255, 255, 0)'];
  }, [activeAmbience, isDarkSurface]);

  return (
    <View
      pointerEvents="none"
      onLayout={(event) => {
        const { width: w, height: h } = event.nativeEvent.layout;
        if (w > 0 && h > 0 && (Math.abs(w - width) > 1 || Math.abs(h - height) > 1)) {
          setSize({ width: w, height: h });
        }
      }}
      style={StyleSheet.absoluteFill}
    >
      {width > 0 && height > 0 ? (
        <>
          <Canvas style={{ width, height }}>
            {/* Subtle ambient vertical light gradient for natural room depth */}
            <Rect x={0} y={0} width={width} height={height}>
              <LinearGradient
                start={vec(width * 0.5, 0)}
                end={vec(width * 0.5, height)}
                colors={
                  isDarkSurface
                    ? ['rgba(255, 244, 228, 0.05)', 'rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.18)']
                    : ['rgba(255, 255, 255, 0.26)', 'rgba(255, 255, 255, 0)', 'rgba(50, 37, 31, 0.045)']
                }
                positions={[0, 0.45, 1]}
              />
            </Rect>

            {activeEffect === 'knit' ? (
              <KnitTexture width={width} height={height} isDarkSurface={isDarkSurface} compact={compact} />
            ) : null}

            {activeEffect === 'botanical' ? (
              <BotanicalShadows
                width={width}
                height={height}
                isDarkSurface={isDarkSurface}
                ambience={activeAmbience}
                compact={compact}
              />
            ) : null}

            {activeEffect === 'starlight' ? (
              <StarlightSky
                width={width}
                height={height}
                isDarkSurface={isDarkSurface}
                compact={compact}
              />
            ) : null}

            {activeEffect === 'stripes' ? (
              <BoiseriePanels width={width} height={height} isDarkSurface={isDarkSurface} compact={compact} />
            ) : null}

            {activeEffect === 'linen' ? (
              <LinenWeave width={width} height={height} isDarkSurface={isDarkSurface} compact={compact} />
            ) : null}

            {activeEffect === 'dots' ? (
              <EditorialDots width={width} height={height} isDarkSurface={isDarkSurface} compact={compact} />
            ) : null}

            {activeEffect === 'sunbeam' && sunShafts ? (
              <Group>
                <Group>
                  <Blur blur={compact ? 8 : 22} />
                  <Path path={sunShafts.shaft1}>
                    <LinearGradient
                      start={vec(width * 0.15, 0)}
                      end={vec(width * 0.75, height)}
                      colors={beamColors}
                      positions={[0, 0.55, 1]}
                    />
                  </Path>
                  <Path path={sunShafts.shaft2}>
                    <LinearGradient
                      start={vec(width * 0.5, 0)}
                      end={vec(width, height * 0.85)}
                      colors={beamColors}
                      positions={[0, 0.55, 1]}
                    />
                  </Path>
                </Group>
                {activeAmbience === 'night' && isDarkSurface ? (
                  <Rect x={0} y={0} width={width} height={height}>
                    <RadialGradient
                      c={vec(width * 0.18, height * 0.08)}
                      r={Math.max(width, height) * 0.55}
                      colors={['rgba(186, 214, 255, 0.14)', 'rgba(0, 0, 0, 0)']}
                    />
                  </Rect>
                ) : null}
              </Group>
            ) : null}

            {activeEffect === 'vignette' && !effectiveLightsOn ? (
              <Rect x={0} y={0} width={width} height={height}>
                <RadialGradient
                  c={vec(width * 0.5, height * 0.25)}
                  r={Math.max(width, height) * 0.78}
                  colors={
                    isDarkSurface
                      ? ['rgba(0, 0, 0, 0.02)', 'rgba(0, 0, 0, 0.34)']
                      : ['rgba(50, 37, 31, 0)', 'rgba(50, 37, 31, 0.09)']
                  }
                />
              </Rect>
            ) : null}
          </Canvas>

          {hasGlowLayer ? (
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, pulseStyle]}>
              <Canvas style={{ width, height }}>
                {activeEffect === 'vignette' ? (
                  <Group>
                    <Circle
                      cx={width * 0.5}
                      cy={height * (compact ? 0.24 : 0.18)}
                      r={Math.max(width, height) * (compact ? 0.44 : 0.40)}
                      color={
                        isDarkSurface
                          ? 'rgba(255, 212, 152, 0.24)'
                          : 'rgba(255, 248, 224, 0.64)'
                      }
                    >
                      <Blur blur={compact ? 18 : 44} />
                    </Circle>
                    <Rect x={0} y={0} width={width} height={height}>
                      <RadialGradient
                        c={vec(width * 0.5, height * (compact ? 0.26 : 0.20))}
                        r={Math.max(width, height) * 0.78}
                        colors={
                          isDarkSurface
                            ? ['rgba(255, 226, 182, 0.11)', 'rgba(0, 0, 0, 0.02)', 'rgba(0, 0, 0, 0.30)']
                            : ['rgba(255, 253, 244, 0.32)', 'rgba(255, 255, 255, 0)', 'rgba(50, 37, 31, 0.08)']
                        }
                        positions={[0, 0.5, 1]}
                      />
                    </Rect>
                  </Group>
                ) : null}

                {effectiveFairyLights ? (
                  <Rect x={0} y={0} width={width} height={height}>
                    <RadialGradient
                      c={vec(width * 0.5, height * 0.42)}
                      r={Math.max(width, height) * 0.72}
                      colors={
                        isDarkSurface
                          ? ['rgba(255, 206, 134, 0.14)', 'rgba(0, 0, 0, 0.16)']
                          : ['rgba(255, 236, 194, 0.32)', 'rgba(50, 37, 31, 0.03)']
                      }
                    />
                  </Rect>
                ) : null}
              </Canvas>
            </Animated.View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

function KnitTexture({
  width,
  height,
  isDarkSurface,
  compact,
}: {
  width: number;
  height: number;
  isDarkSurface: boolean;
  compact: boolean;
}) {
  const { ribs, highlights, shadows } = useMemo(() => {
    const colStep = compact ? 13 : 24;
    const rowStep = compact ? 8 : 14;
    const halfCol = colStep * 0.36;
    const cols = Math.ceil(width / colStep) + 1;
    const rows = Math.ceil(height / rowStep) + 1;

    const ribPaths = Skia.Path.Make();
    const lightPaths = Skia.Path.Make();
    const darkPaths = Skia.Path.Make();

    for (let c = 0; c < cols; c += 1) {
      const cx = c * colStep;
      // Soft vertical knit column trough
      ribPaths.moveTo(cx + colStep * 0.5, 0);
      ribPaths.lineTo(cx + colStep * 0.5, height);

      for (let r = 0; r < rows; r += 1) {
        const y0 = r * rowStep;
        const yTip = y0 + rowStep * 0.72;
        // Left arm of the V-stitch (caught by warm top-left light)
        lightPaths.moveTo(cx - halfCol, y0);
        lightPaths.quadTo(cx - halfCol * 0.45, y0 + rowStep * 0.45, cx, yTip);
        // Right arm of the V-stitch (soft woven shade)
        darkPaths.moveTo(cx + halfCol, y0);
        darkPaths.quadTo(cx + halfCol * 0.45, y0 + rowStep * 0.45, cx, yTip);
      }
    }

    return { ribs: ribPaths, highlights: lightPaths, shadows: darkPaths };
  }, [width, height, compact]);

  const ribColor = isDarkSurface ? 'rgba(0, 0, 0, 0.16)' : 'rgba(72, 48, 30, 0.045)';
  const lightColor = isDarkSurface ? 'rgba(255, 240, 220, 0.075)' : 'rgba(255, 252, 246, 0.48)';
  const darkColor = isDarkSurface ? 'rgba(0, 0, 0, 0.24)' : 'rgba(84, 54, 32, 0.08)';
  const stroke = compact ? 1.5 : 2.3;

  return (
    <Group>
      <Path path={ribs} style="stroke" strokeWidth={compact ? 1 : 2} color={ribColor} />
      <Path path={shadows} style="stroke" strokeCap="round" strokeWidth={stroke} color={darkColor} />
      <Path path={highlights} style="stroke" strokeCap="round" strokeWidth={stroke} color={lightColor} />
    </Group>
  );
}

function BotanicalShadows({
  width,
  height,
  isDarkSurface,
  ambience,
  compact,
}: {
  width: number;
  height: number;
  isDarkSurface: boolean;
  ambience: SceneAmbience;
  compact: boolean;
}) {
  const leavesPath = useMemo(() => {
    const p = Skia.Path.Make();
    const scale = Math.min(width, height) / (compact ? 110 : 340);

    const addLeaf = (ox: number, oy: number, angleDeg: number, len: number, w: number) => {
      const rad = (angleDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const pt = (lx: number, ly: number) => ({
        x: ox + (lx * cos - ly * sin) * scale,
        y: oy + (lx * sin + ly * cos) * scale,
      });
      const tip = pt(len, 0);
      const c1 = pt(len * 0.45, -w);
      const c2 = pt(len * 0.45, w);
      p.moveTo(ox, oy);
      p.quadTo(c1.x, c1.y, tip.x, tip.y);
      p.quadTo(c2.x, c2.y, ox, oy);
      p.close();
    };

    // Upper-left botanical branch shadows
    addLeaf(width * -0.02, height * 0.06, 26, 130, 32);
    addLeaf(width * 0.05, height * 0.02, 50, 115, 26);
    addLeaf(width * -0.03, height * 0.16, 10, 120, 28);
    addLeaf(width * 0.12, height * 0.11, 38, 95, 24);

    // Subtle right corner leaf
    addLeaf(width * 1.03, height * 0.24, 152, 118, 28);
    addLeaf(width * 0.98, height * 0.34, 170, 96, 22);

    return p;
  }, [width, height, compact]);

  const shadowColor = isDarkSurface
    ? 'rgba(8, 12, 9, 0.36)'
    : ambience === 'sunset'
      ? 'rgba(86, 56, 36, 0.09)'
      : 'rgba(42, 54, 40, 0.085)';

  return (
    <Group>
      {!isDarkSurface ? (
        <Rect x={0} y={0} width={width} height={height}>
          <RadialGradient
            c={vec(width * 0.82, height * 0.12)}
            r={Math.max(width, height) * 0.72}
            colors={[
              ambience === 'sunset' ? 'rgba(255, 224, 180, 0.32)' : 'rgba(255, 252, 236, 0.38)',
              'rgba(255, 255, 255, 0)',
            ]}
          />
        </Rect>
      ) : null}
      <Path path={leavesPath} color={shadowColor}>
        <Blur blur={compact ? 5 : 14} />
      </Path>
    </Group>
  );
}

function StarlightSky({
  width,
  height,
  isDarkSurface,
  compact,
}: {
  width: number;
  height: number;
  isDarkSurface: boolean;
  compact: boolean;
}) {
  const stars = useMemo(() => {
    const count = compact ? 14 : 36;
    const list: { x: number; y: number; r: number; sparkle: boolean; alpha: number }[] = [];
    for (let i = 0; i < count; i += 1) {
      // Deterministic golden-ratio low-discrepancy distribution
      const fx = ((i * 0.61803398875 + 0.13) % 1);
      const fy = ((i * 0.38196601125 + 0.07 + (i % 5) * 0.03) % 0.88);
      list.push({
        x: fx * width,
        y: fy * height + height * 0.04,
        r: compact ? (i % 4 === 0 ? 1.5 : 0.9) : (i % 5 === 0 ? 2.1 : 1.15),
        sparkle: i % 6 === 0,
        alpha: 0.32 + (i % 4) * 0.16,
      });
    }
    return list;
  }, [width, height, compact]);

  const starTint = isDarkSurface ? '245, 240, 220' : '98, 92, 128';

  return (
    <Group>
      <Rect x={0} y={0} width={width} height={height}>
        <RadialGradient
          c={vec(width * 0.22, height * 0.12)}
          r={Math.max(width, height) * 0.68}
          colors={[
            isDarkSurface ? 'rgba(182, 206, 250, 0.16)' : 'rgba(164, 178, 228, 0.18)',
            'rgba(0, 0, 0, 0)',
          ]}
        />
      </Rect>
      {stars.map((star, idx) => (
        <Group key={`star-${idx}`}>
          {star.sparkle ? (
            <>
              <Line
                p1={vec(star.x - star.r * 2.6, star.y)}
                p2={vec(star.x + star.r * 2.6, star.y)}
                strokeWidth={0.8}
                color={`rgba(${starTint}, ${star.alpha * 0.7})`}
              />
              <Line
                p1={vec(star.x, star.y - star.r * 2.6)}
                p2={vec(star.x, star.y + star.r * 2.6)}
                strokeWidth={0.8}
                color={`rgba(${starTint}, ${star.alpha * 0.7})`}
              />
            </>
          ) : null}
          <Circle
            cx={star.x}
            cy={star.y}
            r={star.r}
            color={`rgba(${starTint}, ${star.alpha})`}
          />
        </Group>
      ))}
    </Group>
  );
}

function BoiseriePanels({
  width,
  height,
  isDarkSurface,
  compact,
}: {
  width: number;
  height: number;
  isDarkSurface: boolean;
  compact: boolean;
}) {
  const cols = 2;
  const gap = compact ? 10 : 18;
  const padX = compact ? 10 : 18;
  const padTop = compact ? 8 : 74;
  const padBottom = compact ? 8 : 24;
  const panelWidth = (width - padX * 2 - gap * (cols - 1)) / cols;
  const panelHeight = Math.max(20, height - padTop - padBottom);
  const radius = compact ? 4 : 10;

  const shadeColor = isDarkSurface ? 'rgba(0, 0, 0, 0.22)' : 'rgba(50, 37, 31, 0.065)';
  const lightColor = isDarkSurface ? 'rgba(255, 246, 234, 0.055)' : 'rgba(255, 255, 255, 0.42)';
  const innerFill = isDarkSurface ? 'rgba(0, 0, 0, 0.06)' : 'rgba(50, 37, 31, 0.015)';

  return (
    <>
      {Array.from({ length: cols }, (_, i) => {
        const x = padX + i * (panelWidth + gap);
        return (
          <RoundedRect
            key={`panel-${i}`}
            x={x}
            y={padTop}
            width={panelWidth}
            height={panelHeight}
            r={radius}
            color={innerFill}
          />
        );
      })}
      {Array.from({ length: cols }, (_, i) => {
        const x = padX + i * (panelWidth + gap);
        return (
          <RoundedRect
            key={`panel-shade-${i}`}
            x={x}
            y={padTop}
            width={panelWidth}
            height={panelHeight}
            r={radius}
            style="stroke"
            strokeWidth={1}
            color={shadeColor}
          />
        );
      })}
      {Array.from({ length: cols }, (_, i) => {
        const x = padX + i * (panelWidth + gap) + 1;
        return (
          <RoundedRect
            key={`panel-light-${i}`}
            x={x}
            y={padTop + 1}
            width={Math.max(1, panelWidth - 2)}
            height={Math.max(1, panelHeight - 2)}
            r={Math.max(1, radius - 1)}
            style="stroke"
            strokeWidth={0.75}
            color={lightColor}
          />
        );
      })}
    </>
  );
}

function LinenWeave({
  width,
  height,
  isDarkSurface,
  compact,
}: {
  width: number;
  height: number;
  isDarkSurface: boolean;
  compact: boolean;
}) {
  const step = compact ? 10 : 16;
  const vCount = Math.ceil(width / step);
  const hCount = Math.ceil(height / step);
  const vColor = isDarkSurface ? 'rgba(255, 246, 234, 0.035)' : 'rgba(50, 37, 31, 0.035)';
  const hColor = isDarkSurface ? 'rgba(0, 0, 0, 0.12)' : 'rgba(255, 255, 255, 0.35)';

  return (
    <>
      {Array.from({ length: vCount }, (_, i) => (
        <Line
          key={`v-${i}`}
          p1={vec(i * step, 0)}
          p2={vec(i * step, height)}
          strokeWidth={0.6}
          color={vColor}
        />
      ))}
      {Array.from({ length: hCount }, (_, i) => (
        <Line
          key={`h-${i}`}
          p1={vec(0, i * step)}
          p2={vec(width, i * step)}
          strokeWidth={0.6}
          color={hColor}
        />
      ))}
    </>
  );
}

function EditorialDots({
  width,
  height,
  isDarkSurface,
  compact,
}: {
  width: number;
  height: number;
  isDarkSurface: boolean;
  compact: boolean;
}) {
  const step = compact ? 14 : 26;
  const cols = Math.ceil(width / step) + 1;
  const rows = Math.ceil(height / step) + 1;
  const dotColor = isDarkSurface ? 'rgba(255, 244, 228, 0.09)' : 'rgba(50, 37, 31, 0.075)';
  const radius = compact ? 1.1 : 1.5;

  return (
    <>
      {Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => {
          const offsetX = r % 2 === 1 ? step * 0.5 : 0;
          return (
            <Circle
              key={`d-${r}-${c}`}
              cx={c * step + offsetX}
              cy={r * step + step * 0.4}
              r={radius}
              color={dotColor}
            />
          );
        }),
      )}
    </>
  );
}
