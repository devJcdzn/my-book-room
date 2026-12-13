import { router } from 'expo-router';

import type { PlusFeature } from '@/src/utils/plus-paywall';
import { useAuth } from '@/src/providers/auth-provider';
import { openPlusPaywall } from '@/src/services/collection-purchases';

export function useOpenPlus(feature?: PlusFeature) {
  const { user, isLoading } = useAuth();
  return () => {
    if (isLoading) return;
    if (user) void openPlusPaywall(feature);
    else router.push({ pathname: '/plus', params: feature ? { feature } : {} });
  };
}
