import assert from 'node:assert/strict';
import test from 'node:test';
import { createJSONStorage } from 'zustand/middleware';

import { ratingAtPosition } from '../src/utils/book-rating';
import type { Book } from '../src/types/book';
import { getReadingWeek, normalizeReadingDays } from '../src/utils/reading-days';
import {
  createPersistedState,
  normalizePersistedState,
  getCurrentLibrarySnapshot,
  overwriteLibraryStorageScope,
  readLibraryStorageScope,
  replaceLibrarySnapshot,
  switchLibraryStorageScope,
  useLibraryStore,
} from '../src/store/library-store';
import {
  DEFAULT_BOOKCASE_PALETTE_ID,
  DEFAULT_CAT_ID,
  DEFAULT_FLOOR_PALETTE_ID,
  DEFAULT_LEFT_WALL_ITEM,
  DEFAULT_PICTURE_FRAME_SIZE,
  DEFAULT_PICTURE_FRAME_STYLE_ID,
  DEFAULT_POSTER_FRAME_ID,
  DEFAULT_RUG_PALETTE_ID,
  DEFAULT_WALL_PALETTE_ID,
  DEFAULT_WINDOW_STYLE_ID,
} from '../src/types/room-customization';
import { createDefaultRoomLayout, normalizeRoomLayout } from '../src/types/room-layout';
import { createCloudLibrarySnapshot, normalizeCloudLibrarySnapshot } from '../src/services/library-sync';

const readingBook: Book = {
  id: '/works/OL1W',
  source: 'open-library',
  openLibraryWorkKey: '/works/OL1W',
  title: 'Livro persistido',
  author: 'Autora',
  coverColor: '#336699',
  totalPages: 200,
  currentPage: 84,
  status: 'reading',
  rating: 4,
  notes: 'Retomar no próximo capítulo.',
};

test('migração preserva sala sem marcador de versão e o progresso', () => {
  const old = { ...getCurrentLibrarySnapshot(), roomCustomizationVersion: undefined,
    books: [readingBook], wallPaletteId: 'observatory-blue', floorPaletteId: 'teahouse-wood',
    roomLayout: { ...createDefaultRoomLayout(), roomSize: 12 },
    pictureFramePhotoUri: 'file:///old-frame.jpg', legacyRoomLayoutBackup: { old: true },
  };
  const migrated = normalizePersistedState(old);
  assert.deepEqual(migrated.roomLayout, normalizeRoomLayout(old.roomLayout));
  assert.equal(migrated.wallPaletteId, 'observatory-blue');
  assert.equal(migrated.floorPaletteId, 'teahouse-wood');
  assert.equal(migrated.pictureFramePhotoUri, old.pictureFramePhotoUri);
  assert.deepEqual(migrated.legacyRoomLayoutBackup, old.legacyRoomLayoutBackup);
  assert.equal(migrated.books[0].currentPage, readingBook.currentPage);
  assert.deepEqual(migrated.profile, old.profile);
  assert.equal(old.wallPaletteId, 'observatory-blue');
});

test('migração da sala preserva novas personalizações no storage e na nuvem', () => {
  const migrated = normalizePersistedState({ books: [readingBook] });
  const edited = { ...migrated, wallPaletteId: 'observatory-blue',
    roomLayout: normalizeRoomLayout({ ...createDefaultRoomLayout(), roomSize: 8 }) };
  const saved = createPersistedState(edited);
  for (const restored of [normalizePersistedState(saved), normalizeCloudLibrarySnapshot(createCloudLibrarySnapshot(saved), null)]) {
    assert.deepEqual(restored.roomLayout, edited.roomLayout);
    assert.equal(restored.wallPaletteId, edited.wallPaletteId);
  }
});

test('restauração preserva personalização de backups antigos da nuvem', () => {
  const old = { ...getCurrentLibrarySnapshot(), roomCustomizationVersion: undefined,
    wallPaletteId: 'teahouse-sand', books: [readingBook] };
  const restored = normalizeCloudLibrarySnapshot(old, null);
  assert.equal(restored.wallPaletteId, 'teahouse-sand');
  assert.deepEqual(restored.roomLayout, normalizeRoomLayout(createDefaultRoomLayout()));
  assert.equal(restored.pictureFramePhotoUri, null);
  assert.equal(restored.books[0].id, readingBook.id);
});

test('migração da sala não reaproveita fotos antigas ao restaurar uma conta', () => {
  const current = useLibraryStore.getState();
  try {
    useLibraryStore.setState({ pictureFramePhotoUri: 'file:///old-photo.jpg', legacyRoomLayoutBackup: { old: true } });
    replaceLibrarySnapshot({ ...getCurrentLibrarySnapshot(), roomCustomizationVersion: undefined, pictureFramePhotoUri: null, legacyRoomLayoutBackup: undefined }, true);
    assert.equal(useLibraryStore.getState().pictureFramePhotoUri, null);
    assert.equal(useLibraryStore.getState().legacyRoomLayoutBackup, undefined);
  } finally { useLibraryStore.setState(current); }
});

test('troca de conta preserva os dados salvos e mantém a interface pronta', async () => {
  const originalState = useLibraryStore.getState();
  const originalName = useLibraryStore.persist.getOptions().name;
  const guest = normalizePersistedState({ profile: { name: 'Convidada' }, books: [readingBook] });
  const account = normalizePersistedState({ profile: { name: 'Conta Apple' }, books: [{ ...readingBook, currentPage: 120 }] });
  const hydrationStates: boolean[] = [];
  const unsubscribe = useLibraryStore.subscribe((state) => hydrationStates.push(state._hasHydrated));

  try {
    await overwriteLibraryStorageScope('user:login-regression', account);
    await switchLibraryStorageScope('user:guest-regression', guest);
    await switchLibraryStorageScope('user:login-regression', guest);

    assert.equal(useLibraryStore.getState().profile.name, 'Conta Apple');
    assert.equal(useLibraryStore.getState().books[0]?.currentPage, 120);
    assert.deepEqual(await readLibraryStorageScope('user:login-regression'), normalizePersistedState(account));
    assert.equal(hydrationStates.includes(false), false);

    useLibraryStore.getState().updateProfile({ name: 'Conta atualizada' });
    useLibraryStore.getState().setRoomLayout({ ...createDefaultRoomLayout(), roomSize: 12 });
    useLibraryStore.getState().setWallPaletteId('observatory-blue');
    await overwriteLibraryStorageScope('user:login-regression', getCurrentLibrarySnapshot());
    await switchLibraryStorageScope('user:guest-regression');
    assert.deepEqual(getCurrentLibrarySnapshot(), normalizePersistedState(guest));
    await switchLibraryStorageScope('user:login-regression');
    assert.equal(useLibraryStore.getState().profile.name, 'Conta atualizada');
    assert.equal(useLibraryStore.getState().roomLayout.roomSize, 12);
    assert.equal(useLibraryStore.getState().wallPaletteId, 'observatory-blue');
    assert.equal(hydrationStates.includes(false), false);
  } finally {
    unsubscribe();
    useLibraryStore.persist.setOptions({ name: originalName });
    useLibraryStore.setState(originalState);
  }
});

test('restaurar conta antiga não reabre onboarding concluído neste aparelho', async () => {
  const originalState = useLibraryStore.getState();
  const originalName = useLibraryStore.persist.getOptions().name;
  try {
    useLibraryStore.setState({ onboardingStatus: 'completed', onboardingStep: 4 });
    replaceLibrarySnapshot(normalizePersistedState({ profile: { name: 'Backup antigo' } }));
    assert.equal(useLibraryStore.getState().profile.name, 'Backup antigo');
    assert.equal(useLibraryStore.getState().onboardingStatus, 'completed');
    assert.equal(useLibraryStore.getState().onboardingStep, 4);
    await switchLibraryStorageScope('user:onboarding-regression');
    assert.equal(useLibraryStore.getState().onboardingStatus, 'completed');
    await useLibraryStore.persist.rehydrate();
    assert.equal(useLibraryStore.getState().onboardingStatus, 'completed');
  } finally {
    useLibraryStore.persist.setOptions({ name: originalName });
    useLibraryStore.setState(originalState);
  }
});

test('snapshot local inclui perfil, livros, progresso e sala sem estado transitório', () => {
  const snapshot = createPersistedState({
    profile: { name: 'Ana', bio: 'Uma frase', bioAttribution: 'Livro' },
    books: [{ ...readingBook, status: 'completing', currentPage: 200 }],
    activeBookId: readingBook.id,
    isLampOn: false,
    ambienceMode: 'night',
    wallPaletteId: 'sage-green',
    floorPaletteId: 'dark-walnut',
    rugPaletteId: 'sage-botanic',
    bookcasePaletteId: 'rustic-mahogany',
    catId: 'black-catnap',
    leftWallItem: 'poster',
    leftWallPosterBookId: readingBook.id,
    leftWallWindowStyle: 'golden-oak',
    leftWallFrameColor: 'antique-gold',
    pictureFrameSize: '2:1',
    pictureFrameStyleId: 'antique-gold',
    pictureFramePhotoUri: 'file:///storage/user-photo.jpg',
    readingDays: ['2026-09-29'],
    completingBookId: readingBook.id,
  });

  assert.equal(snapshot.profile.name, 'Ana');
  assert.equal(snapshot.books[0]?.currentPage, 200);
  assert.equal(snapshot.books[0]?.status, 'completed');
  assert.equal(snapshot.activeBookId, undefined);
  assert.equal(snapshot.isLampOn, false);
  assert.equal(snapshot.ambienceMode, 'night');
  assert.equal(snapshot.wallPaletteId, 'sage-green');
  assert.equal(snapshot.floorPaletteId, 'dark-walnut');
  assert.equal(snapshot.rugPaletteId, 'sage-botanic');
  assert.equal(snapshot.bookcasePaletteId, 'rustic-mahogany');
  assert.equal(snapshot.catId, 'black-catnap');
  assert.equal(snapshot.leftWallItem, 'poster');
  assert.equal(snapshot.leftWallPosterBookId, readingBook.id);
  assert.equal(snapshot.leftWallWindowStyle, 'golden-oak');
  assert.equal(snapshot.leftWallFrameColor, 'antique-gold');
  assert.equal(snapshot.pictureFrameSize, '2:1');
  assert.equal(snapshot.pictureFrameStyleId, 'antique-gold');
  assert.equal(snapshot.pictureFramePhotoUri, 'file:///storage/user-photo.jpg');
  assert.deepEqual(snapshot.readingDays, ['2026-09-29']);
  assert.equal('completingBookId' in snapshot, false);
});

test('normaliza snapshot corrompido com defaults e corrige ids e estados inválidos', () => {
  const normalized = normalizePersistedState({
    profile: { name: '   ', bio: 42, bioAttribution: '' },
    books: [
      { ...readingBook, status: 'completing', currentPage: 20 },
      { id: 'invalido' },
    ],
    activeBookId: 'inexistente',
    isLampOn: 'nao-booleano',
    ambienceMode: 'inexistente',
    wallPaletteId: 'inexistente',
    floorPaletteId: 'inexistente',
    rugPaletteId: 'inexistente',
    bookcasePaletteId: 'inexistente',
    catId: 'inexistente',
    leftWallItem: 'inexistente',
    leftWallPosterBookId: 'livro-inexistente',
    leftWallWindowStyle: 'inexistente',
    leftWallFrameColor: 'inexistente',
    pictureFrameSize: 'unknown',
    pictureFrameStyleId: 'unknown',
    pictureFramePhotoUri: 'data:image/jpeg;base64,corruptedCrashData',
  });

  assert.equal(normalized.profile.name, 'Leitor(a)');
  assert.equal(normalized.profile.bio, 'Sempre imaginei que o paraíso fosse uma espécie de biblioteca.');
  assert.equal(normalized.profile.bioAttribution, '');
  assert.equal(normalized.books.length, 1);
  assert.equal(normalized.books[0]?.status, 'completed');
  assert.equal(normalized.books[0]?.currentPage, 200);
  assert.equal(normalized.activeBookId, undefined);
  assert.equal(normalized.isLampOn, true);
  assert.equal(normalized.ambienceMode, 'auto');
  assert.equal(normalized.wallPaletteId, DEFAULT_WALL_PALETTE_ID);
  assert.equal(normalized.floorPaletteId, DEFAULT_FLOOR_PALETTE_ID);
  assert.equal(normalized.rugPaletteId, DEFAULT_RUG_PALETTE_ID);
  assert.equal(normalized.bookcasePaletteId, DEFAULT_BOOKCASE_PALETTE_ID);
  assert.equal(normalized.catId, DEFAULT_CAT_ID);
  assert.equal(normalized.leftWallItem, DEFAULT_LEFT_WALL_ITEM);
  assert.equal(normalized.leftWallPosterBookId, undefined);
  assert.equal(normalized.leftWallWindowStyle, DEFAULT_WINDOW_STYLE_ID);
  assert.equal(normalized.leftWallFrameColor, DEFAULT_POSTER_FRAME_ID);
  assert.equal(normalized.pictureFrameSize, DEFAULT_PICTURE_FRAME_SIZE);
  assert.equal(normalized.pictureFrameStyleId, DEFAULT_PICTURE_FRAME_STYLE_ID);
  assert.equal(normalized.pictureFramePhotoUri, null);
  assert.deepEqual(normalized.readingDays, []);
  assert.deepEqual(normalized.readingShelves, ['reading-default']);
  assert.deepEqual(normalized.completedShelves, ['completed-default']);
  assert.equal(normalized.books[0]?.shelfId, 'completed-default');
  assert.equal(normalized.libraryBackgroundId, 'paper');
});

test('normaliza prateleiras e aparência e mantém cada livro no status correspondente', () => {
  const normalized = normalizePersistedState({
    readingShelves: ['reading-a', 'reading-b'],
    completedShelves: ['done-a'],
    libraryBackgroundId: 'sage',
    books: [
      { ...readingBook, shelfId: 'reading-b' },
      { ...readingBook, id: 'done', status: 'completed', shelfId: 'removed' },
    ],
  });
  assert.deepEqual(normalized.readingShelves, ['reading-a', 'reading-b']);
  assert.deepEqual(normalized.completedShelves, ['done-a']);
  assert.equal(normalized.books.find((book) => book.id === readingBook.id)?.shelfId, 'reading-b');
  assert.equal(normalized.books.find((book) => book.id === 'done')?.shelfId, 'done-a');
  assert.equal(normalized.libraryBackgroundId, 'sage');
});

test('snapshot antigo preserva status e cria a estante Quero ler vazia', () => {
  const normalized = normalizePersistedState({
    books: [
      { ...readingBook, shelfId: 'reading-default' },
      { ...readingBook, id: 'done', status: 'completed', shelfId: 'completed-default' },
    ],
    readingShelves: ['reading-default'],
    completedShelves: ['completed-default'],
  });
  assert.deepEqual(normalized.wantToReadShelves, ['want-to-read-default']);
  assert.equal(normalized.books.find((book) => book.id === readingBook.id)?.status, 'reading');
  assert.equal(normalized.books.find((book) => book.id === 'done')?.status, 'completed');
});

test('restauração não coloca automaticamente um livro em leitura na mesa', () => {
  const normalized = normalizePersistedState({ books: [{ ...readingBook }], activeBookId: undefined });
  assert.equal(normalized.books[0]?.status, 'reading');
  assert.equal(normalized.activeBookId, undefined);
});

test('cria prateleiras, move livros apenas para o status correspondente e conclui na primeira concluída', () => {
  const original = useLibraryStore.getState();
  useLibraryStore.setState({
    books: [{ ...readingBook, shelfId: 'reading-default' }],
    readingShelves: ['reading-default'],
    completedShelves: ['completed-default'],
    completingBookId: undefined,
  });
  try {
    const readingShelf = useLibraryStore.getState().addLibraryShelf('reading');
    const completedShelf = useLibraryStore.getState().addLibraryShelf('completed');
    useLibraryStore.getState().moveBookToShelf(readingBook.id, readingShelf);
    assert.equal(useLibraryStore.getState().books[0]?.shelfId, readingShelf);
    useLibraryStore.getState().moveBookToShelf(readingBook.id, completedShelf);
    assert.equal(useLibraryStore.getState().books[0]?.shelfId, readingShelf);
    useLibraryStore.getState().requestCompletion(readingBook.id);
    useLibraryStore.getState().finalizeCompletion(readingBook.id);
    const completed = useLibraryStore.getState().books.find((book) => book.id === readingBook.id);
    assert.equal(completed?.status, 'completed');
    assert.equal(completed?.shelfId, 'completed-default');
  } finally {
    useLibraryStore.setState(original);
  }
});

test('adiciona livro novo na prateleira escolhida e usa a primeira como padrão', () => {
  const original = useLibraryStore.getState();
  useLibraryStore.setState({ books: [], readingShelves: ['reading-first', 'reading-second'], activeBookId: undefined });
  try {
    useLibraryStore.getState().addOpenLibraryBook({
      workKey: '/works/shelf-target', title: 'Com destino', author: 'Autora', totalPages: 100,
    }, { shelfId: 'reading-second' });
    useLibraryStore.getState().addOpenLibraryBook({
      workKey: '/works/shelf-default', title: 'Padrão', author: 'Autor', totalPages: 100,
    });
    assert.equal(useLibraryStore.getState().books.find((book) => book.id === '/works/shelf-target')?.shelfId, 'reading-second');
    assert.equal(useLibraryStore.getState().books.find((book) => book.id === '/works/shelf-default')?.shelfId, 'reading-first');
    assert.equal(useLibraryStore.getState().activeBookId, undefined);
  } finally {
    useLibraryStore.setState(original);
  }
});

test('Quero ler permanece fora da mesa até começar e pode ir direto para concluídos', () => {
  const original = useLibraryStore.getState();
  useLibraryStore.setState({
    books: [],
    activeBookId: undefined,
    wantToReadShelves: ['want-to-read-default'],
    readingShelves: ['reading-default'],
    completedShelves: ['completed-default'],
  });
  try {
    useLibraryStore.getState().addOpenLibraryBook({
      workKey: '/works/wishlist', title: 'Para depois', author: 'Autora', totalPages: 180,
    }, { status: 'want-to-read' });
    let book = useLibraryStore.getState().books[0];
    assert.equal(book?.status, 'want-to-read');
    assert.equal(book?.shelfId, 'want-to-read-default');
    assert.equal(useLibraryStore.getState().activeBookId, undefined);

    useLibraryStore.getState().selectActiveBook('/works/wishlist');
    book = useLibraryStore.getState().books[0];
    assert.equal(book?.status, 'reading');
    assert.equal(book?.shelfId, 'reading-default');
    assert.equal(useLibraryStore.getState().activeBookId, '/works/wishlist');

    useLibraryStore.getState().completeBook('/works/wishlist', { notes: 'Lido antes do app.', rating: 4.5, categoryRatings: { pace: 3.5, emotion: 6, tension: 0.5 } });
    book = useLibraryStore.getState().books[0];
    assert.equal(book?.status, 'completed');
    assert.equal(book?.currentPage, 180);
    assert.equal(book?.shelfId, 'completed-default');
    assert.equal(book?.notes, 'Lido antes do app.');
    assert.deepEqual(getCurrentLibrarySnapshot().books[0]?.categoryRatings, { pace: 3.5, tension: 0.5 });
    assert.equal(book?.rating, 4.5);
    assert.equal(useLibraryStore.getState().activeBookId, undefined);
  } finally {
    useLibraryStore.setState(original);
  }
});

test('renomeia prateleiras e protege a primeira e as que ainda têm livros', () => {
  const original = useLibraryStore.getState();
  useLibraryStore.setState({
    books: [{ ...readingBook, shelfId: 'reading-default' }],
    readingShelves: ['reading-default'],
    completedShelves: ['completed-default'],
    shelfNames: {},
  });
  try {
    const occupiedShelf = useLibraryStore.getState().addLibraryShelf('reading');
    const emptyShelf = useLibraryStore.getState().addLibraryShelf('reading');
    useLibraryStore.getState().moveBookToShelf(readingBook.id, occupiedShelf);
    useLibraryStore.getState().renameLibraryShelf(emptyShelf, 'Favoritos');
    assert.equal(useLibraryStore.getState().shelfNames[emptyShelf], 'Favoritos');
    assert.equal(useLibraryStore.getState().removeLibraryShelf('reading', 'reading-default'), false);
    assert.equal(useLibraryStore.getState().removeLibraryShelf('reading', occupiedShelf), false);
    assert.equal(useLibraryStore.getState().removeLibraryShelf('reading', emptyShelf), true);
    assert.deepEqual(useLibraryStore.getState().readingShelves, ['reading-default', occupiedShelf]);
    assert.equal(emptyShelf in useLibraryStore.getState().shelfNames, false);
  } finally {
    useLibraryStore.setState(original);
  }
});

test('normaliza dias locais e monta semana de segunda a domingo entre meses', () => {
  assert.deepEqual(normalizeReadingDays(['2026-08-31', '2026-09-01', '2026-09-01', '2026-13-01', 'invalida']), ['2026-08-31', '2026-09-01']);
  const week = getReadingWeek(new Date(2026, 8, 2, 8), ['2026-08-31']);
  assert.deepEqual(week.map((day) => day.key), ['2026-08-31', '2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04', '2026-09-05', '2026-09-06']);
  assert.equal(week[0]?.isRead, true);
  assert.equal(week[2]?.isToday, true);
});

test('corrigir marcador e concluir sem registro não inventam dias de leitura', () => {
  const original = useLibraryStore.getState();
  const secondBook = { ...readingBook, id: 'book-2', currentPage: 2 };
  useLibraryStore.setState({ books: [{ ...readingBook, currentPage: 10 }, secondBook], readingDays: [] });
  try {
    useLibraryStore.getState().updateProgress(readingBook.id, 11);
    const markedDay = useLibraryStore.getState().readingDays;
    assert.equal(markedDay.length, 0);
    useLibraryStore.getState().updateProgress(secondBook.id, 3);
    assert.deepEqual(useLibraryStore.getState().readingDays, markedDay);
    useLibraryStore.getState().updateProgress(secondBook.id, 1);
    assert.deepEqual(useLibraryStore.getState().readingDays, markedDay);
    useLibraryStore.setState({ readingDays: [] });
    useLibraryStore.getState().requestCompletion(secondBook.id);
    assert.equal(useLibraryStore.getState().readingDays.length, 0);
  } finally {
    useLibraryStore.setState(original);
  }
});

test('alterar total de páginas limita progresso e desvincula páginas de notas fora do novo total', () => {
  const original = useLibraryStore.getState();
  const readingEntry = {
    id: 'entry-page-90',
    text: 'Manter o texto da nota.',
    createdAt: '2026-09-28T10:00:00.000Z',
    page: 90,
    isFavorite: true,
  };
  useLibraryStore.setState({
    books: [{ ...readingBook, currentPage: 84, readingEntries: [readingEntry] }],
    completingBookId: undefined,
  });
  try {
    useLibraryStore.getState().updateTotalPages(readingBook.id, 70);
    const updated = useLibraryStore.getState().books[0];
    assert.equal(updated?.totalPages, 70);
    assert.equal(updated?.currentPage, 70);
    assert.equal(updated?.status, 'reading');
    assert.equal(updated?.readingEntries?.[0]?.text, readingEntry.text);
    assert.equal(updated?.readingEntries?.[0]?.page, undefined);
    assert.equal(updated?.readingEntries?.[0]?.isFavorite, true);

    useLibraryStore.getState().updateTotalPages(readingBook.id, 0);
    useLibraryStore.getState().updateTotalPages(readingBook.id, 100_000);
    assert.equal(useLibraryStore.getState().books[0]?.totalPages, 70);
  } finally {
    useLibraryStore.setState(original);
  }
});

test('restaura entradas do diário e preserva resenha antiga, ignorando entradas inválidas', () => {
  const entry = { id: 'entry-1', text: 'Uma ideia marcante.', createdAt: '2026-09-28T10:00:00.000Z', page: 42, isFavorite: true };
  const normalized = normalizePersistedState({ books: [{
    ...readingBook,
    notes: 'Minha resenha final.',
    readingEntries: [entry, { ...entry, id: '', text: ' ' }, { ...entry, id: 'entry-2', page: 999 }],
  }] });

  assert.equal(normalized.books[0]?.notes, 'Minha resenha final.');
  const entries = normalized.books[0]?.readingEntries;
  assert.equal(entries?.length, 2);
  assert.equal(entries?.[0].id, 'entry-1');
  assert.equal(entries?.[0].text, entry.text);
  assert.equal(entries?.[0].createdAt, entry.createdAt);
  assert.equal(entries?.[0].page, 42);
  assert.equal(entries?.[1].id, 'entry-2');
  assert.equal(entries?.[1].page, undefined);

});

test('store cria, edita, favorita e remove entradas junto com o livro', () => {
  const originalBooks = useLibraryStore.getState().books;
  useLibraryStore.setState({ books: [{ ...readingBook, readingEntries: [] }] });
  try {
    useLibraryStore.getState().addReadingEntry(readingBook.id, { text: '  Anotação da sessão  ', page: 84 });
    let savedBook = useLibraryStore.getState().books[0]!;
    const entry = savedBook.readingEntries?.[0];
    assert.ok(entry);
    assert.equal(entry.text, 'Anotação da sessão');
    assert.equal(entry.page, 84);

    useLibraryStore.getState().updateReadingEntry(readingBook.id, entry.id, { text: 'Texto revisado', page: undefined });
    useLibraryStore.getState().toggleReadingEntryFavorite(readingBook.id, entry.id);
    savedBook = useLibraryStore.getState().books[0]!;
    assert.equal(savedBook.readingEntries?.[0]?.text, 'Texto revisado');
    assert.equal(savedBook.readingEntries?.[0]?.page, undefined);
    assert.equal(savedBook.readingEntries?.[0]?.isFavorite, true);

    useLibraryStore.getState().removeBook(readingBook.id);
    assert.equal(useLibraryStore.getState().books.length, 0);
  } finally {
    useLibraryStore.setState({ books: originalBooks });
  }
});

test('editar e excluir uma coleção preserva suas notas', () => {
  const { books, readingFolders } = useLibraryStore.getState();
  const folder = { id: 'collection-test', name: 'Ideias', colorId: 'blue' };
  const note = { id: 'note-test', text: 'Trecho importante', createdAt: '2026-11-09T12:00:00Z', page: 2, isFavorite: true, tags: ['Tema'], folderId: folder.id };
  useLibraryStore.setState({ books: [{ ...readingBook, readingEntries: [note] }], readingFolders: [folder] });

  try {
    const store = useLibraryStore.getState();
    store.updateReadingFolder(folder.id, { name: '  Memórias  ', colorId: 'green' });
    assert.deepEqual(useLibraryStore.getState().readingFolders[0], { ...folder, name: 'Memórias', colorId: 'green' });
    assert.deepEqual(useLibraryStore.getState().books[0]?.readingEntries, [note]);
    const coverImage = 'data:image/jpeg;base64,/9j/2Q==';
    store.updateReadingFolder(folder.id, { name: 'Memórias', colorId: '#A1B2C3', coverImage });
    assert.deepEqual(getCurrentLibrarySnapshot().readingFolders, [{ ...folder, name: 'Memórias', colorId: '#A1B2C3', coverImage }]);
    const custom = { ...folder, coverImage, stickerId: 'estudo-encantado/quill', stickerPosition: 'left' as const };
    store.updateReadingFolder(folder.id, custom);
    assert.deepEqual(getCurrentLibrarySnapshot().readingFolders, [custom]);
    store.removeReadingFolder(folder.id);
    const snapshot = getCurrentLibrarySnapshot();
    assert.deepEqual(snapshot.readingFolders, []);
    assert.deepEqual(snapshot.books[0]?.readingEntries, [{ ...note, folderId: undefined }]);
  } finally {
    useLibraryStore.setState({ books, readingFolders });
  }
});

test('rehidrata do storage assíncrono e restaura perfil e progresso e preserva a sala antiga', async () => {
  let storedValue = JSON.stringify({
    state: {
      profile: { name: 'Bia', bio: 'Lendo o mundo', bioAttribution: 'Autora' },
      books: [{ ...readingBook, currentPage: 84 }],
      activeBookId: readingBook.id,
      isLampOn: false,
      ambienceMode: 'sunset',
      wallPaletteId: 'warm-terracotta',
      floorPaletteId: 'warm-cherry',
      rugPaletteId: 'velvet-burgundy',
      bookcasePaletteId: 'rustic-mahogany',
      catId: 'black-catnap',
      leftWallItem: 'window',
      leftWallPosterBookId: undefined,
      leftWallWindowStyle: 'golden-oak',
      leftWallFrameColor: 'antique-gold',
      pictureFrameSize: '1:2',
      pictureFrameStyleId: 'antique-gold',
      pictureFramePhotoUri: 'file:///storage/rehydrated-photo.jpg',
      readingDays: ['2026-09-29'],
    },
    version: 1,
  });
  const fakeStorage = {
    getItem: async () => storedValue,
    setItem: async (_key: string, value: string) => { storedValue = value; },
    removeItem: async () => { storedValue = ''; },
  };
  const originalStorage = useLibraryStore.persist.getOptions().storage;

  useLibraryStore.persist.setOptions({ storage: createJSONStorage(() => fakeStorage) });
  await useLibraryStore.persist.rehydrate();

  const state = useLibraryStore.getState();
  assert.equal(state.profile.name, 'Bia');
  assert.equal(state.books[0]?.currentPage, 84);
  assert.equal(state.activeBookId, readingBook.id);
  assert.equal(state.isLampOn, false);
  assert.equal(state.ambienceMode, 'sunset');
  assert.equal(state.catId, 'black-catnap');
  assert.equal(state.pictureFramePhotoUri, 'file:///storage/rehydrated-photo.jpg');
  assert.equal(state.leftWallItem, 'window');
  assert.equal(state.roomCustomizationVersion, 1);
  assert.deepEqual(state.readingDays, ['2026-09-29']);
  assert.equal(state._hasHydrated, true);

  useLibraryStore.persist.setOptions({ storage: originalStorage });
  useLibraryStore.setState({
    _hasHydrated: false,
    books: [],
    readingDays: [],
    activeBookId: undefined,
    completingBookId: undefined,
    isLampOn: true,
    ambienceMode: 'auto',
    wallPaletteId: DEFAULT_WALL_PALETTE_ID,
    floorPaletteId: DEFAULT_FLOOR_PALETTE_ID,
    rugPaletteId: DEFAULT_RUG_PALETTE_ID,
    bookcasePaletteId: DEFAULT_BOOKCASE_PALETTE_ID,
    catId: DEFAULT_CAT_ID,
    leftWallItem: DEFAULT_LEFT_WALL_ITEM,
    leftWallPosterBookId: undefined,
    leftWallWindowStyle: DEFAULT_WINDOW_STYLE_ID,
    leftWallFrameColor: DEFAULT_POSTER_FRAME_ID,
    pictureFrameSize: DEFAULT_PICTURE_FRAME_SIZE,
    pictureFrameStyleId: DEFAULT_PICTURE_FRAME_STYLE_ID,
    pictureFramePhotoUri: null,
    profile: { name: 'Leitor(a)', bio: 'Sempre imaginei que o paraíso fosse uma espécie de biblioteca.', bioAttribution: 'Jorge Luis Borges' },
  });
});

test('updateProfile aplica trim e rejeita nome vazio', () => {
  const store = useLibraryStore.getState();
  store.updateProfile({ name: '  Clara  ', bio: '  Uma bio  ', bioAttribution: '  Fonte  ' });
  assert.deepEqual(useLibraryStore.getState().profile, {
    name: 'Clara',
    bio: 'Uma bio',
    bioAttribution: 'Fonte',
  });

  store.updateProfile({ name: '   ' });
  assert.equal(useLibraryStore.getState().profile.name, 'Clara');

  store.updateProfile({ name: 'Leitor(a)', bio: 'Sempre imaginei que o paraíso fosse uma espécie de biblioteca.', bioAttribution: 'Jorge Luis Borges' });
});

test('favoritos pessoais independem da nota e dos três destaques do perfil', () => {
  const original = useLibraryStore.getState();
  const books = Array.from({ length: 6 }, (_, i) => ({ ...readingBook, id: String(i) }));
  try {
    useLibraryStore.setState({ books, favoriteBookIds: ['5'], completingBookId: undefined });
    const store = useLibraryStore.getState();
    store.updateOpinion('5', { isFavorite: true });
    store.requestCompletion('0', undefined, true);
    store.finalizeCompletion('0');
    for (const [index, rating] of [0.5, 2, 3.5, 5].entries()) {
      store.completeBook(String(index + 1), { rating, isFavorite: true });
    }
    store.reopenBook('0');
    const snapshot = normalizePersistedState(getCurrentLibrarySnapshot());
    assert.equal(snapshot.books.filter(book => book.isFavorite).length, 5);
    assert.deepEqual(snapshot.favoriteBookIds, ['5']);
    const reread = snapshot.books.find(book => book.id === '0')!;
    assert.ok(reread.isFavorite);
    const previous = reread.completions![0];
    store.updateBookCompletion('0', previous.id, { ...previous, isFavorite: false });
    assert.equal(useLibraryStore.getState().books.filter(book => book.isFavorite).length, 4);
    assert.deepEqual(useLibraryStore.getState().favoriteBookIds, ['5']);
  } finally {
    useLibraryStore.setState(original);
  }
});

test('favoritos preservam a ordem, limitam três livros e descartam referências inválidas', () => {
  const books = Array.from({ length: 4 }, (_, index) => ({ ...readingBook, id: `favorite-${index}` }));
  const snapshot = normalizePersistedState({ books, favoriteBookIds: ['favorite-2', 'missing', 'favorite-2', 'favorite-0', 'favorite-1', 'favorite-3'] });
  assert.deepEqual(snapshot.favoriteBookIds, ['favorite-2', 'favorite-0', 'favorite-1']);
  assert.deepEqual(createPersistedState(snapshot).favoriteBookIds, snapshot.favoriteBookIds);
  assert.deepEqual(normalizePersistedState({ books }).favoriteBookIds, []);
});

test('favoritos podem ser trocados e são removidos quando o livro sai do acervo', () => {
  const original = useLibraryStore.getState();
  const books = Array.from({ length: 4 }, (_, index) => ({ ...readingBook, id: `favorite-${index}` }));
  try {
    useLibraryStore.setState({ books, favoriteBookIds: [] });
    for (const book of books) useLibraryStore.getState().toggleFavoriteBook(book.id);
    useLibraryStore.getState().toggleFavoriteBook('missing');
    assert.deepEqual(useLibraryStore.getState().favoriteBookIds, ['favorite-0', 'favorite-1', 'favorite-2']);
    useLibraryStore.getState().toggleFavoriteBook('favorite-1');
    useLibraryStore.getState().toggleFavoriteBook('favorite-3');
    assert.deepEqual(useLibraryStore.getState().favoriteBookIds, ['favorite-0', 'favorite-2', 'favorite-3']);
    useLibraryStore.getState().removeBook('favorite-0');
    assert.deepEqual(useLibraryStore.getState().favoriteBookIds, ['favorite-2', 'favorite-3']);
  } finally {
    useLibraryStore.setState(original);
  }
});

test('concluir um livro oferece a capa uma vez sem persistir a apresentação', () => {
  const original = useLibraryStore.getState();
  try {
    useLibraryStore.setState({ books: [readingBook], completingBookId: undefined, coverRewardBookId: undefined });
    useLibraryStore.getState().requestCompletion(readingBook.id);
    useLibraryStore.getState().finalizeCompletion(readingBook.id);
    assert.equal(useLibraryStore.getState().books[0].status, 'completed');
    assert.equal(useLibraryStore.getState().coverRewardBookId, readingBook.id);
    assert.equal('coverRewardBookId' in getCurrentLibrarySnapshot(), false);
    useLibraryStore.getState().dismissCoverReward();
    useLibraryStore.getState().completeBook(readingBook.id);
    assert.equal(useLibraryStore.getState().coverRewardBookId, undefined);

    useLibraryStore.setState({ books: [{ ...readingBook, status: 'want-to-read' }] });
    useLibraryStore.getState().completeBook(readingBook.id);
    assert.equal(useLibraryStore.getState().coverRewardBookId, readingBook.id);
  } finally {
    useLibraryStore.setState(original);
  }
});

test('releitura preserva a conclusão anterior e sincroniza avaliações independentes', () => {
  const original = useLibraryStore.getState();
  const legacy = normalizePersistedState({ books: [{
    ...readingBook, status: 'completed', completedOn: '2026-01-10', rating: 3, notes: 'Primeira leitura',
  }] });
  useLibraryStore.setState({ ...legacy, completingBookId: undefined });
  try {
    const store = useLibraryStore.getState();
    store.reopenBook(readingBook.id);
    assert.equal(useLibraryStore.getState().books[0]?.completedOn, undefined);
    store.updateOpinion(readingBook.id, { rating: 5, notes: 'Releitura', categoryRatings: { pace: 4 } });
    store.requestCompletion(readingBook.id);
    store.finalizeCompletion(readingBook.id);
    const restored = normalizeCloudLibrarySnapshot(createCloudLibrarySnapshot(getCurrentLibrarySnapshot()), null);
    const history = restored?.books[0]?.completions;
    assert.equal(history?.length, 2);
    assert.equal(history?.[0]?.date, '2026-01-10');
    assert.equal(history?.[0]?.notes, 'Primeira leitura');
    assert.equal(history?.[0]?.rating, 3);
    assert.equal(history?.[1]?.notes, 'Releitura');
    assert.equal(history?.[1]?.rating, 5);
    assert.deepEqual(history?.[1]?.categoryRatings, { pace: 4 });
    assert.notEqual(history?.[0]?.id, history?.[1]?.id);
    store.updateBookCompletion(readingBook.id, 'legacy', { date: '2026-01-11', rating: 2.5, categoryRatings: { world: 4.5 }, notes: 'Primeira leitura revisada' });
    const edited = useLibraryStore.getState().books[0];
    assert.equal(edited?.completions?.[0]?.date, '2026-01-11');
    assert.equal(edited?.completions?.[0]?.rating, 2.5);
    assert.equal(edited?.completions?.[0]?.categoryRatings?.world, 4.5);
    assert.equal(edited?.completions?.[1]?.notes, 'Releitura');
    assert.equal(edited?.rating, 5);
  } finally {
    useLibraryStore.setState(original);
  }
});

test('arraste aceita meias estrelas e limita o valor nas duas extremidades', () => {
  assert.equal(ratingAtPosition(0, 0), undefined);
  assert.equal(ratingAtPosition(-20, 300), 0.5);
  assert.equal(ratingAtPosition(340, 300), 5);
  for (let i = 0; i < 10; i++) {
    assert.equal(ratingAtPosition(i * 30 + 15, 300), (i + 1) / 2);
  }
});
