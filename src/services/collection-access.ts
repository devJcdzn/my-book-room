import { roomSupportSurfaces, validSupportedPiece } from '@/src/types/room-supports';
import { create } from 'zustand';
import { COLLECTION_IAP_ENABLED } from '@/src/config/features';
import { ROOM_COLOR_CATEGORIES } from '@/src/types/room-customization';
import type { RoomLayout, RoomPiece } from '@/src/types/room-layout';
import type { PlusFeature } from '@/src/utils/plus-paywall';

// RevenueCat identifier (immutable), not the display name. The dashboard entitlement
// is identified as "Nookly Pro" and merely displayed as "nookly_plus".
export const PLUS_ENTITLEMENT = 'Nookly Pro';
export const PLUS_OFFERING = 'nookly_pro_montly';

export const PAID_COLLECTIONS = {
  observatory: { name: 'Observatório', offering: 'nookly.collection.observatory', entitlement: 'nookly.collection.observatory' },
  teahouse: { name: 'Casa de Chá', offering: 'nookly.collection.teahouse', entitlement: 'nookly.collection.teahouse' },
} as const;
export type PaidCollection = keyof typeof PAID_COLLECTIONS;

export type PlusSubscriptionStatus = 'none' | 'active' | 'canceling' | 'grace_period' | 'expired';
export type PlusPlanPeriod = 'annual' | 'monthly' | 'lifetime' | 'unknown';

export type PlusSubscriptionDetails = {
  status: PlusSubscriptionStatus;
  plan: PlusPlanPeriod;
  periodType: 'trial' | 'intro' | 'prepaid' | 'normal';
  store: string | null;
  isSandbox: boolean;
  willRenew: boolean;
  expirationDate: string | null;
  latestPurchaseDate: string | null;
  unsubscribeDetectedAt: string | null;
  billingIssueDetectedAt: string | null;
  ownershipType: 'PURCHASED' | 'FAMILY_SHARED' | 'UNKNOWN';
  productIdentifier: string | null;
  managementURL: string | null;
};

export const EMPTY_PLUS_DETAILS: PlusSubscriptionDetails = {
  status: 'none',
  plan: 'unknown',
  periodType: 'normal',
  store: null,
  isSandbox: false,
  willRenew: false,
  expirationDate: null,
  latestPurchaseDate: null,
  unsubscribeDetectedAt: null,
  billingIssueDetectedAt: null,
  ownershipType: 'UNKNOWN',
  productIdentifier: null,
  managementURL: null,
};

type RawEntitlement = {
  isActive: boolean;
  willRenew?: boolean;
  periodType?: string;
  store?: string;
  isSandbox?: boolean;
  expirationDate?: string | null;
  latestPurchaseDate?: string | null;
  unsubscribeDetectedAt?: string | null;
  billingIssueDetectedAt?: string | null;
  ownershipType?: string;
  productIdentifier?: string;
  productPlanIdentifier?: string | null;
};

type RawSubscription = {
  periodType?: string;
  billingIssuesDetectedAt?: string | null;
  unsubscribeDetectedAt?: string | null;
  managementURL?: string | null;
  willRenew?: boolean;
};

export function plusSubscriptionDetails(info: {
  entitlements?: {
    active?: Record<string, RawEntitlement>;
    all?: Record<string, RawEntitlement>;
  };
  subscriptionsByProductIdentifier?: Record<string, RawSubscription>;
  managementURL?: string | null;
}): PlusSubscriptionDetails {
  const entitlement = info.entitlements?.active?.[PLUS_ENTITLEMENT] ?? info.entitlements?.all?.[PLUS_ENTITLEMENT];
  if (!entitlement) return EMPTY_PLUS_DETAILS;
  const sub = entitlement.productIdentifier
    ? info.subscriptionsByProductIdentifier?.[entitlement.productIdentifier]
    : undefined;
  const productKey = `${entitlement.productIdentifier ?? ''} ${entitlement.productPlanIdentifier ?? ''}`.toLowerCase();
  const plan: PlusPlanPeriod = entitlement.expirationDate === null && entitlement.isActive
    ? 'lifetime'
    : /annual|year|yearly|anual|1y/.test(productKey)
      ? 'annual'
      : /month|monthly|montly|mensal|1m|^nookly_pro(\s|$)/.test(productKey)
        ? 'monthly'
        : 'unknown';
  const unsubscribeDetectedAt = entitlement.unsubscribeDetectedAt ?? sub?.unsubscribeDetectedAt ?? null;
  const billingIssueDetectedAt = entitlement.billingIssueDetectedAt ?? sub?.billingIssuesDetectedAt ?? null;
  const willRenew = entitlement.isActive
    ? plan === 'lifetime' || (entitlement.willRenew !== false && sub?.willRenew !== false && !unsubscribeDetectedAt)
    : false;
  const status: PlusSubscriptionStatus = !entitlement.isActive
    ? 'expired'
    : billingIssueDetectedAt
      ? 'grace_period'
      : !willRenew && plan !== 'lifetime'
        ? 'canceling'
        : 'active';
  const rawPeriod = (entitlement.periodType ?? sub?.periodType ?? 'normal').toLowerCase();
  const periodType = rawPeriod === 'trial' || rawPeriod === 'intro' || rawPeriod === 'prepaid' ? rawPeriod : 'normal';
  const ownershipType = entitlement.ownershipType === 'PURCHASED' || entitlement.ownershipType === 'FAMILY_SHARED'
    ? entitlement.ownershipType
    : 'UNKNOWN';

  return {
    status,
    plan,
    periodType,
    store: entitlement.store ?? null,
    isSandbox: Boolean(entitlement.isSandbox),
    willRenew,
    expirationDate: entitlement.expirationDate ?? null,
    latestPurchaseDate: entitlement.latestPurchaseDate ?? null,
    unsubscribeDetectedAt,
    billingIssueDetectedAt,
    ownershipType,
    productIdentifier: entitlement.productIdentifier ?? null,
    managementURL: sub?.managementURL ?? info.managementURL ?? null,
  };
}

export const useCollectionPurchases = create<{
  owned: PaidCollection[];
  plus: boolean;
  plusDetails: PlusSubscriptionDetails;
  ready: boolean;
  checked: boolean;
  busy: boolean;
  unlocked: PaidCollection[];
  plusCelebration: { active: boolean; feature?: PlusFeature | null };
}>(() => ({
  owned: [],
  plus: false,
  plusDetails: EMPTY_PLUS_DETAILS,
  ready: false,
  checked: false,
  busy: false,
  unlocked: [],
  plusCelebration: { active: false },
}));

export function newlyUnlockedCollections(before: readonly PaidCollection[], after: readonly PaidCollection[]): PaidCollection[] {
  return after.filter(collection => !before.includes(collection));
}

export function ownedCollections(info: { entitlements: { active: Record<string, { isActive: boolean }> } }): PaidCollection[] {
  return (Object.keys(PAID_COLLECTIONS) as PaidCollection[]).filter(id => info.entitlements.active[PAID_COLLECTIONS[id].entitlement]?.isActive === true);
}

export function lockedCollection(id: string | undefined, owned: readonly string[], enabled = COLLECTION_IAP_ENABLED): PaidCollection | null {
  if (!enabled || !id) return null;
  return (Object.keys(PAID_COLLECTIONS) as PaidCollection[]).find(collection =>
    !owned.includes(collection) && (id === collection || id.startsWith(`${collection}-`) ||
      ROOM_COLOR_CATEGORIES.find(category => category.id === collection)?.colors.some(color => color.toLowerCase() === id.toLowerCase()))) ?? null;
}

export function accessibleRoomPiece(piece: RoomPiece, owned: readonly string[], enabled = COLLECTION_IAP_ENABLED): RoomPiece {
  const modelLocked = lockedCollection(piece.modelId, owned, enabled);
  const colorLocked = lockedCollection(piece.color, owned, enabled);
  return modelLocked || colorLocked ? { ...piece,
    ...(modelLocked ? { modelId: `isometric-${piece.category}`, finish: 'original' as const } : {}),
    color: modelLocked || colorLocked ? undefined : piece.color,
  } : piece;
}

// Resolve for display only: keep saved choices available after purchase or restore.
export function accessibleRoomLayout(layout: RoomLayout, owned: readonly string[], enabled = COLLECTION_IAP_ENABLED): RoomLayout {
  if (!enabled) return layout;
  const displayed = layout.pieces.map(piece => accessibleRoomPiece(piece, owned, enabled));
  const pieces = displayed.map(piece => {
    if (!piece.supportId) return piece;
    const parent = displayed.find(p => p.id === piece.supportId);
    const area = parent && roomSupportSurfaces(parent).find(s => s.id === piece.supportSurfaceId);
    return area ? { ...piece, position: [piece.position[0], area.height, piece.position[2]] as RoomPiece['position'] } : piece;
  });
  return { ...layout, ...(lockedCollection(layout.wallFinish, owned, enabled) ? { wallFinish: undefined } : {}), pieces: pieces.filter(piece => !piece.supportId || validSupportedPiece(piece, pieces)) };
}
