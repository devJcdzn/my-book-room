import { plusFeature } from '@/src/utils/plus-paywall';
import { ContextualPlusPaywall } from '@/src/components/contextual-plus-paywall';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import type { PurchasesOffering } from 'react-native-purchases';

import { useAuth } from '@/src/providers/auth-provider';
import { useCollectionPurchases, PLUS_OFFERING } from '@/src/services/collection-access';
import { hasPlusAccess } from '@/src/config/features';
import { useLibraryStore } from '@/src/store/library-store';
import { getLibraryPalette } from '@/src/library-palette';
import { resolveAmbience } from '@/src/types/ambience';

export default function PlusScreen() {
  const { from, feature } = useLocalSearchParams<{ from?: string; feature?: string }>();
  const context = plusFeature(feature);
  const closing = useRef(false);
  const { user } = useAuth();
  const expectedAccount = user?.id ?? null;
  const ready = useCollectionPurchases(state => state.ready);
  const checked = useCollectionPurchases(state => state.checked);
  const plus = useCollectionPurchases(state => hasPlusAccess(state.plus));
  const night = resolveAmbience(useLibraryStore(state => state.ambienceMode)) === 'night';
  const [offering, setOffering] = useState<PurchasesOffering>();
  const [error, setError] = useState('');

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    if (from === 'onboarding') useLibraryStore.setState({ onboardingPaywallPending: false });
    if (from !== 'onboarding' && router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  }, [from]);

  useEffect(() => {
    if (plus) { close(); return; }
    if (!ready) return;
    let live = true;
    void import('react-native-purchases').then(async ({ default: Purchases }) => {
      const selected = (await Purchases.getOfferings()).all[PLUS_OFFERING];
      if (!selected?.monthly || !selected.annual) throw new Error();
      if (live) setOffering(selected);
    }).catch(() => {
      if (live) setError('Não foi possível carregar os planos neste momento. Você pode tentar novamente pelo perfil ou pelas metas.');
    });
    return () => { live = false; };
  }, [ready, checked, plus, close]);

  if (plus) return null;

  const message = error || (!ready && checked ? 'Os planos estão indisponíveis nesta versão do app.' : '');
  const sageBg = getLibraryPalette('sage')[night ? 'dark' : 'light'].background;

  return (
    <View style={{ flex: 1, backgroundColor: sageBg }}>
      <Stack.Screen options={{ headerShown: false, presentation: 'card', gestureEnabled: false }} />
      <ContextualPlusPaywall
        feature={context}
        offering={offering}
        loading={!offering && !message}
        errorMessage={message}
        fromOnboarding={from === 'onboarding'}
        night={night}
        accountId={expectedAccount}
        onClose={close}
      />
    </View>
  );
}
