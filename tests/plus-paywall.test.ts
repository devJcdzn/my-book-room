import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { PLUS_FEATURES, PLUS_GENERAL_PAYWALL, plusFeature } from '../src/utils/plus-paywall';

test('each supported paywall context resolves its own message and unknown links use the general paywall', () => {
  for (const feature of ['routine', 'favorites'] as const) {
    assert.equal(plusFeature(feature), feature);
    assert.ok(PLUS_FEATURES[feature].title);
    assert.ok(PLUS_FEATURES[feature].action);
    assert.ok(PLUS_FEATURES[feature].outcomes.length >= 3);
    assert.ok(PLUS_FEATURES[feature].statValue);
  }
  for (const value of [undefined, null, '', 'constructor', '__proto__', ['routine'], 'premium', 'activity', 'estimate', 'share', 'journalShare']) assert.equal(plusFeature(value), null);
  assert.equal(new Set(Object.values(PLUS_FEATURES).map(copy => copy.action)).size, Object.keys(PLUS_FEATURES).length);
  assert.equal('testimonials' in PLUS_GENERAL_PAYWALL, false);
  assert.equal('socialProof' in PLUS_GENERAL_PAYWALL, false);
  assert.equal(PLUS_GENERAL_PAYWALL.outcomes.length, 4);
});

// Exercise the real purchase service while replacing only native/provider boundaries.
async function fixture() {
  Object.assign(globalThis, { __DEV__: true });
  process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = 'test_fixture';
  const stubs: Record<string, string> = {
    react: 'export const useEffect = callback => { callback(); }; export default {};',
    'react/jsx-runtime': 'export const jsx = () => null; export const jsxs = jsx;',
    'react-native': 'export const Platform = { OS: "ios" }; export const AppState = { addEventListener: () => ({ remove() {} }) }; export const Linking = { openURL: async url => { globalThis.__plusSDK.openedUrl = url; } };',
    'expo-constants': 'export default { appOwnership: "standalone" };',
    'expo-router': 'export const router = { push() {} };',
    './collection-access': `
      export const PLUS_ENTITLEMENT = 'nookly_plus', PLUS_OFFERING = 'plus', PAID_COLLECTIONS = {};
      export const EMPTY_PLUS_DETAILS = { status: 'none', plan: 'unknown', periodType: 'normal', store: null, isSandbox: false, willRenew: false, expirationDate: null, latestPurchaseDate: null, unsubscribeDetectedAt: null, billingIssueDetectedAt: null, ownershipType: 'UNKNOWN', productIdentifier: null, managementURL: null };
      export const plusSubscriptionDetails = info => {
        const ent = info?.entitlements?.active?.nookly_plus ?? info?.entitlements?.all?.nookly_plus;
        if (!ent) return EMPTY_PLUS_DETAILS;
        const willRenew = ent.isActive ? ent.willRenew !== false : false;
        return { ...EMPTY_PLUS_DETAILS, status: !ent.isActive ? 'expired' : willRenew ? 'active' : 'canceling', willRenew, store: ent.store ?? null, ownershipType: ent.ownershipType ?? 'PURCHASED', productIdentifier: ent.productIdentifier ?? null, managementURL: info?.managementURL ?? null };
      };
      export const ownedCollections = () => [], newlyUnlockedCollections = () => [];
      let state = { ready: true, checked: true, busy: false, plus: false, plusDetails: EMPTY_PLUS_DETAILS, owned: [] };
      export const useCollectionPurchases = { getState: () => state, setState: next => { state = {...state, ...next}; } };
    `,
    '@/src/services/supabase': `export const supabase = { functions: { invoke: async () => ({ error: null }) } };`,
    '@/src/components/app-dialog': 'export const showAlert = (title, message) => { globalThis.__plusSDK.lastAlert = { title, message }; };',
    '@/src/components/room/collection-unlock': 'export const CollectionUnlock = () => null;',
    '@/src/config/features': 'export const isIapEnabled = () => true, useIapEnabled = () => true, COLLECTION_IAP_ENABLED = false;',
    '@/src/providers/auth-provider': 'export const useAuth = () => globalThis.__plusAuth;',
    'react-native-purchases': `
      const state = () => globalThis.__plusSDK;
      export const REFUND_REQUEST_STATUS = { SUCCESS: 0, USER_CANCELLED: 1, ERROR: 2 };
      export default {
        setEmail: async email => { state().email = email; },
        isConfigured: async () => true,
        isAnonymous: async () => false,
        getAppUserID: async () => state().account,
        logIn: async id => { state().account = id; },
        invalidateCustomerInfoCache: async () => { state().invalidations = (state().invalidations ?? 0) + 1; },
        getCustomerInfo: async () => state().info,
        addCustomerInfoUpdateListener() {}, removeCustomerInfoUpdateListener() {},
        purchasePackage: async pack => { state().purchased = pack; if(state().wait) await state().wait; if(state().error) throw state().error; return { customerInfo: state().info }; },
        restorePurchases: async () => { state().restores++; return state().info; },
        showManageSubscriptions: async () => { state().managedSubscriptions = (state().managedSubscriptions ?? 0) + 1; if (state().onManage) state().onManage(); },
        beginRefundRequestForEntitlement: async ent => { state().refundEntitlement = ent; return state().refundStatus ?? 0; },
      };
    `,
  };
  process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = 'test_local';
  Object.assign(globalThis, { __DEV__: true });
  const info: { entitlements: { active: Record<string, unknown>; all?: Record<string, unknown> } } = { entitlements: { active: {} } };
  const auth = { user: { id: 'reader-a' }, isLoading: false };
  const sdk = { account: 'reader-a', info, purchased: undefined as unknown, restores: 0, error: undefined as unknown, wait: undefined as Promise<void> | undefined };
  Object.assign(globalThis, { __plusAuth: auth, __plusSDK: sdk });
  const result = await build({
    stdin: { contents: `export * from './src/services/collection-purchases'; export {useCollectionPurchases} from './collection-access';`, resolveDir: process.cwd(), loader: 'tsx' },
    bundle: true, write: false, platform: 'node', format: 'esm', jsx: 'automatic',
    plugins: [{ name: 'native-boundaries', setup(builder) {
      builder.onResolve({ filter: /.*/ }, args => stubs[args.path] ? { path: args.path, namespace: 'stub' } : undefined);
      builder.onLoad({ filter: /.*/, namespace: 'stub' }, args => ({ contents: stubs[args.path], loader: 'js' }));
    } }],
  });
  // Unique module per test: identity and SDK state must never leak across fixtures.
  const module = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text + `\n// ${Math.random()}`).toString('base64')}`);
  module.CollectionPurchasesLifecycle();
  await new Promise(resolve => setImmediate(resolve));
  return { module, auth, sdk };
}

const testPackage = (identifier: string) => ({
  identifier, packageType: identifier === '$rc_annual' ? 'ANNUAL' : 'MONTHLY',
  product: { identifier: identifier === '$rc_annual' ? 'nookly_pro_yearly' : 'nookly_pro_monthly' },
});

test('monthly and annual packages grant access only from active entitlements; restore uses the same path', async () => {
  const { module, sdk } = await fixture();
  for (const identifier of ['$rc_monthly', '$rc_annual']) {
    const selected = testPackage(identifier);
    sdk.info = { entitlements: { active: {} } };
    assert.equal(await module.completePlusPurchase('reader-a', selected), 'inactive');
    assert.equal(module.useCollectionPurchases.getState().plus, false);
    assert.equal(sdk.purchased, selected);
    sdk.info = { entitlements: { active: { nookly_plus: { isActive: true } } } };
    assert.equal(await module.completePlusPurchase('reader-a', selected), 'active');
    assert.equal(module.useCollectionPurchases.getState().plus, true);
    assert.equal(await module.completePlusPurchase('reader-a'), 'active');
  }
  assert.equal(sdk.restores, 2);
  assert.equal(module.useCollectionPurchases.getState().busy, false);
});

test('cancellation and pending payment keep access locked and release the purchase lock', async () => {
  const { module, sdk } = await fixture();
  for (const error of [{ userCancelled: true }, { code: '20' }]) {
    sdk.error = error;
    await assert.rejects(() => module.completePlusPurchase('reader-a', testPackage('$rc_annual')));
    assert.equal(module.useCollectionPurchases.getState().busy, false);
    assert.equal(module.useCollectionPurchases.getState().plus, false);
  }
});

test('a charged purchase without entitlement keeps waiting and celebrates once it is released', async () => {
  const { module, sdk } = await fixture();
  sdk.info = { entitlements: { active: {} } };
  assert.equal(await module.completePlusPurchase('reader-a', testPackage('$rc_annual'), 'routine'), 'inactive');
  assert.equal(module.useCollectionPurchases.getState().plusCelebration.active, false);
  assert.equal(await module.confirmPlusPurchase('reader-a', [0, 0]), 'inactive');
  sdk.info = { entitlements: { active: { nookly_plus: { isActive: true } } } };
  assert.equal(await module.confirmPlusPurchase('reader-a', [0, 0]), 'active');
  assert.equal(module.useCollectionPurchases.getState().plus, true);
  assert.deepEqual(module.useCollectionPurchases.getState().plusCelebration, { active: true, feature: 'routine' });
});

test('a restore that finds nothing does not celebrate a later unrelated update', async () => {
  const { module, sdk } = await fixture();
  sdk.info = { entitlements: { active: {} } };
  assert.equal(await module.completePlusPurchase('reader-a'), 'inactive');
  module.applyPurchaseInfo({ entitlements: { active: { nookly_plus: { isActive: true } } } });
  assert.equal(module.useCollectionPurchases.getState().plusCelebration.active, false);
});

test('a purchase from an old account cannot grant access after switching accounts', async () => {
  const { module, auth, sdk } = await fixture();
  let finish!: () => void;
  sdk.wait = new Promise<void>(resolve => { finish = resolve; });
  const pending = module.completePlusPurchase('reader-a', testPackage('$rc_monthly'));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(await module.completePlusPurchase('reader-a'), 'busy');
  auth.user.id = 'reader-b';
  module.CollectionPurchasesLifecycle();
  await new Promise(resolve => setImmediate(resolve));
  sdk.info = { entitlements: { active: { nookly_plus: { isActive: true } } } };
  finish();
  assert.equal(await pending, 'stale');
  assert.equal(module.useCollectionPurchases.getState().plus, false);
  assert.equal(await module.completePlusPurchase('reader-a'), 'stale');
});

test('subscription management refreshes cancellation state on iOS and handles Test Store and Family Sharing', async () => {
  const { module, sdk } = await fixture();
  const s = sdk as Record<string, unknown>;

  sdk.info = { entitlements: { active: { nookly_plus: { isActive: true, willRenew: true, store: 'APP_STORE' } } } };
  module.applyPurchaseInfo(sdk.info);
  assert.equal(module.useCollectionPurchases.getState().plusDetails.status, 'active');

  s.onManage = () => {
    sdk.info = { entitlements: { active: { nookly_plus: { isActive: true, willRenew: false, store: 'APP_STORE' } } } };
  };
  assert.equal(await module.openSubscriptionManagement(), 'opened');
  assert.equal(s.managedSubscriptions, 1);
  assert.equal(module.useCollectionPurchases.getState().plusDetails.status, 'canceling');

  sdk.info = { entitlements: { active: { nookly_plus: { isActive: true, willRenew: true, store: 'TEST_STORE' } } } };
  module.applyPurchaseInfo(sdk.info);
  assert.equal(await module.openSubscriptionManagement(), 'test_store');

  sdk.info = { entitlements: { active: { nookly_plus: { isActive: true, willRenew: true, store: 'APP_STORE', ownershipType: 'FAMILY_SHARED' } } } };
  module.applyPurchaseInfo(sdk.info);
  assert.equal(await module.openSubscriptionManagement(), 'family_shared');

  assert.equal(
    module.storeSubscriptionsUrl('nookly_pro_yearly', null, 'android'),
    'https://play.google.com/store/account/subscriptions?sku=nookly_pro_yearly&package=com.bookroom.app',
  );
  assert.equal(
    module.storeSubscriptionsUrl('nookly_pro_yearly', 'https://custom.manage/url', 'android'),
    'https://custom.manage/url',
  );
});

test('settings restore celebrates newly restored Plus and refund requests respect cancellation', async () => {
  const { module, sdk } = await fixture();
  const s = sdk as Record<string, unknown>;

  sdk.info = { entitlements: { active: { nookly_plus: { isActive: true, store: 'APP_STORE' } }, all: { nookly_plus: { isActive: true, store: 'APP_STORE' } } } };
  await module.restoreCollectionPurchases();
  assert.equal(module.useCollectionPurchases.getState().plus, true);
  assert.equal(module.useCollectionPurchases.getState().plusCelebration.active, true);

  s.refundStatus = 1; // USER_CANCELLED
  assert.equal(await module.requestPlusRefund(), 'cancelled');

  s.refundStatus = 0; // SUCCESS
  assert.equal(await module.requestPlusRefund(), 'submitted');
  assert.equal((s.lastAlert as { title: string }).title, 'Solicitação enviada');
});
