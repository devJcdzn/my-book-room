import type { PlusFeature } from '@/src/utils/plus-paywall';
import { router } from 'expo-router';
import { supabase } from '@/src/services/supabase';
import { showAlert } from '@/src/components/app-dialog';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import type { CustomerInfo, PurchasesPackage } from 'react-native-purchases';
import { useAuth } from '@/src/providers/auth-provider';
import { IAP_ENABLED } from '@/src/config/features';
import { CollectionUnlock } from '@/src/components/room/collection-unlock';
import { PAID_COLLECTIONS, PLUS_ENTITLEMENT, PLUS_OFFERING, newlyUnlockedCollections, ownedCollections, useCollectionPurchases, type PaidCollection } from './collection-access';

let identityVersion = 0;
let accountId: string | undefined;

export function reconcileEntitlements() {
  if (!accountId || !supabase) return;
  void supabase.functions.invoke('sync-entitlements', { method: 'POST' }).then(({ error }) => {
    if (error) console.warn('Não foi possível sincronizar os entitlements.');
  }).catch(() => console.warn('Não foi possível sincronizar os entitlements.'));
}
let pendingUnlock: { version: number; collection: PaidCollection; before: PaidCollection[]; restored: boolean } | null = null;
export const applyPurchaseInfo = (info: CustomerInfo, version = identityVersion, expectedAccount: string | null | undefined = accountId) => {
  if (version !== identityVersion || (expectedAccount ?? undefined) !== accountId) return;
  const owned = ownedCollections(info);
  const confirmed = pendingUnlock?.version === version && owned.includes(pendingUnlock.collection) ? pendingUnlock : null;
  if (confirmed) pendingUnlock = null;
  useCollectionPurchases.setState({
    owned,
    plus: info.entitlements.active[PLUS_ENTITLEMENT]?.isActive === true,
    ready: true,
    checked: true,
    ...(confirmed ? { unlocked: newlyUnlockedCollections(confirmed.before, confirmed.restored ? owned : [confirmed.collection]) } : {}),
  });
};
let identityOperation: Promise<void> = Promise.resolve();
let refreshPurchases: (() => Promise<void>) | null = null;

async function identify(userId: string | null) {
  const { default: Purchases } = await import('react-native-purchases');
  const apiKey = Platform.OS === 'ios' ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY : process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY;
  if (!apiKey || (!__DEV__ && apiKey.startsWith('test_')) || Platform.OS === 'web' || Constants.appOwnership === 'expo') throw new Error('Compras indisponíveis nesta versão do app.');
  if (!await Purchases.isConfigured()) Purchases.configure({ apiKey, appUserID: userId ?? undefined });
  else if (userId && await Purchases.getAppUserID() !== userId) await Purchases.logIn(userId);
  else if (!userId && !await Purchases.isAnonymous()) await Purchases.logOut();
  return Purchases.getCustomerInfo();
}

export function CollectionPurchasesLifecycle() {
  const { user, isLoading } = useAuth();
  useEffect(() => {
    if (!IAP_ENABLED || isLoading) return;
    const version = ++identityVersion;
    accountId = user?.id;
    pendingUnlock = null;
    let disposed = false;
    let unsubscribe = () => {};
    let listening = false;
    useCollectionPurchases.setState({ owned: [], plus: false, ready: false, checked: false, unlocked: [] });
    const refresh = () => {
      identityOperation = identityOperation.catch(() => {}).then(async () => {
        if (disposed) return;
        const info = await identify(user?.id ?? null);
        if (disposed) return;
        applyPurchaseInfo(info, version);
        reconcileEntitlements();
        if (listening) return;
        const { default: Purchases } = await import('react-native-purchases');
        if (disposed) return;
        const listener = (info: CustomerInfo) => { if (!disposed) applyPurchaseInfo(info, version); };
        Purchases.addCustomerInfoUpdateListener(listener);
        listening = true;
        unsubscribe = () => { Purchases.removeCustomerInfoUpdateListener(listener); };
      });
      return identityOperation;
    };
    refreshPurchases = refresh;
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void refresh().catch(() => {});
    });
    void refresh();
    void identityOperation.catch(() => { if (!disposed) useCollectionPurchases.setState({ ready: false, checked: true }); });
    return () => {
      disposed = true;
      if (version === identityVersion) {
        pendingUnlock = null;
        identityVersion += 1;
        accountId = undefined;
        useCollectionPurchases.setState({ owned: [], plus: false, ready: false, checked: false, unlocked: [] });
      }
      unsubscribe();
      subscription.remove();
      if (refreshPurchases === refresh) refreshPurchases = null;
    };
  }, [user?.id, isLoading]);
  return IAP_ENABLED ? <CollectionUnlock /> : null;
}

export async function openCollectionPaywall(collection: PaidCollection) {
  if (!IAP_ENABLED || useCollectionPurchases.getState().busy) return;
  const version = identityVersion;
  useCollectionPurchases.setState({ busy: true });
  try {
    await (refreshPurchases?.() ?? identityOperation);
    if (version !== identityVersion) return;
    if (!useCollectionPurchases.getState().ready) throw new Error('Compras indisponíveis nesta versão do app.');
    const before = useCollectionPurchases.getState().owned;
    const { default: Purchases } = await import('react-native-purchases');
    const { default: RevenueCatUI, PAYWALL_RESULT } = await import('react-native-purchases-ui');
    const offering = (await Purchases.getOfferings()).all[PAID_COLLECTIONS[collection].offering];
    if (!offering?.availablePackages.length) throw new Error('Esta coleção ainda não está disponível para compra.');
    const result = await RevenueCatUI.presentPaywall({ offering, displayCloseButton: true });
    if (result === PAYWALL_RESULT.ERROR) throw new Error("Não foi possível concluir a compra. Tente novamente.");
    if (version !== identityVersion) return;
    if (result === PAYWALL_RESULT.PURCHASED || result === PAYWALL_RESULT.RESTORED) {
      // The entitlement can arrive after the native paywall closes. Keep the
      // celebration pending until this account's CustomerInfo confirms access.
      pendingUnlock = { version, collection, before, restored: result === PAYWALL_RESULT.RESTORED };
      await Purchases.invalidateCustomerInfoCache();
    }
    const info = await Purchases.getCustomerInfo();
    applyPurchaseInfo(info, version);
    if (version === identityVersion) reconcileEntitlements();
  } catch (error) {
    showAlert('Compra indisponível', error instanceof Error ? error.message : 'Tente novamente em instantes.');
  } finally { useCollectionPurchases.setState({ busy: false }); }
}

export async function restoreCollectionPurchases() {
  if (!IAP_ENABLED || useCollectionPurchases.getState().busy) return;
  const version = identityVersion;
  useCollectionPurchases.setState({ busy: true });
  try {
    await (refreshPurchases?.() ?? identityOperation);
    if (version !== identityVersion) return;
    if (!useCollectionPurchases.getState().ready) throw new Error('Compras indisponíveis nesta versão do app.');
    const before = useCollectionPurchases.getState().owned;
    const { default: Purchases } = await import('react-native-purchases');
    const info = await Purchases.restorePurchases();
    applyPurchaseInfo(info, version);
    if (version !== identityVersion) return;
    reconcileEntitlements();
    const unlocked = newlyUnlockedCollections(before, ownedCollections(info));
    useCollectionPurchases.setState({ unlocked });
    if (!unlocked.length) showAlert('Compras restauradas', useCollectionPurchases.getState().owned.length ? 'Suas coleções estão disponíveis.' : 'Nenhuma compra dessas coleções foi encontrada.');
  } catch { showAlert('Não foi possível restaurar', 'Verifique sua conexão e tente novamente.'); }
  finally { useCollectionPurchases.setState({ busy: false }); }
}

export async function openPlusPaywall(feature?: PlusFeature) {
  if (useCollectionPurchases.getState().busy) return;
  const version = identityVersion;
  useCollectionPurchases.setState({ busy: true });
  try {
    await (refreshPurchases?.() ?? identityOperation);
    if (version !== identityVersion) return;
    if (!IAP_ENABLED || !useCollectionPurchases.getState().ready) {
      throw new Error('Assinaturas indisponíveis nesta versão do app.');
    }
    const { default: Purchases } = await import('react-native-purchases');
    if (await Purchases.isAnonymous()) {
      throw new Error('Conecte sua conta com Apple ou Google para vincular a assinatura.');
    }
    if (version !== identityVersion) return;
    const offering = (await Purchases.getOfferings()).all[PLUS_OFFERING];
    if (version !== identityVersion) return;
    if (!offering?.monthly || !offering.annual) throw new Error('Os planos ainda não estão disponíveis nesta loja.');
    router.push({ pathname: '/plus', params: feature ? { feature } : {} });

  } catch (error) {
    if (version === identityVersion) showAlert('Nookly+', error instanceof Error ? error.message : 'Tente novamente em instantes.');
  } finally {
    useCollectionPurchases.setState({ busy: false });
  }
}

// Both contextual purchases and restores use the same account boundary as the SDK lifecycle.
export async function completePlusPurchase(expectedAccount: string, selected?: PurchasesPackage) {
  if (useCollectionPurchases.getState().busy) return 'busy';
  const version = identityVersion;
  useCollectionPurchases.setState({ busy: true });
  try {
    await (refreshPurchases?.() ?? identityOperation);
    if (version !== identityVersion || accountId !== expectedAccount) return 'stale';
    if (!IAP_ENABLED || !useCollectionPurchases.getState().ready) throw new Error('Compras indisponíveis nesta versão do app.');
    const { default: Purchases } = await import('react-native-purchases');
    if (await Purchases.isAnonymous() || await Purchases.getAppUserID() !== expectedAccount) {
      throw new Error('Conecte sua conta novamente antes de continuar.');
    }
    if (version !== identityVersion || accountId !== expectedAccount) return 'stale';
    if (selected && useCollectionPurchases.getState().plus) return 'active';
    const info = selected
      ? (await Purchases.purchasePackage(selected)).customerInfo
      : await Purchases.restorePurchases();
    if (version !== identityVersion || accountId !== expectedAccount) return 'stale';
    applyPurchaseInfo(info, version, expectedAccount);
    reconcileEntitlements();
    return info.entitlements.active[PLUS_ENTITLEMENT]?.isActive ? 'active' : 'inactive';
  } finally {
    useCollectionPurchases.setState({ busy: false });
  }
}
