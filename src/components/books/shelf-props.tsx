import { Canvas, Path, Skia } from '@shopify/react-native-skia';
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

export function ShelfProp({
  propId,
  lightsOn = true,
  animated = true,
  size = 'regular',
  displayScale = 1,
  onToggleLights,
  viewportSignal,
  disableInternalPress = false,
  reactionTrigger = 0,
}: {
  propId: ShelfPropId;
  lightsOn?: boolean;
  animated?: boolean;
  size?: ShelfPropSize;
  displayScale?: number;
  onToggleLights?: () => void;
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

  const cycle = useSharedValue(0);
  const reaction = useSharedValue(0);
  const light = useSharedValue(lightsOn ? 1 : 0);

  const moving = animated && !reduced && focused && foreground && visible;
  const looping = ['candle', 'mug', 'plant', 'cat', 'hourglass'].includes(propId)
    && (propId !== 'candle' || lightsOn);

  useEffect(() => {
    cancelAnimation(cycle);
    cycle.set(0);
    if (moving && looping) {
      cycle.set(withRepeat(withTiming(1, {
        duration: propId === 'candle' ? 1000 : propId === 'cat' ? 4400 : 4000,
        easing: Easing.linear,
        reduceMotion: ReduceMotion.System,
      }), -1, false));
    }
    return () => {
      cancelAnimation(cycle);
      cancelAnimation(reaction);
    };
  }, [moving, looping, propId, cycle, reaction]);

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

  const fire = useAnimatedStyle(() => ({
    transformOrigin: '50% 100%',
    transform: [
      { rotate: `${Math.sin(cycle.get() * Math.PI * 2) * 3}deg` },
      { scaleY: 1 + Math.sin(cycle.get() * Math.PI * 2) * 0.07 },
    ],
  }));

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

  const interactive = !disableInternalPress && animated && (size === 'regular' || Boolean(onToggleLights));
  const title = SHELF_PROPS.find((item) => item.id === propId)!.label;

  const press = () => {
    if ((propId === 'candle' || propId === 'lamp') && onToggleLights) onToggleLights();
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

      {propId === 'candle' && lightsOn ? (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              top: -height * 0.14,
              left: width * 0.44,
              width: width * 0.12,
              height: height * 0.18,
              borderRadius: 8,
              borderTopLeftRadius: 2,
              backgroundColor: '#E9A94E',
            },
            fire,
          ]}
        >
          <View
            style={{
              position: 'absolute',
              bottom: '8%',
              left: '30%',
              width: '40%',
              height: '65%',
              borderRadius: 5,
              backgroundColor: '#FFF0C2',
            }}
          />
        </Animated.View>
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
              ? propId === 'candle' || propId === 'lamp'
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
