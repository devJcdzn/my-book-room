import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View, Text } from 'react-native';
import RevenueCatUI from 'react-native-purchases-ui';
import type { PurchasesOffering } from 'react-native-purchases';

import { useAuth } from '@/src/providers/auth-provider';
import { PrimaryButton } from '@/src/components/primary-button';
import { useCollectionPurchases, PLUS_OFFERING } from '@/src/services/collection-access';
import { applyPurchaseInfo, reconcileEntitlements } from '@/src/services/collection-purchases';
import { useLibraryStore } from '@/src/store/library-store';
import { resolveAmbience } from '@/src/types/ambience';
import { colors, darkTheme } from '@/src/theme';

export default function PlusScreen() {
  const { user } = useAuth();
  const expectedAccount = user?.id ?? null;
  const ready = useCollectionPurchases(state => state.ready);
  const checked = useCollectionPurchases(state => state.checked);
  const plus = useCollectionPurchases(state => state.plus);
  const night = resolveAmbience(useLibraryStore(state => state.ambienceMode)) === 'night';
  const [offering, setOffering] = useState<PurchasesOffering>();
  const [error, setError] = useState('');
  const close = () => router.replace('/(tabs)');
  useEffect(() => {
    if (plus) { close(); return; }
    if (!ready) {
      if (checked) setError('Os planos estão indisponíveis neste momento.');
      return;
    }
    let live = true;
    void import('react-native-purchases').then(async ({ default: Purchases }) => {
      const selected = (await Purchases.getOfferings()).all[PLUS_OFFERING];
      if (!selected?.monthly || !selected.annual) throw new Error();
      if (live) setOffering(selected);
    }).catch(() => { if (live) setError('Não foi possível carregar os planos. Você pode tentar depois pelo perfil ou pelas metas.'); });
    return () => { live = false; };
  }, [ready, checked, plus]);
  return (
    <View style={{ flex: 1, backgroundColor: night ? darkTheme.bg : colors.cream }}>
      <Stack.Screen options={{ headerShown: false, presentation: 'card', gestureEnabled: false }} />
      {offering ? <RevenueCatUI.Paywall style={{ flex: 1 }} options={{ offering, displayCloseButton: true }}
        onDismiss={close}
        onPurchaseCompleted={({ customerInfo }) => { applyPurchaseInfo(customerInfo, undefined, expectedAccount); reconcileEntitlements(); close(); }}
        onRestoreCompleted={({ customerInfo }) => { applyPurchaseInfo(customerInfo, undefined, expectedAccount); reconcileEntitlements(); if (customerInfo.entitlements.active.nookly_plus) close(); }}
      /> : <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 20 }}>
        {error ? <Text style={{ color: night ? darkTheme.text : colors.ink, textAlign: 'center' }}>{error}</Text> : <ActivityIndicator />}
        <PrimaryButton label="Continuar para a sala" isNight={night} onPress={close} />
      </View>}
    </View>
  );
}
