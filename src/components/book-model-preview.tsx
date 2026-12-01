import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { Renderer } from 'expo-three';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Canvas, Circle, RadialGradient, vec } from '@shopify/react-native-skia';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as THREE from 'three';

import { bookThickness } from '@/src/types/book-artwork';
import { createTexturedBook } from '@/src/components/textured-book-model';
import { colors, controls, typography } from '@/src/theme';
import type { Book } from '@/src/types/book';

export function BookModelPreview({
  book,
  visible,
  onClose,
  onDismiss,
  footer,
}: {
  book: Book;
  visible: boolean;
  onClose: () => void;
  onDismiss?: () => void;
  footer?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const thickness = bookThickness(book.totalPages);
  const [failed, setFailed] = useState(false);
  const runtime = useRef<{ reset: () => void; rotate: (x: number, y: number) => void; dispose: () => void } | null>(null);
  const touch = useRef({ x: 0, y: 0 });
  const rotation = useRef({ yaw: -0.28, pitch: -0.22 });
  const ink = colors.white;
  const onContextCreate = useCallback((gl: ExpoWebGLRenderingContext) => {
    try {
      runtime.current?.dispose();
      const renderer = new Renderer({ gl, alpha: true, antialias: true });
      renderer.setSize(gl.drawingBufferWidth, gl.drawingBufferHeight);
      renderer.setClearColor(0, 0);
      const scene = new THREE.Scene();
      const aspect = gl.drawingBufferWidth / gl.drawingBufferHeight;
      const halfHeight = 0.24 / Math.min(1, aspect);
      const camera = new THREE.OrthographicCamera(-halfHeight * aspect, halfHeight * aspect, halfHeight, -halfHeight, 0.01, 10);
      camera.position.set(0, 0, 1);
      scene.add(new THREE.AmbientLight(0xffffff, 1.05));
      const keyLight = new THREE.DirectionalLight(0xffffff, 0.65);
      keyLight.position.set(-2, 3, 4);
      scene.add(keyLight);
      let active = true;
      const render = () => { if (active) { renderer.render(scene, camera); gl.endFrameEXP(); } };
      const model = createTexturedBook(book, new Map(), render);
      const group = new THREE.Group();
      model.mesh.position.y = 0;
      group.add(model.mesh);
      scene.add(group);
      const pose = new THREE.Euler(0, 0, 0, 'XYZ');
      const upright = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
      const drawPose = () => {
        const { yaw, pitch } = rotation.current;
        group.quaternion.setFromEuler(pose.set(pitch, yaw, 0)).multiply(upright);
        render();
      };
      const reset = () => {
        rotation.current = { yaw: -0.28, pitch: -0.22 };
        drawPose();
      };
      const rotate = (dx: number, dy: number) => {
        rotation.current = {
          yaw: THREE.MathUtils.clamp(rotation.current.yaw + dx, -Math.PI, Math.PI),
          pitch: THREE.MathUtils.clamp(rotation.current.pitch + dy, -1.15, 1.15),
        };
        drawPose();
      };
      runtime.current = { reset, rotate, dispose: () => { active = false; model.dispose(); renderer.dispose(); } };
      drawPose();
    } catch { setFailed(true); }
  }, [book]);
  useEffect(() => {
    if (!visible) {
      rotation.current = { yaw: -0.28, pitch: -0.22 };
      runtime.current?.dispose();
      runtime.current = null;
    }
  }, [visible]);
  useEffect(() => () => runtime.current?.dispose(), []);
  const closeViewer = () => {
    rotation.current = { yaw: -0.28, pitch: -0.22 };
    runtime.current?.dispose();
    runtime.current = null;
    setFailed(false);
    onClose();
  };
  const preview = (interactive: boolean) => failed
    ? <Text style={{ color: ink }}>Prévia 3D indisponível neste aparelho.</Text>
    : (
      <View style={interactive ? styles.expandedViewport : styles.viewport}
        pointerEvents={interactive ? 'auto' : 'none'}
        onStartShouldSetResponder={() => interactive}
        onResponderGrant={event => { touch.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY }; }}
        onResponderMove={event => {
          const { pageX, pageY } = event.nativeEvent;
          runtime.current?.rotate((pageX - touch.current.x) * 0.005, (pageY - touch.current.y) * 0.005);
          touch.current = { x: pageX, y: pageY };
        }}>
        {interactive && <View pointerEvents="none" style={styles.glow}>
          <Canvas style={StyleSheet.absoluteFill}>
            <Circle cx={150} cy={150} r={150} opacity={0.76}>
              <RadialGradient c={vec(150, 150)} r={150} colors={[book.coverColor, 'transparent']} />
            </Circle>
          </Canvas>
        </View>}
        <GLView key={thickness} style={StyleSheet.absoluteFill} pointerEvents="none" onContextCreate={onContextCreate} />
      </View>
    );

  return (
      <Modal
        transparent
        statusBarTranslucent
        navigationBarTranslucent
        visible={visible}
        animationType="none"
        onRequestClose={closeViewer}
        onDismiss={onDismiss}
      >
        {visible && (
          <Animated.View
            entering={FadeIn.duration(150).reduceMotion(ReduceMotion.System)}
            accessibilityViewIsModal
            style={[styles.fullscreen, { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 12) + 8 }]}
          >
            <StatusBar barStyle="light-content" />
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" accessibilityLabel="Recentralizar livro"
                style={[controls.iconButton, styles.close]} onPress={() => runtime.current?.reset()}>
                <Ionicons name="scan-outline" size={22} color={colors.white} />
              </Pressable>
              <View style={{ flex: 1 }} />
              <Pressable accessibilityRole="button" accessibilityLabel="Fechar visualização 3D"
                style={[controls.iconButton, styles.close]} onPress={closeViewer}>
                <Ionicons name="close" size={24} color={colors.white} />
              </Pressable>
            </View>
            {preview(true)}
            <Text numberOfLines={2} style={styles.viewerTitle}>{book.title}</Text>
            {!!book.author && <Text numberOfLines={2} style={styles.viewerAuthor}>{book.author}</Text>}
            <Text style={[styles.hint, footer ? styles.hintWithFooter : undefined]}>Arraste para girar o livro</Text>
            {footer ? <View style={styles.footerSlot}>{footer}</View> : null}
          </Animated.View>
        )}
      </Modal>
  );
}

const styles = StyleSheet.create({
  viewport: { height: 185 },
  fullscreen: { flex: 1, paddingHorizontal: 20, backgroundColor: 'rgba(18, 15, 13, 0.90)' },
  close: { width: 48, height: 48, backgroundColor: 'rgba(255,255,255,0.15)' },
  expandedViewport: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  glow: { width: 300, height: 300 },
  viewerTitle: { color: colors.white, fontFamily: typography.editorial, fontSize: 28, textAlign: 'center' },
  viewerAuthor: { color: '#E2D8CE', marginTop: 4, textAlign: 'center', fontSize: 14 },
  hint: { color: '#D0C3B7', textAlign: 'center', marginTop: 18, fontSize: 13 },
  hintWithFooter: { marginTop: 10, opacity: 0.78 },
  footerSlot: { marginTop: 18 },
  actions: { flexDirection: 'row', alignItems: 'center' },
});
