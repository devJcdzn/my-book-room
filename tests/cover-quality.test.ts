import assert from 'node:assert/strict';
import test from 'node:test';
import { coverSize, coverVariants, editionUpgrade, isGenericCover } from '@/src/utils/cover-quality';

const google = 'https://books.google.com/books/content?id=test&img=1&zoom=';
const open = 'https://covers.openlibrary.org/b/id/123-L.jpg?default=false';

test('quality tracks physical width and preserves the volume across fallback levels', () => {
  assert.deepEqual([128, 312, 500].map(coverSize), ['thumbnail', 'shelf', 'detail']);
  assert.deepEqual(coverVariants(google + '1', 'thumbnail'), []);
  assert.deepEqual(coverVariants(google + '1', 'shelf'), [google + '2']);
  assert.deepEqual(coverVariants(google + '1', 'detail'), [google + '3', google + '2']);
  assert.deepEqual(coverVariants(google + '2', 'detail'), [google + '3']);
  assert.deepEqual(coverVariants(google + '3', 'detail'), []);
  const medium = open.replace('-L', '-M');
  assert.deepEqual(coverVariants(open, 'thumbnail'), [medium]);
  assert.deepEqual(coverVariants(medium, 'shelf'), [open]);
});

test('local scans and unrelated hosts never get rewritten', () => {
  for (const url of ['file:///scan.jpg', 'https://example.com/cover.jpg?token=1', google.replace('.com/', '.com.evil/') + '1']) {
    assert.deepEqual(coverVariants(url, 'detail'), []);
  }
});

test('rejects generic Google responses for both larger sizes without discarding ordinary PNGs', () => {
  const header = new Uint8Array(24);
  header.set([137, 80, 78, 71]);
  const bytes = new DataView(header.buffer);
  for (const [width, height] of [[300, 391], [575, 750]]) {
    bytes.setUint32(16, width);
    bytes.setUint32(20, height);
    assert.equal(isGenericCover(header), true);
    bytes.setUint32(20, width * 1.5);
    assert.equal(isGenericCover(header), false);
  }
  assert.equal(isGenericCover(new Uint8Array(0)), true);
});

test('only small catalog covers can request a larger image by edition', () => {
  const isbn = 'https://covers.openlibrary.org/b/isbn/9780140328721-M.jpg?default=false';
  assert.equal(editionUpgrade(google + '1', 128, isbn), isbn.replace('-M', '-L'));
  assert.equal(editionUpgrade(google + '3', 500, isbn), undefined);
  assert.equal(editionUpgrade('file:///scan.jpg', 120, isbn), undefined);
  assert.equal(editionUpgrade(isbn, 120, isbn), undefined);
  assert.equal(editionUpgrade(open, 100), undefined);
});
