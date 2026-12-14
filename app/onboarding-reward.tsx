import { useAppTheme } from '@/src/app-theme';
import { inviteNotifications } from '@/src/services/notifications';
import { router, Stack } from 'expo-router';
import { useMemo } from 'react';

import {
  getCelebrationWorld,
  resolveWorldTone,
} from '@/src/components/celebrations/theme-worlds';
import { UnlockRevealStage } from '@/src/components/celebrations/unlock-reveal-stage';
import { useLibraryStore } from '@/src/store/library-store';

const FRAME_PREVIEW = require('@/assets/room-previews/frame.webp');

export default function OnboardingReward() {
  const night = useAppTheme().isNight;
  const tone = useMemo(
    () => resolveWorldTone(getCelebrationWorld('teahouse'), night),
    [night],
  );

  const handleContinue = () => {
    const invite = inviteNotifications();
    useLibraryStore.setState({ onboardingRewardPending: false });
    if (invite) {
      router.replace('/notifications');
      return;
    }
    router.replace({ pathname: '/plus', params: { from: 'onboarding' } });
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      <UnlockRevealStage
        tone={tone}
        isNight={night}
        eyebrow="Marco 1 · Boas-vindas"
        title="Seu primeiro quadro"
        description="Seu cantinho cresce conforme você lê. Abra o editor da sala para colocar uma foto na parede."
        heroImage={FRAME_PREVIEW}
        primaryAction={{
          label: 'Continuar',
          onPress: handleContinue,
        }}
      />
    </>
  );
}
