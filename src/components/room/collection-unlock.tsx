import Ionicons from '@expo/vector-icons/Ionicons';
import {
  Canvas,
  Circle,
  Group,
  Image as SkiaImage,
  Oval,
  Path,
  Rect,
  Skia,
  useImage,
} from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import {
  cancelAnimation,
  Easing,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { TransitionModal } from '@/src/components/transition-modal';
import {
  PAID_COLLECTIONS,
  useCollectionPurchases,
  type PaidCollection,
} from '@/src/services/collection-access';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, controls, radii, typography } from '@/src/theme';
import { resolveAmbience } from '@/src/types/ambience';
import { getReadingControlsPalette } from '@/src/utils/reading-session';
import { COLLECTION_SHOWCASES } from './room-collection-assets';

const STARS = [
  { x: 0.12, y: 0.29 },
  { x: 0.23, y: 0.18 },
  { x: 0.34, y: 0.22 },
  { x: 0.4, y: 0.12 },
  { x: 0.75, y: 0.14 },
  { x: 0.86, y: 0.23 },
  { x: 0.8, y: 0.34 },
  { x: 0.91, y: 0.4 },
];

function collectionMotifs(size: number) {
  const ticks = Skia.PathBuilder.Make();
  for (let i = 0; i < 48; i++) {
    const angle = (i * Math.PI) / 24;
    const inner = size * (i % 4 === 0 ? 0.425 : 0.443);
    const outer = size * 0.46;
    ticks.moveTo(size / 2 + Math.cos(angle) * inner, size / 2 + Math.sin(angle) * inner);
    ticks.lineTo(size / 2 + Math.cos(angle) * outer, size / 2 + Math.sin(angle) * outer);
  }
  const constellation = Skia.PathBuilder.Make();
  for (const points of [
    [
      [0.12, 0.29],
      [0.23, 0.18],
      [0.34, 0.22],
      [0.4, 0.12],
    ],
    [
      [0.75, 0.14],
      [0.86, 0.23],
      [0.8, 0.34],
      [0.91, 0.4],
    ],
  ]) {
    points.forEach(([x, y], i) => {
      if (i === 0) constellation.moveTo(x * size, y * size);
      else constellation.lineTo(x * size, y * size);
    });
  }
  const steam = Skia.PathBuilder.Make();
  for (const x of [0.43, 0.5, 0.57]) {
    steam.moveTo(size * x, size * 0.87);
    steam.cubicTo(
      size * (x - 0.035),
      size * 0.83,
      size * (x + 0.035),
      size * 0.8,
      size * x,
      size * 0.76,
    );
  }
  const cup = Skia.PathBuilder.Make();
  cup.moveTo(size * 0.41, size * 0.89);
  cup.cubicTo(size * 0.42, size * 0.97, size * 0.58, size * 0.97, size * 0.59, size * 0.89);
  cup.close();
  const leaf = Skia.PathBuilder.Make();
  leaf.moveTo(size * 0.13, size * 0.24);
  leaf.cubicTo(size * 0.1, size * 0.17, size * 0.21, size * 0.15, size * 0.2, size * 0.14);
  leaf.cubicTo(size * 0.23, size * 0.21, size * 0.18, size * 0.26, size * 0.13, size * 0.24);
  leaf.close();

  const teaPath = Skia.PathBuilder.Make();
  teaPath.moveTo(size * 0.21, size * 0.2);
  teaPath.cubicTo(size * 0.1, size * 0.1, size * 0.56, size * 0.06, size * 0.76, size * 0.22);
  teaPath.cubicTo(size * 0.98, size * 0.48, size * 0.82, size * 0.9, size * 0.42, size * 0.88);

  return {
    ticks: ticks.detach(),
    constellation: constellation.detach(),
    steam: steam.detach(),
    cup: cup.detach(),
    leaf: leaf.detach(),
    teaStroke: teaPath.detach(),
  };
}

function UnlockScene({
  collection,
  onClose,
  onCustomize,
}: {
  collection: PaidCollection;
  onClose: () => void;
  onCustomize: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const size = Math.min(width - 48, height * 0.43, 400);
  const ambience = useLibraryStore((state) => state.ambienceMode);
  const isNight = resolveAmbience(ambience) === 'night';
  const palette = getReadingControlsPalette(isNight);
  const observatory = collection === 'observatory';
  const stageColor = observatory
    ? isNight
      ? '#26313F'
      : '#E5EAF0'
    : isNight
      ? '#343B32'
      : colors.sageSoft;
  const ink = observatory && !isNight ? '#34465E' : palette.text;
  const accent = observatory ? (isNight ? '#D6BD85' : '#8D713D') : palette.accent;
  const motifs = useMemo(() => collectionMotifs(size), [size]);
  const image = useImage(COLLECTION_SHOWCASES[collection][0]);
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(reducedMotion ? 1 : 0);
  const ambient = useSharedValue(0);

  const playAnimation = useCallback(() => {
    cancelAnimation(progress);
    cancelAnimation(ambient);
    progress.set(reducedMotion ? 1 : 0);
    ambient.set(0);
    if (reducedMotion) return;
    if (process.env.EXPO_OS === 'ios') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    progress.set(withTiming(1, { duration: 2400, easing: Easing.out(Easing.cubic) }));
    ambient.set(withRepeat(withTiming(1, { duration: 7500, easing: Easing.linear }), -1, false));
  }, [ambient, progress, reducedMotion]);

  useEffect(() => {
    if (!image) return;
    playAnimation();
    const hapticTimer = setTimeout(() => {
      if (process.env.EXPO_OS === 'ios') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    }, reducedMotion ? 0 : 950);
    return () => {
      clearTimeout(hapticTimer);
      cancelAnimation(progress);
      cancelAnimation(ambient);
    };
  }, [image, playAnimation, progress, ambient, reducedMotion]);

  const reveal = useDerivedValue(() => {
    const t = Math.min(1, progress.value * (observatory ? 1.7 : 2.1));
    return 1 - (1 - t) ** 3;
  });

  const roomTransform = useDerivedValue(() => {
    const floatY = reducedMotion ? 0 : Math.sin(ambient.value * Math.PI * 2) * 3.5;
    return [
      { translateY: (1 - reveal.value) * 11 + floatY },
      { scale: 0.95 + reveal.value * 0.05 },
    ];
  });

  const orbitTransform = useDerivedValue(() => [
    {
      rotate:
        (1 - (1 - progress.value) ** 3) * 0.18 +
        (reducedMotion ? 0 : Math.sin(ambient.value * Math.PI * 2) * 0.03),
    },
  ]);

  const decorationOpacity = useDerivedValue(
    () => 0.26 + Math.sin(progress.value * Math.PI) * 0.18,
  );

  const panelOpen = useDerivedValue(() => {
    const t = Math.min(1, progress.value * 2);
    return t * t * (3 - 2 * t);
  });
  const panelOpacity = useDerivedValue(() => 0.85 * (1 - panelOpen.value));
  const leftPanel = useDerivedValue(() => [{ translateX: -size * 0.45 * panelOpen.value }]);
  const rightPanel = useDerivedValue(() => [{ translateX: size * 0.45 * panelOpen.value }]);

  const steamTransform = useDerivedValue(() => [
    {
      translateY:
        -progress.value * 7 -
        (reducedMotion ? 0 : Math.sin(ambient.value * Math.PI * 2) * 3.5),
    },
  ]);

  const leafTransform = useDerivedValue(() => [
    {
      translateY:
        progress.value * 12 +
        (reducedMotion ? 0 : Math.cos(ambient.value * Math.PI * 2) * 4),
    },
    { translateX: Math.sin(progress.value * Math.PI) * 6 },
  ]);

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: palette.background }]}>
      <StatusBar style={isNight ? 'light' : 'dark'} />
      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fechar"
          onPress={onClose}
          hitSlop={12}
          style={({ pressed }) => [
            styles.close,
            { backgroundColor: palette.surface, borderColor: palette.border },
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="close" size={21} color={ink} accessible={false} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Rever animação de ${PAID_COLLECTIONS[collection].name}`}
          onPress={playAnimation}
          style={[styles.artwork, { backgroundColor: stageColor, borderColor: palette.border }]}
        >
          <Canvas style={{ width: size, height: size }} accessibilityElementsHidden>
            <Group opacity={decorationOpacity}>
              {observatory ? (
                <Group origin={{ x: size / 2, y: size / 2 }} transform={orbitTransform}>
                  <Oval
                    x={size * 0.08}
                    y={size * 0.24}
                    width={size * 0.84}
                    height={size * 0.52}
                    color={accent}
                    style="stroke"
                    strokeWidth={1.2}
                  />
                  <Oval
                    x={size * 0.23}
                    y={size * 0.08}
                    width={size * 0.54}
                    height={size * 0.84}
                    color={accent}
                    style="stroke"
                    strokeWidth={1}
                  />
                  <Circle
                    cx={size / 2}
                    cy={size / 2}
                    r={size * 0.46}
                    color={accent}
                    style="stroke"
                    strokeWidth={0.7}
                  />
                  <Path path={motifs.ticks} color={accent} style="stroke" strokeWidth={1} />
                  <Path
                    path={motifs.constellation}
                    color={accent}
                    style="stroke"
                    strokeWidth={1.1}
                    end={reveal}
                  />
                  <Circle cx={size * 0.96} cy={size / 2} r={3.5} color={accent} />
                  {STARS.map((star, i) => (
                    <Circle
                      key={i}
                      cx={size * star.x}
                      cy={size * star.y}
                      r={i % 2 ? 2.5 : 1.8}
                      color={accent}
                    />
                  ))}
                </Group>
              ) : (
                <>
                  <Path
                    path={motifs.teaStroke}
                    start={0}
                    end={reveal}
                    style="stroke"
                    strokeWidth={1.5}
                    strokeCap="round"
                    color={accent}
                  />
                  <Group transform={leafTransform}>
                    <Path path={motifs.leaf} color={accent} />
                    <Oval x={size * 0.83} y={size * 0.64} width={6} height={14} color={accent} />
                  </Group>
                  <Path path={motifs.cup} color={ink} style="stroke" strokeWidth={1.4} />
                  <Group transform={steamTransform}>
                    <Path
                      path={motifs.steam}
                      color={accent}
                      style="stroke"
                      strokeWidth={1.3}
                      strokeCap="round"
                      end={reveal}
                    />
                  </Group>
                </>
              )}
            </Group>

            <Group
              opacity={reveal}
              origin={{ x: size / 2, y: size / 2 }}
              transform={roomTransform}
            >
              <SkiaImage image={image} x={0} y={0} width={size} height={size} fit="contain" />
            </Group>

            {!observatory ? (
              <Group opacity={panelOpacity}>
                {[leftPanel, rightPanel].map((transform, side) => (
                  <Group key={side} transform={transform}>
                    <Rect
                      x={size * (0.08 + side * 0.42)}
                      y={size * 0.16}
                      width={size * 0.42}
                      height={size * 0.66}
                      color={palette.surfaceAlt}
                    />
                    <Rect
                      x={size * (0.08 + side * 0.42)}
                      y={size * 0.16}
                      width={size * 0.42}
                      height={size * 0.66}
                      color={palette.accent}
                      style="stroke"
                      strokeWidth={1.5}
                    />
                    {[1, 2].map((i) => (
                      <Rect
                        key={i}
                        x={size * (0.08 + side * 0.42 + i * 0.14)}
                        y={size * 0.16}
                        width={1}
                        height={size * 0.66}
                        color={palette.accent}
                      />
                    ))}
                    {[1, 2, 3, 4].map((i) => (
                      <Rect
                        key={i}
                        x={size * (0.08 + side * 0.42)}
                        y={size * (0.16 + i * 0.132)}
                        width={size * 0.42}
                        height={1}
                        color={palette.accent}
                      />
                    ))}
                  </Group>
                ))}
              </Group>
            ) : null}
          </Canvas>
        </Pressable>

        <View style={styles.copy}>
          <Text accessibilityRole="header" style={[styles.title, { color: ink }]}>
            {PAID_COLLECTIONS[collection].name}
          </Text>
          <View style={[styles.status, { backgroundColor: palette.selection }]}>
            <Ionicons
              name="checkmark-circle-outline"
              color={palette.accent}
              size={18}
              accessible={false}
            />
            <Text style={[styles.subtitle, { color: palette.accent }]}>Coleção desbloqueada</Text>
          </View>
          <Text style={[styles.description, { color: palette.muted }]}>
            {observatory
              ? 'Experimente os móveis e acabamentos do Observatório na sua sala.'
              : 'Experimente os móveis e acabamentos da Casa de Chá na sua sala.'}
          </Text>
        </View>
      </ScrollView>

      <Pressable
        accessibilityRole="button"
        onPress={onCustomize}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: palette.action },
          pressed && styles.pressed,
        ]}
      >
        <Text style={[styles.buttonText, { color: palette.actionText }]}>
          Personalizar com a coleção
        </Text>
        <Ionicons name="arrow-forward" size={19} color={palette.actionText} accessible={false} />
      </Pressable>
    </SafeAreaView>
  );
}

export function CollectionUnlock({
  preview,
  onPreviewClose,
}: {
  preview?: PaidCollection;
  onPreviewClose?: () => void;
} = {}) {
  const unlocked = useCollectionPurchases((state) => state.unlocked);
  const collection = preview ?? unlocked[0];
  const close = () => {
    if (preview) onPreviewClose?.();
    else useCollectionPurchases.setState((state) => ({ unlocked: state.unlocked.slice(1) }));
  };
  return (
    <TransitionModal visible={Boolean(collection)} presentationStyle="fullScreen" onRequestClose={close}>
      <SafeAreaProvider>
        {collection ? (
          <UnlockScene
            key={collection}
            collection={collection}
            onClose={close}
            onCustomize={() => {
              close();
              if (!preview) {
                router.navigate({ pathname: '/', params: { unlockedCollection: collection } });
              }
            }}
          />
        ) : null}
      </SafeAreaProvider>
    </TransitionModal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 24 },
  top: { alignItems: 'flex-end', paddingTop: 8 },
  close: { ...controls.iconButton, borderWidth: StyleSheet.hairlineWidth },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    paddingVertical: 12,
  },
  artwork: {
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  copy: { alignItems: 'center', gap: 10 },
  title: { fontFamily: typography.editorial, fontSize: 34, lineHeight: 42, textAlign: 'center' },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radii.full,
  },
  subtitle: { fontSize: 14, fontWeight: '600', textAlign: 'center', flexShrink: 1 },
  description: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  button: { ...controls.button, marginVertical: 12, flexDirection: 'row', gap: 8 },
  buttonText: { ...controls.buttonText, flexShrink: 1, textAlign: 'center' },
  pressed: controls.buttonPressed,
});
