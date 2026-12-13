import assert from 'node:assert/strict';
import test from 'node:test';

import { cleanAuthorBio, formatAuthorLifespan, getAuthorInitials } from '../src/utils/author-bio';

test('cleanAuthorBio remove marcações markdown e rodapés da Open Library', () => {
  const raw =
    'American author of young adult literature, whose works include *The Hunger Games* trilogy and **The Underland Chronicles** [series](https://example.com) [1].\n\nFrom Wikipedia, the free encyclopedia.\n[1]: https://example.com';
  assert.equal(
    cleanAuthorBio(raw),
    'American author of young adult literature, whose works include The Hunger Games trilogy and The Underland Chronicles series .'.replace(' .', '.'),
  );
  assert.equal(cleanAuthorBio('   '), undefined);
  assert.equal(cleanAuthorBio(undefined), undefined);
});

test('formatAuthorLifespan e getAuthorInitials formatam metadados editoriais do autor', () => {
  assert.equal(formatAuthorLifespan('10 August 1962'), 'Nasc. 1962');
  assert.equal(formatAuthorLifespan('3 January 1892', '2 September 1973'), '1892 – 1973');
  assert.equal(formatAuthorLifespan(undefined, undefined), undefined);

  assert.equal(getAuthorInitials('Suzanne Collins'), 'SC');
  assert.equal(getAuthorInitials('J. R. R. Tolkien'), 'JT');
  assert.equal(getAuthorInitials('Homero'), 'HO');
});
