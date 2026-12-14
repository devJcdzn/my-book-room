import { makeThemeStyles } from '@/src/app-theme';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { GlassView, isGlassEffectAPIAvailable } from 'expo-glass-effect';
import { Renderer } from '@/src/components/three-gl';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Canvas, Fill, RadialGradient, vec } from '@shopify/react-native-skia';
import Animated, {
  Easing,
  FadeIn,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as THREE from 'three';

import {
  getPreviewLighting,
  hexToRgba,
  type PreviewLighting,
} from '@/src/utils/book-details-palette';
import { BookCover } from '@/src/components/book-cover';
import { createTexturedBook } from '@/src/components/textured-book-model';
import { controls, radii, typography } from '@/src/theme';
import type { Book } from '@/src/types/book';

const faces = [
  { name: 'Capa', angle: 0 },
  { name: 'Lombada', angle: Math.PI / 2 },
  { name: 'Verso', angle: Math.PI },
  { name: 'Corte', angle: -Math.PI / 2 },
];
const shortestTurn = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
type Viewer = {
  present: () => void;
  turn: (index: number) => void;
  rotate: (dx: number, dy: number) => void;
  dispose: () => void;
};

const TEXTURE_READY_TIMEOUT_MS = 4000;
const EASE_OUT_CUBIC = Easing.out(Easing.cubic);
const HAS_GLASS_BACKDROP = Platform.OS === 'ios' && isGlassEffectAPIAvailable();

export function BookModelPreview({
  book, visible, onClose, onDismiss, footer, progressLabel,
}: {
  book: Book;
  visible: boolean;
  onClose: () => void;
  onDismiss?: () => void;
  progressLabel?: string;
  footer?: ReactNode | ((lighting: PreviewLighting) => ReactNode);
}) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const compact = height - insets.top - insets.bottom < 560;
  const [lighting, setLighting] = useState(() => getPreviewLighting(book.dominantCoverColor ?? book.coverColor));
  const reduced = useReducedMotion();
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [showLoader, setShowLoader] = useState(false);
  const [face, setFace] = useState(0);
  const runtime = useRef<Viewer | null>(null);
  const touch = useRef({ x: 0, y: 0 });

  const coverEnterScale = useSharedValue(reduced ? 1 : 0.86);
  const coverOpacity = useSharedValue(1);
  const glOpacity = useSharedValue(0);
  const glScale = useSharedValue(reduced ? 1 : 0.96);

  useEffect(() => {
    if (!visible) return;
    if (ready) {
      const duration = reduced ? 0 : 210;
      glOpacity.set(withTiming(1, { duration, easing: EASE_OUT_CUBIC, reduceMotion: ReduceMotion.System }));
      glScale.set(withTiming(1, { duration, easing: EASE_OUT_CUBIC, reduceMotion: ReduceMotion.System }));
      coverOpacity.set(withTiming(0, { duration: reduced ? 0 : 170, easing: EASE_OUT_CUBIC, reduceMotion: ReduceMotion.System }));
      // Present once after the GL layer becomes visible, even if the texture loaded during the fade.
      const redraw = setTimeout(() => runtime.current?.present(), duration + 32);
      return () => clearTimeout(redraw);
    }
    coverEnterScale.set(reduced ? 1 : 0.86);
    coverOpacity.set(1);
    glOpacity.set(0);
    glScale.set(reduced ? 1 : 0.96);
    if (!reduced) {
      coverEnterScale.set(withTiming(1, {
        duration: 240,
        easing: EASE_OUT_CUBIC,
        reduceMotion: ReduceMotion.System,
      }));
    }
  }, [visible, ready, book.id, reduced, coverEnterScale, coverOpacity, glOpacity, glScale]);

  useEffect(() => {
    if (!visible || ready || failed) return;
    const loaderTimer = setTimeout(() => setShowLoader(true), 280);
    const failTimer = setTimeout(() => { if (!runtime.current) setFailed(true); }, 8000);
    return () => {
      clearTimeout(loaderTimer);
      clearTimeout(failTimer);
    };
  }, [visible, ready, failed]);

  const coverLayerStyle = useAnimatedStyle(() => ({
    opacity: coverOpacity.value,
    transform: [{ scale: coverEnterScale.value }],
  }));

  const glLayerStyle = useAnimatedStyle(() => ({
    opacity: glOpacity.value,
    transform: [{ scale: glScale.value }],
  }));

  const onContextCreate = useCallback((gl: ExpoWebGLRenderingContext) => {
    try {
      runtime.current?.dispose();
      const renderer = new Renderer({ gl, alpha: true, antialias: true });
      renderer.setSize(gl.drawingBufferWidth, gl.drawingBufferHeight);
      renderer.setClearColor(0, 0);
      (renderer as Renderer & { outputEncoding: number }).outputEncoding =
        (THREE as typeof THREE & { sRGBEncoding: number }).sRGBEncoding;
      const scene = new THREE.Scene();
      const aspect = gl.drawingBufferWidth / gl.drawingBufferHeight;
      const camera = new THREE.PerspectiveCamera(25, aspect, 0.01, 10);
      scene.add(new THREE.AmbientLight(0xffffff, 0.38));
      const key = new THREE.DirectionalLight(0xffffff, 0.7);
      key.position.set(-3, 4, 5);
      scene.add(key);
      let active = true;
      let frame = 0;
      let dragFrame = 0;
      let readyTimeout: ReturnType<typeof setTimeout> | null = null;
      const render = () => {
        if (!active) return;
        renderer.render(scene, camera);
        gl.endFrameEXP();
      };
      // Present the settled pose once more for buffered GL surfaces, then stay idle.
      let settleFrame = 0;
      const present = () => {
        cancelAnimationFrame(settleFrame);
        render();
        settleFrame = requestAnimationFrame(render);
      };
      const model = createTexturedBook(book, new Map(), present, true, (base, accent) => {
        if (active) setLighting(getPreviewLighting(base, accent));
      });
      const size = new THREE.Box3().setFromObject(model.mesh).getSize(new THREE.Vector3());
      camera.position.z = Math.max(size.z / 0.8, Math.hypot(size.x, size.y) / (aspect * 0.77)) /
        (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
      model.mesh.position.y = 0;
      const group = new THREE.Group();
      group.add(model.mesh);
      scene.add(group);
      const upright = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
      let yaw = 0.38;
      let pitch = 0.12;
      const draw = (settled = true) => {
        group.rotation.set(pitch, yaw, 0);
        group.quaternion.multiply(upright);
        if (settled) present();
        else render();
      };
      const turn = (index: number) => {
        cancelAnimationFrame(frame);
        cancelAnimationFrame(dragFrame);
        dragFrame = 0;
        setFace(index);
        const start = performance.now();
        const from = yaw;
        const tilt = pitch;
        const delta = shortestTurn(faces[index].angle - yaw);
        const tick = () => {
          const t = reduced ? 1 : Math.min(1, (performance.now() - start) / 320);
          const remaining = (1 - t) ** 3;
          yaw = from + delta * (1 - remaining);
          pitch = tilt * remaining;
          draw(t === 1);
          if (t < 1) frame = requestAnimationFrame(tick);
        };
        if (reduced) tick();
        else frame = requestAnimationFrame(tick);
      };
      const rotate = (dx: number, dy: number) => {
        cancelAnimationFrame(frame);
        cancelAnimationFrame(settleFrame);
        yaw = shortestTurn(yaw + dx * 0.012);
        pitch = THREE.MathUtils.clamp(pitch + dy * 0.008, -1.15, 1.15);
        if (dragFrame) return;
        dragFrame = requestAnimationFrame(() => {
          dragFrame = 0;
          setFace(faces.findIndex(item => Math.abs(shortestTurn(item.angle - yaw)) <= Math.PI / 4));
          draw();
        });
      };
      runtime.current = {
        turn, rotate, present,
        dispose: () => {
          active = false;
          if (readyTimeout) clearTimeout(readyTimeout);
          cancelAnimationFrame(frame);
          cancelAnimationFrame(dragFrame);
          cancelAnimationFrame(settleFrame);
          model.dispose();
          renderer.dispose();
        },
      };

      // Wait until real cover & scanned faces finish loading before revealing the 3D scene
      let revealed = false;
      const revealModel = () => {
        if (!active || revealed) return;
        revealed = true;
        if (readyTimeout) {
          clearTimeout(readyTimeout);
          readyTimeout = null;
        }
        draw(true);
        requestAnimationFrame(() => {
          if (active) setReady(true);
        });
      };
      readyTimeout = setTimeout(revealModel, TEXTURE_READY_TIMEOUT_MS);
      void model.ready.then(revealModel);
    } catch {
      runtime.current?.dispose();
      runtime.current = null;
      setFailed(true);
    }
  }, [book, reduced]);

  useEffect(() => () => runtime.current?.dispose(), []);

  const resolvedFooter = typeof footer === 'function' ? footer(lighting) : footer;

  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent visible={visible}
      animationType="none" onRequestClose={onClose} onDismiss={onDismiss}>
      <Animated.View entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)}
        accessibilityViewIsModal
        style={[styles.fullscreen, {
          paddingHorizontal: Math.max(16, insets.left, insets.right),
          paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 12) + 8,
        }]}>
        {HAS_GLASS_BACKDROP ? (
          <GlassView
            pointerEvents="none"
            glassEffectStyle="clear"
            colorScheme="dark"
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Fill>
            <RadialGradient
              c={vec(width / 2, height * 0.41)}
              r={Math.max(width, height) * 0.76}
              positions={[0, 0.52, 1]}
              colors={[
                hexToRgba(lighting.center, HAS_GLASS_BACKDROP ? 0.66 : 0.78),
                hexToRgba(lighting.mid, HAS_GLASS_BACKDROP ? 0.76 : 0.85),
                hexToRgba(lighting.background, HAS_GLASS_BACKDROP ? 0.84 : 0.91),
              ]}
            />
          </Fill>
        </Canvas>
        <StatusBar barStyle="light-content" />
        <View style={styles.actions}>
          {!failed && (
            <View style={[styles.hintRow, !ready && !showLoader && styles.hintHidden]}>
              <Ionicons name="swap-horizontal-outline" size={17} color={lighting.mutedText} />
              <Text style={[styles.hint, { color: lighting.mutedText }]}>
                {ready ? 'Arraste para girar' : 'Carregando capa…'}
              </Text>
            </View>
          )}
          <Pressable accessibilityRole="button" accessibilityLabel="Fechar visualização 3D"
            style={({ pressed }) => [
              controls.iconButton,
              styles.close,
              { backgroundColor: lighting.closeBg, borderColor: lighting.dockBorder },
              pressed && controls.buttonPressed,
            ]} onPress={onClose}>
            <Ionicons name="close" size={22} color={lighting.text} />
          </Pressable>
        </View>
        <View style={styles.viewport}
          onStartShouldSetResponder={() => ready && !failed}
          onResponderGrant={event => {
            touch.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY };
            runtime.current?.rotate(0, 0);
          }}
          onResponderMove={event => {
            const { pageX, pageY } = event.nativeEvent;
            runtime.current?.rotate(pageX - touch.current.x, pageY - touch.current.y);
            touch.current = { x: pageX, y: pageY };
          }}>
          {!failed && (
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, glLayerStyle]}>
              <GLView msaaSamples={2} style={StyleSheet.absoluteFill} pointerEvents="none" onContextCreate={onContextCreate} />
            </Animated.View>
          )}
          <Animated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, styles.coverOverlay, coverLayerStyle]}
          >
            <BookCover instant color={book.coverColor} artwork={book.artwork} coverUrl={book.coverUrl} style={styles.cover}>
              {!book.coverUrl && !book.artwork?.faces.cover ? (
                <Text numberOfLines={4} style={styles.coverFallbackTitle}>{book.title}</Text>
              ) : null}
            </BookCover>
            {!ready && !failed && showLoader ? (
              <View style={[styles.loadingPill, { backgroundColor: lighting.closeBg, borderColor: lighting.dockBorder }]}>
                <ActivityIndicator size="small" color={lighting.text} />
              </View>
            ) : null}
          </Animated.View>
        </View>
        {failed ? <Text style={[styles.hint, { color: lighting.mutedText }]}>Visualização 3D indisponível</Text> : (
          <View style={styles.faces}>
            {faces.map(({ name }, index) => (
              <Pressable key={name} accessibilityRole="button" accessibilityState={{ selected: face === index }}
                disabled={!ready} onPress={() => runtime.current?.turn(index)}
                style={({ pressed }) => [styles.face, !ready && styles.faceDisabled, pressed && controls.buttonPressed]}>
                <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.hint, { color: face === index ? lighting.text : lighting.mutedText }, face === index && styles.selected]}>{name}</Text>
                {face === index && <View style={[styles.mark, { backgroundColor: lighting.accent }]} />}
              </Pressable>
            ))}
          </View>
        )}
        <Text numberOfLines={compact ? 1 : 2} style={[styles.title, { color: lighting.text }, compact && { fontSize: 18, marginTop: 4 }]}>{book.title}</Text>
        <Text numberOfLines={compact ? 1 : 2} style={[styles.author, { color: lighting.mutedText }, compact && { marginBottom: 10 }]}>
          {[book.author, progressLabel ?? (book.totalPages > 0 && (book.currentPage > 0
            ? `Pág. ${book.currentPage} de ${book.totalPages}` : `${book.totalPages} páginas`))].filter(Boolean).join('  ·  ')}
        </Text>
        {resolvedFooter}
      </Animated.View>
    </Modal>
  );
}

const useStyles = makeThemeStyles(({ colors }) => StyleSheet.create({
  fullscreen: { flex: 1, backgroundColor: 'transparent', alignItems: 'center' },
  actions: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 7, paddingLeft: 8 },
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flexShrink: 1 },
  hintHidden: { opacity: 0 },
  close: { marginLeft: 'auto', borderWidth: StyleSheet.hairlineWidth },
  viewport: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  coverOverlay: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  cover: {
    height: '72%',
    maxWidth: '74%',
    aspectRatio: 0.7,
    padding: 10,
    justifyContent: 'center',
    borderRadius: 6,
    boxShadow: '0px 18px 34px rgba(0, 0, 0, 0.42)',
  },
  coverFallbackTitle: {
    color: colors.paper,
    fontFamily: typography.editorial,
    fontSize: 20,
    textAlign: 'center',
  },
  loadingPill: {
    position: 'absolute',
    bottom: 16,
    width: 34,
    height: 34,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faces: { width: '100%', maxWidth: 340, flexDirection: 'row', alignItems: 'center' },
  face: { flex: 1, height: 42, alignItems: 'center', justifyContent: 'center' },
  faceDisabled: { opacity: 0.45 },
  mark: { position: 'absolute', bottom: 2, width: 22, height: 2.5, borderRadius: 2 },
  selected: { fontWeight: '600' },
  title: { marginTop: 14, fontFamily: typography.editorial, fontSize: 24, textAlign: 'center' },
  author: { marginTop: 4, marginBottom: 18, textAlign: 'center', fontSize: 13.5 },
  hint: { flexShrink: 1, fontSize: 13 },
}));
