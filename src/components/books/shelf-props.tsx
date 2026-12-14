import { Canvas, Circle, LinearGradient, Path, RadialGradient, Skia, vec } from '@shopify/react-native-skia';
import { useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SHELF_PROP_DIMENSIONS, SHELF_PROPS, type ShelfPropId } from '@/src/library-palette';

export type ShelfPropSize = 'regular' | 'preview' | 'share' | 'compact' | 'thumbnail';

const scales: Record<Exclude<ShelfPropSize, 'thumbnail'>, number> = {
  regular: 1,
  preview: 0.72,
  share: 0.65,
  compact: 0.56,
};

const THUMBNAIL_MAX_W = 44;
const THUMBNAIL_MAX_H = 48;

const sprites = {
  'christmas-candy-cane': require('@/assets/library-mimos/christmas-2026/candy-cane-hanging.webp'),
  'christmas-santa-hat': require('@/assets/library-mimos/christmas-2026/santa-hat-hanging.webp'),
  'christmas-stocking': require('@/assets/library-mimos/christmas-2026/stocking-hanging.webp'),
  candle: require('@/assets/library-mimos/frontal/candle.webp'),
  plant: require('@/assets/library-mimos/frontal/plant.webp'),
  lamp: require('@/assets/library-mimos/frontal/lamp.webp'),
  mug: require('@/assets/library-mimos/frontal/mug.webp'),
  leaves: require('@/assets/library-mimos/frontal/leaves.webp'),
  cat: require('@/assets/library-mimos/frontal/cat.webp'),
  hourglass: require('@/assets/library-mimos/frontal/hourglass.webp'),
  globe: require('@/assets/library-mimos/frontal/globe.webp'),
  bookend: require('@/assets/library-mimos/frontal/bookend.webp'),
};

const steam = Skia.Path.MakeFromSVGString('M28 22 C17 15 36 10 27 1')!;
const outerFlamePath = Skia.Path.MakeFromSVGString(
  'M12 1 C15 6 19.5 11.5 19.5 17.5 C19.5 22 16.2 25 12 25 C7.8 25 4.5 22 4.5 17.5 C4.5 11.5 9 6 12 1 Z',
)!;
const innerFlamePath = Skia.Path.MakeFromSVGString(
  'M12 9 C14 12.2 16 15.2 16 18.6 C16 21.4 14.2 23.2 12 23.2 C9.8 23.2 8 21.4 8 18.6 C8 15.2 10 12.2 12 9 Z',
)!;
const smokePath = Skia.Path.MakeFromSVGString('M16 26 C11 20 21 14 14 7 C11 4 13 2 15 0')!;

export function ShelfProp({
  propId,
  lightsOn = true,
  candleLit = true,
  animated = true,
  size = 'regular',
  displayScale = 1,
  onToggleLights,
  onToggleCandle,
  viewportSignal,
  disableInternalPress = false,
  reactionTrigger = 0,
}: {
  propId: ShelfPropId;
  lightsOn?: boolean;
  candleLit?: boolean;
  animated?: boolean;
  size?: ShelfPropSize;
  displayScale?: number;
  onToggleLights?: () => void;
  onToggleCandle?: () => void;
  viewportSignal?: string;
  disableInternalPress?: boolean;
  reactionTrigger?: number;
}) {
  const dimensions = SHELF_PROP_DIMENSIONS[propId];
  const scale = size === 'thumbnail'
    ? Math.min(THUMBNAIL_MAX_W / dimensions.width, THUMBNAIL_MAX_H / dimensions.height)
    : scales[size] * displayScale;
  const width = Math.round(dimensions.width * scale);
  const height = Math.round(dimensions.height * scale);
  const reduced = useReducedMotion();
  const [focused, setFocused] = useState(false);

  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));

  const frame = useRef<View>(null);
  const screen = useWindowDimensions();
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [visible, setVisible] = useState(false);
  const lastTriggerRef = useRef(reactionTrigger);

  const checkVisible = useCallback(() => {
    if (!animated) return;
    frame.current?.measureInWindow((x, y, w, h) => {
      setVisible(w > 0 && h > 0 && x + w > 0 && x < screen.width && y + h > 0 && y < screen.height);
    });
  }, [animated, screen.width, screen.height]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => setForeground(state === 'active'));
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(checkVisible);
    return () => cancelAnimationFrame(id);
  }, [checkVisible, viewportSignal, focused, foreground]);

  const [localCandleLit, setLocalCandleLit] = useState(candleLit);
  const effectiveCandleLit = propId === 'candle'
    ? (onToggleCandle || disableInternalPress ? candleLit : localCandleLit)
    : false;
  const prevCandleLitRef = useRef(effectiveCandleLit);

  const cycle = useSharedValue(0);
  const reaction = useSharedValue(0);
  const light = useSharedValue(lightsOn ? 1 : 0);
  const candleGlow = useSharedValue(effectiveCandleLit ? 1 : 0);
  const smoke = useSharedValue(0);

  const moving = animated && !reduced && focused && foreground && visible;
  const looping = ['candle', 'mug', 'plant', 'cat', 'hourglass'].includes(propId)
    && (propId !== 'candle' || effectiveCandleLit);

  useEffect(() => {
    cancelAnimation(cycle);
    cycle.set(0);
    if (moving && looping) {
      cycle.set(withRepeat(withTiming(1, {
        duration: propId === 'candle' ? 3200 : propId === 'cat' ? 4400 : 4000,
        easing: Easing.linear,
        reduceMotion: ReduceMotion.System,
      }), -1, false));
    }
    return () => {
      cancelAnimation(cycle);
      cancelAnimation(reaction);
    };
  }, [moving, looping, propId, cycle, reaction]);

  useEffect(() => () => {
    cancelAnimation(candleGlow);
    cancelAnimation(smoke);
  }, [candleGlow, smoke]);

  useEffect(() => {
    if (propId !== 'candle') return;
    const wasLit = prevCandleLitRef.current;
    if (wasLit === effectiveCandleLit) return;
    prevCandleLitRef.current = effectiveCandleLit;
    cancelAnimation(candleGlow);
    if (effectiveCandleLit) {
      candleGlow.set(
        moving
          ? withSequence(
              withTiming(1.14, { duration: 150, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System }),
              withTiming(1, { duration: 190, easing: Easing.inOut(Easing.quad), reduceMotion: ReduceMotion.System }),
            )
          : 1,
      );
      cancelAnimation(smoke);
      smoke.set(0);
    } else {
      candleGlow.set(
        moving
          ? withTiming(0, { duration: 220, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System })
          : 0,
      );
      if (moving) {
        cancelAnimation(smoke);
        smoke.set(0);
        smoke.set(
          withTiming(1, {
            duration: 950,
            easing: Easing.out(Easing.cubic),
            reduceMotion: ReduceMotion.System,
          }),
        );
      }
    }
  }, [propId, effectiveCandleLit, moving, candleGlow, smoke]);

  useEffect(() => {
    light.set(withTiming(lightsOn ? 1 : 0, { duration: moving ? 180 : 0, reduceMotion: ReduceMotion.System }));
  }, [lightsOn, moving, light]);

  const playReaction = useCallback(() => {
    if (!moving) return;
    reaction.set(withSequence(
      withTiming(1, { duration: 90, easing: Easing.out(Easing.quad) }),
      withTiming(-0.45, { duration: 120, easing: Easing.inOut(Easing.quad) }),
      withTiming(0, { duration: 150, easing: Easing.out(Easing.quad) }),
    ));
  }, [moving, reaction]);

  useEffect(() => {
    if (reactionTrigger !== lastTriggerRef.current) {
      lastTriggerRef.current = reactionTrigger;
      playReaction();
    }
  }, [reactionTrigger, playReaction]);

  const sway = useAnimatedStyle(() => ({
    transformOrigin: '50% 66%',
    transform: [{ rotate: `${Math.sin(cycle.get() * Math.PI * 2) * 0.7}deg` }],
  }));

  const body = useAnimatedStyle(() => ({
    transformOrigin: propId === 'globe' ? '50% 40%' : '50% 100%',
    transform: [
      { rotate: `${reaction.get() * (propId === 'globe' ? 3 : 1.6)}deg` },
      { scaleY: propId === 'cat' ? 1 + Math.sin(cycle.get() * Math.PI * 2) * 0.008 : 1 },
    ],
  }));

  const fire = useAnimatedStyle(() => {
    const t = cycle.get();
    const g = candleGlow.get();
    const swayDeg =
      Math.sin(t * Math.PI * 2) * 2.8 +
      Math.sin(t * Math.PI * 6 + 1.1) * 1.9 +
      Math.sin(t * Math.PI * 10 + 2.4) * 1.1;
    const stretch =
      Math.sin(t * Math.PI * 2 + 0.5) * 0.05 +
      Math.sin(t * Math.PI * 8 + 1.7) * 0.06;
    return {
      transformOrigin: '50% 92%',
      opacity: Math.min(1, g * 1.35),
      transform: [
        { rotate: `${swayDeg}deg` },
        { scaleY: Math.max(0.01, (0.97 + stretch) * g) },
        { scaleX: Math.max(0.01, (1.02 - stretch * 0.7) * Math.min(1, g * 1.15)) },
      ],
    };
  });

  const candleAuraStyle = useAnimatedStyle(() => {
    const t = cycle.get();
    const g = candleGlow.get();
    const flicker =
      Math.sin(t * Math.PI * 2) * 0.04 +
      Math.sin(t * Math.PI * 6 + 1.1) * 0.05 +
      Math.sin(t * Math.PI * 10 + 2.4) * 0.03;
    return {
      opacity: Math.max(0, Math.min(1, g * (0.88 + flicker))),
      transform: [{ scale: 0.94 + g * 0.06 + flicker * 0.8 }],
    };
  });

  const smokeStyle = useAnimatedStyle(() => {
    const p = smoke.get();
    return {
      opacity: Math.sin(p * Math.PI) * 0.46,
      transform: [
        { translateY: -p * 14 * scale },
        { translateX: Math.sin(p * Math.PI * 2) * 2.5 * scale },
      ],
    };
  });

  const vaporA = useAnimatedStyle(() => ({
    opacity: 0.42 * Math.sin(cycle.get() * Math.PI),
    transform: [{ translateY: -cycle.get() * 12 * scale }, { translateX: cycle.get() * 3 * scale }],
  }));

  const vaporB = useAnimatedStyle(() => {
    const t = (cycle.get() + 0.5) % 1;
    return {
      opacity: 0.3 * Math.sin(t * Math.PI),
      transform: [{ translateY: -t * 12 * scale }, { translateX: -t * 3 * scale }],
    };
  });

  const glow = useAnimatedStyle(() => ({ opacity: light.get() * 0.22 }));
  const sand = useAnimatedStyle(() => ({ opacity: 0.55 + Math.sin(cycle.get() * Math.PI * 12) * 0.12 }));

  const image = (imageHeight = height) => (
    <Image
      source={sprites[propId]}
      contentFit="contain"
      transition={0}
      style={{ width, height: imageHeight }}
      accessible={false}
    />
  );

  const interactive = !disableInternalPress && animated && (size === 'regular' || propId === 'candle' || Boolean(onToggleLights));
  const title = SHELF_PROPS.find((item) => item.id === propId)!.label;
  const auraSize = Math.round(Math.max(width, height) * 3.1);
  const flameW = Math.max(10, Math.round(width * 0.34));
  const flameH = Math.max(14, Math.round(height * 0.42));
  const flameScaleX = flameW / 24;
  const flameScaleY = flameH / 26;

  const press = () => {
    if (propId === 'candle') {
      if (onToggleCandle) onToggleCandle();
      else setLocalCandleLit((prev) => !prev);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
      return;
    }
    if (propId === 'lamp' && onToggleLights) onToggleLights();
    else playReaction();
    void Haptics.selectionAsync().catch(() => undefined);
  };

  const visualContent = (
    <>
      {propId === 'plant' ? (
        <>
          <View pointerEvents="none" style={{ position: 'absolute', top: height * 0.66, height: height * 0.34, width, overflow: 'hidden' }}>
            <View style={{ top: -height * 0.66 }}>{image()}</View>
          </View>
          <View pointerEvents="none" style={{ height: height * 0.66, overflow: 'hidden' }}>
            <Animated.View style={sway}>{image()}</Animated.View>
          </View>
        </>
      ) : propId === 'globe' ? (
        <>
          <View pointerEvents="none" style={{ position: 'absolute', top: height * 0.76, height: height * 0.24, width, overflow: 'hidden' }}>
            <View style={{ top: -height * 0.76 }}>{image()}</View>
          </View>
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, width, height: height * 0.76, overflow: 'hidden' }}>
            <Animated.View style={body}>{image()}</Animated.View>
          </View>
        </>
      ) : (
        <Animated.View pointerEvents="none" style={body}>{image()}</Animated.View>
      )}

      {propId === 'lamp' ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.lampLight,
            { top: height * 0.08, left: width * 0.14, width: width * 0.72, height: height * 0.40 },
            glow,
          ]}
        />
      ) : null}

      {propId === 'candle' ? (
        <>
          {size !== 'thumbnail' ? (
            <Animated.View
              pointerEvents="none"
              style={[
                {
                  position: 'absolute',
                  top: -auraSize * 0.52,
                  left: width * 0.5 - auraSize * 0.5,
                  width: auraSize,
                  height: auraSize,
                },
                candleAuraStyle,
              ]}
            >
              <Canvas style={StyleSheet.absoluteFill}>
                <Circle cx={auraSize / 2} cy={auraSize / 2} r={auraSize / 2}>
                  <RadialGradient
                    c={vec(auraSize / 2, auraSize / 2)}
                    r={auraSize / 2}
                    colors={[
                      'rgba(255, 224, 150, 0.36)',
                      'rgba(255, 178, 86, 0.16)',
                      'rgba(255, 146, 56, 0.05)',
                      'rgba(255, 146, 56, 0)',
                    ]}
                    positions={[0, 0.34, 0.68, 1]}
                  />
                </Circle>
              </Canvas>
            </Animated.View>
          ) : null}

          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: 'absolute',
                top: -Math.round(flameH * 0.68),
                left: Math.round(width * 0.5 - flameW * 0.5),
                width: flameW,
                height: flameH,
              },
              fire,
            ]}
          >
            <Canvas style={StyleSheet.absoluteFill}>
              <Circle cx={flameW * 0.5} cy={flameH * 0.66} r={flameW * 0.48} color="rgba(255, 174, 66, 0.32)" />
              <Path
                path={outerFlamePath}
                transform={[{ scaleX: flameScaleX }, { scaleY: flameScaleY }]}
              >
                <LinearGradient
                  start={vec(12, 1)}
                  end={vec(12, 25)}
                  colors={['#FFE68A', '#FF9A36', '#DE5F22']}
                />
              </Path>
              <Path
                path={innerFlamePath}
                transform={[{ scaleX: flameScaleX }, { scaleY: flameScaleY }]}
              >
                <LinearGradient
                  start={vec(12, 9)}
                  end={vec(12, 23)}
                  colors={['#FFFDF2', '#FFE9A3']}
                />
              </Path>
              <Circle cx={flameW * 0.5} cy={flameH * 0.88} r={Math.max(1.2, flameW * 0.14)} color="rgba(116, 184, 255, 0.40)" />
            </Canvas>
          </Animated.View>

          {animated ? (
            <Animated.View
              pointerEvents="none"
              style={[
                {
                  position: 'absolute',
                  top: -Math.round(24 * scale),
                  left: Math.round(width * 0.5 - 14 * scale),
                  width: Math.max(12, Math.round(28 * scale)),
                  height: Math.max(14, Math.round(26 * scale)),
                },
                smokeStyle,
              ]}
            >
              <Canvas style={StyleSheet.absoluteFill}>
                <Path
                  path={smokePath}
                  color="#B5ACA0"
                  style="stroke"
                  strokeWidth={1.3}
                  transform={[{ scale: scale * 0.82 }]}
                />
              </Canvas>
            </Animated.View>
          ) : null}
        </>
      ) : null}

      {propId === 'mug' ? (
        <>
          {[vaporA, vaporB].map((style, i) => (
            <Animated.View
              key={i}
              pointerEvents="none"
              style={[
                {
                  position: 'absolute',
                  top: -height * 0.28,
                  left: width * (i ? 0.10 : 0.02),
                  width: width * 0.76,
                  height: height * 0.46,
                },
                style,
              ]}
            >
              <Canvas style={StyleSheet.absoluteFill}>
                <Path
                  path={steam}
                  color="#A99F88"
                  style="stroke"
                  strokeWidth={1.3}
                  transform={[{ scale: scale * 0.78 }]}
                />
              </Canvas>
            </Animated.View>
          ))}
        </>
      ) : null}

      {propId === 'hourglass' ? (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              left: width * 0.493,
              top: height * 0.47,
              width: Math.max(1, scale),
              height: height * 0.17,
              backgroundColor: '#B99A61',
            },
            sand,
          ]}
        />
      ) : null}
    </>
  );

  return (
    <View
      ref={frame}
      collapsable={false}
      onLayout={checkVisible}
      accessible={disableInternalPress}
      accessibilityRole={disableInternalPress ? 'button' : undefined}
      accessibilityLabel={disableInternalPress ? title : undefined}
      style={{ width, height }}
    >
      {disableInternalPress ? (
        <View style={{ width, height }}>{visualContent}</View>
      ) : (
        <Pressable
          disabled={!interactive}
          onPress={press}
          accessibilityRole={interactive ? 'button' : 'image'}
          accessibilityLabel={title}
          accessibilityHint={
            interactive
              ? propId === 'candle'
                ? 'Acende ou apaga a chama da vela'
                : propId === 'lamp'
                  ? 'Acende ou apaga as luzes da biblioteca'
                  : 'Toque para interagir com o mimo'
              : undefined
          }
          hitSlop={interactive ? 5 : 0}
          style={{ width, height }}
        >
          {visualContent}
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  lampLight: {
    position: 'absolute',
    borderRadius: 28,
    backgroundColor: '#FFDD96',
  },
});
