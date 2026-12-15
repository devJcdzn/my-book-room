import { makeThemeStyles } from '@/src/app-theme';
import {
  Canvas,
  Circle,
  Group,
  Path,
  RadialGradient,
  Skia,
  vec,
} from '@shopify/react-native-skia';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { Renderer } from '@/src/components/three-gl';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import * as THREE from 'three';

import { BookCover } from '@/src/components/book-cover';
import {
  buildBookplateGlintPath,
  safeRgba,
} from '@/src/components/celebrations/event-dialog-chrome';
import { createTexturedBook } from '@/src/components/textured-book-model';
import { typography } from '@/src/theme';
import type { Book } from '@/src/types/book';
import { bookThickness } from '@/src/types/book-artwork';
import type { BookCelebrationPalette } from '@/src/utils/book-celebration-palette';

type BookParticleSeed = {
  angle: number;
  dist: number;
  size: number;
  diamond: boolean;
  primary: boolean;
};

const BOOK_PARTICLES: readonly BookParticleSeed[] = Array.from({ length: 18 }, (_, i) => ({
  angle: (i / 18) * Math.PI * 2 - Math.PI / 2,
  dist: 108 + (i % 3) * 28,
  size: i % 2 === 0 ? 5.8 : 2.4,
  diamond: i % 2 === 0,
  primary: i % 2 === 0,
}));

function computeBookParticle(
  seed: BookParticleSeed,
  burst: number,
  cx: number,
  cy: number,
) {
  'worklet';
  const ease = 1 - (1 - burst) ** 3;
  const x = cx + Math.cos(seed.angle) * seed.dist * ease;
  const y = cy + Math.sin(seed.angle) * seed.dist * ease + burst * burst * 16;
  const scale = burst < 0.2 ? burst / 0.2 : Math.max(0, 1 - (burst - 0.2) / 0.8);
  return [
    { translateX: x },
    { translateY: y },
    { rotate: burst * 0.9 },
    { scale: Math.max(0, scale) },
  ];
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

const STAGE_SIZE = 320;
const STAGE_HEIGHT = 296;
const CX = STAGE_SIZE / 2;
const CY = STAGE_HEIGHT / 2;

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
  const ring = useSharedValue(0);
  const sheen = useSharedValue(reducedMotion ? 1 : 0);

  const haloPath = useMemo(() => {
    const p = Skia.Path.Make();
    p.addCircle(CX, CY, 134);
    return p;
  }, []);
  const diamondPath = useMemo(() => buildBookplateGlintPath(5.8), []);

  useEffect(() => {
    [reveal, pop, frame, burst, ring, sheen].forEach(cancelAnimation);
    reveal.set(reducedMotion ? 1 : 0);
    pop.set(1);
    frame.set(reducedMotion ? 1 : 0);
    burst.set(0);
    ring.set(0);
    sheen.set(reducedMotion ? 1 : 0);

    if (reducedMotion) return;

    reveal.set(
      withDelay(150, withTiming(1, { duration: 880, easing: Easing.inOut(Easing.cubic) })),
    );
    pop.set(
      withSequence(
        withTiming(0.94, { duration: 180 }),
        withDelay(340, withSpring(1.07, { damping: 10, stiffness: 165 })),
        withTiming(1.01, { duration: 260 }),
      ),
    );
    frame.set(withDelay(640, withSpring(1, { damping: 12, stiffness: 155 })));
    burst.set(
      withDelay(720, withTiming(1, { duration: 960, easing: Easing.out(Easing.cubic) })),
    );
    ring.set(
      withDelay(720, withTiming(1, { duration: 640, easing: Easing.out(Easing.cubic) })),
    );
    sheen.set(
      withDelay(820, withTiming(1, { duration: 540, easing: Easing.out(Easing.cubic) })),
    );

    return () => {
      [reveal, pop, frame, burst, ring, sheen].forEach(cancelAnimation);
    };
  }, [burst, frame, playCount, pop, reducedMotion, reveal, ring, sheen]);

  const bookMotion = useAnimatedStyle(() => ({
    opacity: 1 - reveal.value,
    transform: [
      { translateY: reveal.value * 32 },
      { rotate: `${-8 * reveal.value}deg` },
      { scale: 1 - reveal.value * 0.12 },
    ],
  }));

  const coverMotion = useAnimatedStyle(() => ({
    transform: [
      { translateY: -26 * reveal.value },
      { rotate: `${Math.sin(reveal.value * Math.PI) * -4}deg` },
      { scale: pop.value },
    ],
  }));

  const frameMotion = useAnimatedStyle(() => ({
    opacity: Math.min(1, frame.value),
    transform: [{ scale: 1.24 - frame.value * 0.24 }],
  }));

  const sheenStyle = useAnimatedStyle(() => {
    const p = sheen.get();
    if (reducedMotion || p <= 0.01 || p >= 0.99) return { opacity: 0 };
    return {
      opacity: Math.sin(p * Math.PI) * 0.42,
      transform: [{ translateX: -160 + p * 320 }, { rotate: '22deg' }],
    };
  });

  // Skia derived values for Ex-Libris halo, radial bloom, shockwave & burst particles
  const glowOpacity = useDerivedValue(() =>
    reducedMotion ? 0.55 : 0.35 + frame.get() * 0.3 + Math.sin(burst.get() * Math.PI) * 0.25,
  );
  const haloEnd = useDerivedValue(() => Math.min(1, frame.get() * 1.1));
  const haloOpacity = useDerivedValue(() => Math.min(0.42, frame.get() * 0.42));
  const ringRadius = useDerivedValue(() => 48 + ring.get() * 112);
  const ringOpacity = useDerivedValue(() => (1 - ring.get()) * (ring.get() > 0.01 ? 0.5 : 0));
  const burstOpacity = useDerivedValue(() =>
    burst.get() > 0.01 && burst.get() < 0.99 ? 0.88 : 0,
  );

  const p0 = useDerivedValue(() => computeBookParticle(BOOK_PARTICLES[0], burst.get(), CX, CY));
  const p1 = useDerivedValue(() => computeBookParticle(BOOK_PARTICLES[1], burst.get(), CX, CY));
  const p2 = useDerivedValue(() => computeBookParticle(BOOK_PARTICLES[2], burst.get(), CX, CY));
  const p3 = useDerivedValue(() => computeBookParticle(BOOK_PARTICLES[3], burst.get(), CX, CY));
  const p4 = useDerivedValue(() => computeBookParticle(BOOK_PARTICLES[4], burst.get(), CX, CY));
  const p5 = useDerivedValue(() => computeBookParticle(BOOK_PARTICLES[5], burst.get(), CX, CY));
  const p6 = useDerivedValue(() => computeBookParticle(BOOK_PARTICLES[6], burst.get(), CX, CY));
  const p7 = useDerivedValue(() => computeBookParticle(BOOK_PARTICLES[7], burst.get(), CX, CY));
  const p8 = useDerivedValue(() => computeBookParticle(BOOK_PARTICLES[8], burst.get(), CX, CY));
  const p9 = useDerivedValue(() => computeBookParticle(BOOK_PARTICLES[9], burst.get(), CX, CY));
  const p10 = useDerivedValue(() => computeBookParticle(BOOK_PARTICLES[10], burst.get(), CX, CY));
  const p11 = useDerivedValue(() => computeBookParticle(BOOK_PARTICLES[11], burst.get(), CX, CY));
  const p12 = useDerivedValue(() => computeBookParticle(BOOK_PARTICLES[12], burst.get(), CX, CY));
  const p13 = useDerivedValue(() => computeBookParticle(BOOK_PARTICLES[13], burst.get(), CX, CY));
  const p14 = useDerivedValue(() => computeBookParticle(BOOK_PARTICLES[14], burst.get(), CX, CY));
  const p15 = useDerivedValue(() => computeBookParticle(BOOK_PARTICLES[15], burst.get(), CX, CY));
  const p16 = useDerivedValue(() => computeBookParticle(BOOK_PARTICLES[16], burst.get(), CX, CY));
  const p17 = useDerivedValue(() => computeBookParticle(BOOK_PARTICLES[17], burst.get(), CX, CY));
  const particleTransforms = [
    p0, p1, p2, p3, p4, p5, p6, p7, p8, p9, p10, p11, p12, p13, p14, p15, p16, p17,
  ];

  const glowCore = safeRgba(palette.primary, 0.24, 'rgba(182, 90, 61, 0.24)');
  const glowMid = safeRgba(palette.accent, 0.08, 'rgba(182, 90, 61, 0.08)');
  const haloColor = safeRgba(palette.accent, 0.45, palette.accent);

  const show3D = isScanned && !glFailed;

  return (
    <View style={styles.artwork}>
      {/* 60fps Skia Ex-Libris backdrop (replaces legacy Ionicons sparkles) */}
      <View pointerEvents="none" style={styles.canvasWrap}>
        <Canvas style={styles.canvas}>
          <Group opacity={glowOpacity}>
            <Circle cx={CX} cy={CY} r={146}>
              <RadialGradient
                c={vec(CX, CY)}
                r={146}
                colors={[glowCore, glowMid, 'rgba(0,0,0,0)']}
                positions={[0, 0.55, 1]}
              />
            </Circle>
          </Group>

          <Path
            path={haloPath}
            color={haloColor}
            style="stroke"
            strokeWidth={1}
            strokeCap="round"
            opacity={haloOpacity}
            end={haloEnd}
          />

          <Circle
            cx={CX}
            cy={CY}
            r={ringRadius}
            color={palette.sparkSecondary}
            style="stroke"
            strokeWidth={3}
            opacity={ringOpacity}
          />

          {!reducedMotion ? (
            <Group opacity={burstOpacity}>
              {BOOK_PARTICLES.map((seed, idx) => {
                const color = seed.primary ? palette.sparkPrimary : palette.sparkSecondary;
                return (
                  <Group key={`bp-${idx}`} transform={particleTransforms[idx]}>
                    {seed.diamond ? (
                      <Path path={diamondPath} color={color} />
                    ) : (
                      <Circle cx={0} cy={0} r={seed.size} color={color} />
                    )}
                  </Group>
                );
              })}
            </Group>
          ) : null}
        </Canvas>
      </View>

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
              <View style={styles.coverClip}>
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
                <Animated.View pointerEvents="none" style={[styles.sheenBand, sheenStyle]} />
              </View>
            </Pressable>
          </Animated.View>
        </>
      )}
    </View>
  );
}

const useStyles = makeThemeStyles(({ colors }) =>
  StyleSheet.create({
    artwork: {
      height: STAGE_HEIGHT,
      justifyContent: 'center',
      alignItems: 'center',
      marginTop: 4,
    },
    canvasWrap: {
      position: 'absolute',
      width: STAGE_SIZE,
      height: STAGE_HEIGHT,
      alignItems: 'center',
      justifyContent: 'center',
    },
    canvas: {
      width: STAGE_SIZE,
      height: STAGE_HEIGHT,
    },
    glViewport: {
      width: 280,
      height: STAGE_HEIGHT,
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
    coverClip: {
      flex: 1,
      borderRadius: 4,
      overflow: 'hidden',
    },
    cover: {
      width: '100%',
      height: '100%',
      borderRadius: 3,
    },
    sheenBand: {
      position: 'absolute',
      top: -40,
      bottom: -40,
      width: 56,
      backgroundColor: 'rgba(255, 250, 240, 0.72)',
    },
    frame: {
      position: 'absolute',
      top: -14,
      bottom: -14,
      left: -14,
      right: -14,
      borderWidth: 6,
      borderRadius: 6,
      boxShadow: '0px 10px 26px rgba(0, 0, 0, 0.16)',
    },
    fallbackTitle: {
      color: colors.paper,
      fontFamily: typography.editorial,
      fontSize: 22,
      textAlign: 'center',
      padding: 14,
      backgroundColor: colors.ink,
    },
  }),
);
