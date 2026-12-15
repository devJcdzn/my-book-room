import type { PlusFeature } from '@/src/utils/plus-paywall';
import { router } from 'expo-router';
import { supabase } from '@/src/services/supabase';
import { showAlert } from '@/src/components/app-dialog';
import { trackEvent } from '@/src/services/analytics';
import { useEffect } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import Constants from 'expo-constants';
import type { CustomerInfo, PurchasesPackage } from 'react-native-purchases';
import { useAuth } from '@/src/providers/auth-provider';
import { COLLECTION_IAP_ENABLED, isIapEnabled, useIapEnabled } from '@/src/config/features';
import { CollectionUnlock } from '@/src/components/room/collection-unlock';
import {
  EMPTY_PLUS_DETAILS,
  PAID_COLLECTIONS,
  PLUS_ENTITLEMENT,
  PLUS_OFFERING,
  newlyUnlockedCollections,
  ownedCollections,
  plusSubscriptionDetails,
  useCollectionPurchases,
  type PaidCollection,
} from './collection-access';

let identityVersion = 0;
let accountId: string | undefined;

export function reconcileEntitlements() {
  if (!accountId || !supabase) return;
  void supabase.functions.invoke('sync-entitlements', { method: 'POST' }).then(({ error }) => {
    if (error) console.warn('Não foi possível sincronizar os entitlements.');
  }).catch(() => console.warn('Não foi possível sincronizar os entitlements.'));
}
let pendingUnlock: { version: number; collection: PaidCollection; before: PaidCollection[]; restored: boolean } | null = null;
// A Plus purchase the store already charged but whose entitlement has not reached
// this device yet. Whichever path confirms it first (purchase result, polling or the
// SDK listener) shows the celebration exactly once.
let pendingPlus: { version: number; feature: PlusFeature | null; plan: string; productId: string } | null = null;

export type PlusPurchaseDiagnostics = {
  entitlement: string;
  activeEntitlements: string[];
  activeSubscriptions: string[];
  purchasedProducts: string[];
};
let lastPlusDiagnostics: PlusPurchaseDiagnostics | null = null;
export const getPlusPurchaseDiagnostics = () => lastPlusDiagnostics;

function recordPlusDiagnostics(info: CustomerInfo) {
  if (!__DEV__) return;
  lastPlusDiagnostics = {
    entitlement: PLUS_ENTITLEMENT,
    activeEntitlements: Object.keys(info.entitlements?.active ?? {}),
    activeSubscriptions: [...(info.activeSubscriptions ?? [])],
    purchasedProducts: [...(info.allPurchasedProductIdentifiers ?? [])],
  };
  if (info.entitlements?.active?.[PLUS_ENTITLEMENT]?.isActive !== true) {
    const apiKey = Platform.OS === 'ios' ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY : process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY;
    const allEntitlements = Object.fromEntries(Object.entries(info.entitlements?.all ?? {}).map(([id, item]) =>
      [id, { active: item.isActive, product: item.productIdentifier, store: item.store, sandbox: item.isSandbox, expires: item.expirationDate }]));
    // Single string: the RN console drops extra arguments on some platforms.
    console.warn(`[Nookly+] Compra sem entitlement "${PLUS_ENTITLEMENT}" ativo.\n${JSON.stringify({
      platform: Platform.OS,
      store: apiKey?.startsWith('test_') ? 'RevenueCat Test Store' : 'loja real (sandbox/produção)',
      appUserId: info.originalAppUserId,
      ...lastPlusDiagnostics,
      allEntitlements,
      subscriptions: Object.fromEntries(Object.entries(info.subscriptionsByProductIdentifier ?? {}).map(([id, item]) =>
        [id, { active: item.isActive, store: item.store, sandbox: item.isSandbox, expires: item.expiresDate }])),
    }, null, 2)}`);
  }
}

export const applyPurchaseInfo = (info: CustomerInfo, version = identityVersion, expectedAccount: string | null | undefined = accountId) => {
  if (version !== identityVersion || (expectedAccount ?? undefined) !== accountId) return;
  const owned = ownedCollections(info);
  const confirmed = pendingUnlock?.version === version && owned.includes(pendingUnlock.collection) ? pendingUnlock : null;
  if (confirmed) pendingUnlock = null;
  const plus = info.entitlements.active[PLUS_ENTITLEMENT]?.isActive === true;
  const plusDetails = plusSubscriptionDetails(info);
  const plusConfirmed = plus && pendingPlus?.version === version ? pendingPlus : null;
  if (plusConfirmed) pendingPlus = null;
  if (plusConfirmed) trackEvent('plus_purchase_completed', {
    plan: plusConfirmed.plan,
    product_id: plusConfirmed.productId,
    feature: plusConfirmed.feature ?? 'general',
  });
  useCollectionPurchases.setState({
    owned,
    plus,
    plusDetails,
    ready: true,
    checked: true,
    ...(confirmed ? { unlocked: newlyUnlockedCollections(confirmed.before, confirmed.restored ? owned : [confirmed.collection]) } : {}),
    ...(plusConfirmed ? { plusCelebration: { active: true, feature: plusConfirmed.feature } } : {}),
  });
};
let identityOperation: Promise<void> = Promise.resolve();
let refreshPurchases: (() => Promise<void>) | null = null;

async function identify(userId: string | null, email?: string | null) {
  const { default: Purchases } = await import('react-native-purchases');
  const apiKey = Platform.OS === 'ios' ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY : process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY;
  if (!apiKey || (!__DEV__ && apiKey.startsWith('test_')) || Platform.OS === 'web' || Constants.appOwnership === 'expo') throw new Error('Compras indisponíveis nesta versão do app.');
  if (!await Purchases.isConfigured()) Purchases.configure({ apiKey, appUserID: userId ?? undefined });
  else if (userId && await Purchases.getAppUserID() !== userId) await Purchases.logIn(userId);
  else if (!userId && !await Purchases.isAnonymous()) await Purchases.logOut();
  await Purchases.setEmail(email ?? null);
  return Purchases.getCustomerInfo();
}

export function CollectionPurchasesLifecycle() {
  const { user, isLoading } = useAuth();
  const iapEnabled = useIapEnabled();
  useEffect(() => {
    if (!iapEnabled || isLoading) return;
    const version = ++identityVersion;
    accountId = user?.id;
    pendingUnlock = null;
    pendingPlus = null;
    let disposed = false;
    let unsubscribe = () => {};
    let listening = false;
    useCollectionPurchases.setState({ owned: [], plus: false, plusDetails: EMPTY_PLUS_DETAILS, ready: false, checked: false, unlocked: [], plusCelebration: { active: false } });
    const refresh = () => {
      identityOperation = identityOperation.catch(() => {}).then(async () => {
        if (disposed) return;
        const info = await identify(user?.id ?? null, user?.email);
        if (disposed) return;
        applyPurchaseInfo(info, version);
        reconcileEntitlements();
        if (listening) return;
        const { default: Purchases } = await import('react-native-purchases');
        if (disposed) return;
        const listener = (info: CustomerInfo) => {
          if (disposed) return;
          const wasPlus = useCollectionPurchases.getState().plus;
          applyPurchaseInfo(info, version);
          if (wasPlus !== useCollectionPurchases.getState().plus) reconcileEntitlements();
        };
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
        pendingPlus = null;
        identityVersion += 1;
        accountId = undefined;
        useCollectionPurchases.setState({ owned: [], plus: false, plusDetails: EMPTY_PLUS_DETAILS, ready: false, checked: false, unlocked: [], plusCelebration: { active: false } });
      }
      unsubscribe();
      subscription.remove();
      if (refreshPurchases === refresh) refreshPurchases = null;
    };
  }, [user?.id, user?.email, isLoading, iapEnabled]);
  return iapEnabled ? <CollectionUnlock /> : null;
}

export async function openCollectionPaywall(collection: PaidCollection) {
  if (!COLLECTION_IAP_ENABLED || !isIapEnabled() || useCollectionPurchases.getState().busy) return;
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
  if (!isIapEnabled() || useCollectionPurchases.getState().busy) return;
  const version = identityVersion;
  useCollectionPurchases.setState({ busy: true });
  try {
    const before = useCollectionPurchases.getState().owned;
    const hadPlusBefore = useCollectionPurchases.getState().plus;
    await (refreshPurchases?.() ?? identityOperation);
    if (version !== identityVersion) return;
    if (!useCollectionPurchases.getState().ready) throw new Error('Compras indisponíveis nesta versão do app.');
    const { default: Purchases } = await import('react-native-purchases');
    const info = await Purchases.restorePurchases();
    applyPurchaseInfo(info, version);
    if (version !== identityVersion) return;
    reconcileEntitlements();
    const afterOwned = ownedCollections(info);
    const unlocked = newlyUnlockedCollections(before, afterOwned);
    const hasPlusNow = useCollectionPurchases.getState().plus;
    const newlyPlus = !hadPlusBefore && hasPlusNow;
    useCollectionPurchases.setState({
      unlocked,
      ...(newlyPlus ? { plusCelebration: { active: true, feature: null } } : {}),
    });
    if (!unlocked.length && !newlyPlus) {
      const title = hasPlusNow || afterOwned.length ? 'Compras sincronizadas' : 'Nenhuma compra encontrada';
      const message = hasPlusNow && afterOwned.length
        ? 'Sua assinatura Nookly+ e suas coleções da sala já estão disponíveis neste aparelho.'
        : hasPlusNow
          ? 'Sua assinatura Nookly+ já está ativa neste aparelho.'
          : afterOwned.length
            ? 'Suas coleções da sala estão disponíveis neste aparelho.'
            : 'Nenhuma assinatura ativa ou coleção comprada foi encontrada nesta conta da loja.';
      showAlert(title, message);
    }
  } catch { showAlert('Não foi possível restaurar', 'Verifique sua conexão e tente novamente.'); }
  finally { useCollectionPurchases.setState({ busy: false }); }
}

const ANDROID_PACKAGE = 'com.bookroom.app';
const APPLE_SUBSCRIPTIONS_URL = 'https://apps.apple.com/account/subscriptions';

export function storeSubscriptionsUrl(
  productIdentifier?: string | null,
  managementURL?: string | null,
  os: string = Platform.OS,
) {
  if (managementURL) return managementURL;
  if (os === 'ios') return APPLE_SUBSCRIPTIONS_URL;
  return productIdentifier
    ? `https://play.google.com/store/account/subscriptions?sku=${encodeURIComponent(productIdentifier)}&package=${ANDROID_PACKAGE}`
    : `https://play.google.com/store/account/subscriptions?package=${ANDROID_PACKAGE}`;
}

export async function refreshSubscriptionStatus() {
  if (!isIapEnabled() || useCollectionPurchases.getState().busy) return;
  const version = identityVersion;
  try {
    await (refreshPurchases?.() ?? identityOperation);
    if (version !== identityVersion || !useCollectionPurchases.getState().ready) return;
    const { default: Purchases } = await import('react-native-purchases');
    await Purchases.invalidateCustomerInfoCache?.();
    const info = await Purchases.getCustomerInfo();
    if (version !== identityVersion) return;
    applyPurchaseInfo(info, version);
    reconcileEntitlements();
  } catch {
    // Silent refresh when opening or returning to subscription settings.
  }
}

export async function openSubscriptionManagement(): Promise<'opened' | 'test_store' | 'promotional' | 'family_shared' | 'unavailable'> {
  if (useCollectionPurchases.getState().busy) return 'unavailable';
  const version = identityVersion;
  useCollectionPurchases.setState({ busy: true });
  try {
    if (isIapEnabled()) await (refreshPurchases?.() ?? identityOperation).catch(() => {});
    if (version !== identityVersion) return 'unavailable';
    const { ready, plusDetails } = useCollectionPurchases.getState();

    if (plusDetails.ownershipType === 'FAMILY_SHARED') {
      showAlert(
        'Compartilhamento Familiar',
        'Esta assinatura foi compartilhada com você em família. Alterações de plano ou cancelamento precisam ser feitos pela pessoa organizadora da família.',
      );
      return 'family_shared';
    }

    if (plusDetails.store === 'PROMOTIONAL') {
      showAlert(
        'Acesso promocional',
        'Seu acesso ao Nookly+ é cortesia e não gera cobranças. Ele se encerra automaticamente na data indicada, sem precisar cancelar.',
      );
      return 'promotional';
    }

    if (plusDetails.store === 'TEST_STORE' && !plusDetails.managementURL) {
      showAlert(
        'Assinatura de teste (Test Store)',
        'Compras feitas pela Test Store da RevenueCat são simuladas apenas para desenvolvimento e expiram sozinhas em poucos minutos, sem cobrança real ou painel externo de loja.',
      );
      return 'test_store';
    }

    if (isIapEnabled() && ready && Platform.OS === 'ios' && (!plusDetails.store || plusDetails.store === 'APP_STORE')) {
      const { default: Purchases } = await import('react-native-purchases');
      try {
        await Purchases.showManageSubscriptions();
        if (version === identityVersion) {
          await Purchases.invalidateCustomerInfoCache?.();
          const info = await Purchases.getCustomerInfo();
          applyPurchaseInfo(info, version);
          reconcileEntitlements();
        }
        return 'opened';
      } catch {
        // Fall back to the App Store subscriptions URL if the native sheet cannot open.
      }
    }

    await Linking.openURL(storeSubscriptionsUrl(plusDetails.productIdentifier, plusDetails.managementURL));
    return 'opened';
  } catch {
    showAlert(
      'Não foi possível abrir a loja',
      Platform.OS === 'ios'
        ? 'Você também pode gerenciar sua assinatura em Ajustes → Seu Nome → Assinaturas.'
        : 'Você também pode gerenciar sua assinatura na Google Play Store → Pagamentos e assinaturas.',
    );
    return 'unavailable';
  } finally {
    useCollectionPurchases.setState({ busy: false });
  }
}

export async function requestPlusRefund(): Promise<'submitted' | 'cancelled' | 'external' | 'unavailable'> {
  if (useCollectionPurchases.getState().busy) return 'unavailable';
  const version = identityVersion;
  useCollectionPurchases.setState({ busy: true });
  try {
    if (isIapEnabled()) await (refreshPurchases?.() ?? identityOperation).catch(() => {});
    if (version !== identityVersion) return 'unavailable';
    const { ready, plusDetails } = useCollectionPurchases.getState();

    if (plusDetails.store === 'TEST_STORE') {
      showAlert('Ambiente de teste', 'Compras na Test Store são simuladas e não possuem cobrança real para reembolso.');
      return 'unavailable';
    }

    if (Platform.OS === 'ios' && isIapEnabled() && ready) {
      const { default: Purchases, REFUND_REQUEST_STATUS } = await import('react-native-purchases');
      const info = await Purchases.getCustomerInfo();
      const entitlement = info.entitlements?.all?.[PLUS_ENTITLEMENT] ?? info.entitlements?.active?.[PLUS_ENTITLEMENT];
      if (!entitlement) {
        showAlert('Assinatura não encontrada', 'Nenhuma cobrança do Nookly+ foi encontrada nesta conta para solicitar reembolso.');
        return 'unavailable';
      }
      const status = await Purchases.beginRefundRequestForEntitlement(entitlement);
      if (version === identityVersion) {
        await Purchases.invalidateCustomerInfoCache?.();
        applyPurchaseInfo(await Purchases.getCustomerInfo(), version);
        reconcileEntitlements();
      }
      if (status === REFUND_REQUEST_STATUS.USER_CANCELLED) return 'cancelled';
      if (status === REFUND_REQUEST_STATUS.SUCCESS) {
        showAlert('Solicitação enviada', 'A Apple recebeu seu pedido de reembolso e enviará a resposta pelo e-mail do seu ID Apple.');
        return 'submitted';
      }
    }

    await Linking.openURL(
      Platform.OS === 'ios'
        ? 'https://reportaproblem.apple.com/'
        : 'https://play.google.com/store/account/orderhistory',
    );
    return 'external';
  } catch {
    showAlert(
      'Não foi possível iniciar o pedido',
      Platform.OS === 'ios'
        ? 'Você pode solicitar reembolso diretamente em reportaproblem.apple.com.'
        : 'Você pode solicitar reembolso pelo histórico de pedidos da Google Play.',
    );
    return 'unavailable';
  } finally {
    useCollectionPurchases.setState({ busy: false });
  }
}

export async function openPlusPaywall(feature?: PlusFeature) {
  if (useCollectionPurchases.getState().busy) return;
  const version = identityVersion;
  useCollectionPurchases.setState({ busy: true });
  try {
    await (refreshPurchases?.() ?? identityOperation);
    if (version !== identityVersion) return;
    if (!isIapEnabled() || !useCollectionPurchases.getState().ready) {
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
export async function completePlusPurchase(
  expectedAccount: string,
  selected?: PurchasesPackage,
  feature?: PlusFeature | null,
) {
  if (useCollectionPurchases.getState().busy) return 'busy';
  const version = identityVersion;
  useCollectionPurchases.setState({ busy: true });
  const featureName = feature ?? 'general';
  const plan = selected ? String(selected.packageType).toLowerCase() : '';
  const productId = selected?.product.identifier ?? '';
  try {
    await (refreshPurchases?.() ?? identityOperation);
    if (version !== identityVersion || accountId !== expectedAccount) return 'stale';
    if (!isIapEnabled() || !useCollectionPurchases.getState().ready) throw new Error('Compras indisponíveis nesta versão do app.');
    const { default: Purchases } = await import('react-native-purchases');
    if (await Purchases.isAnonymous() || await Purchases.getAppUserID() !== expectedAccount) {
      throw new Error('Conecte sua conta novamente antes de continuar.');
    }
    if (version !== identityVersion || accountId !== expectedAccount) return 'stale';
    const hadPlusBefore = useCollectionPurchases.getState().plus;
    if (selected && hadPlusBefore) return 'active';
    if (selected) trackEvent('plus_purchase_started', { plan, product_id: productId, feature: featureName });
    else trackEvent('plus_restore_started', { feature: featureName });
    if (!hadPlusBefore && selected) pendingPlus = { version, feature: feature ?? null, plan, productId };
    let info: CustomerInfo;
    try {
      info = selected
        ? (await Purchases.purchasePackage(selected)).customerInfo
        : await Purchases.restorePurchases();
    } catch (error) {
      // Pending store approval (Ask to Buy, slow payment methods) can still confirm later.
      if (pendingPlus?.version === version && String((error as { code?: unknown }).code) !== '20') pendingPlus = null;
      if (selected) {
        const failure = error as { userCancelled?: boolean };
        trackEvent(failure.userCancelled ? 'plus_purchase_cancelled' : 'plus_purchase_failed', {
          plan,
          product_id: productId,
          feature: featureName,
          ...(!failure.userCancelled ? { failure_category: 'store' } : {}),
        });
      } else trackEvent('plus_restore_failed', { feature: featureName });
      throw error;
    }
    if (version !== identityVersion || accountId !== expectedAccount) return 'stale';
    recordPlusDiagnostics(info);
    applyPurchaseInfo(info, version, expectedAccount);
    reconcileEntitlements();
    const isActive = info.entitlements.active[PLUS_ENTITLEMENT]?.isActive === true;
    // A restore that finds nothing is final; a charged purchase stays pending.
    if (!isActive && !selected && pendingPlus?.version === version) pendingPlus = null;
    if (!selected) trackEvent('plus_restore_completed', { feature: featureName, outcome: isActive ? 'active' : 'not_found' });
    return isActive ? 'active' : 'inactive';
  } finally {
    useCollectionPurchases.setState({ busy: false });
  }
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * The store can charge before RevenueCat exposes the entitlement to this device.
 * Re-reads CustomerInfo from the network with a short backoff (~30s in total).
 * The SDK listener keeps watching afterwards, so a late confirmation still unlocks.
 */
export async function confirmPlusPurchase(
  expectedAccount: string,
  delays: readonly number[] = [1500, 2500, 4000, 6000, 8000, 10000],
): Promise<'active' | 'inactive' | 'stale'> {
  const version = identityVersion;
  const { default: Purchases } = await import('react-native-purchases');
  for (const delay of delays) {
    await wait(delay);
    if (version !== identityVersion || accountId !== expectedAccount) return 'stale';
    if (useCollectionPurchases.getState().plus) return 'active';
    try {
      await Purchases.invalidateCustomerInfoCache?.();
      const info = await Purchases.getCustomerInfo();
      if (version !== identityVersion || accountId !== expectedAccount) return 'stale';
      recordPlusDiagnostics(info);
      applyPurchaseInfo(info, version, expectedAccount);
      if (useCollectionPurchases.getState().plus) {
        reconcileEntitlements();
        return 'active';
      }
    } catch {
      // Offline or rate limited: keep trying until the window closes.
    }
  }
  return useCollectionPurchases.getState().plus ? 'active' : 'inactive';
}
