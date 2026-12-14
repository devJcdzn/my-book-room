import { useAppTheme } from '@/src/app-theme';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '@/src/providers/auth-provider';
import { useLibraryStore } from '@/src/store/library-store';

export default function AuthCallback() {
  const { reading } = useAppTheme();
  const { code, sb_flow_id: flowId } = useLocalSearchParams<{ code?: string; sb_flow_id?: string }>();
  const { completeOAuth } = useAuth();
  useEffect(() => {
    let active = true;
    const returnToOnboarding = useLibraryStore.getState().onboardingStatus === 'in_progress';
    const finish = typeof code === 'string' ? completeOAuth(code, typeof flowId === 'string' ? flowId : undefined) : Promise.resolve();
    void finish.catch(() => undefined).finally(() => {
      if (!active) return;
      if (returnToOnboarding) router.dismissTo('/onboarding');
      else router.replace('/(tabs)/profile');
    });
    return () => { active = false; };
  }, [code, flowId, completeOAuth]);
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: reading.background }}><ActivityIndicator color={reading.accent} /></View>;
}
