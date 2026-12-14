/**
 * Account sync is deliberately opt-in until the first public app version is ready.
 * Keep this value explicit in EAS/local environments when testing the auth flow.
 */
export const ACCOUNT_SYNC_ENABLED = process.env.EXPO_PUBLIC_ENABLE_ACCOUNT_SYNC === 'true';

export const GOOGLE_SIGN_IN_VISIBLE = true;

// Absent or false keeps every collection available and skips RevenueCat entirely.
export const IAP_ENABLED = process.env.EXPO_PUBLIC_ENABLE_IAP === 'true';

// Temporarily free while the room collection purchase flow is revised.
export const COLLECTION_IAP_ENABLED = false;

// Temporarily hidden while the room video export flow is paused for production.
export const ROOM_VIDEO_SHARE_ENABLED = false;

// Temporarily hidden while the 3D Web Hub links are not public in production.
export const HUB_3D_LINK_SHARE_ENABLED = false;

// All iOS and Android builds, including production. Disable before public release.
export const BETA_UNLOCK_ALL = true;

export const hasPlusAccess = (hasPaidEntitlement: boolean) => hasPaidEntitlement || BETA_UNLOCK_ALL;
