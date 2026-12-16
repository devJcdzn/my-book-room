import { readingDestination } from '../src/utils/deep-links';
import { pagePercent, percentPage } from '../src/utils/reading-progress';
import assert from 'node:assert/strict';
import test from 'node:test';

import type { Book } from '../src/types/book';
import { createPersistedState, getReadingTimerElapsedMs, normalizePersistedState, useLibraryStore } from '../src/store/library-store';
import { ONBOARDING_VERSION, TOUR } from '../src/utils/onboarding';
import { localDateKey } from '../src/utils/reading-days';

const book: Book = {
  id: 'timer-book',
  source: 'manual',
  title: 'Livro do timer',
  author: 'Autora',
  coverColor: '#486A55',
  totalPages: 240,
  currentPage: 84,
  status: 'reading',
};

test('snapshots antigos ganham coleções de sessão vazias e preservam os timers válidos', () => {
  const legacy = normalizePersistedState({ books: [book] });
  assert.deepEqual(legacy.readingSessions, []);
  assert.equal(legacy.activeReadingTimer, undefined);

  const original = useLibraryStore.getState();
  try {
    useLibraryStore.setState({
      ...original,
      books: [book],
      deskBookIds: [book.id],
      activeBookId: book.id,
      activeReadingTimer: undefined,
      readingSessions: [],
    });
    assert.equal(useLibraryStore.getState().startReadingTimer(book.id), true);
    assert.equal(useLibraryStore.getState().startReadingTimer(book.id), false);
    const snapshot = createPersistedState(useLibraryStore.getState());
    assert.equal(snapshot.activeReadingTimer?.bookTitle, book.title);
    assert.equal(snapshot.activeReadingTimer?.startingPage, book.currentPage);
  } finally {
    useLibraryStore.setState(original);
  }
});

test('cronômetro restaurado inclui o tempo bloqueado sem depender de ticks em segundo plano', () => {
  const startedAt = '2026-12-16T23:58:00.000Z';
  const timer = {
    id: 'locked', bookId: book.id, bookTitle: book.title, bookAuthor: book.author,
    totalPages: book.totalPages, startingPage: book.currentPage, coverColor: book.coverColor,
    phase: 'running', elapsedMs: 15000, startedAt, segmentStartedAt: startedAt,
  };
  const restored = normalizePersistedState({ books: [book], activeReadingTimer: timer }).activeReadingTimer;
  assert.ok(restored);
  const unlockedAt = Date.parse('2026-12-17T00:08:00.000Z');
  assert.equal(getReadingTimerElapsedMs(restored, unlockedAt), 615000);
  assert.equal(getReadingTimerElapsedMs({ ...restored, phase: 'paused' }, unlockedAt), 15000);
});

test('pausa, retomada e salvamento congelam o tempo e atualizam páginas e calendário', () => {
  const original = useLibraryStore.getState();
  try {
    useLibraryStore.setState({
      ...original,
      books: [book],
      deskBookIds: [book.id],
      activeBookId: book.id,
      activeReadingTimer: undefined,
      readingSessions: [],
      readingDays: [],
      onboardingStatus: 'in_progress', onboardingVersion: ONBOARDING_VERSION, onboardingStep: TOUR.start,
    });
    const state = useLibraryStore.getState();
    assert.equal(state.startReadingTimer(book.id), true);

    const started = useLibraryStore.getState().activeReadingTimer!;
    useLibraryStore.setState({ activeReadingTimer: {
      ...started,
      elapsedMs: 8_000,
      segmentStartedAt: new Date(Date.now() - 12_000).toISOString(),
    } });
    useLibraryStore.getState().pauseReadingTimer();
    const paused = useLibraryStore.getState().activeReadingTimer!;
    assert.equal(paused.phase, 'paused');
    assert.ok(paused.elapsedMs >= 19_000);

    useLibraryStore.getState().resumeReadingTimer();
    assert.equal(useLibraryStore.getState().onboardingStep, TOUR.memory);
    useLibraryStore.getState().addReadingEntry(book.id, { text: 'Uma memória da leitura.' });
    assert.equal(useLibraryStore.getState().books[0]?.readingEntries?.[0]?.text, 'Uma memória da leitura.');
    assert.equal(useLibraryStore.getState().onboardingStep, TOUR.finish);
    useLibraryStore.getState().finishReadingTimer();
    const review = useLibraryStore.getState().activeReadingTimer!;
    assert.equal(review.phase, 'review');
    assert.equal(normalizePersistedState({ books: [book], activeReadingTimer: review }).activeReadingTimer?.phase, 'review');
    assert.equal(useLibraryStore.getState().saveReadingSession({ name: 'Inválida', endingPage: 83 }), undefined);
    assert.ok(useLibraryStore.getState().activeReadingTimer);

    const session = useLibraryStore.getState().saveReadingSession({
      name: 'Capítulo da manhã',
      description: 'Uma boa leitura.',
      endingPage: 100,
    });
    assert.ok(session);
    assert.equal(session.pagesRead, 16);
    assert.equal(session.startingPage, 84);
    assert.equal(session.endingPage, 100);
    assert.ok(session.durationSeconds >= 19);

    const savedState = useLibraryStore.getState();
    assert.equal(createPersistedState(savedState).onboardingStep, TOUR.goal);
    assert.equal(savedState.saveReadingSession({ name: 'Duplicada', endingPage: 100 }), undefined);
    assert.equal(useLibraryStore.getState().readingSessions.length, 1);
    assert.equal(savedState.activeReadingTimer, undefined);
    assert.equal(savedState.books[0]?.currentPage, 100);
    assert.ok(savedState.readingDays.includes(localDateKey(new Date(session.endedAt))));
    assert.equal(createPersistedState(savedState).readingSessions[0]?.id, session.id);
  } finally {
    useLibraryStore.setState(original);
  }
});

test('nota rápida entra no diário com título e página vinculados ao livro', () => {
  const original = useLibraryStore.getState();
  try {
    useLibraryStore.setState({ ...original, books: [book] });
    useLibraryStore.getState().addReadingEntry(book.id, {
      title: 'Nota de leitura',
      text: 'Guardar esta passagem.',
      page: book.currentPage,
    });
    const entry = useLibraryStore.getState().books[0]?.readingEntries?.[0];
    assert.equal(entry?.title, 'Nota de leitura');
    assert.equal(entry?.text, 'Guardar esta passagem.');
    assert.equal(entry?.page, 84);
  } finally {
    useLibraryStore.setState(original);
  }
});

const manualInput = (id: string, overrides = {}) => ({
  id, name: '', startingPage: 84, endingPage: 90, readingDate: '2026-09-20', ...overrides,
});

function withHistory(run: () => void) {
  const original = useLibraryStore.getState();
  useLibraryStore.setState({ books: [book], readingSessions: [], readingDays: ['2026-09-01'],
    legacyReadingDays: ['2026-09-01'], readingHistoryVersion: 1, activeReadingTimer: undefined,
    completingBookId: undefined, coverRewardBookId: undefined, deskBookIds: [book.id], activeBookId: book.id });
  try { run(); } finally { useLibraryStore.setState(original); }
}

test('manual retroativo preserva tempo desconhecido, marcador e dias legados ao editar e excluir', () => withHistory(() => {
  const state = useLibraryStore.getState();
  const saved = state.addManualReading(book.id, manualInput('manual-1'))!;
  assert.equal(saved.source, 'manual');
  assert.equal(saved.name, 'Leitura');
  assert.equal(saved.durationSeconds, undefined);
  assert.equal(saved.startedAt, undefined);
  assert.equal(saved.endedAt, undefined);
  assert.equal(useLibraryStore.getState().books[0].currentPage, 90);
  assert.equal(state.addManualReading(book.id, manualInput('manual-1')), undefined);
  assert.equal(useLibraryStore.getState().readingSessions.length, 1);
  state.updateReadingSession(saved.id, { name: 'Ontem', startingPage: 10, endingPage: 20, readingDate: '2026-09-21' });
  assert.equal(useLibraryStore.getState().books[0].currentPage, 90);
  assert.deepEqual(useLibraryStore.getState().readingDays, ['2026-09-01', '2026-09-21']);
  const restored = normalizePersistedState(JSON.parse(JSON.stringify(createPersistedState(useLibraryStore.getState()))));
  assert.deepEqual(restored.readingDays, ['2026-09-01', '2026-09-21']);
  assert.equal(restored.readingSessions[0].durationSeconds, undefined);
  useLibraryStore.setState(restored);
  state.removeReadingSession(saved.id);
  assert.deepEqual(useLibraryStore.getState().readingDays, ['2026-09-01']);
  assert.equal(useLibraryStore.getState().books[0].currentPage, 90);
}));

test('valida data, limites, tempo positivo e conflito com timer no próprio livro', () => withHistory(() => {
  const state = useLibraryStore.getState();
  for (const overrides of [{ readingDate: '2099-01-01' }, { readingDate: '2026-02-30' },
    { startingPage: -1 }, { endingPage: 241 }, { endingPage: 83 }, { startingPage: 84.5 },
    { endingPage: 84 }, { durationSeconds: -1 }, { durationSeconds: NaN }]) {
    assert.equal(state.addManualReading(book.id, manualInput('invalid', overrides)), undefined);
  }
  assert.ok(state.addManualReading(book.id, manualInput('time-only', { endingPage: 84, durationSeconds: 600 })));
  assert.equal(useLibraryStore.getState().books[0].currentPage, 84);
  assert.equal(state.startReadingTimer(book.id), true);
  assert.equal(state.addManualReading(book.id, manualInput('timer-blocked')), undefined);
  state.discardReadingTimer();
  assert.ok(state.addManualReading(book.id, manualInput('after-timer')));
}));

test('correção não registra leitura nem conclui; conclusão, reabertura e reconclusão preservam histórico', () => withHistory(() => {
  const state = useLibraryStore.getState();
  state.addManualReading(book.id, manualInput('preserved'));
  state.updateProgress(book.id, book.totalPages);
  assert.equal(useLibraryStore.getState().books[0].status, 'reading');
  assert.equal(useLibraryStore.getState().books[0].completedOn, undefined);
  assert.deepEqual(useLibraryStore.getState().readingDays, ['2026-09-01', '2026-09-20']);
  state.completeBook(book.id);
  assert.equal(useLibraryStore.getState().books[0].completedOn, localDateKey(new Date()));
  state.updateCompletedOn(book.id, '2026-09-22');
  assert.equal(useLibraryStore.getState().books[0].completedOn, '2026-09-22');
  state.updateCompletedOn(book.id, '2099-01-01');
  assert.equal(useLibraryStore.getState().books[0].completedOn, '2026-09-22');
  state.reopenBook(book.id);
  assert.equal(useLibraryStore.getState().books[0].completedOn, undefined);
  assert.equal(useLibraryStore.getState().readingSessions.length, 1);
  state.requestCompletion(book.id, '2026-09-24');
  state.finalizeCompletion(book.id);
  const completed = useLibraryStore.getState().books[0];
  assert.equal(completed.completedOn, '2026-09-24');
  assert.deepEqual(completed.completions?.map(item => item.date), ['2026-09-22', '2026-09-24']);
}));

test('migração preserva sessões e dias anteriores sem inventar conclusão ou atividades', () => {
  const oldSession = { id: 'old', bookId: book.id, bookTitle: book.title, bookAuthor: book.author,
    coverColor: book.coverColor, totalPages: 240, name: 'Antes', startingPage: 10, endingPage: 20,
    pagesRead: 10, startedAt: '2026-09-20T11:00:00Z', endedAt: '2026-09-20T11:20:00Z', durationSeconds: 1200 };
  const migrated = normalizePersistedState({ books: [book, { ...book, id: 'old-done', status: 'completed' }],
    readingDays: ['2026-09-01', '2026-09-20'], readingSessions: [oldSession] });
  assert.equal(migrated.readingHistoryVersion, 3);
  assert.deepEqual(migrated.legacyReadingDays, ['2026-09-01', '2026-09-20']);
  assert.equal(migrated.readingSessions.length, 1);
  assert.equal(migrated.readingSessions[0].source, 'timer');
  assert.equal(migrated.readingSessions[0].id, oldSession.id);
  assert.equal(migrated.readingSessions[0].endedAt, oldSession.endedAt);
  assert.equal(migrated.books[1].completedOn, undefined);
  withHistory(() => {
    useLibraryStore.setState(migrated);
    useLibraryStore.getState().removeReadingSession('old');
    assert.deepEqual(useLibraryStore.getState().readingDays, ['2026-09-01', '2026-09-20']);
  });
});

test('guia avança à meta só depois de salvar uma leitura manual do livro escolhido', () => withHistory(() => {
  useLibraryStore.setState({ onboardingStatus: 'in_progress', onboardingStep: TOUR.start });
  const { addManualReading } = useLibraryStore.getState();
  assert.equal(addManualReading(book.id, manualInput('invalid', { endingPage: 80 })), undefined);
  assert.equal(useLibraryStore.getState().onboardingStep, TOUR.start);
  assert.ok(addManualReading(book.id, manualInput('guided')));
  assert.equal(useLibraryStore.getState().onboardingStep, TOUR.goal);
  assert.equal(useLibraryStore.getState().activeReadingTimer, undefined);
}));

test('Sugere o nome pelo horário local de início da leitura', async () => {
  const { suggestedSessionName } = await import('../src/utils/reading-session');
  for (const [hour, period] of [[0, 'madrugada'], [5, 'madrugada'], [6, 'manhã'], [11, 'manhã'],
    [12, 'tarde'], [17, 'tarde'], [18, 'noite'], [23, 'noite']] as const) {
    const start = new Date(2026, 11, 13, hour, 0).toISOString();
    assert.equal(suggestedSessionName(start), 'Leitura da ' + period);
  }
  assert.equal(suggestedSessionName(''), 'Sessão de leitura');
});

test('porcentagem preserva limites e não conclui uma edição curta antes de 100%', () => {
  assert.equal(percentPage(43, 397), 171);
  assert.equal(percentPage(99, 14), 13);
  assert.equal(percentPage(100, 14), 14);
  assert.equal(percentPage(75, 0), 0);
  assert.equal(pagePercent(1003, 1004), 99);
});

test('registro manual em porcentagem conta o dia sem inventar páginas e pode ser editado', () => {
  const store = useLibraryStore.getState();
  try {
    useLibraryStore.setState({ books: [{ ...book, totalPages: 0, currentPage: 0 }], readingSessions: [], activeReadingTimer: undefined });
    const input = { id: 'manual-percent', name: 'Kindle', startingPage: 0, endingPage: 0,
      startingPercent: 20, endingPercent: 35, readingDate: '2025-01-05' };
    assert.equal(store.addManualReading(book.id, { ...input, endingPercent: 19 }), undefined);
    assert.equal(store.addManualReading(book.id, input)?.pagesRead, 0);
    assert.ok(useLibraryStore.getState().readingDays.includes(input.readingDate));
    store.updateReadingSession(input.id, { ...input, endingPercent: 43 });
    assert.equal(useLibraryStore.getState().books[0].currentPercent, 43);
    assert.equal(useLibraryStore.getState().readingSessions[0].endingPercent, 43);
  } finally {
    useLibraryStore.setState(store);
  }
});

test('cronômetro converte porcentagens em páginas e retoma na mesma unidade', () => withHistory(() => {
  const state = useLibraryStore.getState();
  assert.ok(state.startReadingTimer(book.id));
  state.finishReadingTimer();
  const session = state.saveReadingSession({
    name: 'Kindle', startingPercent: 35, endingPercent: 50, endingPage: percentPage(50, book.totalPages),
  });
  assert.equal(session?.pagesRead, 36);
  assert.equal(useLibraryStore.getState().books[0].currentPage, 120);
  assert.ok(state.startReadingTimer(book.id));
  assert.equal(useLibraryStore.getState().activeReadingTimer?.startingPercent, 50);
}));

test('atalhos recuperam o modo da sessão sem confundir pausa, revisão ou outro cronômetro', () => withHistory(() => {
  const store = useLibraryStore.getState();
  assert.ok(store.startReadingTimer(book.id));
  const id = useLibraryStore.getState().activeReadingTimer!.id;
  const restore = () => normalizePersistedState(createPersistedState(useLibraryStore.getState()));
  assert.equal(readingDestination(restore(), id), '/');
  useLibraryStore.setState({ focusSessionId: id });
  assert.equal(readingDestination(restore(), id), '/reading-timer');
  store.pauseReadingTimer();
  assert.equal(readingDestination(restore()), '/reading-timer');
  useLibraryStore.setState({ focusSessionId: undefined });
  assert.equal(readingDestination(restore()), '/');
  store.finishReadingTimer();
  assert.equal(readingDestination(restore(), id), '/reading-timer');
  assert.equal(readingDestination(restore(), 'old'), '/');
  const elapsed = restore().activeReadingTimer?.elapsedMs;
  store.resumeReadingTimer();
  assert.equal(restore().activeReadingTimer?.phase, 'running');
  assert.equal(restore().activeReadingTimer?.elapsedMs, elapsed);
}));

test('guardar o último livro mantém a mesa vazia após restaurar, sem mudar a biblioteca', () => {
  const original = useLibraryStore.getState();
  try {
    const books = [{ ...book, shelfId: 'reading-default' }];
    useLibraryStore.setState({ books, deskBookIds: [book.id], activeBookId: book.id, activeReadingTimer: undefined });
    const undo = original.removeFromDesk(book.id);
    assert.ok(undo);
    const saved = useLibraryStore.getState();
    assert.equal(saved.books, books);
    assert.equal(saved.activeBookId, undefined);
    assert.deepEqual(saved.deskBookIds, []);
    const snapshot = createPersistedState(saved);
    const restored = normalizePersistedState({ ...snapshot, activeBookId: book.id });
    assert.deepEqual(restored.deskBookIds, []);
    assert.equal(restored.activeBookId, undefined);
    assert.equal(restored.books[0].currentPage, book.currentPage);
    undo();
    assert.deepEqual(useLibraryStore.getState().deskBookIds, [book.id]);
  } finally {
    useLibraryStore.setState(original);
  }
});

test('desfazer restaura a ordem e o destaque da mesa sem substituir escolhas posteriores', () => {
  const original = useLibraryStore.getState();
  try {
    const books = [book, { ...book, id: 'b' }, { ...book, id: 'c' }];
    const deskBookIds = books.map(item => item.id);
    useLibraryStore.setState({ books, deskBookIds, activeBookId: 'b', activeReadingTimer: undefined });
    const undo = original.removeFromDesk('b');
    assert.ok(undo);
    assert.equal(useLibraryStore.getState().activeBookId, book.id);
    undo();
    assert.deepEqual(useLibraryStore.getState().deskBookIds, deskBookIds);
    assert.equal(useLibraryStore.getState().activeBookId, 'b');
    const stale = original.removeFromDesk('b');
    original.selectActiveBook('c');
    stale?.();
    assert.deepEqual(useLibraryStore.getState().deskBookIds, [book.id, 'c']);
    assert.equal(useLibraryStore.getState().activeBookId, 'c');
  } finally {
    useLibraryStore.setState(original);
  }
});

test('sessões em andamento e pausadas protegem apenas o livro da sessão', () => {
  const original = useLibraryStore.getState();
  try {
    useLibraryStore.setState({ books: [book, { ...book, id: 'b' }], deskBookIds: [book.id, 'b'],
      activeBookId: book.id, activeReadingTimer: undefined });
    assert.ok(original.startReadingTimer(book.id));
    assert.equal(original.removeFromDesk(book.id), undefined);
    assert.ok(original.removeFromDesk('b'));
    original.pauseReadingTimer();
    assert.equal(useLibraryStore.getState().activeReadingTimer?.phase, 'paused');
    assert.equal(original.removeFromDesk(book.id), undefined);
    assert.deepEqual(useLibraryStore.getState().deskBookIds, [book.id]);
  } finally {
    useLibraryStore.setState(original);
  }
});
