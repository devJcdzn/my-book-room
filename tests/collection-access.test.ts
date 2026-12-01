import assert from 'node:assert/strict';
import test from 'node:test';
import { IAP_ENABLED } from '../src/config/features';
import {
  EMPTY_PLUS_DETAILS,
  PLUS_ENTITLEMENT,
  accessibleRoomLayout,
  lockedCollection,
  newlyUnlockedCollections,
  ownedCollections,
  plusSubscriptionDetails,
  useCollectionPurchases,
} from '../src/services/collection-access';
import { ROOM_COLOR_CATEGORIES } from '../src/types/room-customization';
import { createDefaultRoomLayout, normalizeRoomLayout } from '../src/types/room-layout';
import { useRoomEditor } from '../src/store/room-editor-store';

test('only the two paid collections lock, including all models, palettes and object colors', () => {
  for (const collection of ['observatory', 'teahouse']) {
    for (const category of ['desk', 'seat', 'bookcase', 'lamp', 'window', 'frame', 'rug', 'pillow']) {
      assert.equal(lockedCollection(`${collection}-${category}`, [], true), collection);
    }
    for (const color of ROOM_COLOR_CATEGORIES.find(category => category.id === collection)!.colors) {
      assert.equal(lockedCollection(color, [], true), collection);
    }
    assert.equal(lockedCollection(`${collection}-floor`, [], true), collection);
    assert.equal(lockedCollection(`${collection}-wall`, [], true), collection);
    assert.equal(lockedCollection(collection, [collection], true), null);
    assert.equal(lockedCollection(collection, [], false), null);
  }
  for (const id of ['isometric-desk', 'botanic-desk', 'atelier-seat', 'library-window', '#778DAF']) {
    assert.equal(lockedCollection(id, [], true), null);
  }
  assert.equal(lockedCollection('teahouse', ['observatory'], true), 'teahouse');
});

test('saved paid choices are hidden without access, restored with access, and never overwritten', () => {
  const layout = createDefaultRoomLayout();
  const desk = layout.pieces.find(piece => piece.category === 'desk')!;
  desk.modelId = 'observatory-desk';
  desk.color = '#34465E';
  const snapshot = JSON.stringify(layout);
  const locked = accessibleRoomLayout(layout, [], true);
  assert.equal(locked.pieces.find(piece => piece.id === desk.id)?.modelId, 'isometric-desk');
  assert.equal(locked.pieces.find(piece => piece.id === desk.id)?.color, undefined);
  assert.equal(JSON.stringify(layout), snapshot);
  assert.deepEqual(accessibleRoomLayout(layout, ['observatory'], true), layout);
  assert.equal(accessibleRoomLayout(layout, [], false), layout);
  assert.deepEqual(accessibleRoomLayout(layout, [], true), locked);
});

test('editor rejects locked changes and accepts only the owned collection', { skip: !IAP_ENABLED }, () => {
  const editor = useRoomEditor.getState();
  const layout = createDefaultRoomLayout();
  const desk = layout.pieces.find(piece => piece.category === 'desk')!;
  useCollectionPurchases.setState({ owned: [], ready: true });
  editor.begin(layout, { wallPaletteId: 'mist-blue', floorPaletteId: 'ash-wood', rugPaletteId: 'soft-slate', catId: 'catnap-orange' });
  assert.equal(editor.update({ ...desk, modelId: 'observatory-desk' }), false);
  assert.equal(editor.update({ ...desk, color: '#8C9275' }), false);
  assert.equal(editor.add({ ...desk, id: 'paid-copy', modelId: 'teahouse-desk' }), false);
  editor.setAppearance({ wallPaletteId: 'teahouse-sand' });
  assert.equal(useRoomEditor.getState().appearance?.wallPaletteId, 'teahouse-sand');
  editor.setAppearance({ floorPaletteId: 'teahouse-wood' });
  assert.equal(useRoomEditor.getState().appearance?.floorPaletteId, 'teahouse-wood');
  editor.setWallFinish('teahouse');
  assert.equal(useRoomEditor.getState().draft?.wallFinish, undefined);
  useCollectionPurchases.setState({ owned: ['observatory'] });
  assert.equal(editor.update({ ...desk, modelId: 'observatory-desk' }), true);
  assert.equal(editor.update({ ...desk, modelId: 'teahouse-desk' }), false);
  editor.setAppearance({ wallPaletteId: 'observatory-blue' });
  assert.equal(useRoomEditor.getState().appearance?.wallPaletteId, 'observatory-blue');
  useCollectionPurchases.setState({ owned: [] });
  assert.equal(editor.update({ ...desk, modelId: 'observatory-desk' }), false);
  editor.close();
});


test('access comes only from each active collection entitlement, never Plus or another product', () => {
  assert.deepEqual(ownedCollections({ entitlements: { active: {} } }), []);
  assert.deepEqual(ownedCollections({ entitlements: { active: { 'Nookly Pro': { isActive: true } } } }), []);
  assert.deepEqual(ownedCollections({ entitlements: { active: { 'nookly.collection.observatory': { isActive: true }, 'nookly.collection.teahouse': { isActive: false } } } }), ['observatory']);
  assert.deepEqual(ownedCollections({ entitlements: { active: { 'nookly.collection.observatory': { isActive: true }, 'nookly.collection.teahouse': { isActive: true } } } }), ['observatory', 'teahouse']);
});

test('unlock celebration includes only newly confirmed collections', () => {
  assert.deepEqual(newlyUnlockedCollections([], []), []);
  assert.deepEqual(newlyUnlockedCollections(['observatory'], ['observatory']), []);
  assert.deepEqual(newlyUnlockedCollections([], ['observatory']), ['observatory']);
  assert.deepEqual(newlyUnlockedCollections(['observatory'], ['observatory', 'teahouse']), ['teahouse']);
  assert.deepEqual(newlyUnlockedCollections(['observatory'], []), []);
});


test('wall finish survives normalization and respects collection access without changing the saved choice', () => {
  const legacy = createDefaultRoomLayout();
  assert.equal(normalizeRoomLayout(legacy).wallFinish, undefined);
  for (const wallFinish of ['observatory', 'teahouse'] as const) {
    const layout = { ...legacy, wallFinish };
    assert.equal(normalizeRoomLayout(JSON.parse(JSON.stringify(layout))).wallFinish, wallFinish);
    assert.equal(accessibleRoomLayout(layout, [], true).wallFinish, undefined);
    assert.equal(accessibleRoomLayout(layout, [wallFinish], true).wallFinish, wallFinish);
    assert.equal(accessibleRoomLayout(layout, [], false).wallFinish, wallFinish);
    assert.equal(layout.wallFinish, wallFinish);
  }
});

test('wall finishes participate in editor undo and redo', () => {
  const editor = useRoomEditor.getState();
  editor.begin(createDefaultRoomLayout());
  try {
    editor.setWallFinish('botanic');
    assert.equal(useRoomEditor.getState().draft?.wallFinish, 'botanic');
    editor.undo();
    assert.equal(useRoomEditor.getState().draft?.wallFinish, undefined);
    editor.redo();
    assert.equal(useRoomEditor.getState().draft?.wallFinish, 'botanic');
  } finally {
    editor.close();
  }
});

test('plusSubscriptionDetails classifies active, trial, canceling, grace period and expired plans accurately', () => {
  assert.deepEqual(plusSubscriptionDetails({ entitlements: { active: {}, all: {} } }), EMPTY_PLUS_DETAILS);

  const activeAnnual = plusSubscriptionDetails({
    managementURL: 'https://apps.apple.com/account/subscriptions',
    entitlements: {
      active: {
        [PLUS_ENTITLEMENT]: {
          isActive: true,
          willRenew: true,
          periodType: 'TRIAL',
          store: 'APP_STORE',
          isSandbox: true,
          expirationDate: '2027-01-10T00:00:00Z',
          productIdentifier: 'nookly_pro_yearly',
          ownershipType: 'PURCHASED',
        },
      },
    },
  });
  assert.equal(activeAnnual.status, 'active');
  assert.equal(activeAnnual.plan, 'annual');
  assert.equal(activeAnnual.periodType, 'trial');
  assert.equal(activeAnnual.willRenew, true);
  assert.equal(activeAnnual.isSandbox, true);
  assert.equal(activeAnnual.managementURL, 'https://apps.apple.com/account/subscriptions');

  const cancelingMonthly = plusSubscriptionDetails({
    entitlements: {
      active: {
        [PLUS_ENTITLEMENT]: {
          isActive: true,
          willRenew: false,
          unsubscribeDetectedAt: '2026-11-24T12:00:00Z',
          expirationDate: '2026-12-24T12:00:00Z',
          productIdentifier: 'nookly_pro_montly',
          store: 'TEST_STORE',
        },
      },
    },
  });
  assert.equal(cancelingMonthly.status, 'canceling');
  assert.equal(cancelingMonthly.plan, 'monthly');
  assert.equal(cancelingMonthly.willRenew, false);

  const gracePeriod = plusSubscriptionDetails({
    entitlements: {
      active: {
        [PLUS_ENTITLEMENT]: {
          isActive: true,
          willRenew: true,
          billingIssueDetectedAt: '2026-11-24T10:00:00Z',
          expirationDate: '2026-11-30T10:00:00Z',
          productIdentifier: 'nookly_pro',
          store: 'PLAY_STORE',
        },
      },
    },
  });
  assert.equal(gracePeriod.status, 'grace_period');
  assert.equal(gracePeriod.plan, 'monthly');

  const expired = plusSubscriptionDetails({
    entitlements: {
      active: {},
      all: {
        [PLUS_ENTITLEMENT]: {
          isActive: false,
          willRenew: false,
          expirationDate: '2026-10-01T00:00:00Z',
          productIdentifier: 'nookly_pro_yearly',
          store: 'APP_STORE',
        },
      },
    },
  });
  assert.equal(expired.status, 'expired');
  assert.equal(expired.willRenew, false);
});
