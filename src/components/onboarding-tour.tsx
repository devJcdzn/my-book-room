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
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useLibraryStore } from '@/src/store/library-store';
import { colors, controls, darkTheme, radii } from '@/src/theme';
import { trackEvent } from '@/src/services/analytics';
import { guidedTourProgress, skippedTourStep, TOUR } from '@/src/utils/onboarding';
import { getReadingControlsPalette } from '@/src/utils/reading-session';

export function useTourStep() {
  return useLibraryStore(state => state.onboardingStatus === 'in_progress' && state.onboardingStep >= TOUR.room
    ? state.onboardingStep : undefined);
}

export function selectTourBook(bookId?: string) {
  const store = useLibraryStore.getState();
  if (store.onboardingStatus !== 'in_progress') return false;
  if (store.onboardingStep === TOUR.start && bookId && store.activeBookId === bookId) {
    router.dismissTo('/(tabs)');
    return true;
  }
  if (store.onboardingStep !== TOUR.library && store.onboardingStep !== TOUR.room) return false;
  if (!bookId || !store.selectActiveBook(bookId)) return false;
  store.setOnboardingStep(TOUR.start);
  router.dismissTo('/(tabs)');
  return true;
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
  const progress = step !== undefined ? guidedTourProgress(step) : undefined;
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

      {/* Compact top bar: step badge + segmented progress + quiet dismiss X */}
      <View style={styles.topRow}>
        <View style={styles.progressGroup}>
          <View style={[styles.stepPill, { backgroundColor: palette.selection }]}>
            <Ionicons name="compass-outline" size={13} color={palette.accent} accessible={false} />
            <Text style={[styles.stepPillText, { color: palette.accent }]}>
              {progress ? `${progress.current}/${progress.total} · ${progress.label}` : 'Guia'}
            </Text>
          </View>
          {progress ? (
            <View style={styles.segments} accessible={false}>
              {Array.from({ length: progress.total }, (_, index) => (
                <View
                  key={index}
                  style={[
                    styles.segment,
                    {
                      backgroundColor:
                        index < progress.current ? palette.accent : palette.selection,
                    },
                  ]}
                />
              ))}
            </View>
          ) : null}
        </View>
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

      {/* Clear title + concise instruction */}
      <View style={styles.copyBlock}>
        {title ? (
          <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
            {title}
          </Text>
        ) : null}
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
                trackEvent('onboarding_step_skipped', { step: step ?? useLibraryStore.getState().onboardingStep });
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
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  progressGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  stepPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  stepPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  segments: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  segment: {
    width: 10,
    height: 3,
    borderRadius: 2,
  },
  closeButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copyBlock: {
    gap: 3,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 21,
  },
  text: {
    fontSize: 14,
    lineHeight: 20,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 2,
  },
  primaryCta: {
    minHeight: 38,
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
