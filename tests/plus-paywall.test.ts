import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { PLUS_FEATURES, PLUS_GENERAL_PAYWALL, plusFeature } from '../src/utils/plus-paywall';

test('each supported paywall context resolves its own message and unknown links use the general paywall', () => {
  for (const feature of ['activity', 'estimate', 'routine', 'favorites', 'share'] as const) {
    assert.equal(plusFeature(feature), feature);
    assert.ok(PLUS_FEATURES[feature].title);
    assert.ok(PLUS_FEATURES[feature].action);
    assert.ok(PLUS_FEATURES[feature].outcomes.length >= 3);
    assert.ok(PLUS_FEATURES[feature].statValue);
  }
  for (const value of [undefined, null, '', 'constructor', '__proto__', ['routine'], 'premium']) assert.equal(plusFeature(value), null);
  assert.equal(new Set(Object.values(PLUS_FEATURES).map(copy => copy.action)).size, 5);
  assert.ok(PLUS_GENERAL_PAYWALL.testimonials.length >= 3);
  assert.ok(PLUS_GENERAL_PAYWALL.outcomes.length >= 4);
});

// Exercise the real purchase service while replacing only native/provider boundaries.
async function fixture() {
  Object.assign(globalThis, { __DEV__: true });
  process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = 'test_fixture';
  const stubs: Record<string, string> = {
    react: 'export const useEffect = callback => { callback(); }; export default {};',
    'react/jsx-runtime': 'export const jsx = () => null; export const jsxs = jsx;',
    'react-native': 'export const Platform = { OS: "ios" }; export const AppState = { addEventListener: () => ({ remove() {} }) };',
    'expo-constants': 'export default { appOwnership: "standalone" };',
    'expo-router': 'export const router = { push() {} };',
    './collection-access': `
      export const PLUS_ENTITLEMENT = 'nookly_plus', PLUS_OFFERING = 'plus', PAID_COLLECTIONS = {};
      export const ownedCollections = () => [], newlyUnlockedCollections = () => [];
      let state = { ready: true, checked: true, busy: false, plus: false, owned: [] };
      export const useCollectionPurchases = { getState: () => state, setState: next => { state = {...state, ...next}; } };
    `,
    '@/src/services/supabase': `export const supabase = { functions: { invoke: async () => ({ error: null }) } };`,
    '@/src/components/app-dialog': 'export const showAlert = () => {};',
    '@/src/components/room/collection-unlock': 'export const CollectionUnlock = () => null;',
    '@/src/config/features': 'export const IAP_ENABLED = true;',
    '@/src/providers/auth-provider': 'export const useAuth = () => globalThis.__plusAuth;',
    'react-native-purchases': `
      const state = () => globalThis.__plusSDK;
      export default {
        isConfigured: async () => true,
        isAnonymous: async () => false,
        getAppUserID: async () => state().account,
        logIn: async id => { state().account = id; },
        getCustomerInfo: async () => state().info,
        addCustomerInfoUpdateListener() {}, removeCustomerInfoUpdateListener() {},
        purchasePackage: async pack => { state().purchased = pack; if(state().wait) await state().wait; if(state().error) throw state().error; return { customerInfo: state().info }; },
        restorePurchases: async () => { state().restores++; return state().info; },
      };
    `,
  };
  process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY = 'test_local';
  Object.assign(globalThis, { __DEV__: true });
  const info = { entitlements: { active: {} } };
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

test('monthly and annual packages grant access only from active entitlements; restore uses the same path', async () => {
  const { module, sdk } = await fixture();
  for (const identifier of ['$rc_monthly', '$rc_annual']) {
    const selected = { identifier };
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
    await assert.rejects(() => module.completePlusPurchase('reader-a', { identifier: '$rc_annual' }));
    assert.equal(module.useCollectionPurchases.getState().busy, false);
    assert.equal(module.useCollectionPurchases.getState().plus, false);
  }
});

test('a purchase from an old account cannot grant access after switching accounts', async () => {
  const { module, auth, sdk } = await fixture();
  let finish!: () => void;
  sdk.wait = new Promise<void>(resolve => { finish = resolve; });
  const pending = module.completePlusPurchase('reader-a', { identifier: '$rc_monthly' });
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
