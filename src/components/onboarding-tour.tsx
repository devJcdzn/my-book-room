import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useLibraryStore } from '@/src/store/library-store';
import { colors, controls, darkTheme, radii } from '@/src/theme';
import { TOUR } from '@/src/utils/onboarding';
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

export function TourHint({ night, text, action, onAction, pointRight, onSkipStep }: {
  night: boolean; text: string; action?: string; onAction?: () => void; pointRight?: number; onSkipStep?: () => void;
}) {
  const palette = getReadingControlsPalette(night);
  return (
    <Animated.View key={text} entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)} style={[styles.hint, { backgroundColor: palette.selection, borderColor: palette.border }]}>
      {pointRight !== undefined && <View style={[styles.pointer, { right: pointRight, backgroundColor: palette.selection }]} />}
      <Text accessibilityLiveRegion="polite" style={[styles.text, { color: palette.text }]}>{text}</Text>
      <View style={styles.actions}>
        {action && <Pressable accessibilityRole="button" disabled={!onAction} accessibilityState={{ disabled: !onAction }} onPress={onAction} style={({ pressed }) => [styles.action, pressed && controls.buttonPressed]}>
          <Text style={[styles.label, { color: palette.accent }]}>{action}</Text>
          <Ionicons name="arrow-forward" size={16} color={palette.accent} />
        </Pressable>}
        {onSkipStep && <Pressable accessibilityRole="button" onPress={onSkipStep}
          style={({ pressed }) => [styles.action, pressed && controls.buttonPressed]}>
          <Text style={{ color: palette.accent }}>Pular etapa</Text>
        </Pressable>}
        <Pressable accessibilityRole="button" onPress={() => { useLibraryStore.getState().skipOnboarding(); }}
          style={({ pressed }) => [styles.action, pressed && controls.buttonPressed]}>
          <Text style={{ color: palette.muted }}>Pular tour</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

export function tourTargetStyle(night: boolean) {
  return { borderWidth: 2, borderColor: night ? darkTheme.selectionText : colors.sageDark };
}

const styles = StyleSheet.create({
  hint: { paddingHorizontal: 14, paddingTop: 12, borderRadius: radii.medium, borderWidth: StyleSheet.hairlineWidth },
  text: { fontSize: 15, lineHeight: 21 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 20, rowGap: 4, paddingVertical: 6 },
  action: { minHeight: 44, paddingHorizontal: 4, flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { fontWeight: '600' },
  pointer: { position: 'absolute', bottom: -5, width: 10, height: 10, transform: [{ rotate: '45deg' }] },
});
