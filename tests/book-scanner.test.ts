import assert from 'node:assert/strict';
import test from 'node:test';

import { bookThickness, editionThickness, normalizeBookArtwork, normalizeAsin, bookFaces, spineMeetsResolution } from '../src/types/book-artwork';
import { scanIdentifiers } from '../src/utils/book-scan-identifiers';
import { cloudBookTextures, commitBookTextures, hasPendingBookTextures } from '../src/utils/book-texture-state';
import type { Book } from '../src/types/book';

test('detecta ISBN válido e conserva ASIN separado de texto incerto', () => {
  assert.deepEqual(scanIdentifiers(['ISBN 978-0-14-032872-1', 'ASIN B0ABC12345']), { isbn: '9780140328721', asin: 'B0ABC12345' });
  assert.equal(scanIdentifiers(['9780140328722']).isbn, undefined);
  assert.equal(scanIdentifiers(['ASIN 0140328726']).isbn, '0140328726');
  assert.equal(scanIdentifiers(['https://www.amazon.com.br/dp/B0ABC12345']).asin, 'B0ABC12345');
  assert.equal(normalizeAsin(' b0abc12345 '), 'B0ABC12345');
});

test('texturas opcionais persistem por face e snapshots não expõem caminhos locais', () => {
  assert.equal(normalizeBookArtwork({ faces: {} }), undefined);
  const photo = { source: 'custom' as const, version: 'first', localUri: 'file:///offline.jpg', pending: true };
  const path = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/first.jpg';
  for (const face of bookFaces) {
    const local = { id: 'book', artwork: { faces: { [face]: photo } } } as Book;
    const uploaded = { ...local, artwork: { faces: { [face]: { ...photo, storagePath: path, pending: false } } } };
    assert.ok(hasPendingBookTextures([local]));
    const cloud = cloudBookTextures(uploaded);
    assert.equal(cloud.artwork?.faces[face]?.localUri, undefined);
    assert.equal(normalizeBookArtwork(cloud.artwork)?.faces[face]?.storagePath, path);
    assert.equal(commitBookTextures([local], [uploaded])[0].artwork?.faces[face]?.pending, false);
    const replacement = { ...local, artwork: { faces: { [face]: { ...photo, version: 'second' } } } };
    assert.equal(commitBookTextures([replacement], [uploaded])[0], replacement);
  }
});

test('a lombada exige resolução suficiente nos dois eixos', () => {
  assert.equal(spineMeetsResolution(150, 1600), true);
  assert.equal(spineMeetsResolution(149, 2000), false);
  assert.equal(spineMeetsResolution(200, 1599), false);
});

test('espessura usa a proporção da edição ou a estimativa por páginas', () => {
  assert.equal(bookThickness(300), 16 / 210);
  assert.equal(bookThickness(0), bookThickness(240));
  assert.equal(editionThickness('14 × 1,6 × 21 cm'), 1.6 / 21);
  assert.equal(editionThickness('8 x 5 x 0.5 inches'), 0.5 / 8);
  assert.equal(editionThickness('21 x 14'), undefined);
  assert.equal(editionThickness('0 x 2 x 5'), undefined);
});
