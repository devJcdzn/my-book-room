import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '@/src/providers/auth-provider';
import { useLibraryStore } from '@/src/store/library-store';
import { colors } from '@/src/theme';

export default function AuthCallback() {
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
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cream }}><ActivityIndicator color={colors.terracotta} /></View>;
}
