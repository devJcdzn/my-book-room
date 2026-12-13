import {
  Canvas,
  Circle,
  DashPathEffect,
  Group,
  LinearGradient,
  Path,
  RadialGradient,
  RoundedRect,
  Shadow,
  Skia,
  vec,
} from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  FadeInUp,
  FadeOutUp,
  ReduceMotion,
  runOnJS,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

const CANVAS_WIDTH = 76;
const ANCHOR_X = 44;
const CLICK_THRESHOLD = 20;

function createAcornBodyPath() {
  const path = Skia.Path.Make();
  // Turned vintage bell-acorn profile centered around x = 0, y = 4..28
  path.moveTo(-4.5, 4);
  path.cubicTo(-9.5, 8, -10.5, 16, -8.5, 22);
  path.cubicTo(-6.8, 26.5, -3.4, 28.5, 0, 29);
  path.cubicTo(3.4, 28.5, 6.8, 26.5, 8.5, 22);
  path.cubicTo(10.5, 16, 9.5, 8, 4.5, 4);
  path.close();
  return path;
}

function createFlutePaths() {
  const left = Skia.Path.Make();
  left.moveTo(-3.2, 6.5);
  left.quadTo(-5.8, 16, -3.5, 25.5);

  const center = Skia.Path.Make();
  center.moveTo(0, 6);
  center.lineTo(0, 26.5);

  const right = Skia.Path.Make();
  right.moveTo(3.2, 6.5);
  right.quadTo(5.8, 16, 3.5, 25.5);

  return { left, center, right };
}

export function LightPullCord({
  lightsOn,
  isDarkSurface,
  restLength,
  onToggle,
}: {
  lightsOn: boolean;
  isDarkSurface: boolean;
  restLength: number;
  onToggle: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const pullY = useSharedValue(0);
  const swayX = useSharedValue(0);
  const clickedInDrag = useSharedValue(false);
  const glowOpacity = useSharedValue(lightsOn ? 1 : 0);

  const acornBody = useMemo(() => createAcornBodyPath(), []);
  const flutes = useMemo(() => createFlutePaths(), []);

  useEffect(() => {
    glowOpacity.set(
      reducedMotion
        ? (lightsOn ? 1 : 0)
        : withTiming(lightsOn ? 1 : 0, {
            duration: 280,
            easing: Easing.out(Easing.cubic),
            reduceMotion: ReduceMotion.System,
          }),
    );
  }, [lightsOn, reducedMotion, glowOpacity]);

  // Subtle initial hanging sway when cord appears on a light-capable theme
  useEffect(() => {
    if (reducedMotion) return;
    swayX.set(8);
    swayX.set(withSpring(0, { damping: 5, stiffness: 105, mass: 0.95 }));
  }, [reducedMotion, swayX]);

  const fireClick = useCallback(() => {
    if (Platform.OS === 'ios') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } else {
      void Haptics.selectionAsync();
    }
    onToggle();
  }, [onToggle]);

  const triggerTapPull = useCallback(() => {
    fireClick();
    if (reducedMotion) return;
    pullY.set(
      withSequence(
        withTiming(19, { duration: 105, easing: Easing.out(Easing.quad) }),
        withSpring(0, { damping: 9, stiffness: 245, mass: 0.72 }),
      ),
    );
    swayX.set(
      withSequence(
        withTiming(6.5, { duration: 105, easing: Easing.out(Easing.quad) }),
        withSpring(0, { damping: 4.8, stiffness: 112, mass: 0.9 }),
      ),
    );
  }, [fireClick, pullY, reducedMotion, swayX]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY([-6, 4])
        .minDistance(3)
        .onBegin(() => {
          clickedInDrag.set(false);
        })
        .onUpdate((event) => {
          const rawY = Math.max(-6, event.translationY);
          // Progressive spring resistance once past the click threshold
          const dampedY =
            rawY <= CLICK_THRESHOLD + 6
              ? rawY
              : CLICK_THRESHOLD + 6 + (rawY - (CLICK_THRESHOLD + 6)) * 0.38;
          const nextPull = Math.min(46, dampedY);
          pullY.set(nextPull);
          swayX.set(Math.max(-24, Math.min(24, event.translationX * 0.55)));

          if (!clickedInDrag.get() && nextPull >= CLICK_THRESHOLD) {
            clickedInDrag.set(true);
            runOnJS(fireClick)();
          }
        })
        .onEnd((event) => {
          const impulse = Math.max(-220, Math.min(220, event.velocityX * 0.16));
          pullY.set(withSpring(0, { damping: 9.2, stiffness: 255, mass: 0.72 }));
          swayX.set(
            withSpring(0, {
              damping: 4.6,
              stiffness: 112,
              mass: 0.92,
              velocity: impulse,
            }),
          );
        })
        .onFinalize(() => {
          clickedInDrag.set(false);
          if (pullY.get() !== 0) {
            pullY.set(withSpring(0, { damping: 9.2, stiffness: 255, mass: 0.72 }));
          }
          if (swayX.get() !== 0) {
            swayX.set(withSpring(0, { damping: 4.6, stiffness: 112, mass: 0.92 }));
          }
        }),
    [clickedInDrag, fireClick, pullY, swayX],
  );

  const tapGesture = useMemo(
    () =>
      Gesture.Tap()
        .maxDistance(10)
        .onEnd((_event, success) => {
          if (success) runOnJS(triggerTapPull)();
        }),
    [triggerTapPull],
  );

  const gesture = useMemo(() => Gesture.Exclusive(panGesture, tapGesture), [panGesture, tapGesture]);

  const cordPath = useDerivedValue(() => {
    const endX = ANCHOR_X + swayX.value;
    const endY = restLength + pullY.value;
    const ctrlX = ANCHOR_X + swayX.value * 0.42;
    const ctrlY = endY * 0.56;
    const path = Skia.Path.Make();
    path.moveTo(ANCHOR_X, 0);
    path.quadTo(ctrlX, ctrlY, endX, endY);
    return path;
  }, [restLength]);

  const cordShadowPath = useDerivedValue(() => {
    const endX = ANCHOR_X + swayX.value + 1.8;
    const endY = restLength + pullY.value + 1.5;
    const ctrlX = ANCHOR_X + swayX.value * 0.42 + 1.8;
    const ctrlY = endY * 0.56;
    const path = Skia.Path.Make();
    path.moveTo(ANCHOR_X + 1.5, 0);
    path.quadTo(ctrlX, ctrlY, endX, endY);
    return path;
  }, [restLength]);

  const finialTransform = useDerivedValue(() => {
    const endX = ANCHOR_X + swayX.value;
    const endY = restLength + pullY.value;
    const angle = Math.atan2(swayX.value, Math.max(40, endY)) * -0.9;
    return [
      { translateX: endX },
      { translateY: endY },
      { rotate: angle },
    ];
  }, [restLength]);

  const hitAreaStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: swayX.value },
      { translateY: pullY.value },
    ],
  }));

  const canvasHeight = restLength + 92;
  const cordBaseColor = isDarkSurface ? '#7C6248' : '#73583F';
  const cordWeaveLight = lightsOn ? '#E7CDA0' : '#B7A28A';
  const cordWeaveDark = '#3A2A1C';

  const bodyColors = lightsOn
    ? ['#FFF2CE', '#DFA95C', '#9E682F', '#5E3B18']
    : isDarkSurface
      ? ['#9E8B78', '#6D5A49', '#4A3B2F', '#2C221A']
      : ['#B8A38F', '#846D58', '#5A4738', '#382B21'];

  const brassColors = lightsOn
    ? ['#FFF1C2', '#D4A152', '#8B5E25']
    : ['#B8A58E', '#7F6C56', '#4B3E31'];

  return (
    <Animated.View
      entering={FadeInUp.duration(260).reduceMotion(ReduceMotion.System)}
      exiting={FadeOutUp.duration(180).reduceMotion(ReduceMotion.System)}
      pointerEvents="box-none"
      style={[styles.container, { height: canvasHeight }]}
    >
      <Canvas pointerEvents="none" style={{ width: CANVAS_WIDTH, height: canvasHeight }}>
        {/* Ceiling brass collar */}
        <RoundedRect x={ANCHOR_X - 5} y={-2} width={10} height={8} r={3}>
          <LinearGradient
            start={vec(ANCHOR_X - 5, 0)}
            end={vec(ANCHOR_X + 5, 0)}
            colors={brassColors}
          />
        </RoundedRect>

        {/* Cord drop shadow */}
        <Path
          path={cordShadowPath}
          style="stroke"
          strokeWidth={3.8}
          strokeCap="round"
          color="rgba(0, 0, 0, 0.28)"
        />

        {/* Braided textile core */}
        <Path
          path={cordPath}
          style="stroke"
          strokeWidth={3.1}
          strokeCap="round"
          color={cordBaseColor}
        />

        {/* Woven linen highlight strands */}
        <Path
          path={cordPath}
          style="stroke"
          strokeWidth={2.0}
          strokeCap="round"
          color={cordWeaveLight}
        >
          <DashPathEffect intervals={[3.2, 3.2]} phase={0} />
        </Path>

        {/* Woven braid shadow notches */}
        <Path
          path={cordPath}
          style="stroke"
          strokeWidth={1.3}
          strokeCap="round"
          color={cordWeaveDark}
        >
          <DashPathEffect intervals={[1.8, 4.6]} phase={2.1} />
        </Path>

        {/* Hanging vintage brass & fluted acorn finial */}
        <Group transform={finialTransform}>
          {/* Soft lamplight halo when lit */}
          <Group opacity={glowOpacity}>
            <Circle cx={0} cy={17} r={26}>
              <RadialGradient
                c={vec(0, 17)}
                r={26}
                colors={['rgba(255, 218, 138, 0.34)', 'rgba(255, 198, 102, 0.10)', 'rgba(255, 198, 102, 0)']}
              />
            </Circle>
          </Group>

          {/* Top brass ferrule */}
          <RoundedRect x={-4.5} y={-1} width={9} height={6} r={2.5}>
            <LinearGradient start={vec(-4.5, 0)} end={vec(4.5, 0)} colors={brassColors} />
          </RoundedRect>

          {/* Turned fluted bell-acorn body */}
          <Path path={acornBody}>
            <LinearGradient
              start={vec(-10, 12)}
              end={vec(10, 20)}
              colors={bodyColors}
            />
            <Shadow dx={1.5} dy={3} blur={4.5} color="rgba(0, 0, 0, 0.35)" />
          </Path>

          {/* Turned vertical fluting texture */}
          <Path
            path={flutes.left}
            style="stroke"
            strokeWidth={1}
            strokeCap="round"
            color={lightsOn ? 'rgba(255, 246, 220, 0.34)' : 'rgba(255, 255, 255, 0.14)'}
          />
          <Path
            path={flutes.center}
            style="stroke"
            strokeWidth={1}
            strokeCap="round"
            color="rgba(0, 0, 0, 0.16)"
          />
          <Path
            path={flutes.right}
            style="stroke"
            strokeWidth={1}
            strokeCap="round"
            color="rgba(0, 0, 0, 0.22)"
          />

          {/* Brass waist band */}
          <RoundedRect x={-9.2} y={13.5} width={18.4} height={2.6} r={1.3}>
            <LinearGradient start={vec(-9, 14)} end={vec(9, 14)} colors={brassColors} />
          </RoundedRect>

          {/* Bottom brass tip bead */}
          <Circle cx={0} cy={31.2} r={3.1}>
            <LinearGradient start={vec(-3, 29)} end={vec(3, 33)} colors={brassColors} />
          </Circle>
        </Group>
      </Canvas>

      {/* Generous interactive grab zone centered on the finial */}
      <GestureDetector gesture={gesture}>
        <Animated.View
          accessible
          accessibilityRole="switch"
          accessibilityState={{ checked: lightsOn }}
          accessibilityLabel={lightsOn ? 'Apagar luzes da biblioteca' : 'Acender luzes da biblioteca'}
          accessibilityHint="Puxe a cordinha para baixo ou toque para alternar as luzes"
          onAccessibilityTap={triggerTapPull}
          style={[
            styles.hitTarget,
            { top: restLength - 18, left: ANCHOR_X - 28 },
            hitAreaStyle,
          ]}
        >
          <View style={styles.hitInner} />
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    right: 6,
    width: CANVAS_WIDTH,
    zIndex: 30,
    elevation: 10,
  },
  hitTarget: {
    position: 'absolute',
    width: 56,
    height: 74,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hitInner: {
    width: '100%',
    height: '100%',
  },
});
