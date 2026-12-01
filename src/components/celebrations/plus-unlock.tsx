import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { getCelebrationWorld, resolveWorldTone } from '@/src/components/celebrations/theme-worlds';
import { TransitionModal } from '@/src/components/transition-modal';
import { useCollectionPurchases } from '@/src/services/collection-access';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, radii, typography } from '@/src/theme';
import { resolveAmbience } from '@/src/types/ambience';
import { PLUS_FEATURES, type PlusFeature } from '@/src/utils/plus-paywall';

function PlusSpark({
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
        { translateX: Math.cos(angle) * (80 + value * 76) },
        { translateY: Math.sin(angle) * (90 + value * 66) - 18 + value * value * 18 },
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

function PlusUnlockScene({
  feature,
  onClose,
}: {
  feature?: PlusFeature | null;
  onClose: () => void;
}) {
  const ambience = useLibraryStore((state) => state.ambienceMode);
  const isNight = resolveAmbience(ambience) === 'night';
  const reducedMotion = useReducedMotion();

  const world = useMemo(() => getCelebrationWorld('botanical-plus'), []);
  const tone = useMemo(() => resolveWorldTone(world, isNight), [world, isNight]);

  const reveal = useSharedValue(reducedMotion ? 1 : 0);
  const heroScale = useSharedValue(reducedMotion ? 1 : 0.84);
  const burst = useSharedValue(0);
  const ambient = useSharedValue(0);

  const playSequence = useCallback(() => {
    [reveal, heroScale, burst, ambient].forEach(cancelAnimation);

    if (reducedMotion) {
      reveal.set(1);
      heroScale.set(1);
      burst.set(0);
      ambient.set(0);
      return;
    }

    reveal.set(0);
    heroScale.set(0.84);
    burst.set(0);
    ambient.set(0);

    if (process.env.EXPO_OS === 'ios') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }

    reveal.set(withTiming(1, { duration: 950, easing: Easing.out(Easing.cubic) }));
    heroScale.set(withDelay(140, withSpring(1, { damping: 12, stiffness: 140, mass: 0.9 })));
    burst.set(withDelay(450, withTiming(1, { duration: 1150, easing: Easing.out(Easing.cubic) })));
    ambient.set(
      withRepeat(withTiming(1, { duration: 8500, easing: Easing.linear }), -1, false),
    );
  }, [ambient, burst, heroScale, reducedMotion, reveal]);

  useEffect(() => {
    playSequence();
    const hapticTimer = setTimeout(() => {
      if (process.env.EXPO_OS === 'ios') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    }, reducedMotion ? 0 : 800);
    return () => {
      clearTimeout(hapticTimer);
      [reveal, heroScale, burst, ambient].forEach(cancelAnimation);
    };
  }, [playSequence, reducedMotion, reveal, heroScale, burst, ambient]);

  const glowMotion = useAnimatedStyle(() => ({
    opacity: reducedMotion ? 0.16 : 0.16 * reveal.value + 0.12 * Math.sin(burst.value * Math.PI),
    transform: [{ scale: 0.82 + reveal.value * 0.18 + burst.value * 0.15 }],
  }));

  const heroStyle = useAnimatedStyle(() => {
    const floatY = reducedMotion ? 0 : Math.sin(ambient.value * Math.PI * 2) * 4;
    return {
      opacity: Math.min(1, reveal.value * 1.4),
      transform: [{ translateY: (1 - reveal.value) * 14 + floatY }, { scale: heroScale.value }],
    };
  });

  const specificFeature = feature ? PLUS_FEATURES[feature] : null;
  const descriptionText = specificFeature
    ? `${specificFeature.eyebrow} e todos os recursos do Nookly+ já estão disponíveis na sua biblioteca.`
    : world.tagline;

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
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Rever animação do Nookly+"
          onPress={playSequence}
          style={styles.artwork}
        >
          <Animated.View
            pointerEvents="none"
            style={[styles.glow, { backgroundColor: tone.accent }, glowMotion]}
          />
          {!reducedMotion
            ? Array.from({ length: 12 }, (_, index) => (
                <PlusSpark
                  key={index}
                  index={index}
                  progress={burst}
                  color={index % 2 ? tone.accent : tone.secondaryAccent}
                />
              ))
            : null}

          <Animated.View style={heroStyle}>
            <Image
              source={require('@/assets/onboarding/niko-moment.webp')}
              contentFit="contain"
              style={styles.nikoImage}
              accessible={false}
            />
          </Animated.View>
        </Pressable>

        {!reducedMotion ? (
          <Pressable accessibilityRole="button" onPress={playSequence} style={styles.replay}>
            <Ionicons name="refresh-outline" size={16} color={tone.muted} />
            <Text style={[styles.replayText, { color: tone.muted }]}>Rever animação</Text>
          </Pressable>
        ) : null}

        <Animated.View
          entering={reducedMotion ? undefined : FadeIn.delay(580).duration(380)}
          style={styles.copy}
        >
          <Text accessibilityRole="header" style={[styles.title, { color: tone.ink }]}>
            Nookly+
          </Text>
          <View style={[styles.status, { backgroundColor: tone.selectionBg }]}>
            <Ionicons
              name="checkmark-circle-outline"
              color={tone.accent}
              size={18}
              accessible={false}
            />
            <Text style={[styles.subtitle, { color: tone.accent }]}>Assinatura ativa</Text>
          </View>
          <Text style={[styles.description, { color: tone.muted }]}>
            {descriptionText}
          </Text>
        </Animated.View>
      </ScrollView>

      <Pressable
        accessibilityRole="button"
        onPress={onClose}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: tone.actionBg },
          pressed && styles.pressed,
        ]}
      >
        <Text style={[styles.buttonText, { color: tone.actionText }]}>Continuar</Text>
        <Ionicons name="arrow-forward" size={19} color={tone.actionText} accessible={false} />
      </Pressable>
    </SafeAreaView>
  );
}

export function PlusUnlock({
  preview = false,
  previewFeature,
  onPreviewClose,
}: {
  preview?: boolean;
  previewFeature?: PlusFeature | null;
  onPreviewClose?: () => void;
} = {}) {
  const pathname = usePathname();
  const celebration = useCollectionPurchases((state) => state.plusCelebration);
  const [settled, setSettled] = useState(false);

  const shouldPresentLive = !preview && celebration.active && pathname !== '/plus';
  const [prevShouldPresent, setPrevShouldPresent] = useState(shouldPresentLive);
  if (prevShouldPresent !== shouldPresentLive) {
    setPrevShouldPresent(shouldPresentLive);
    if (!shouldPresentLive) setSettled(false);
  }

  useEffect(() => {
    if (!shouldPresentLive) return;
    const timer = setTimeout(() => setSettled(true), 260);
    return () => clearTimeout(timer);
  }, [shouldPresentLive]);

  const visible = preview || (shouldPresentLive && settled);
  const feature = preview ? previewFeature : celebration.feature;

  const close = () => {
    if (preview) {
      onPreviewClose?.();
      return;
    }
    useCollectionPurchases.setState({ plusCelebration: { active: false } });
  };

  return (
    <TransitionModal visible={visible} presentationStyle="fullScreen" onRequestClose={close}>
      <SafeAreaProvider>
        {visible ? <PlusUnlockScene feature={feature} onClose={close} /> : null}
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
    width: '100%',
    height: 272,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glow: {
    position: 'absolute',
    width: 244,
    height: 244,
    borderRadius: 122,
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
  nikoImage: {
    width: 224,
    height: 224,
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
    fontSize: 34,
    lineHeight: 42,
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
  button: {
    ...controls.button,
    marginVertical: 12,
    flexDirection: 'row',
    gap: 8,
  },
  buttonText: {
    ...controls.buttonText,
    flexShrink: 1,
    textAlign: 'center',
  },
  pressed: controls.buttonPressed,
});
