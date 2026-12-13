import assert from 'node:assert/strict';
import test from 'node:test';

import { TOUR } from '../src/utils/onboarding';
import { normalizePersistedState, ONBOARDING_VERSION, readLibraryStorageScope, useLibraryStore } from '../src/store/library-store';
test('onboarding ausente em um snapshot antigo começa na primeira etapa', () => {
  const normalized = normalizePersistedState({ books: [] });

  assert.equal(normalized.onboardingVersion, ONBOARDING_VERSION);
  assert.equal(normalized.onboardingStatus, 'not_started');
  assert.equal(normalized.onboardingStep, 0);
});
test('onboarding normaliza retomada e limita a etapa válida', () => {
  const normalized = normalizePersistedState({
    books: [],
    onboardingVersion: ONBOARDING_VERSION,
    onboardingStatus: 'in_progress',
    onboardingStep: 99,
  });

  assert.equal(normalized.onboardingStatus, 'in_progress');
  assert.equal(normalized.onboardingStep, TOUR.goal);
});
test('ações do onboarding persistem avanço, conclusão, pulo e reinício', async () => {
  useLibraryStore.setState({
    onboardingVersion: ONBOARDING_VERSION,
    onboardingStatus: 'not_started',
    onboardingStep: 0,
    onboardingAnswers: {},
  });

  useLibraryStore.getState().setOnboardingAnswers({ frequency: 'returning', intention: 'relax', moment: 'evening' });
  useLibraryStore.getState().setOnboardingStep(2);
  assert.equal(useLibraryStore.getState().onboardingStatus, 'in_progress');
  assert.equal(useLibraryStore.getState().onboardingStep, 2);
  const saved = await readLibraryStorageScope('guest');
  assert.equal(saved?.onboardingStep, 2);
  assert.deepEqual(saved?.onboardingAnswers, { frequency: 'returning', intention: 'relax', moment: 'evening' });

  useLibraryStore.getState().completeOnboarding();
  assert.equal(useLibraryStore.getState().onboardingStatus, 'completed');
  assert.equal(useLibraryStore.getState().onboardingStep, TOUR.goal);

  useLibraryStore.getState().restartOnboarding();
  assert.equal(useLibraryStore.getState().onboardingStatus, 'in_progress');
  assert.equal(useLibraryStore.getState().onboardingStep, 0);
  assert.equal(useLibraryStore.getState().onboardingAnswers.moment, 'evening');

  useLibraryStore.getState().skipOnboarding();
  assert.equal(useLibraryStore.getState().onboardingStatus, 'skipped');

  useLibraryStore.setState({ onboardingStatus: 'not_started', onboardingStep: 0, onboardingAnswers: {} });
});

test('a migração reinicia apenas o onboarding antigo em andamento', () => {
  for (const status of ['not_started', 'in_progress', 'completed', 'skipped'] as const) {
    const normalized = normalizePersistedState({
      onboardingVersion: 1, onboardingStatus: status, onboardingStep: 2,
      profile: { name: 'Jean' }, ambienceMode: 'night',
    });
    assert.equal(normalized.onboardingStatus, status);
    assert.equal(normalized.onboardingStep, status === 'completed' ? TOUR.goal : 0);
    assert.equal(normalized.profile.name, 'Jean');
    assert.equal(normalized.ambienceMode, 'night');
  }
});
test('respostas e etapa do novo onboarding sobrevivem ao snapshot', () => {
  const normalized = normalizePersistedState({
    onboardingVersion: ONBOARDING_VERSION, onboardingStatus: 'in_progress', onboardingStep: 4,
    onboardingAnswers: { frequency: 'sometimes', intention: 'explore', moment: 'flexible' },
  });
  assert.equal(normalized.onboardingStep, 4);
  assert.deepEqual(normalized.onboardingAnswers, { frequency: 'sometimes', intention: 'explore', moment: 'flexible' });
});

test('as etapas de apresentação retomam sem repetir nem concluir o onboarding', () => {
  for (const step of [2, 3, 4]) {
    const normalized = normalizePersistedState({
      onboardingVersion: ONBOARDING_VERSION, onboardingStatus: 'in_progress', onboardingStep: step,
    });
    assert.equal(normalized.onboardingStep, step);
    assert.equal(normalized.onboardingStatus, 'in_progress');
  }
});

test('adicionar um livro pelos fluxos normais avança o tour e prepara a leitura', () => {
  const original = useLibraryStore.getState();
  try {
    useLibraryStore.setState({ books: [], deskBookIds: [], activeBookId: undefined,
      onboardingStatus: 'in_progress', onboardingStep: TOUR.library });
    useLibraryStore.getState().addCustomBook({ title: 'Livro novo', author: 'Autora', totalPages: 120, coverColor: '#536149' });
    const state = useLibraryStore.getState();
    assert.equal(state.onboardingStep, TOUR.start);
    assert.equal(state.activeBookId, state.books[0]?.id);
    assert.deepEqual(state.deskBookIds, [state.activeBookId]);
  } finally {
    useLibraryStore.setState(original);
  }
});

test('o quadro é liberado uma vez, pular não força recompensa nem paywall e perfis antigos preservam acesso', () => {
  const original = useLibraryStore.getState();
  try {
    useLibraryStore.setState({ onboardingStatus: 'in_progress', onboardingFrameUnlocked: false, onboardingRewardPending: false, onboardingPaywallPending: false });
    useLibraryStore.getState().skipOnboarding();
    assert.equal(useLibraryStore.getState().onboardingFrameUnlocked, true);
    assert.equal(useLibraryStore.getState().onboardingRewardPending, false);
    assert.equal(useLibraryStore.getState().onboardingPaywallPending, false);

    useLibraryStore.setState({ onboardingStatus: 'in_progress', onboardingFrameUnlocked: false, onboardingRewardPending: false, onboardingPaywallPending: false });
    useLibraryStore.getState().completeOnboarding();
    assert.equal(useLibraryStore.getState().onboardingFrameUnlocked, true);
    assert.equal(useLibraryStore.getState().onboardingRewardPending, true);
    assert.equal(useLibraryStore.getState().onboardingPaywallPending, true);
    useLibraryStore.setState({ onboardingRewardPending: false, onboardingPaywallPending: false });
    useLibraryStore.getState().restartOnboarding();
    useLibraryStore.getState().skipOnboarding();
    assert.equal(useLibraryStore.getState().onboardingRewardPending, false);
    assert.equal(normalizePersistedState({ onboardingStatus: 'completed' }).onboardingFrameUnlocked, true);
    assert.equal(normalizePersistedState({ onboardingStatus: 'skipped' }).onboardingRewardPending, false);
  } finally {
    useLibraryStore.setState(original);
  }
});


test('fechamento pendente persiste, sem repetir quadro ao refazer o guia', () => {
  const original = useLibraryStore.getState();
  try {
    useLibraryStore.setState({ onboardingStatus: 'in_progress', onboardingFrameUnlocked: false,
      onboardingRewardPending: false, onboardingPaywallPending: false });
    useLibraryStore.getState().completeOnboarding();
    assert.equal(useLibraryStore.getState().onboardingPaywallPending, true);
    assert.equal(normalizePersistedState({ onboardingStatus: 'completed', onboardingPaywallPending: true }).onboardingPaywallPending, true);
    useLibraryStore.setState({ onboardingRewardPending: false, onboardingPaywallPending: false });
    useLibraryStore.getState().restartOnboarding();
    useLibraryStore.getState().skipOnboarding();
    assert.equal(useLibraryStore.getState().onboardingRewardPending, false);
    assert.equal(useLibraryStore.getState().onboardingPaywallPending, false);
  } finally { useLibraryStore.setState(original); }
});

test('escolher um livro pelos controles normais prepara o tour sem exigir o card', () => {
  const original = useLibraryStore.getState();
  try {
    useLibraryStore.setState({ books: [], deskBookIds: [], activeBookId: undefined,
      activeReadingTimer: undefined, onboardingStatus: 'completed' });
    useLibraryStore.getState().addCustomBook({ title: 'Escolhido na biblioteca', author: 'Autora', totalPages: 100, coverColor: '#536149' });
    const book = useLibraryStore.getState().books[0];
    useLibraryStore.setState({ onboardingStatus: 'in_progress', onboardingStep: TOUR.library });
    assert.equal(useLibraryStore.getState().selectActiveBook(book.id), true);
    assert.equal(useLibraryStore.getState().onboardingStep, TOUR.start);
    assert.equal(useLibraryStore.getState().startReadingTimer(book.id), true);
    assert.equal(useLibraryStore.getState().onboardingStep, TOUR.memory);
    useLibraryStore.getState().skipOnboarding();
    assert.equal(useLibraryStore.getState().activeReadingTimer?.bookId, book.id);
    assert.equal(useLibraryStore.getState().activeReadingTimer?.phase, 'running');
  } finally { useLibraryStore.setState(original); }
});
