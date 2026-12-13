import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HABIT_QUESTIONS,
  validBookmark,
  libraryTour,
  libraryTourIndex,
  ONBOARDING_VERSION,
  TOUR,
  guidedTourProgress,
  onboardingIntroProgress,
  onboardingPhase,
  onboardingStepName,
  skippedTourStep,
  resumedTourStep,
  readingTourTask,
  getOnboardingMessage,
  normalizeOnboardingAnswers,
  normalizeOnboardingStep,
} from '../src/utils/onboarding';

test('aceita apenas respostas conhecidas, sem propriedades extras', () => {
  assert.deepEqual(normalizeOnboardingAnswers(undefined), {});
  assert.deepEqual(normalizeOnboardingAnswers({ frequency: 'unknown', intention: 'relax', moment: 'evening', extra: true }), { intention: 'relax', moment: 'evening' });
});

test('retoma etapas válidas e reinicia o fluxo antigo sem reabrir os concluídos', () => {
  assert.equal(normalizeOnboardingStep(4, ONBOARDING_VERSION, 'in_progress'), 4);
  assert.equal(normalizeOnboardingStep(99, ONBOARDING_VERSION, 'in_progress'), TOUR.goal);
  assert.equal(normalizeOnboardingStep(NaN, ONBOARDING_VERSION, 'in_progress'), 0);
  assert.equal(normalizeOnboardingStep(6, 4, 'in_progress'), TOUR.account);
  assert.equal(normalizeOnboardingStep(3, 5, 'in_progress'), 3);
  assert.equal(normalizeOnboardingStep(4, 5, 'in_progress'), TOUR.account);
  assert.equal(normalizeOnboardingStep(5, 5, 'in_progress'), TOUR.room);
  assert.equal(normalizeOnboardingStep(TOUR.librarySetup, ONBOARDING_VERSION, 'in_progress'), TOUR.librarySetup);
  assert.equal(normalizeOnboardingStep(TOUR.profileSetup, ONBOARDING_VERSION, 'in_progress'), TOUR.profileSetup);
  assert.equal(normalizeOnboardingStep(TOUR.memory, ONBOARDING_VERSION, 'in_progress'), TOUR.memory);
  assert.equal(normalizeOnboardingStep(2, 1, 'in_progress'), 0);
  assert.equal(normalizeOnboardingStep(3, 1, 'completed'), TOUR.goal);
});

test('todas as 36 combinações geram mensagens naturais e sem metas ou estatísticas', () => {
  for (const frequency of HABIT_QUESTIONS[0].options) {
    for (const intention of HABIT_QUESTIONS[1].options) {
      for (const moment of HABIT_QUESTIONS[2].options) {
        const message = getOnboardingMessage({ frequency: frequency.id, intention: intention.id, moment: moment.id });
        assert.ok(message.title.length > 20);
        assert.ok(message.body.length > 20);
        assert.doesNotMatch(message.title + message.body, /undefined|\d|%|notifica|meta|estresse/);
      }
    }
  }
  assert.match(getOnboardingMessage({ moment: 'flexible', intention: 'explore', frequency: 'returning' }).title, /^A leitura pode ser um espaço/);
  assert.match(getOnboardingMessage({ frequency: 'returning' }).body, /retomar/);
});

test('o reset remove perfil, onboarding e catálogo do histórico de voltar', async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  // Exercise the router shipped with the installed Expo version, without loading native UI.
  const { StackRouter } = require('../node_modules/expo-router/build/react-navigation/routers/StackRouter.js');
  const { reset, goBack } = require('../node_modules/expo-router/build/react-navigation/routers/CommonActions.js');
  const options = { routeNames: ['(tabs)', 'onboarding', 'books/catalog', 'auth/callback'], routeParamList: {}, routeGetIdList: {} };
  const router = StackRouter({ initialRouteName: '(tabs)' });
  const state = router.getRehydratedState({
    stale: true, index: 3,
    routes: [{ name: '(tabs)', state: { index: 0, routes: [{ name: 'profile' }] } }, { name: 'onboarding' }, { name: 'books/catalog' }, { name: 'auth/callback' }],
  }, options);
  const room = router.getStateForAction(state, reset({
    index: 0, routes: [{ name: '(tabs)', state: { index: 0, routes: [{ name: 'index' }] } }],
  }), options);
  assert.deepEqual(room.routes.map((route: { name: string }) => route.name), ['(tabs)']);
  assert.equal(room.routes[0].state.routes[0].name, 'index');
  assert.equal(router.getStateForAction(room, goBack(), options), null);
});


test('fases explicam apresentação, prática e fechamento sem quatorze passos', () => {
  assert.deepEqual(onboardingPhase(0), { label: 'Seu perfil', index: 0 });
  assert.equal(onboardingPhase(TOUR.account).index, 0);
  assert.equal(onboardingPhase(TOUR.room).index, 1);
  assert.equal(onboardingPhase(TOUR.goal).index, 2);
});

test('pulos preservam a próxima tarefa e nomes legíveis mapeiam todas as etapas', () => {
  assert.equal(skippedTourStep(TOUR.pause), TOUR.finish);
  assert.equal(skippedTourStep(TOUR.resume), TOUR.finish);
  assert.equal(skippedTourStep(TOUR.memory), TOUR.finish);
  assert.equal(skippedTourStep(TOUR.diary), TOUR.finish);
  assert.equal(skippedTourStep(TOUR.finish), TOUR.goal);
  assert.equal(readingTourTask(TOUR.finish, 'paused').target, 'finish');
  assert.equal(readingTourTask(TOUR.memory, 'paused').target, 'memory');
  assert.equal(readingTourTask(TOUR.memory, 'review').target, 'save');
  assert.equal(onboardingStepName(0), 'welcome');
  assert.equal(onboardingStepName(TOUR.profileSetup), 'profile_setup');
  assert.equal(onboardingStepName(TOUR.account), 'account');
  assert.equal(onboardingStepName(TOUR.goal), 'goal');
});

test('retoma com o estado real, simplificando o tour do cronômetro e etapas legadas', () => {
  assert.equal(resumedTourStep(TOUR.library, 'running', true), TOUR.memory);
  assert.equal(resumedTourStep(TOUR.pause, 'paused', true), TOUR.memory);
  assert.equal(resumedTourStep(TOUR.resume, 'running', true), TOUR.memory);
  assert.equal(resumedTourStep(TOUR.diary, 'running', true), TOUR.finish);
  assert.equal(resumedTourStep(TOUR.memory, 'review', true), TOUR.finish);
  assert.equal(resumedTourStep(TOUR.memory, undefined, true), TOUR.start);
  assert.equal(resumedTourStep(TOUR.finish, undefined, false), TOUR.library);
  assert.equal(resumedTourStep(TOUR.room, undefined, false), TOUR.library);
  assert.equal(resumedTourStep(TOUR.room, undefined, true), TOUR.start);
  assert.equal(resumedTourStep(TOUR.catalogDemo, undefined, false, 'organize'), TOUR.library);
  assert.equal(resumedTourStep(TOUR.goal, undefined, false), TOUR.goal);
  assert.equal(resumedTourStep(TOUR.account, 'running', true), TOUR.account);
  for (const step of [TOUR.memory, TOUR.finish]) {
    assert.equal(resumedTourStep(step, 'paused', true), step);
  }
});

test('progresso fino do onboarding inicial e do tour guiado avança de forma previsível', () => {
  assert.equal(onboardingIntroProgress(0).current, 1);
  assert.equal(onboardingIntroProgress(TOUR.librarySetup).current, 5);
  assert.equal(onboardingIntroProgress(TOUR.account).ratio, 1);
  assert.equal(onboardingIntroProgress(TOUR.goal).ratio, 1);

  assert.deepEqual(guidedTourProgress(TOUR.room), { current: 1, total: 6, label: 'Sala' });
  assert.deepEqual(guidedTourProgress(TOUR.library), { current: 2, total: 6, label: 'Estante' });
  assert.deepEqual(guidedTourProgress(TOUR.start), { current: 3, total: 6, label: 'Iniciar' });
  assert.deepEqual(guidedTourProgress(TOUR.pause), { current: 4, total: 6, label: 'Cronômetro' });
  assert.deepEqual(guidedTourProgress(TOUR.memory), { current: 5, total: 6, label: 'Memórias' });
  assert.deepEqual(guidedTourProgress(TOUR.finish), { current: 6, total: 6, label: 'Concluir' });
});

test('retoma as antigas perguntas na montagem da estante e preserva a entrada', () => {
  assert.equal(resumedTourStep(0), 0);
  for (const step of [1, 2, 3]) assert.equal(resumedTourStep(step), TOUR.librarySetup);
});

test('a escolha do leitor identifica a etapa de marcação sem confundir o questionário antigo', () => {
  for (const path of ['resume', 'organize', 'wishlist'] as const) {
    assert.deepEqual(normalizeOnboardingAnswers({ path }), { path });
    assert.equal(resumedTourStep(TOUR.bookmark, undefined, true, path), TOUR.bookmark);
    assert.equal(resumedTourStep(TOUR.bookmark, undefined, false, path), TOUR.library);
  }
  assert.deepEqual(normalizeOnboardingAnswers({ path: 'outro' }), {});
  assert.equal(resumedTourStep(TOUR.bookmark, undefined, true), TOUR.librarySetup);
});

test('a página marcada respeita os limites do exemplar', () => {
  for (const page of ['', '0', '-1', '1.5', '2e1', '257']) assert.equal(validBookmark(page, 256), false);
  for (const page of ['1', '84', '256']) assert.equal(validBookmark(page, 256), true);
  assert.equal(validBookmark('1', 0), false);
});

test('organizar retoma a etapa de estantes e importar continua independente', () => {
  assert.deepEqual(libraryTour, [TOUR.shelves]);
  libraryTour.forEach((step, index) => {
    assert.equal(libraryTourIndex(step, 'organize'), index);
    assert.equal(resumedTourStep(step, undefined, false, 'organize'), step);
    assert.equal(libraryTourIndex(step, 'import'), -1);
  });
  assert.equal(normalizeOnboardingAnswers({ path: 'import' }).path, 'import');
});
