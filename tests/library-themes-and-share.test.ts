import { christmasRedemption } from '../src/utils/christmas-rewards';
import { resolveLibraryAppearanceSettings } from '../src/hooks/use-library-appearance';
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  getLibrarySheetContrast,
  getLibraryThemePreset,
  getReadableForeground,
  getWallpaperEffectLabel,
  isHexDark,
  LIBRARY_PALETTES,
  MAX_SHELF_PROPS,
  SHELF_PROPS,
  SHELF_PROP_DIMENSIONS,
  shelfPropSlotWidth,
  resolveActiveLibraryPalette,
  resolveLibraryAmbience,
} from '../src/library-palette';
import { createCloudLibrarySnapshot, normalizeCloudLibrarySnapshot } from '../src/services/library-sync';
import {
  computeRowOccupiedWidth,
  buildAllShelfRows,
  buildShelfRowItems,
  estimateShelfBookWidth,
  shelfEdgeDelta,
  maxPropsForShelfBooks,
  SHELF_COVER_HEIGHT,
  SHELF_COVER_WIDTH,
  SHELF_MIN_SPINE_WIDTH,
  SHELF_SPINE_HEIGHT,
} from '../src/services/shelf-order';
import {
  layoutRealLibraryShareShelves,
  layoutShareShelves,
  selectLibraryShareBooks,
} from '../src/services/share-library';
import {
  arrangeShelves,
  collectionShelves,
  mainLibraryBooks,
  saveCollection,
  DEFAULT_LIBRARY_NAME,
  getCurrentLibrarySnapshot,
  isDefaultLibrarySnapshot,
  LIBRARY_NAME_MAX_LENGTH,
  normalizeLibraryName,
  normalizePersistedState,
  useLibraryStore,
} from '../src/store/library-store';
import type { Book } from '../src/types/book';

const sampleBook = (overrides: Partial<Book> & { id: string; title: string }): Book => ({
  source: 'manual',
  author: 'Autora',
  coverColor: '#536149',
  totalPages: 240,
  currentPage: 40,
  status: 'reading',
  shelfId: 'reading-default',
  ...overrides,
});

test('temas claros permanecem claros à noite quando desbloqueados (fixed) e adaptam quando auto', () => {
  const unlockedAtNight = resolveActiveLibraryPalette('wool', 'night', { adaptMode: 'fixed' });
  assert.equal(unlockedAtNight.isDarkSurface, false);
  assert.equal(unlockedAtNight.sceneAmbience, 'night');

  const autoAtNight = resolveActiveLibraryPalette('wool', 'night', { adaptMode: 'auto' });
  assert.equal(autoAtNight.isDarkSurface, true);

  const darkDuringDay = resolveActiveLibraryPalette('midnight', 'day', { adaptMode: 'fixed' });
  assert.equal(darkDuringDay.isDarkSurface, true);
  assert.equal(darkDuringDay.sceneAmbience, 'day');
});

test('clima independente da biblioteca sobrescreve o modo global e ajusta o rótulo solar/lunar', () => {
  assert.equal(resolveLibraryAmbience('day', 'auto'), 'day');
  assert.equal(resolveLibraryAmbience('day', 'night'), 'night');
  assert.equal(resolveLibraryAmbience('night', 'sunset'), 'sunset');

  const overridden = resolveActiveLibraryPalette('paper', 'night', {
    adaptMode: 'fixed',
    lightingMode: 'sunset',
  });
  assert.equal(overridden.sceneAmbience, 'sunset');
  assert.equal(overridden.isDarkSurface, false);

  assert.equal(getWallpaperEffectLabel('sunbeam', 'day'), 'Luz solar');
  assert.equal(getWallpaperEffectLabel('sunbeam', 'sunset'), 'Luz do ocaso');
  assert.equal(getWallpaperEffectLabel('sunbeam', 'night'), 'Luz lunar');
});

test('normalização e backup preservam configurações de iluminação, luzinhas, mimos e legado fairylights', () => {
  const legacyFairy = normalizePersistedState({
    libraryBackgroundId: 'wool',
    libraryWallpaperId: 'fairylights',
    libraryShelfProps: ['candle', 'invalid-prop', 'unknown', 'plant', 'candle', 'lamp', 'mug'],
  });
  assert.equal(legacyFairy.libraryFairyLights, true);
  assert.deepEqual(legacyFairy.libraryShelfProps, ['candle', 'plant', 'lamp']);
  assert.equal(legacyFairy.libraryShelfProps.length, MAX_SHELF_PROPS);

  const withCustom = normalizePersistedState({
    ...getCurrentLibrarySnapshot(),
    libraryBackgroundId: 'wool',
    libraryWallpaperId: 'knit',
    libraryLightingMode: 'sunset',
    libraryPaletteAdaptMode: 'fixed',
    libraryLightsOn: false,
    libraryFairyLights: true,
    libraryShelfProps: ['candle', 'leaves'],
    libraryThemePresetId: 'autumn-cabin',
  });
  assert.equal(isDefaultLibrarySnapshot(withCustom), false);

  const cloud = createCloudLibrarySnapshot(withCustom);
  const restored = normalizeCloudLibrarySnapshot(JSON.parse(JSON.stringify(cloud)), null);
  assert.equal(restored.libraryBackgroundId, 'wool');
  assert.equal(restored.libraryWallpaperId, 'knit');
  assert.equal(restored.libraryLightingMode, 'sunset');
  assert.equal(restored.libraryLightsOn, false);
  assert.equal(restored.libraryFairyLights, true);
  assert.deepEqual(restored.libraryShelfProps, ['candle', 'leaves']);
  assert.equal(restored.libraryThemePresetId, 'autumn-cabin');
});

test('aplicar tema pronto na store configura todas as camadas e edição manual limpa o presetId', () => {
  const preset = getLibraryThemePreset('autumn-cabin');
  assert.ok(preset);
  const store = useLibraryStore.getState();

  store.applyLibraryThemePreset('autumn-cabin');
  const afterPreset = useLibraryStore.getState();
  assert.equal(afterPreset.libraryBackgroundId, 'wool');
  assert.equal(afterPreset.libraryWallpaperId, 'knit');
  assert.equal(afterPreset.libraryFairyLights, true);
  assert.equal(afterPreset.libraryThemePresetId, 'autumn-cabin');

  store.setLibraryBackgroundId('sage');
  const afterManualEdit = useLibraryStore.getState();
  assert.equal(afterManualEdit.libraryBackgroundId, 'sage');
  assert.equal(afterManualEdit.libraryThemePresetId, null);

  // Restore store defaults cleanly
  store.applyLibraryThemePreset('classic-paper');
  store.setLibraryWallpaperId('solid');
  store.setLibraryShelfStyleId('walnut');
  store.toggleLibraryShelfProp('mug');
});

test('seleção e layout da biblioteca compartilhável priorizam ativo/favoritos e distribuem mimos sem exceder largura', () => {
  const books: Book[] = [
    sampleBook({ id: 'b1', title: 'Quero ler', status: 'want-to-read' }),
    sampleBook({ id: 'b2', title: 'Concluído', status: 'completed' }),
    sampleBook({ id: 'b3', title: 'Favorito', status: 'completed' }),
    sampleBook({ id: 'b4', title: 'Atual', status: 'reading' }),
    sampleBook({ id: 'b5', title: 'Outro', status: 'reading' }),
  ];

  const ordered = selectLibraryShareBooks(books, 'all', ['b3'], 'b4');
  assert.equal(ordered[0]?.id, 'b4');
  assert.equal(ordered[1]?.id, 'b3');

  const onlyCompleted = selectLibraryShareBooks(books, 'completed', ['b3'], 'b4');
  assert.deepEqual(onlyCompleted.map((b) => b.id), ['b3', 'b2']);

  const { rows } = layoutShareShelves({
    books: ordered,
    shelfProps: ['candle', 'plant'],
    format: 'story',
    displayMode: 'mixed',
    rowWidth: 160,
  });

  assert.ok(rows.length >= 2);
  const renderedBooks = rows.flatMap((r) => r.items);
  assert.equal(renderedBooks.length, ordered.length);
  // Unscanned books must never be forced into synthetic spines even in 'mixed' mode
  assert.ok(renderedBooks.every((item) => item.face === 'cover'));
  assert.deepEqual(rows.flatMap((r) => r.props), ['candle', 'plant']);

  // Only books with real scanned spine artwork render as 'spine' in 'mixed' mode
  const scannedSpineBook = sampleBook({
    id: 'scanned-1',
    title: 'Escaneado',
    artwork: {
      faces: {
        spine: { source: 'custom', localUri: 'file:///spine.jpg', version: '1' },
      },
    },
  });
  const { rows: mixedRows } = layoutShareShelves({
    books: [scannedSpineBook, ordered[0]],
    shelfProps: [],
    format: 'story',
    displayMode: 'mixed',
  });
  assert.equal(mixedRows[0].items[0]?.face, 'spine');
  assert.equal(mixedRows[0].items[1]?.face, 'cover');

  const front: Book = { ...scannedSpineBook, shelfFace: 'cover' };
  assert.equal(estimateShelfBookWidth(front), SHELF_COVER_WIDTH);
  const share = layoutShareShelves({ books: [front], shelfProps: [], format: 'story', displayMode: 'mixed' });
  assert.equal(share.rows[0].items[0]?.face, 'cover');
  assert.ok(estimateShelfBookWidth({ ...front, shelfFace: undefined }) < SHELF_COVER_WIDTH);
});

test('reordenação de livros e mimos funciona dentro da prateleira, entre prateleiras e persiste no backup', () => {
  const b1 = sampleBook({ id: 'drag-1', title: 'Primeiro', status: 'reading', shelfId: 'reading-default' });
  const b2 = sampleBook({ id: 'drag-2', title: 'Segundo', status: 'reading', shelfId: 'reading-default' });
  const b3 = sampleBook({ id: 'drag-3', title: 'Concluído', status: 'completed', shelfId: 'completed-default' });

  useLibraryStore.setState({
    books: [b1, b2, b3],
    readingShelves: ['reading-default', 'reading-row-2'],
    completedShelves: ['completed-default'],
    wantToReadShelves: ['want-to-read-default'],
    libraryShelfProps: ['candle', 'plant'],
    libraryPropPlacements: {},
  });

  // Reorder within Prateleira 1: move drag-2 before drag-1
  useLibraryStore.getState().reorderLibraryBook('drag-2', 0, 0);
  const afterSameRow = useLibraryStore.getState().books.map((b) => b.id);
  assert.deepEqual(afterSameRow.slice(0, 2), ['drag-2', 'drag-1']);

  // Move completed book across to Prateleira 2 (row index 1), automatically provisioning completedShelves[1]
  useLibraryStore.getState().reorderLibraryBook('drag-3', 1, 0);
  const afterCrossRow = useLibraryStore.getState();
  assert.equal(afterCrossRow.completedShelves.length, 2);
  assert.equal(afterCrossRow.books.find((b) => b.id === 'drag-3')?.shelfId, afterCrossRow.completedShelves[1]);

  // Move prop to Prateleira 2, position 1 and verify buildShelfRowItems + cloud backup roundtrip
  useLibraryStore.getState().moveLibraryShelfProp('candle', 1, 1);
  const state = useLibraryStore.getState();
  const row2Books = state.books.filter((b) => b.shelfId === state.completedShelves[1]);
  const row2Items = buildShelfRowItems({
    rowIndex: 1,
    rowCount: 2,
    shelfBooks: row2Books,
    shelfProps: state.libraryShelfProps,
    propPlacements: state.libraryPropPlacements,
  });
  assert.equal(row2Items[0]?.kind, 'book');
  assert.equal(row2Items[1]?.kind, 'prop');
  if (row2Items[1]?.kind === 'prop') assert.equal(row2Items[1].propId, 'candle');

  const cloud = createCloudLibrarySnapshot(getCurrentLibrarySnapshot());
  const restored = normalizeCloudLibrarySnapshot(JSON.parse(JSON.stringify(cloud)), null);
  assert.deepEqual(restored.libraryPropPlacements?.candle, { shelfIndex: 1, position: 1 });

  const realShare = layoutRealLibraryShareShelves({
    books: state.books,
    readingShelves: state.readingShelves,
    completedShelves: state.completedShelves,
    wantToReadShelves: state.wantToReadShelves,
    shelfProps: state.libraryShelfProps,
    propPlacements: state.libraryPropPlacements,
    format: 'story',
  });
  assert.equal(realShare.rows.length, 2);
  assert.deepEqual(realShare.rows[0].items.map((slot) => slot.book.id), ['drag-2', 'drag-1']);
  assert.deepEqual(realShare.rows[1].items.map((slot) => slot.book.id), ['drag-3']);
  assert.equal(realShare.rows[1].ordered?.[1]?.kind, 'prop');
});


test('os doze mimos mantêm identidade e posição no backup e nos cards compartilháveis', () => {
  assert.equal(SHELF_PROPS.length, 12);
  assert.equal(new Set(SHELF_PROPS.map(prop => prop.id)).size, 12);
  const before = getCurrentLibrarySnapshot();
  try {
    useLibraryStore.setState({ stickerRedemptions: [christmasRedemption('2026-12-02T12:00:00Z')] });
    for (let offset = 0; offset < SHELF_PROPS.length; offset += 3) {
      const ids = SHELF_PROPS.slice(offset, offset + 3).map(prop => prop.id);
      const placements = Object.fromEntries(ids.map((id, index) => [id, { shelfIndex: index, position: 0 }]));
      useLibraryStore.setState({ libraryShelfProps: ids, libraryPropPlacements: placements });
      const restored = normalizeCloudLibrarySnapshot(JSON.parse(JSON.stringify(createCloudLibrarySnapshot(getCurrentLibrarySnapshot()))), null);
      assert.deepEqual(restored.libraryShelfProps, ids);
      assert.deepEqual(restored.libraryPropPlacements, placements);
      for (const id of ids) {
        assert.ok(SHELF_PROP_DIMENSIONS[id].width > 0);
        const { rows } = layoutShareShelves({ books: [], shelfProps: [id], format: 'story', displayMode: 'mixed', rowWidth: 160 });
        assert.deepEqual(rows.flatMap(row => row.props), [id]);
      }
    }
    useLibraryStore.setState({ libraryShelfProps: [], libraryPropPlacements: {} });
    for (const prop of SHELF_PROPS) useLibraryStore.getState().toggleLibraryShelfProp(prop.id);
    assert.equal(useLibraryStore.getState().libraryShelfProps.length, MAX_SHELF_PROPS);
  } finally { useLibraryStore.setState(before); }
});

test('lombadas finas têm largura mínima legível, capas e mimos são compactos e prateleiras não estouram horizontalmente', () => {
  // Spines are slightly taller than covers (172 vs 156) and very thin spines get clamped to SHELF_MIN_SPINE_WIDTH
  assert.ok(SHELF_SPINE_HEIGHT > SHELF_COVER_HEIGHT);
  assert.equal(SHELF_COVER_WIDTH, 104);
  assert.equal(SHELF_COVER_HEIGHT, 156);
  assert.equal(SHELF_SPINE_HEIGHT, 172);

  const thinSpineBook = sampleBook({
    id: 'thin-spine',
    title: 'Poemas',
    totalPages: 60,
    artwork: {
      faces: {
        spine: { source: 'custom', localUri: 'file:///spine.jpg', version: '1' },
      },
      thickness: 0.04,
    },
  });
  assert.equal(estimateShelfBookWidth(thinSpineBook), SHELF_MIN_SPINE_WIDTH);

  // Decorative props are compact and fit inside standardized slot width
  for (const prop of SHELF_PROPS) {
    const dim = SHELF_PROP_DIMENSIONS[prop.id];
    assert.ok(dim.width <= shelfPropSlotWidth(prop.id));
    assert.ok(dim.height <= (prop.id.startsWith('christmas-') ? 108 : 84));
  }

  // Row with 3 covers (3 * 104 + 2 * 6 = 324px) has 0 remaining prop capacity at 324px max width,
  // so buildAllShelfRows relocates props to the next shelf that has space
  const c1 = sampleBook({ id: 'c1', title: 'Capa 1' });
  const c2 = sampleBook({ id: 'c2', title: 'Capa 2' });
  const c3 = sampleBook({ id: 'c3', title: 'Capa 3' });
  const c4 = sampleBook({ id: 'c4', title: 'Capa 4' });
  assert.equal(maxPropsForShelfBooks([c1, c2, c3], 324), 0);
  assert.ok(maxPropsForShelfBooks([c4], 324) >= 2);

  const rows = buildAllShelfRows({
    shelvesByRow: [[c1, c2, c3], [c4]],
    shelfProps: ['globe', 'plant'],
    propPlacements: {
      globe: { shelfIndex: 0, position: 1 },
      plant: { shelfIndex: 0, position: 2 },
    },
    maxRowWidth: 324,
  });
  assert.equal(rows[0].filter((item) => item.kind === 'prop').length, 0);
  assert.equal(rows[1].filter((item) => item.kind === 'prop').length, 2);
});

test('nome personalizado da biblioteca normaliza, persiste no backup na nuvem e restaura padrão', () => {
  assert.equal(normalizeLibraryName(''), '');
  assert.equal(normalizeLibraryName('   '), '');
  assert.equal(normalizeLibraryName(DEFAULT_LIBRARY_NAME), '');
  assert.equal(normalizeLibraryName('  biblioteca  '), '');
  assert.equal(normalizeLibraryName('  Estante do Jean  '), 'Estante do Jean');
  assert.equal(normalizeLibraryName('A'.repeat(LIBRARY_NAME_MAX_LENGTH + 10)).length, LIBRARY_NAME_MAX_LENGTH);

  const before = getCurrentLibrarySnapshot();
  try {
    useLibraryStore.getState().setLibraryName('  Cantinho de Leitura  ');
    assert.equal(useLibraryStore.getState().libraryName, 'Cantinho de Leitura');

    const snapshot = getCurrentLibrarySnapshot();
    assert.equal(isDefaultLibrarySnapshot(snapshot), false);

    const cloud = createCloudLibrarySnapshot(snapshot);
    const restored = normalizeCloudLibrarySnapshot(JSON.parse(JSON.stringify(cloud)), null);
    assert.equal(restored.libraryName, 'Cantinho de Leitura');

    useLibraryStore.getState().setLibraryName(DEFAULT_LIBRARY_NAME);
    assert.equal(useLibraryStore.getState().libraryName, '');
  } finally {
    useLibraryStore.setState(before);
  }
});

test('contraste adaptativo das sheets garante texto legível sobre o accent em todas as paletas da biblioteca', () => {
  for (const palette of LIBRARY_PALETTES) {
    for (const tokens of [palette.light, palette.dark]) {
      const contrast = getLibrarySheetContrast(tokens);
      const accentIsDark = isHexDark(tokens.accent);
      const fgIsDark = isHexDark(contrast.onAccent);
      // Foreground on accent must always oppose accent luminance (dark text on light pastel accent, light text on dark accent)
      assert.notEqual(
        accentIsDark,
        fgIsDark,
        `Contraste insuficiente para ${palette.id} (${tokens.accent} / ${contrast.onAccent})`,
      );
      assert.equal(contrast.darkSurface, tokens.isDarkSurface);
    }
  }
  // Midnight dark pastel blue (#BDD5F0) must receive dark text, while Paper sage (#536149) must receive light text
  assert.equal(isHexDark(getReadableForeground('#BDD5F0')), true);
  assert.equal(isHexDark(getReadableForeground('#536149')), false);
});


test('larger hanging ornaments reserve their actual width and relocate without overflowing', () => {
  const rows = buildAllShelfRows({
    shelvesByRow: [[sampleBook({ id: 'one', title: 'Um' }), sampleBook({ id: 'two', title: 'Dois' })], []],
    shelfProps: ['christmas-santa-hat', 'christmas-stocking', 'christmas-candy-cane'],
    propPlacements: {}, maxRowWidth: 324,
  });
  assert.equal(rows.flat().filter(item => item.kind === 'prop').length, 3);
  for (const row of rows) assert.ok(computeRowOccupiedWidth(row) <= 324);
  assert.equal(shelfPropSlotWidth('christmas-santa-hat'), 78);
  assert.equal(shelfPropSlotWidth('plant'), 54);
});

test('salvar aparência aplica o conjunto de uma vez e preserva apenas mimos liberados', () => {
  const before = useLibraryStore.getState();
  const theme = getLibraryThemePreset('starry-night');
  assert.ok(theme);
  let writes = 0;
  const unsubscribe = useLibraryStore.subscribe(() => { writes++; });
  try {
    before.saveLibraryAppearance({
      ...theme, themePresetId: null, shelfProps: ['lamp', 'christmas-santa-hat', 'plant'],
    });
    const saved = useLibraryStore.getState();
    assert.equal(writes, 1);
    assert.equal(saved.libraryBackgroundId, theme.backgroundId);
    assert.equal(saved.libraryWallpaperId, theme.wallpaperId);
    assert.equal(saved.libraryLightingMode, theme.lightingMode);
    assert.equal(saved.libraryShelfStyleId, theme.shelfStyleId);
    assert.equal(saved.libraryThemePresetId, null);
    assert.deepEqual(saved.libraryShelfProps, ['lamp', 'plant']);
  } finally {
    unsubscribe();
    useLibraryStore.setState(before);
  }
});

test('prévia de organização não grava até confirmar livros e mimos juntos', () => {
  const before = useLibraryStore.getState();
  const theme = getLibraryThemePreset('autumn-cabin')!;
  const edits = {
    moves: [{ bookId: 'a', row: 1, index: 0 }, { bookId: 'b', row: 1, index: 0 }],
    placements: { plant: { shelfIndex: 1, position: 1 } },
  };
  try {
    useLibraryStore.setState({
      books: [sampleBook({ id: 'a', title: 'A' }), sampleBook({ id: 'b', title: 'B' })],
      readingShelves: ['reading-default'],
    });
    const original = useLibraryStore.getState();
    const preview = arrangeShelves(original, edits.moves);
    assert.equal(original.readingShelves.length, 1);
    assert.deepEqual(original.books.map(book => book.shelfId), ['reading-default', 'reading-default']);
    assert.deepEqual(preview.books.map(book => book.id), ['b', 'a']);
    assert.equal(preview.books[0].shelfId, preview.readingShelves[1]);
    useLibraryStore.setState({ books: original.books.map(book => ({ ...book, currentPage: 77 })) });
    original.saveLibraryAppearance({ ...theme, themePresetId: theme.id }, edits);
    const saved = useLibraryStore.getState();
    assert.deepEqual(saved.books.map(book => book.id), ['b', 'a']);
    assert.equal(saved.books[0].currentPage, 77);
    assert.equal(saved.books[1].shelfId, saved.readingShelves[1]);
    assert.deepEqual(saved.libraryPropPlacements.plant, edits.placements.plant);
  } finally {
    useLibraryStore.setState(before);
  }
});

test('bibliotecas guardam posições e aparência sem duplicar livros ou alterar a principal', () => {
  const original = useLibraryStore.getState();
  const books = [
    sampleBook({ id: 'a', title: 'A', isFavorite: true, status: 'completed' }),
    sampleBook({ id: 'b', title: 'B', isFavorite: true }),
    sampleBook({ id: 'c', title: 'C', status: 'want-to-read' }),
  ];
  try {
    useLibraryStore.setState({ books, collections: {} });
    saveCollection('favorites');
    saveCollection('want-to-read');
    const initial = useLibraryStore.getState().collections!.favorites!.appearance;
    saveCollection('favorites', { ...initial, lightsOn: !initial.lightsOn, shelfProps: ['candle'] }, {
      moves: [{ bookId: 'a', row: 1, index: 0 }],
      placements: { candle: { shelfIndex: 1, position: 1 } },
    });
    assert.equal(useLibraryStore.getState().books, books);
    assert.equal(useLibraryStore.getState().libraryLightsOn, initial.lightsOn);
    const restored = normalizePersistedState(createCloudLibrarySnapshot(getCurrentLibrarySnapshot())).collections!;
    assert.deepEqual(restored.favorites?.rows, [['b'], ['a']]);
    assert.equal(restored.favorites?.placements.candle.shelfIndex, 1);
    assert.equal(restored.favorites?.appearance.lightsOn, !initial.lightsOn);
    assert.equal(restored['want-to-read']?.appearance.lightsOn, initial.lightsOn);
    assert.deepEqual(restored['want-to-read']?.rows, [['c']]);
    const changed = [{ ...books[0], title: 'Atualizado' }, { ...books[1], isFavorite: false }];
    const favorites = collectionShelves('favorites', changed, restored.favorites?.rows);
    assert.deepEqual(favorites.books.map(book => book.title), ['Atualizado']);
    assert.equal(favorites.books[0].shelfId, favorites.completedShelves[1]);
    assert.deepEqual(collectionShelves('want-to-read', changed, [['c']]).books, []);
  } finally {
    useLibraryStore.setState(original);
  }
});

test('interface e sala acompanham a noite sem escurecer o ocaso', async () => {
  const { resolveAmbience, resolveSceneAmbience } = await import('../src/types/ambience');
  const evening = new Date(2026, 11, 13, 21);
  const morning = new Date(2026, 11, 13, 9);
  assert.equal(resolveSceneAmbience('auto', evening), 'night');
  assert.equal(resolveSceneAmbience('night', morning), 'night');
  assert.equal(resolveSceneAmbience('auto', morning), 'day');
  assert.equal(resolveSceneAmbience('auto', new Date(2026, 11, 13, 16)), 'sunset');
  assert.equal(resolveAmbience('auto', evening), 'night');
  assert.equal(resolveAmbience('night', morning), 'night');
  assert.equal(resolveAmbience('auto', morning), 'day');
  assert.equal(resolveAmbience('sunset', evening), 'day');
  assert.equal(resolveAmbience('day', evening), 'day');
});

test('a edição do perfil mantém seu contraste independentemente da sala', async () => {
  const { profilePalette, profileIsDark } = await import('../src/profile-theme');
  for (const night of [true, false]) {
    assert.equal(profileIsDark('default', night), night);
    for (const id of ['gold', 'notebook'] as const) assert.equal(profileIsDark(id, night), false);
    for (const id of ['goldDark', 'night', 'bound'] as const) assert.equal(profileIsDark(id, night), true);
  }
  assert.notEqual(profilePalette('gold')?.bg, profilePalette('goldDark')?.bg);
});

test('livros "want-to-read" aparecem apenas na biblioteca personalizada Quero ler', () => {
  const reading = sampleBook({ id: 'r1', title: 'Lendo', status: 'reading' });
  const completed = sampleBook({ id: 'c1', title: 'Concluído', status: 'completed', isFavorite: true });
  const want = sampleBook({ id: 'w1', title: 'Próxima leitura', status: 'want-to-read', isFavorite: true });
  const all = [reading, completed, want];

  assert.deepEqual(mainLibraryBooks(all).map((book) => book.id), ['r1', 'c1']);
  assert.deepEqual(collectionShelves('favorites', all).books.map((book) => book.id), ['c1']);
  assert.deepEqual(collectionShelves('want-to-read', all).books.map((book) => book.id), ['w1']);
});

test('a vela não ativa iluminação global da biblioteca; apenas abajur, pisca-pisca e vinheta', () => {
  const base = {
    backgroundId: 'linen',
    shelfStyleId: 'oak',
    wallpaperId: 'solid' as const,
    lightingMode: 'auto' as const,
    adaptMode: 'auto' as const,
    lightsOn: true,
    fairyLights: false,
    themePresetId: null,
  };

  assert.equal(
    resolveLibraryAppearanceSettings({ ...base, shelfProps: ['candle'] }, 'night').hasActivatableLights,
    false,
  );
  assert.equal(
    resolveLibraryAppearanceSettings({ ...base, shelfProps: ['lamp'] }, 'night').hasActivatableLights,
    true,
  );
  assert.equal(
    resolveLibraryAppearanceSettings({ ...base, fairyLights: true, shelfProps: [] }, 'night').hasActivatableLights,
    true,
  );
  assert.equal(
    resolveLibraryAppearanceSettings({ ...base, wallpaperId: 'vignette', shelfProps: [] }, 'night').hasActivatableLights,
    true,
  );
});

test('rolagem nas bordas é progressiva, simétrica e independente da taxa de quadros', () => {
  assert.equal(shelfEdgeDelta(300, 600, 16), 0);
  assert.ok(shelfEdgeDelta(0, 600, 16) < shelfEdgeDelta(40, 600, 16));
  assert.equal(shelfEdgeDelta(0, 600, 16), -shelfEdgeDelta(600, 600, 16));
  assert.equal(shelfEdgeDelta(12, 320, 1000 / 60), 2 * shelfEdgeDelta(12, 320, 1000 / 120));
  assert.equal(shelfEdgeDelta(620, 600, 200), shelfEdgeDelta(600, 600, 32));
});

test('inserção no topo e no final respeita lacunas, prateleiras cheias e a preferência sincronizada', () => {
  const original = useLibraryStore.getState();
  const theme = getLibraryThemePreset('autumn-cabin')!;
  const get = useLibraryStore.getState;
  const add = (id: string) => get().addOpenLibraryBook({ workKey: id, title: id, author: 'A', totalPages: 100 });
  try {
    const books = ['a', 'b', 'c', 'd'].map(id => sampleBook({ id, title: id, shelfId: id === 'd' ? 'last' : 'first' }));
    useLibraryStore.setState({ books, readingShelves: ['first', 'empty', 'last'], newBookPosition: 'top' });
    add('top');
    const ids = () => get().books.map(book => book.id);
    assert.deepEqual(ids(), ['top', 'a', 'b', 'c', 'd']);
    assert.notEqual(get().books[0].shelfId, get().books[1].shelfId);
    assert.deepEqual(get().books.slice(1).map(book => book.shelfId), ['first', 'first', 'first', 'last']);
    const before = get().books;
    get().saveLibraryAppearance({ ...theme, themePresetId: theme.id }, { moves: [], placements: {}, position: 'bottom' });
    assert.equal(get().books, before);
    add('bottom');
    assert.deepEqual(ids(), ['top', 'a', 'b', 'c', 'd', 'bottom']);
    assert.equal(get().books[4].shelfId, get().books[5].shelfId);
    const restored = normalizePersistedState(createCloudLibrarySnapshot(getCurrentLibrarySnapshot()));
    assert.equal(restored.newBookPosition, 'bottom');
    assert.ok(restored.books[0].addedAt);
    assert.deepEqual(restored.books.map(b => b.shelfId), get().books.map(b => b.shelfId));
  } finally {
    useLibraryStore.setState(original);
  }
});

test('reordenação usa a data de adição, preserva a sequência legada e admite arraste na prévia', () => {
  const books = [
    sampleBook({ id: 'b', title: 'B', shelfId: 'second' }),
    sampleBook({ id: 'old', title: 'Antigo', addedAt: 10 }),
    sampleBook({ id: 'a', title: 'A' }),
    sampleBook({ id: 'new', title: 'Novo', addedAt: 20, shelfId: 'second' }),
  ];
  const layout = { books, readingShelves: ['reading-default', 'second'], completedShelves: [], wantToReadShelves: [] };
  assert.deepEqual(arrangeShelves(layout, [], 'top').books.map(b => b.id), ['new', 'old', 'a', 'b']);
  assert.deepEqual(arrangeShelves(layout, [], 'bottom').books.map(b => b.id), ['a', 'b', 'old', 'new']);
  const preview = arrangeShelves(layout, [{ bookId: 'old', row: 0, index: 0 }], 'top');
  assert.deepEqual(preview.books.map(b => b.id), ['old', 'new', 'a', 'b']);
  assert.deepEqual(books.map(b => b.id), ['b', 'old', 'a', 'new']);
});

test('Favoritos e Quero ler recebem novos títulos em extremidades independentes', () => {
  const original = useLibraryStore.getState();
  try {
    const books = [
      sampleBook({ id: 'a', title: 'A', status: 'completed', isFavorite: true }),
      sampleBook({ id: 'b', title: 'B', status: 'want-to-read' }),
    ];
    useLibraryStore.setState({ books, collections: {}, newBookPosition: 'top' });
    saveCollection('favorites', undefined, { moves: [], placements: {}, position: 'bottom' });
    saveCollection('want-to-read');
    const expanded = [...books,
      sampleBook({ id: 'c', title: 'C', status: 'completed', isFavorite: true, addedAt: 20 }),
      sampleBook({ id: 'd', title: 'D', status: 'want-to-read', addedAt: 30 }),
    ];
    useLibraryStore.setState({ books: expanded });
    const restored = normalizePersistedState(createCloudLibrarySnapshot(getCurrentLibrarySnapshot()));
    assert.equal(restored.collections?.favorites?.newBookPosition, 'bottom');
    assert.deepEqual(restored.collections?.favorites?.rows, [['a', 'c']]);
    assert.deepEqual(restored.collections?.['want-to-read']?.rows, [['d', 'b']]);
    saveCollection('favorites', undefined, { moves: [], placements: {}, position: 'top', sort: 'top' });
    assert.deepEqual(useLibraryStore.getState().collections?.favorites?.rows, [['c', 'a']]);
    assert.equal(useLibraryStore.getState().books, expanded);
  } finally {
    useLibraryStore.setState(original);
  }
});
