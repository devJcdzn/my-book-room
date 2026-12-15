import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildPublicSharedRoomPayload,
  communityLibrarySource,
  catalogCover,
  getSharedRoomUrl,
  sanitizePublicCoverUrl,
  type SharedRoomSourceState,
} from '@/src/services/shared-room-hub';
import { LIBRARY_THEME_PRESETS } from '@/src/library-palette';
import { createDefaultRoomLayout } from '@/src/types/room-layout';

function createSampleSourceState(): SharedRoomSourceState {
  const layout = createDefaultRoomLayout();
  layout.pieces.push({
    id: 'frame-personal',
    category: 'frame',
    modelId: 'frame',
    finish: 'oak',
    surface: 'back-wall',
    position: [0, 1.5, -3.5],
    rotation: 0,
    photoUri: 'file:///private/user-photo.jpg',
    photo: { source: 'custom', version: 'v1', storagePath: 'user-1/private.jpg' },
  });

  return {
    profile: { name: 'Clara Mendes' },
    books: [
      {
        id: 'local-1',
        source: 'open-library',
        title: 'Dom Casmurro',
        author: 'Machado de Assis',
        totalPages: 256,
        currentPage: 112,
        status: 'reading',
        coverColor: '#657457',
        coverUrl: 'https://covers.openlibrary.org/b/id/10558903-L.jpg',
        notes: 'Nota privada que nunca pode vazar',
        readingEntries: [
          {
            id: 'entry-1',
            text: 'Entrada secreta do diário',
            createdAt: '2026-12-01T12:00:00.000Z',
            isFavorite: true,
          },
        ],
      },
      {
        id: 'local-2',
        source: 'manual',
        title: 'Livro com capa local',
        author: 'Autor Local',
        totalPages: 180,
        currentPage: 180,
        status: 'completed',
        coverColor: '#92616B',
        coverUrl: 'file:///var/mobile/private-cover.jpg',
      },
    ],
    deskBookIds: ['local-1'],
    favoriteBookIds: ['local-1'],
    activeBookId: 'local-1',
    roomLayout: {
      ...layout,
      wallFinish: 'botanic',
      legacyPhoto: { source: 'custom', version: 'v1', storagePath: 'user-1/legacy.jpg' },
    },
    wallPaletteId: 'botanic-sage',
    floorPaletteId: 'golden-oak',
    rugPaletteId: 'warm-oat',
    bookcasePaletteId: 'walnut',
    leftWallWindowStyle: 'classic',
    leftWallFrameColor: 'walnut',
    pictureFrameStyleId: 'oak',
    catId: 'ginger',
    ambienceMode: 'auto',
    isLampOn: true,
    libraryName: 'Estante da Clara',
    libraryBackgroundId: 'paper',
    libraryShelfStyleId: 'walnut',
    libraryWallpaperId: 'solid',
    libraryFairyLights: true,
    libraryLightsOn: true,
    libraryShelfProps: ['plant', 'mug', 'cat'],
  };
}

test('sanitizes public payload: strips private notes, reading entries, local photos, and non-Open-Library covers', () => {
  const payload = buildPublicSharedRoomPayload(createSampleSourceState(), {
    handle: '@Clara_Leituras',
    isListed: true,
    includeProgress: true,
  });

  assert.equal(payload.displayName, 'Clara Mendes');
  assert.equal(payload.libraryName, 'Estante da Clara');
  assert.equal(payload.themeId, 'botanic');
  assert.equal(payload.bookCount, 2);
  assert.equal(payload.readingCount, 1);
  assert.equal(payload.completedCount, 1);
  assert.equal(payload.isListed, true);
  assert.equal(payload.includeProgress, true);

  const serialized = JSON.stringify(payload.snapshot);
  assert.equal(serialized.includes('Nota privada'), false);
  assert.equal(serialized.includes('Entrada secreta'), false);
  assert.equal(serialized.includes('private/user-photo.jpg'), false);
  assert.equal(serialized.includes('user-1/legacy.jpg'), false);
  assert.equal(serialized.includes('private-cover.jpg'), false);

  assert.equal(payload.snapshot.publicProfile.handle, 'clara_leituras');
  assert.equal(
    payload.snapshot.displayedBooks[0].coverUrl,
    'https://covers.openlibrary.org/b/id/10558903-L.jpg?default=false',
  );
  assert.equal(payload.snapshot.displayedBooks[0].status, 'reading');
  assert.equal(payload.snapshot.displayedBooks[0].currentPage, 112);
  assert.equal(payload.snapshot.displayedBooks[1].coverUrl, undefined);
  assert.equal(payload.snapshot.displayedBooks[1].status, 'finished');
  assert.deepEqual(payload.snapshot.deskBookIds, ['book-1']);
});

test('omits reading status and progress when includeProgress is false', () => {
  const payload = buildPublicSharedRoomPayload(createSampleSourceState(), {
    handle: 'clara',
    isListed: false,
    includeProgress: false,
  });

  for (const book of payload.snapshot.displayedBooks) {
    assert.equal(book.status, undefined);
    assert.equal(book.currentPage, undefined);
  }
});

test('community covers survive a cold cache without exposing arbitrary URLs', () => {
  const coverUrl = 'https://books.google.com/books/content?id=Volume_1&img=1&edge=curl&source=gbs_api';
  const canonical = 'https://books.google.com/books/content?id=Volume_1&printsec=frontcover&img=1&zoom=1';
  assert.equal(catalogCover({ coverUrl }), canonical);
  assert.equal(sanitizePublicCoverUrl(canonical), canonical);
  assert.equal(catalogCover({ coverUrl: 'file:///local.jpg', coverId: 128 }), 'https://covers.openlibrary.org/b/id/128-L.jpg?default=false');
  assert.equal(catalogCover({ isbn: '978-0-140-44926-6' }), 'https://covers.openlibrary.org/b/isbn/9780140449266-M.jpg?default=false');
  assert.equal(catalogCover({ openLibraryEditionKey: '/books/OL123M' }), 'https://covers.openlibrary.org/b/olid/OL123M-M.jpg?default=false');
  assert.equal(sanitizePublicCoverUrl('https://books.google.com/redirect?id=a'), undefined);
  assert.equal(sanitizePublicCoverUrl('https://books.google.com.evil.example/books/content?id=a'), undefined);
});

test('sanitizePublicCoverUrl validates Open Library HTTPS URLs and builds URL from coverId', () => {
  assert.equal(
    sanitizePublicCoverUrl('https://covers.openlibrary.org/b/isbn/9780140449266-L.jpg'),
    'https://covers.openlibrary.org/b/isbn/9780140449266-L.jpg?default=false',
  );
  assert.equal(
    sanitizePublicCoverUrl(undefined, 12345),
    'https://covers.openlibrary.org/b/id/12345-L.jpg?default=false',
  );
  assert.equal(sanitizePublicCoverUrl('https://evil.example.com/a.jpg'), undefined);
  assert.equal(sanitizePublicCoverUrl('file:///etc/passwd'), undefined);
});

test('getSharedRoomUrl formats canonical handle URL', () => {
  assert.equal(getSharedRoomUrl('@Jean_Lopes'), 'https://hub.nooklyapp.site/@jean_lopes');
});

test('a biblioteca pública usa favoritos reais, sem incluir outros destaques ou livros da mesa', () => {
  const source = createSampleSourceState();
  source.books[1].isFavorite = true;
  const selected = communityLibrarySource(source, 'favorites', true);
  assert.deepEqual(selected.books.map(book => book.id), ['local-2']);
  assert.deepEqual(selected.favoriteBookIds, []);
  assert.deepEqual(selected.deskBookIds, []);
  const payload = buildPublicSharedRoomPayload(selected, { isListed: true, includeProgress: true });
  assert.equal(payload.libraryName, 'Favoritos');
  assert.equal(payload.bookCount, 1);
  assert.ok(!JSON.stringify(payload).includes('Dom Casmurro'));
  assert.equal(communityLibrarySource(source, 'main', true).books.length, 2);
  assert.equal(communityLibrarySource(source, 'favorites', false).books.length, 0);
  source.books[1].isFavorite = false;
  assert.equal(communityLibrarySource(source, 'favorites', true).books.length, 0);
  const withWant = {
    ...source,
    books: [
      ...source.books,
      {
        id: 'local-want',
        source: 'manual' as const,
        title: 'Na lista',
        author: 'Autora',
        totalPages: 120,
        currentPage: 0,
        status: 'want-to-read' as const,
        coverColor: '#536149',
      },
    ],
  };
  assert.deepEqual(communityLibrarySource(withWant, 'main', true).books.map((b) => b.id), ['local-1', 'local-2']);
});

test('Favoritos usa a própria personalização sem alterar a biblioteca padrão', () => {
  const source = createSampleSourceState();
  const preset = LIBRARY_THEME_PRESETS[0];
  const favorites = {
    appearance: { ...preset, themePresetId: preset.id },
    rows: [],
    placements: {},
  };
  const selected = communityLibrarySource({ ...source, collections: { favorites } }, 'favorites', true);
  assert.equal(selected.libraryWallpaperId, preset.wallpaperId);
  assert.equal(selected.libraryShelfStyleId, preset.shelfStyleId);
  assert.equal(selected.libraryFairyLights, preset.fairyLights);
  assert.equal(source.libraryName, 'Estante da Clara');
  assert.equal(source.libraryWallpaperId, 'solid');
});

test('visits show coat, scale and cushion without disclosing the private name', () => {
  const state = createSampleSourceState();
  state.catId = 'cocoa';
  state.pet = { name: 'NomePrivado', personality: 'sleepy', presence: 'bold' };
  state.roomLayout!.pieces.find(piece => piece.category === 'pillow')!.color = '#879675';
  const { snapshot } = buildPublicSharedRoomPayload(state, { isListed: true, includeProgress: true });
  assert.equal(snapshot.roomAppearance.catId, 'cocoa');
  assert.equal(snapshot.roomAppearance.petPresence, 'bold');
  assert.ok(JSON.stringify(snapshot).includes('#879675'));
  assert.ok(!JSON.stringify(snapshot).includes('NomePrivado'));
});
