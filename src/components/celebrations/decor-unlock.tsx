import Ionicons from '@expo/vector-icons/Ionicons';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { Renderer } from '@/src/components/three-gl';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { resolveDecorWorld, resolveWorldTone } from '@/src/components/celebrations/theme-worlds';
import { DECOR_ASSETS, DECOR_PREVIEWS } from '@/src/components/room/room-decor-assets';
import { TransitionModal } from '@/src/components/transition-modal';
import { controls, radii, typography } from '@/src/theme';
import type { DecorModel } from '@/src/types/room-decor';

function placementHint(placement: DecorModel['placement']) {
  if (placement === 'wall') return 'Disponível para colocar na parede do fundo ou na parede esquerda.';
  if (placement === 'support') return 'Disponível para apoiar em mesas, estantes e colunas da sala.';
  return 'Disponível para colocar no chão da sua sala de leitura.';
}

function DecorSpark({
  index,
  progress,
  color,
}: {
  index: number;
  progress: SharedValue<number>;
  color: string;
}) {
  const angle = (index / 12) * Math.PI * 2;
  const motion = useAnimatedStyle(() => {
    const value = progress.value;
    return {
      opacity: Math.sin(value * Math.PI),
      transform: [
        { translateX: Math.cos(angle) * (76 + value * 74) },
        { translateY: Math.sin(angle) * (88 + value * 64) - 18 + value * value * 18 },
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

function prepareGltfMaterials(root: THREE.Object3D) {
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || !object.material) return;
    const convert = (material: THREE.Material) => {
      if (
        material.name.split('.')[0] === 'cozy_outline' &&
        material instanceof THREE.MeshStandardMaterial
      ) {
        const outline = new THREE.MeshBasicMaterial({
          color: material.color,
          side: material.side,
        });
        outline.name = material.name;
        return outline;
      }
      return material;
    };
    object.material = Array.isArray(object.material)
      ? object.material.map(convert)
      : convert(object.material);
  });
}

function Decor3DViewport({
  model,
  accentColor,
  playCount,
  reducedMotion,
  onFailed,
}: {
  model: DecorModel;
  accentColor: string;
  playCount: number;
  reducedMotion: boolean;
  onFailed: () => void;
}) {
  const touchRef = useRef({ x: 0, y: 0 });
  const runtimeRef = useRef<{
    triggerIntro: () => void;
    dragBy: (dx: number, dy: number) => void;
    dispose: () => void;
  } | null>(null);

  const onContextCreate = useCallback(
    (gl: ExpoWebGLRenderingContext) => {
      let active = true;
      let rafId = 0;

      const setup = async () => {
        try {
          runtimeRef.current?.dispose();
          const source = DECOR_ASSETS[model.id];
          if (!source) {
            onFailed();
            return;
          }

          const renderer = new Renderer({ gl, alpha: true, antialias: true });
          renderer.setSize(gl.drawingBufferWidth, gl.drawingBufferHeight);
          renderer.setClearColor(0, 0);

          const scene = new THREE.Scene();
          const aspect = gl.drawingBufferWidth / gl.drawingBufferHeight;
          const halfHeight = 0.24 / Math.min(1, aspect);
          const camera = new THREE.OrthographicCamera(
            -halfHeight * aspect,
            halfHeight * aspect,
            halfHeight,
            -halfHeight,
            0.01,
            10,
          );
          camera.position.set(0, 0, 2);

          scene.add(new THREE.AmbientLight(0xffffff, 1.1));
          const keyLight = new THREE.DirectionalLight(0xffffff, 0.72);
          keyLight.position.set(-2.2, 3.2, 4);
          scene.add(keyLight);

          const rimLight = new THREE.DirectionalLight(new THREE.Color(accentColor), 0.35);
          rimLight.position.set(2.5, -1.5, 2.5);
          scene.add(rimLight);

          const asset = Asset.fromModule(source);
          await asset.downloadAsync();
          if (!active) {
            renderer.dispose();
            return;
          }
          if (!asset.localUri) throw new Error('Missing local GLB URI');

          const buffer = await new File(asset.localUri).arrayBuffer();
          const gltf = await new GLTFLoader().parseAsync(buffer, '');
          if (!active || !gltf.scene) {
            renderer.dispose();
            return;
          }

          const meshRoot = gltf.scene;
          prepareGltfMaterials(meshRoot);

          const box = new THREE.Box3().setFromObject(meshRoot);
          const center = box.getCenter(new THREE.Vector3());
          const size = box.getSize(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z, 0.01);
          const fitScale = 0.32 / maxDim;

          const pivot = new THREE.Group();
          meshRoot.position.set(-center.x, -center.y, -center.z);
          pivot.add(meshRoot);
          pivot.scale.setScalar(fitScale);

          const group = new THREE.Group();
          group.add(pivot);
          scene.add(group);

          const heroPose = {
            yaw: model.placement === 'wall' ? -0.25 : 0.62,
            pitch: model.placement === 'wall' ? 0.14 : 0.38,
          };
          const currentPose = { yaw: heroPose.yaw, pitch: heroPose.pitch };
          let introStart = Date.now();
          let userHasDragged = false;
          const poseEuler = new THREE.Euler(0, 0, 0, 'YXZ');

          const renderFrame = () => {
            if (!active) return;
            renderer.render(scene, camera);
            gl.endFrameEXP();
          };

          const applyPose = (yaw: number, pitch: number, offsetY = 0, scale = 1) => {
            group.quaternion.setFromEuler(poseEuler.set(pitch, yaw, 0));
            group.position.y = offsetY;
            group.scale.setScalar(scale);
            renderFrame();
          };

          const tick = () => {
            if (!active) return;
            const elapsed = Date.now() - introStart;
            const introDuration = 1250;

            if (reducedMotion) {
              applyPose(heroPose.yaw, heroPose.pitch, 0, 1);
              return;
            }

            if (!userHasDragged) {
              if (elapsed < introDuration) {
                const t = Math.min(1, elapsed / introDuration);
                const ease = 1 - (1 - t) ** 3;
                const startYaw = heroPose.yaw - Math.PI * 1.65;
                const yaw = startYaw + (heroPose.yaw - startYaw) * ease;
                const pitch = heroPose.pitch + (1 - ease) * 0.18;
                const offsetY = (1 - ease) * -0.04;
                const scale = 0.72 + ease * 0.28;
                currentPose.yaw = yaw;
                currentPose.pitch = pitch;
                applyPose(yaw, pitch, offsetY, scale);
              } else {
                const idleTime = (elapsed - introDuration) / 1000;
                const yaw = heroPose.yaw + Math.sin(idleTime * 0.85) * 0.18;
                const floatY = Math.sin(idleTime * 1.5) * 0.008;
                currentPose.yaw = yaw;
                applyPose(yaw, heroPose.pitch, floatY, 1);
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
            currentPose.yaw += dx;
            currentPose.pitch = THREE.MathUtils.clamp(currentPose.pitch + dy, -0.9, 1.1);
            applyPose(currentPose.yaw, currentPose.pitch, 0, 1);
          };

          runtimeRef.current = {
            triggerIntro,
            dragBy,
            dispose: () => {
              active = false;
              cancelAnimationFrame(rafId);
              renderer.dispose();
            },
          };

          triggerIntro();
        } catch {
          if (active) onFailed();
        }
      };

      void setup();
    },
    [accentColor, model.id, model.placement, onFailed, reducedMotion],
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
        key={model.id}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
        onContextCreate={onContextCreate}
      />
    </View>
  );
}

function DecorUnlockScene({
  model,
  isNight,
  ownedCount,
  totalCount,
  onClose,
  onPlace,
}: {
  model: DecorModel;
  isNight: boolean;
  ownedCount?: number;
  totalCount?: number;
  onClose: () => void;
  onPlace?: (model: DecorModel) => void;
}) {
  const reducedMotion = useReducedMotion();
  const [playCount, setPlayCount] = useState(0);
  const [glFailed, setGlFailed] = useState(false);

  const world = useMemo(
    () => resolveDecorWorld(model.collection, model.genres),
    [model.collection, model.genres],
  );
  const tone = useMemo(() => resolveWorldTone(world, isNight), [world, isNight]);

  const glow = useSharedValue(reducedMotion ? 1 : 0);
  const burst = useSharedValue(0);

  const startAnimations = useCallback(() => {
    [glow, burst].forEach(cancelAnimation);
    glow.set(reducedMotion ? 1 : 0);
    burst.set(0);
    if (reducedMotion) return;

    if (process.env.EXPO_OS === 'ios') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }

    glow.set(withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) }));
    burst.set(withDelay(520, withTiming(1, { duration: 1150, easing: Easing.out(Easing.cubic) })));
  }, [burst, glow, reducedMotion]);

  const replay = useCallback(() => {
    setPlayCount((n) => n + 1);
    startAnimations();
  }, [startAnimations]);

  useEffect(() => {
    startAnimations();
    const hapticTimer = setTimeout(() => {
      if (process.env.EXPO_OS === 'ios') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    }, reducedMotion ? 0 : 780);
    return () => {
      clearTimeout(hapticTimer);
      [glow, burst].forEach(cancelAnimation);
    };
  }, [startAnimations, reducedMotion, glow, burst]);

  const glowMotion = useAnimatedStyle(() => ({
    opacity: reducedMotion ? 0.16 : 0.16 * glow.value + 0.12 * Math.sin(burst.value * Math.PI),
    transform: [{ scale: 0.82 + glow.value * 0.18 + burst.value * 0.15 }],
  }));

  const statusText =
    typeof ownedCount === 'number' && typeof totalCount === 'number' && totalCount > 0
      ? `${model.collection} · ${ownedCount} de ${totalCount}`
      : model.collection;

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: tone.background }]}>
      <StatusBar style={tone.isDark ? 'light' : 'dark'} />

      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fechar"
          onPress={onClose}
          hitSlop={12}
          style={({ pressed }) => [
            styles.close,
            { backgroundColor: tone.surface, borderColor: tone.border },
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="close" size={21} color={tone.ink} accessible={false} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.artwork}>
          <Animated.View
            pointerEvents="none"
            style={[styles.glow, { backgroundColor: tone.accent }, glowMotion]}
          />
          {!reducedMotion
            ? Array.from({ length: 12 }, (_, index) => (
                <DecorSpark
                  key={index}
                  index={index}
                  progress={burst}
                  color={index % 2 ? tone.accent : tone.secondaryAccent}
                />
              ))
            : null}

          {!glFailed ? (
            <Decor3DViewport
              model={model}
              accentColor={tone.accent}
              playCount={playCount}
              reducedMotion={reducedMotion}
              onFailed={() => setGlFailed(true)}
            />
          ) : (
            <View style={[styles.fallbackFrame, { borderColor: tone.border }]}>
              <Image
                source={DECOR_PREVIEWS[model.id]}
                accessibilityLabel={model.name}
                contentFit="cover"
                style={styles.fallbackImage}
              />
            </View>
          )}
        </View>

        {!reducedMotion ? (
          <Pressable accessibilityRole="button" onPress={replay} style={styles.replay}>
            <Ionicons name="refresh-outline" size={16} color={tone.muted} />
            <Text style={[styles.replayText, { color: tone.muted }]}>Rever animação</Text>
          </Pressable>
        ) : null}

        <Animated.View
          entering={reducedMotion ? undefined : FadeIn.delay(650).duration(380)}
          style={styles.copy}
        >
          <Text accessibilityRole="header" style={[styles.title, { color: tone.ink }]}>
            {model.name}
          </Text>
          <View style={[styles.status, { backgroundColor: tone.selectionBg }]}>
            <Ionicons name="checkmark-circle-outline" color={tone.accent} size={18} accessible={false} />
            <Text style={[styles.subtitle, { color: tone.accent }]}>{statusText}</Text>
          </View>
          <Text style={[styles.description, { color: tone.muted }]}>
            {placementHint(model.placement)}
          </Text>
        </Animated.View>
      </ScrollView>

      <View style={styles.footer}>
        {onPlace ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => onPlace(model)}
            style={({ pressed }) => [
              styles.button,
              { backgroundColor: tone.actionBg },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.buttonText, { color: tone.actionText }]}>Colocar na sala</Text>
            <Ionicons name="arrow-forward" size={19} color={tone.actionText} accessible={false} />
          </Pressable>
        ) : null}

        <Pressable
          accessibilityRole="button"
          onPress={onClose}
          style={({ pressed }) => [
            onPlace ? styles.secondaryButton : [styles.button, { backgroundColor: tone.actionBg }],
            pressed && styles.pressed,
          ]}
        >
          <Text
            style={
              onPlace
                ? [styles.secondaryButtonText, { color: tone.muted }]
                : [styles.buttonText, { color: tone.actionText }]
            }
          >
            Guardar no inventário
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

export function DecorUnlock({
  model,
  isNight,
  ownedCount,
  totalCount,
  onClose,
  onPlace,
}: {
  model?: DecorModel;
  isNight: boolean;
  ownedCount?: number;
  totalCount?: number;
  onClose: () => void;
  onPlace?: (model: DecorModel) => void;
}) {
  return (
    <TransitionModal visible={Boolean(model)} presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaProvider>
        {model ? (
          <DecorUnlockScene
            key={model.id}
            model={model}
            isNight={isNight}
            ownedCount={ownedCount}
            totalCount={totalCount}
            onClose={onClose}
            onPlace={onPlace}
          />
        ) : null}
      </SafeAreaProvider>
    </TransitionModal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 24,
  },
  top: {
    alignItems: 'flex-end',
    paddingTop: 8,
  },
  close: {
    ...controls.iconButton,
    borderWidth: StyleSheet.hairlineWidth,
  },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    paddingVertical: 12,
  },
  artwork: {
    height: 288,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glow: {
    position: 'absolute',
    width: 248,
    height: 248,
    borderRadius: 124,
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
    width: 288,
    height: 288,
  },
  fallbackFrame: {
    width: 224,
    height: 224,
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  fallbackImage: {
    width: '100%',
    height: '100%',
  },
  replay: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: -12,
  },
  replayText: {
    fontSize: 12,
  },
  copy: {
    alignItems: 'center',
    gap: 10,
  },
  title: {
    fontFamily: typography.editorial,
    fontSize: 32,
    lineHeight: 40,
    textAlign: 'center',
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radii.full,
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    flexShrink: 1,
  },
  description: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 320,
  },
  footer: {
    gap: 6,
    paddingVertical: 10,
  },
  button: {
    ...controls.button,
    flexDirection: 'row',
    gap: 8,
  },
  buttonText: {
    ...controls.buttonText,
    flexShrink: 1,
    textAlign: 'center',
  },
  secondaryButton: {
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  pressed: controls.buttonPressed,
});
