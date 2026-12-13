import AsyncStorage from '@react-native-async-storage/async-storage';
import Animated, {
  Easing,
  FadeIn,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useLibraryStore } from '@/src/store/library-store';
import { colors, controls, darkTheme, radii, typography } from '@/src/theme';
import { trackEvent } from '@/src/services/analytics';
import { onboardingStepName, skippedTourStep, TOUR } from '@/src/utils/onboarding';
import { getReadingControlsPalette } from '@/src/utils/reading-session';

const discoveryKey = 'nookly.discovery.v1';

export function enableDiscovery() {
  void AsyncStorage.setItem(discoveryKey, 'enabled').catch(() => {});
}

export function DiscoveryTip({ area, night, children }: { area: string; night: boolean; children: string }) {
  const complete = useLibraryStore(state => state.onboardingStatus === 'completed'
    && !state.onboardingRewardPending && !state.onboardingPaywallPending);
  const [visible, setVisible] = useState(false);
  const palette = getReadingControlsPalette(night);
  useFocusEffect(useCallback(() => {
    if (!complete) return;
    let focused = true;
    const key = discoveryKey + '.' + area;
    AsyncStorage.multiGet([discoveryKey, key]).then(([enabled, seen]) => {
      if (!focused || !enabled[1] || seen[1]) return;
      setVisible(true);
      return AsyncStorage.setItem(key, 'seen');
    }).catch(() => {});
    return () => { focused = false; setVisible(false); };
  }, [area, complete]));

  if (!visible || !complete) return null;
  return (
    <View style={[styles.tip, { backgroundColor: palette.surface }]}>
      <Text style={[styles.text, { flex: 1, color: palette.text }]}>{children}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Dispensar dica" hitSlop={8}
        style={styles.closeButton} onPress={() => setVisible(false)}>
        <Ionicons name="close" size={18} color={palette.muted} />
      </Pressable>
    </View>
  );
}

export function useTourStep() {
  return useLibraryStore(state => state.onboardingStatus === 'in_progress' && state.onboardingStep >= TOUR.room
    ? state.onboardingStep : undefined);
}

export function selectTourBook(bookId?: string) {
  const store = useLibraryStore.getState();
  if (store.onboardingStatus !== 'in_progress') return false;
  const toDesk = () => {
    if (store.onboardingAnswers.path && !store.activeReadingTimer) {
      store.setOnboardingStep(TOUR.bookmark);
      router.dismissTo('/onboarding');
    } else router.dismissTo('/(tabs)');
    return true;
  };
  if (store.onboardingStep === TOUR.start && bookId && store.activeBookId === bookId) {
    return toDesk();
  }
  if (store.onboardingStep !== TOUR.library && store.onboardingStep !== TOUR.room) return false;
  const book = store.books.find(item => item.id === bookId);
  if (!book) return false;
  if (book.status !== 'reading') {
    store.setOnboardingStep(TOUR.goal);
    router.dismissTo('/onboarding');
    return true;
  }
  if (!store.selectActiveBook(book.id)) return false;
  return toDesk();
}

export function skipTourStep() {
  const store = useLibraryStore.getState();
  if (store.onboardingStatus !== 'in_progress') return;
  const next = skippedTourStep(store.onboardingStep);
  store.setOnboardingStep(next);
  if (next === TOUR.goal) router.replace('/onboarding');
}

export function TourHint({
  night,
  text,
  action,
  onAction,
  pointLeft,
  onSkipStep,
  title,
  skipLabel = 'Pular',
  tapTargetHint,
}: {
  night: boolean;
  text: string;
  action?: string;
  onAction?: () => void;
  pointLeft?: number;
  title?: string;
  skipLabel?: string;
  onSkipStep?: () => void;
  tapTargetHint?: string;
}) {
  const palette = getReadingControlsPalette(night);
  const step = useTourStep();
  const [cardWidth, setCardWidth] = useState(0);
  const primaryFg = night ? '#1A1613' : '#FAF6F0';
  const clampedPointerLeft =
    pointLeft !== undefined && cardWidth > 0
      ? Math.max(18, Math.min(cardWidth - 28, pointLeft - 6))
      : pointLeft !== undefined
        ? Math.max(18, pointLeft - 6)
        : undefined;

  return (
    <Animated.View
      key={`${step ?? 'tour'}-${title ?? ''}-${text}`}
      entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)}
      onLayout={(event) => {
        const nextWidth = Math.round(event.nativeEvent.layout.width);
        if (nextWidth > 0 && nextWidth !== cardWidth) setCardWidth(nextWidth);
      }}
      style={[
        styles.hint,
        {
          backgroundColor: palette.surface,
          borderColor: night ? 'rgba(212, 226, 200, 0.28)' : 'rgba(83, 97, 73, 0.28)',
        },
      ]}
    >
      {clampedPointerLeft !== undefined ? (
        <View
          pointerEvents="none"
          style={[
            styles.pointer,
            {
              left: clampedPointerLeft,
              backgroundColor: palette.surface,
              borderRightColor: night ? 'rgba(212, 226, 200, 0.28)' : 'rgba(83, 97, 73, 0.28)',
              borderBottomColor: night ? 'rgba(212, 226, 200, 0.28)' : 'rgba(83, 97, 73, 0.28)',
            },
          ]}
        />
      ) : null}

      <View style={styles.topRow}>
        <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>{title ?? 'Guia'}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Encerrar guia"
          hitSlop={8}
          onPress={() => {
            if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
            useLibraryStore.getState().skipOnboarding();
          }}
          style={({ pressed }) => [
            styles.closeButton,
            { backgroundColor: palette.selection },
            pressed && controls.buttonPressed,
          ]}
        >
          <Ionicons name="close" size={15} color={palette.muted} accessible={false} />
        </Pressable>
      </View>

      <View>
        <Text accessibilityLiveRegion="polite" style={[styles.text, { color: palette.muted }]}>
          {text}
        </Text>
      </View>

      {/* Footer: crisp primary CTA or inline spotlight cue + quiet skip */}
      {(action || onSkipStep || tapTargetHint) ? (
        <View style={styles.actions}>
          {action ? (
            <Pressable
              accessibilityRole="button"
              disabled={!onAction}
              accessibilityState={{ disabled: !onAction }}
              onPress={() => {
                if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                onAction?.();
              }}
              style={({ pressed }) => [
                styles.primaryCta,
                { backgroundColor: palette.accent },
                !onAction && controls.buttonDisabled,
                pressed && controls.buttonPressed,
              ]}
            >
              <Text style={[styles.primaryCtaLabel, { color: primaryFg }]}>{action}</Text>
              <Ionicons name="arrow-forward" size={15} color={primaryFg} accessible={false} />
            </Pressable>
          ) : tapTargetHint ? (
            <View style={styles.tapCue}>
              <Ionicons name="hand-left-outline" size={14} color={palette.accent} accessible={false} />
              <Text style={[styles.tapCueText, { color: palette.accent }]}>{tapTargetHint}</Text>
            </View>
          ) : <View />}

          {onSkipStep ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                const currentStep = step ?? useLibraryStore.getState().onboardingStep;
                const currentPath = useLibraryStore.getState().onboardingAnswers.path;
                trackEvent('onboarding_step_skipped', {
                  step: currentStep,
                  step_name: onboardingStepName(currentStep),
                  ...(currentPath ? { path: currentPath } : {}),
                });
                onSkipStep();
              }}
              style={({ pressed }) => [styles.skipBtn, pressed && controls.buttonPressed]}
            >
              <Text style={[styles.skipLabel, { color: palette.muted }]}>{skipLabel}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </Animated.View>
  );
}

export function TourSpotlight({
  active,
  night,
  radius = radii.full,
  style,
  children,
}: {
  active: boolean;
  night: boolean;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const reducedMotion = useReducedMotion();
  const pulse = useSharedValue(0);

  useEffect(() => {
    if (!active || reducedMotion) {
      pulse.value = 0;
      return;
    }
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 900, easing: Easing.inOut(Easing.sin), reduceMotion: ReduceMotion.System }),
        withTiming(0, { duration: 900, easing: Easing.inOut(Easing.sin), reduceMotion: ReduceMotion.System }),
      ),
      -1,
      false,
    );
  }, [active, pulse, reducedMotion]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: active ? 0.55 - pulse.value * 0.35 : 0,
    transform: [{ scale: active ? 1 + pulse.value * 0.16 : 1 }],
  }));

  if (!active) return <>{children}</>;

  const ringColor = night ? darkTheme.selectionText : colors.sageDark;
  return (
    <View style={[styles.spotlightWrap, style]}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.spotlightRing,
          { borderColor: ringColor, borderRadius: radius },
          ringStyle,
        ]}
      />
      {children}
    </View>
  );
}

export function tourTargetStyle(night: boolean) {
  return {
    borderWidth: 2,
    borderColor: night ? darkTheme.selectionText : colors.sageDark,
  };
}

const styles = StyleSheet.create({
  hint: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: 1,
    gap: 10,
    boxShadow: '0px 10px 26px rgba(14, 10, 7, 0.18)',
  },
  tip: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginVertical: 8, borderRadius: 16,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  closeButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontFamily: typography.editorial,
    fontSize: 22,
    lineHeight: 28,
  },
  text: {
    fontSize: 14,
    lineHeight: 20,
  },
  actions: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 2,
  },
  primaryCta: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.full,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  primaryCtaLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  tapCue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
  },
  tapCueText: {
    fontSize: 13,
    fontWeight: '600',
  },
  skipBtn: {
    minHeight: 36,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  pointer: {
    position: 'absolute',
    bottom: -6,
    width: 12,
    height: 12,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    transform: [{ rotate: '45deg' }],
  },
  spotlightWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  spotlightRing: {
    position: 'absolute',
    top: -4,
    right: -4,
    bottom: -4,
    left: -4,
    borderWidth: 2,
  },
});
