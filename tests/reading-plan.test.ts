import assert from 'node:assert/strict';
import test from 'node:test';
import { accessibleTheme, profileThemes, visibleTheme } from '../src/profile-theme';
import { isBetaUnlockAll } from '../src/config/features';
import { createCloudLibrarySnapshot, normalizeCloudLibrarySnapshot } from '../src/services/library-sync';
import { buildPublicSharedRoomPayload } from '../src/services/shared-room-hub';
import { getCurrentLibrarySnapshot, normalizePersistedState, useLibraryStore } from '../src/store/library-store';
import type { Book, ReadingSession } from '../src/types/book';
import { localDateKey } from '../src/utils/reading-days';
import { paceForMinutes, suggestedRhythms, planWeek, planFeedback, planProgress, projectedDeadline, secondsPerPage, validPlan, withProgress, type ReadingPlan } from '../src/utils/reading-plan';

const monday = '2026-12-14';
const tuesday = '2026-12-15';
const plan: ReadingPlan = {
  mode: 'deadline', days: [1,2,3,4,5], deadline: '2026-12-18', paused: false, referenceDate: monday, referencePage: 20,
};
const book: Book = {
  id: 'plan-book', title: 'Livro', author: 'Ana', source: 'manual', coverColor: '#536149',
  currentPage: 20, totalPages: 120, status: 'reading', readingPlan: plan,
};

test('prazo inclusivo, ritmo, fins de semana e virada do ano', () => {
  assert.equal(projectedDeadline(monday, plan.days, 100, 20), plan.deadline);
  assert.equal(projectedDeadline(monday, plan.days, 101, 20), '2026-12-21');
  assert.equal(projectedDeadline('2026-12-31', [5], 1, 10), '2027-01-01');
  assert.equal(projectedDeadline(monday, [], 10, 1), '');
  assert.equal(validPlan({ ...plan, days: [] }), false);
  const paced: ReadingPlan = { ...plan, mode: 'pace', pace: 22 };
  assert.equal(planProgress(paced, book, monday).target, 22);
  assert.equal(planProgress(paced, book, tuesday).target, 25);
  assert.equal(planProgress(plan, book, '2026-12-19').status, 'expired');
  assert.equal(planProgress({ ...plan, paused: true }, book, tuesday).status, 'paused');
  assert.equal(planProgress({ ...plan, days: [2] }, book, monday).status, 'free');
});

test('sessões acumulam sem trocar a meta do dia, avanço e atraso redistribuem amanhã', () => {
  const first = withProgress(book, 32, monday, monday);
  assert.equal(planFeedback(first, monday), 'Faltam 8 páginas para hoje.');
  const second = withProgress(first, 40, monday, monday);
  assert.equal(planFeedback(second, monday), 'Planejamento de hoje concluído!');
  const ahead = withProgress(second, 52, monday, monday);
  assert.equal(planFeedback(ahead, monday), 'Você adiantou 12 páginas.');
  assert.equal(planProgress(ahead.readingPlan!, ahead, tuesday).target, 17);
  assert.equal(planProgress(plan, book, tuesday).target, 25);
  assert.equal(planProgress(plan, { ...book, totalPages: 130 }, monday).target, 22);
  const retro = withProgress(first, 38, '2026-12-13', monday);
  assert.equal(planProgress(retro.readingPlan!, retro, monday).done, 12);
  assert.equal(planProgress(plan, withProgress(book, 120, monday, monday), monday).status, 'finished');
});

test('tempo estimado exige amostra e prioriza o próprio livro', () => {
  const session = { source: 'timer', bookId: book.id, pagesRead: 10, durationSeconds: 300 } as ReadingSession;
  assert.equal(secondsPerPage([], book.id), undefined);
  assert.equal(secondsPerPage([session], 'outro'), 30);
  assert.equal(secondsPerPage([session, { ...session, bookId: 'outro', durationSeconds: 600 }], book.id), 30);
});

test('planos independentes persistem no backup privado e ficam fora da sala pública', () => {
  const other = { ...book, id: 'other', readingPlan: undefined, totalPages: 0, currentPage: 0 };
  useLibraryStore.setState({ books: [book, other] });
  useLibraryStore.getState().setReadingPlan(other.id, { ...plan, referencePage: 0, paused: true }, 300);
  const snapshot = getCurrentLibrarySnapshot();
  const restored = normalizeCloudLibrarySnapshot(JSON.parse(JSON.stringify(createCloudLibrarySnapshot(snapshot))), null);
  assert.deepEqual(restored.books[0].readingPlan, plan);
  assert.equal(restored.books[1].readingPlan?.paused, true);
  assert.equal(restored.books[1].totalPages, 300);
  assert.equal(normalizePersistedState({ books: [other] }).books[0].readingPlan, undefined);
  const publicRoom = buildPublicSharedRoomPayload({ ...useLibraryStore.getState(), books: restored.books }, { isListed: true, includeProgress: true });
  assert.doesNotMatch(JSON.stringify(publicRoom), /readingPlan|referencePage|deadline/);
  useLibraryStore.getState().setReadingPlan(book.id, undefined);
  assert.equal(useLibraryStore.getState().books[0].readingPlan, undefined);
  assert.equal(useLibraryStore.getState().books[0].currentPage, 20);
  useLibraryStore.getState().setReadingPlan(book.id, plan);
  useLibraryStore.getState().updateProgress(book.id, 25);
  useLibraryStore.getState().updateProgress(book.id, 22);
  assert.equal(useLibraryStore.getState().books[0].currentPage, 22);
  useLibraryStore.getState().completeBook(book.id);
  assert.equal(useLibraryStore.getState().books.find(b => b.id === book.id)?.readingPlan, undefined);
  useLibraryStore.getState().removeBook(other.id);
  assert.equal(useLibraryStore.getState().books.some(b => b.id === other.id), false);
});

test('só as duas edições douradas exigem Plus fora do beta', () => {
  assert.equal(profileThemes.length, 6);
  for (const id of profileThemes) {
    const free = id === 'gold' || id === 'goldDark' ? 'default' : id;
    assert.equal(accessibleTheme(id, false), free);
    assert.equal(visibleTheme(id, false), isBetaUnlockAll() ? id : free);
    assert.equal(visibleTheme(id, true), id);
  }
});

test('sessão manual e cronômetro compartilham a mesma meta diária após restauração', () => {
  const today = localDateKey(new Date());
  const daily = { ...plan, days: [0,1,2,3,4,5,6], deadline: today, referenceDate: today };
  const state = useLibraryStore.getState;
  useLibraryStore.setState({ books: [{ ...book, readingPlan: daily }], activeBookId: book.id, deskBookIds: [book.id], readingSessions: [] });
  assert.ok(state().addManualReading(book.id, { id: 'manual', name: 'Manhã', startingPage: 20, endingPage: 30, readingDate: today }));
  assert.ok(state().startReadingTimer(book.id));
  useLibraryStore.setState({ activeReadingTimer: { ...state().activeReadingTimer!, elapsedMs: 90000 } });
  state().finishReadingTimer();
  assert.ok(state().saveReadingSession({ name: 'Noite', endingPage: 45 }));
  const restored = normalizePersistedState(JSON.parse(JSON.stringify(getCurrentLibrarySnapshot()))).books[0];
  const result = planProgress(restored.readingPlan!, restored, today);
  assert.equal(result.done, 25);
  assert.equal(result.target, 100);
});

test('tempo por dia usa páginas inteiras e restaura a estimativa salva', () => {
  assert.equal(paceForMinutes(15), 0);
  assert.equal(paceForMinutes(1, 90), 0);
  assert.equal(paceForMinutes(20, 90), 13);
  const timed: ReadingPlan = { ...plan, mode: 'time', minutes: 20, pace: 13, deadline: projectedDeadline(monday, plan.days, 100, 13) };
  assert.equal(validPlan({ ...timed, minutes: undefined }), false);
  const restored = normalizePersistedState({ books: [{ ...book, readingPlan: timed }] });
  assert.deepEqual(restored.books[0].readingPlan, timed);
  assert.equal(planProgress(timed, book, monday).target, 13);
  assert.deepEqual(planWeek(timed, monday, 100, 0).map(d => d.pages), [13,13,13,13,13,0,0]);
  const next = planWeek(timed, monday, 100, 1);
  assert.deepEqual(next.map(d => d.pages), [13,13,9,0,0,0,0]);
  assert.equal(next[6].page, 120);
});

test('linha do tempo distribui o resto e preserva os dias livres', () => {
  assert.deepEqual(planWeek(plan, monday, 12, 0).map(d => d.pages), [3,3,2,2,2,0,0]);
  assert.deepEqual(planWeek({ ...plan, days: [2,4] }, monday, 11, 0).map(d => d.page), [20,26,26,31,31,31,31]);
});

test('ritmos usam a mediana dos totais diários e só cronômetro para minutos', () => {
  const sessions = [
    { source: 'timer', readingDate: monday, pagesRead: 8, durationSeconds: 600 },
    { source: 'timer', readingDate: monday, pagesRead: 12, durationSeconds: 600 },
    { source: 'manual', readingDate: tuesday, pagesRead: 16 },
    { source: 'manual', readingDate: '2026-12-16', pagesRead: 200 },
  ] as ReadingSession[];
  assert.deepEqual(suggestedRhythms(sessions, false), [15,20,25]);
  assert.deepEqual(suggestedRhythms(sessions, true), [15,20,25]);
  assert.deepEqual(suggestedRhythms([], false), []);
});

test('acompanhamento desconta leituras de hoje e redistribui o avanço sem repetir páginas', () => {
  const partial = planWeek(plan, monday, 88, 0, 32);
  assert.equal(partial[0].pages, 8);
  assert.equal(partial[0].page, 40);
  const ahead = planWeek(plan, monday, 68, 0, 52);
  assert.deepEqual(ahead.map(d => d.pages), [0,17,17,17,17,0,0]);
  assert.equal(ahead[4].page, 120);
  assert.deepEqual(planWeek({ ...plan, paused: true }, monday, 68, 0, 52), []);
  assert.deepEqual(planWeek(plan, '2026-12-19', 68, 0, 52), []);
});

test('acompanhamento por ritmo recalcula após atraso e mantém a continuidade entre semanas', () => {
  const late: ReadingPlan = { ...plan, mode: 'pace', pace: 10, deadline: '2026-12-25' };
  const first = planWeek(late, tuesday, 100, 0, 20);
  const next = planWeek(late, tuesday, 100, 1, 20);
  assert.equal(first[0].pages, 12);
  assert.equal(first[6].page + next[0].pages, next[0].page);
  assert.equal(next[6].page, 120);
  const free = planWeek(late, '2026-12-19', 50, 0, 70);
  assert.deepEqual(free.map(day => day.pages), [0,0,10,10,10,10,10]);
});
