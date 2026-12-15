import { IS_DEV_BUILD, useDeveloperPurchaseMode } from '@/src/store/developer-purchase-mode';

/**
 * Account sync is deliberately opt-in until the first public app version is ready.
 * Keep this value explicit in EAS/local environments when testing the auth flow.
 */
export const ACCOUNT_SYNC_ENABLED = process.env.EXPO_PUBLIC_ENABLE_ACCOUNT_SYNC === 'true';

export const GOOGLE_SIGN_IN_VISIBLE = true;

const PROFILE_IAP_ENABLED = process.env.EXPO_PUBLIC_ENABLE_IAP === 'true';
const PROFILE_BETA_UNLOCK_ALL = process.env.EXPO_PUBLIC_BETA_UNLOCK_ALL === 'true'
  || (IS_DEV_BUILD && process.env.EXPO_PUBLIC_BETA_UNLOCK_ALL !== 'false');

export function isIapEnabled() {
  return IS_DEV_BUILD
    ? useDeveloperPurchaseMode.getState().purchaseTesting
    : PROFILE_IAP_ENABLED;
}

export function useIapEnabled() {
  const purchaseTesting = useDeveloperPurchaseMode((state) => state.purchaseTesting);
  return IS_DEV_BUILD ? purchaseTesting : PROFILE_IAP_ENABLED;
}

export function isBetaUnlockAll() {
  return IS_DEV_BUILD
    ? !useDeveloperPurchaseMode.getState().purchaseTesting
    : PROFILE_BETA_UNLOCK_ALL;
}

export function useBetaUnlockAll() {
  const purchaseTesting = useDeveloperPurchaseMode((state) => state.purchaseTesting);
  return IS_DEV_BUILD ? !purchaseTesting : PROFILE_BETA_UNLOCK_ALL;
}

// Room collections stay free in every build profile.
export const COLLECTION_IAP_ENABLED = false;

// Temporarily hidden while the room video export flow is paused for production.
export const ROOM_VIDEO_SHARE_ENABLED = false;

// Temporarily hidden while the 3D Web Hub links are not public in production.
export const HUB_3D_LINK_SHARE_ENABLED = false;

export const hasPlusAccess = (hasPaidEntitlement: boolean) => hasPaidEntitlement || isBetaUnlockAll();
