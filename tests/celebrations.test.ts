import assert from 'node:assert/strict';
import test from 'node:test';

import {
  getCelebrationWorld,
  resolveDecorWorld,
  resolveStickerPackWorld,
  resolveWorldTone,
} from '../src/components/celebrations/theme-worlds';
import { DECOR_MODELS } from '../src/types/room-decor';
import {
  buildBookCelebrationPalette,
  hasScannedBookArtwork,
} from '../src/utils/book-celebration-palette';
import { STICKER_PACKS } from '../src/utils/sticker-rewards';

const HEX_RE = /^#[0-9A-F]{6}$/;

test('hasScannedBookArtwork returns true ONLY when a custom scanned face is present', () => {
  assert.equal(hasScannedBookArtwork(undefined), false);
  assert.equal(hasScannedBookArtwork({ artwork: undefined }), false);
  assert.equal(hasScannedBookArtwork({ artwork: { faces: {} } }), false);
  assert.equal(
    hasScannedBookArtwork({
      artwork: {
        faces: {
          cover: { source: 'none', version: '1' },
        },
      },
    }),
    false,
  );
  assert.equal(
    hasScannedBookArtwork({
      artwork: {
        faces: {
          cover: { source: 'custom', version: '1' }, // missing localUri and storagePath
        },
      },
    }),
    false,
  );
  assert.equal(
    hasScannedBookArtwork({
      artwork: {
        faces: {
          cover: { source: 'custom', version: '1', localUri: 'file:///cover.jpg' },
        },
      },
    }),
    true,
  );
  assert.equal(
    hasScannedBookArtwork({
      artwork: {
        faces: {
          spine: { source: 'custom', version: '2', storagePath: 'u/book/spine.jpg' },
        },
      },
    }),
    true,
  );
});

test('buildBookCelebrationPalette generates valid, distinct palettes across extreme colors and day/night modes', () => {
  const inputs = ['#000000', '#FFFFFF', '#E64D25', '#1F5C8B', '#6D7657', '#888888', undefined, 'invalid'];
  for (const hex of inputs) {
    for (const isNight of [false, true]) {
      const palette = buildBookCelebrationPalette(hex, isNight);
      assert.match(palette.primary, HEX_RE, `${String(hex)} primary`);
      assert.match(palette.accent, HEX_RE, `${String(hex)} accent`);
      assert.match(palette.stageBg, HEX_RE, `${String(hex)} stageBg`);
      assert.match(palette.stageSurface, HEX_RE, `${String(hex)} stageSurface`);
      assert.match(palette.actionBg, HEX_RE, `${String(hex)} actionBg`);
      assert.equal(palette.isDarkStage, isNight);
      assert.notEqual(palette.stageBg, palette.ink);
    }
  }
});

test('all 10 sticker packs resolve to unique dedicated thematic worlds and unknown packs fall back by genre', () => {
  const seenMotifs = new Set<string>();
  for (const pack of STICKER_PACKS.filter(pack => !pack.campaign)) {
    const world = resolveStickerPackWorld(pack.id, pack.genres);
    assert.equal(world.id, pack.id, `Expected dedicated world for ${pack.id}`);
    assert.ok(world.tagline.length > 0);
    assert.ok(resolveWorldTone(world, false).accent);
    assert.ok(resolveWorldTone(world, true).accent);
    seenMotifs.add(world.motif);
  }
  assert.equal(seenMotifs.size, STICKER_PACKS.filter(pack => !pack.campaign).length);

  // Unknown future remote pack resolves gracefully by genre
  const fallback = resolveStickerPackWorld('future-pack-scifi', ['science_fiction']);
  assert.equal(fallback.id, 'observatory');
});

test('all themed 3D room decor models and paid collections resolve to matching thematic worlds', () => {
  const themedDecor = DECOR_MODELS.filter((model) => model.cost > 0);
  assert.equal(themedDecor.length, 12);
  for (const model of themedDecor) {
    const world = resolveDecorWorld(model.collection, model.genres);
    assert.ok(world.eyebrow.length > 0, model.id);
    assert.ok(resolveWorldTone(world, false).background);
    assert.ok(resolveWorldTone(world, true).background);
  }

  assert.equal(getCelebrationWorld('observatory').motif, 'observatory');
  assert.equal(getCelebrationWorld('teahouse').motif, 'teahouse');
  assert.equal(getCelebrationWorld('botanical-plus').motif, 'botanical-plus');
});
