import { makeThemeStyles } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { Renderer } from '@/src/components/three-gl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import * as THREE from 'three';

import { BookCover } from '@/src/components/book-cover';
import { createTexturedBook } from '@/src/components/textured-book-model';
import { typography } from '@/src/theme';
import type { Book } from '@/src/types/book';
import { bookThickness } from '@/src/types/book-artwork';
import type { BookCelebrationPalette } from '@/src/utils/book-celebration-palette';

function RewardSpark({
  index,
  progress,
  color,
}: {
  index: number;
  progress: SharedValue<number>;
  color: string;
}) {
  const styles = useStyles();
  const angle = (index / 12) * Math.PI * 2;
  const motion = useAnimatedStyle(() => {
    const value = progress.value;
    return {
      opacity: Math.sin(value * Math.PI),
      transform: [
        { translateX: Math.cos(angle) * (85 + value * 80) },
        { translateY: Math.sin(angle) * (110 + value * 70) - 24 + value * value * 24 },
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

function ScannedBook3DViewport({
  book,
  accentColor,
  playCount,
  reducedMotion,
  onFailed,
}: {
  book: Book;
  accentColor: string;
  playCount: number;
  reducedMotion: boolean;
  onFailed: () => void;
}) {
  const styles = useStyles();
  const thickness = bookThickness(book.totalPages);
  const touchRef = useRef({ x: 0, y: 0 });
  const runtimeRef = useRef<{
    triggerIntro: () => void;
    dragBy: (dx: number, dy: number) => void;
    dispose: () => void;
  } | null>(null);

  const onContextCreate = useCallback(
    (gl: ExpoWebGLRenderingContext) => {
      try {
        runtimeRef.current?.dispose();
        const renderer = new Renderer({ gl, alpha: true, antialias: true });
        renderer.setSize(gl.drawingBufferWidth, gl.drawingBufferHeight);
        renderer.setClearColor(0, 0);

        const scene = new THREE.Scene();
        const aspect = gl.drawingBufferWidth / gl.drawingBufferHeight;
        const halfHeight = 0.23 / Math.min(1, aspect);
        const camera = new THREE.OrthographicCamera(
          -halfHeight * aspect,
          halfHeight * aspect,
          halfHeight,
          -halfHeight,
          0.01,
          10,
        );
        camera.position.set(0, 0, 1);

        scene.add(new THREE.AmbientLight(0xffffff, 1.05));
        const keyLight = new THREE.DirectionalLight(0xffffff, 0.7);
        keyLight.position.set(-2, 3, 4);
        scene.add(keyLight);

        const rimLight = new THREE.DirectionalLight(new THREE.Color(accentColor), 0.32);
        rimLight.position.set(2.5, -1.5, 2.5);
        scene.add(rimLight);

        let active = true;
        let rafId = 0;
        let introStart = Date.now();
        let userHasDragged = false;
        const heroPose = { yaw: -0.28, pitch: -0.18 };
        const currentPose = { yaw: heroPose.yaw, pitch: heroPose.pitch };

        const poseEuler = new THREE.Euler(0, 0, 0, 'XYZ');
        const upright = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(1, 0, 0),
          Math.PI / 2,
        );

        const group = new THREE.Group();
        scene.add(group);

        const renderFrame = () => {
          if (!active) return;
          renderer.render(scene, camera);
          gl.endFrameEXP();
        };

        const model = createTexturedBook(book, new Map(), () => {
          if (reducedMotion || userHasDragged) renderFrame();
        });
        model.mesh.position.y = 0;
        group.add(model.mesh);

        const applyPose = (yaw: number, pitch: number, offsetY = 0, scale = 1) => {
          group.quaternion.setFromEuler(poseEuler.set(pitch, yaw, 0)).multiply(upright);
          group.position.y = offsetY;
          group.scale.setScalar(scale);
          renderFrame();
        };

        const tick = () => {
          if (!active) return;
          const elapsed = Date.now() - introStart;
          const introDuration = 1300;

          if (reducedMotion) {
            applyPose(heroPose.yaw, heroPose.pitch, 0, 1);
            return;
          }

          if (!userHasDragged) {
            if (elapsed < introDuration) {
              const t = Math.min(1, elapsed / introDuration);
              const ease = 1 - (1 - t) ** 3;
              const startYaw = heroPose.yaw - Math.PI * 1.85;
              const yaw = startYaw + (heroPose.yaw - startYaw) * ease;
              const pitch = -0.34 + (heroPose.pitch + 0.34) * ease;
              const offsetY = (1 - ease) * -0.045;
              const scale = 0.8 + ease * 0.2;
              currentPose.yaw = yaw;
              currentPose.pitch = pitch;
              applyPose(yaw, pitch, offsetY, scale);
            } else {
              const idleTime = (elapsed - introDuration) / 1000;
              const yaw = heroPose.yaw + Math.sin(idleTime * 0.85) * 0.12;
              const pitch = heroPose.pitch + Math.cos(idleTime * 0.65) * 0.035;
              const floatY = Math.sin(idleTime * 1.5) * 0.007;
              currentPose.yaw = yaw;
              currentPose.pitch = pitch;
              applyPose(yaw, pitch, floatY, 1);
            }
            rafId = requestAnimationFrame(tick);
          } else {
            applyPose(currentPose.yaw, currentPose.pitch, 0, 1);
          }
        };

        const triggerIntro = () => {
          cancelAnimationFrame(rafId);
          userHasDragged = false;
          introStart = Date.now();
          tick();
        };

        const dragBy = (dx: number, dy: number) => {
          if (!userHasDragged) {
            userHasDragged = true;
            cancelAnimationFrame(rafId);
          }
          currentPose.yaw = THREE.MathUtils.clamp(currentPose.yaw + dx, -Math.PI, Math.PI);
          currentPose.pitch = THREE.MathUtils.clamp(currentPose.pitch + dy, -1.1, 1.1);
          applyPose(currentPose.yaw, currentPose.pitch, 0, 1);
        };

        runtimeRef.current = {
          triggerIntro,
          dragBy,
          dispose: () => {
            active = false;
            cancelAnimationFrame(rafId);
            model.dispose();
            renderer.dispose();
          },
        };

        triggerIntro();
      } catch {
        onFailed();
      }
    },
    [accentColor, book, onFailed, reducedMotion],
  );

  useEffect(() => {
    if (playCount > 0) {
      runtimeRef.current?.triggerIntro();
    }
  }, [playCount]);

  useEffect(() => () => runtimeRef.current?.dispose(), []);

  return (
    <View
      style={styles.glViewport}
      onStartShouldSetResponder={() => true}
      onResponderGrant={(event) => {
        touchRef.current = {
          x: event.nativeEvent.pageX,
          y: event.nativeEvent.pageY,
        };
      }}
      onResponderMove={(event) => {
        const { pageX, pageY } = event.nativeEvent;
        runtimeRef.current?.dragBy(
          (pageX - touchRef.current.x) * 0.008,
          (pageY - touchRef.current.y) * 0.008,
        );
        touchRef.current.x = pageX;
        touchRef.current.y = pageY;
      }}
    >
      <GLView
        key={`${book.id}:${thickness}`}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
        onContextCreate={onContextCreate}
      />
    </View>
  );
}

export function BookCelebrationStage({
  book,
  palette,
  isScanned,
  playCount,
  reducedMotion,
  onReplay,
}: {
  book: Book;
  palette: BookCelebrationPalette;
  isScanned: boolean;
  playCount: number;
  reducedMotion: boolean;
  stageWidth?: number;
  onReplay: () => void;
}) {
  const styles = useStyles();
  const [glFailed, setGlFailed] = useState(false);

  const reveal = useSharedValue(reducedMotion ? 1 : 0);
  const pop = useSharedValue(1);
  const frame = useSharedValue(reducedMotion ? 1 : 0);
  const burst = useSharedValue(0);

  useEffect(() => {
    [reveal, pop, frame, burst].forEach(cancelAnimation);
    reveal.set(reducedMotion ? 1 : 0);
    pop.set(1);
    frame.set(reducedMotion ? 1 : 0);
    burst.set(0);

    if (reducedMotion) return;

    reveal.set(
      withDelay(180, withTiming(1, { duration: 960, easing: Easing.inOut(Easing.cubic) })),
    );
    pop.set(
      withSequence(
        withTiming(0.94, { duration: 200 }),
        withDelay(380, withSpring(1.08, { damping: 10, stiffness: 160 })),
        withTiming(1.02, { duration: 280 }),
      ),
    );
    frame.set(withDelay(720, withSpring(1, { damping: 12, stiffness: 150 })));
    burst.set(
      withDelay(820, withTiming(1, { duration: 1200, easing: Easing.out(Easing.cubic) })),
    );

    return () => {
      [reveal, pop, frame, burst].forEach(cancelAnimation);
    };
  }, [burst, frame, playCount, pop, reducedMotion, reveal]);

  const bookMotion = useAnimatedStyle(() => ({
    opacity: 1 - reveal.value,
    transform: [
      { translateY: reveal.value * 35 },
      { rotate: `${-8 * reveal.value}deg` },
      { scale: 1 - reveal.value * 0.12 },
    ],
  }));

  const coverMotion = useAnimatedStyle(() => ({
    transform: [
      { translateY: -30 * reveal.value },
      { rotate: `${Math.sin(reveal.value * Math.PI) * -4}deg` },
      { scale: pop.value },
    ],
  }));

  const frameMotion = useAnimatedStyle(() => ({
    opacity: Math.min(1, frame.value),
    transform: [{ scale: 1.28 - frame.value * 0.28 }],
  }));

  const glowMotion = useAnimatedStyle(() => ({
    opacity: reducedMotion ? 0.14 : 0.14 * frame.value + 0.14 * Math.sin(burst.value * Math.PI),
    transform: [{ scale: 0.82 + frame.value * 0.18 + burst.value * 0.18 }],
  }));

  const show3D = isScanned && !glFailed;

  return (
    <View style={styles.artwork}>
      <Animated.View
        pointerEvents="none"
        style={[styles.glow, { backgroundColor: palette.primary }, glowMotion]}
      />
      {!reducedMotion
        ? Array.from({ length: 12 }, (_, index) => (
            <RewardSpark
              key={index}
              index={index}
              progress={burst}
              color={index % 2 ? palette.sparkPrimary : palette.sparkSecondary}
            />
          ))
        : null}

      {show3D ? (
        <ScannedBook3DViewport
          book={book}
          accentColor={palette.accent}
          playCount={playCount}
          reducedMotion={reducedMotion}
          onFailed={() => setGlFailed(true)}
        />
      ) : (
        <>
          <Animated.View style={[styles.book, { backgroundColor: palette.primary }, bookMotion]}>
            <BookCover
              bookId={book.id}
              color={book.coverColor}
              coverUrl={book.coverUrl}
              artwork={book.artwork}
              style={styles.cover}
            />
            <View style={styles.pages} />
          </Animated.View>

          <Animated.View style={[styles.poster, coverMotion]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Rever a animação da capa de ${book.title}`}
              onPress={onReplay}
              style={styles.posterTouch}
            >
              <Animated.View
                style={[
                  styles.frame,
                  {
                    borderColor: palette.primary,
                    backgroundColor: palette.stageSurface,
                  },
                  frameMotion,
                ]}
              />
              <BookCover
                bookId={book.id}
                color={book.coverColor}
                coverUrl={book.coverUrl}
                artwork={book.artwork}
                style={styles.cover}
              >
                {!book.coverUrl && !book.artwork?.faces.cover ? (
                  <Text style={styles.fallbackTitle}>{book.title}</Text>
                ) : null}
              </BookCover>
            </Pressable>
          </Animated.View>
        </>
      )}
    </View>
  );
}

const useStyles = makeThemeStyles(({ colors }) => StyleSheet.create({
  artwork: {
    height: 288,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
  },
  glow: {
    position: 'absolute',
    width: 256,
    height: 256,
    borderRadius: 128,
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
  glViewport: {
    width: 280,
    height: 288,
  },
  posterTouch: {
    flex: 1,
  },
  book: {
    position: 'absolute',
    width: 172,
    height: 258,
    borderRadius: 6,
    paddingLeft: 6,
  },
  pages: {
    position: 'absolute',
    right: -6,
    top: 5,
    bottom: 5,
    width: 6,
    backgroundColor: colors.softFill,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
  },
  poster: {
    width: 172,
    height: 258,
  },
  cover: {
    width: '100%',
    height: '100%',
    borderRadius: 3,
  },
  frame: {
    position: 'absolute',
    top: -14,
    bottom: -14,
    left: -14,
    right: -14,
    borderWidth: 6,
    borderRadius: 4,
  },
  fallbackTitle: {
    color: colors.paper,
    fontFamily: typography.editorial,
    fontSize: 22,
    textAlign: 'center',
    padding: 14,
    backgroundColor: colors.ink,
  },
}));
