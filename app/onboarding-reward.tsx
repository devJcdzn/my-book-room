import { inviteNotifications } from '@/src/services/notifications';
import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, ReduceMotion, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/src/components/primary-button';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, darkTheme, typography } from '@/src/theme';
import { resolveAmbience } from '@/src/types/ambience';

export default function OnboardingReward() {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const night = resolveAmbience(useLibraryStore(state => state.ambienceMode)) === 'night';
  const ink = night ? darkTheme.text : colors.ink;
  const entry = reduced ? FadeIn.duration(180) : FadeInDown.withInitialValues({
    opacity: 0, transform: [{ translateY: 12 }],
  }).duration(280).easing(Easing.bezier(0.23, 1, 0.32, 1)).reduceMotion(ReduceMotion.System);
  return (
    <View style={{ flex: 1, padding: 24, paddingTop: insets.top + 24, paddingBottom: Math.max(insets.bottom, 20),
      backgroundColor: night ? darkTheme.bg : colors.cream }}>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', gap: 20, paddingVertical: 16 }}>
        <Animated.View entering={entry} style={{ alignItems: 'center' }}>
          <Image source={reduced ? require('@/assets/room-previews/frame.webp')
            : night ? require('@/assets/onboarding/frame-unlock-dark.webp') : require('@/assets/onboarding/frame-unlock.webp')}
            autoplay={!reduced} contentFit="contain" style={{ width: '100%', maxWidth: 280, aspectRatio: 1 }} />
        </Animated.View>
        <Animated.View entering={FadeIn.duration(180).delay(120).reduceMotion(ReduceMotion.System)} style={{ gap: 12 }}>
          <Text accessibilityRole="header" style={{ fontFamily: typography.editorial, fontSize: 32, color: ink, textAlign: 'center' }}>Seu primeiro quadro</Text>
          <Text style={{ fontSize: 16, lineHeight: 23, color: night ? darkTheme.textMuted : colors.muted, textAlign: 'center' }}>
            Abra o editor da sala, escolha o quadro no inventário e coloque uma foto sua na parede.
          </Text>
        </Animated.View>
      </ScrollView>
      <PrimaryButton label="Continuar" isNight={night} onPress={() => {
        const invite = inviteNotifications();
        useLibraryStore.setState({ onboardingRewardPending: false });
        if (invite) { router.replace('/notifications'); return; }
        router.replace({ pathname: '/plus', params: { from: 'onboarding' } });
      }} />
    </View>
  );
}
