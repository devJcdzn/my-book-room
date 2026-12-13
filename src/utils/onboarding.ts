export const ONBOARDING_VERSION = 6;
export const ONBOARDING_STEPS = 16;

export const TOUR = {
  shelves: 1,
  catalogDemo: 2,
  bookmark: 3,
  librarySetup: 4,
  profileSetup: 5,
  account: 6,
  room: 7,
  library: 8,
  start: 9,
  pause: 10,
  resume: 11,
  memory: 12,
  diary: 13,
  finish: 14,
  goal: 15,
} as const;

const STEP_NAMES: Record<number, string> = {
  0: 'welcome',
  [TOUR.shelves]: 'shelves',
  [TOUR.catalogDemo]: 'catalog_demo',
  [TOUR.bookmark]: 'bookmark',
  [TOUR.librarySetup]: 'library_setup',
  [TOUR.profileSetup]: 'profile_setup',
  [TOUR.account]: 'account',
  [TOUR.room]: 'room',
  [TOUR.library]: 'library',
  [TOUR.start]: 'start',
  [TOUR.pause]: 'pause',
  [TOUR.resume]: 'resume',
  [TOUR.memory]: 'memory',
  [TOUR.diary]: 'diary',
  [TOUR.finish]: 'finish',
  [TOUR.goal]: 'goal',
};

export function onboardingStepName(step: number) {
  return STEP_NAMES[step] ?? `step_${step}`;
}

export const HABIT_QUESTIONS = [
  {
    key: 'frequency',
    title: 'Como anda sua leitura?',
    subtitle: 'Não existe resposta certa. Cada começo tem seu ritmo.',
    options: [
      { id: 'frequent', label: 'Leio com frequência' },
      { id: 'sometimes', label: 'Leio de vez em quando' },
      { id: 'returning', label: 'Quero voltar a ler' },
    ],
  },
  {
    key: 'intention',
    title: 'O que você busca na leitura?',
    subtitle: 'O seu motivo é um bom ponto de partida.',
    options: [
      { id: 'relax', label: 'Um momento para desacelerar' },
      { id: 'explore', label: 'Aprender e explorar ideias' },
      { id: 'consistency', label: 'Ler com mais constância' },
    ],
  },
  {
    key: 'moment',
    title: 'Quando a leitura pode caber no seu dia?',
    subtitle: 'Pode ser só uma preferência, sem compromisso.',
    options: [
      { id: 'morning', label: 'Pela manhã' },
      { id: 'break', label: 'Em uma pausa do dia' },
      { id: 'evening', label: 'À noite' },
      { id: 'flexible', label: 'Sem horário definido' },
    ],
  },
] as const;

export type ReaderPath = 'resume' | 'organize' | 'wishlist' | 'import';

export const libraryTour = [TOUR.shelves] as const;

export function libraryTourIndex(step: number, path?: ReaderPath) {
  return path === 'organize' ? libraryTour.findIndex(item => item === step) : -1;
}

export function validBookmark(page: string, total: number) {
  return /^\d{1,5}$/.test(page) && Number(page) >= 1 && Number(page) <= total && total <= 99999;
}

export type OnboardingAnswers = {
  path?: ReaderPath;
  frequency?: 'frequent' | 'sometimes' | 'returning';
  intention?: 'relax' | 'explore' | 'consistency';
  moment?: 'morning' | 'break' | 'evening' | 'flexible';
};

export function normalizeOnboardingAnswers(value: unknown): OnboardingAnswers {
  if (!value || typeof value !== 'object') return {};
  const answers: OnboardingAnswers = Object.fromEntries(HABIT_QUESTIONS.flatMap((question) => {
    const answer = (value as Record<string, unknown>)[question.key];
    return question.options.some((option) => option.id === answer)
      ? [[question.key, answer]] : [];
  }));
  const path = (value as OnboardingAnswers).path;
  if (path === 'resume' || path === 'organize' || path === 'wishlist' || path === 'import') answers.path = path;
  return answers;
}

export function normalizeOnboardingStep(step: unknown, version: unknown, status: unknown) {
  if (status === 'completed') return ONBOARDING_STEPS - 1;
  if (status === 'in_progress' && typeof step === 'number' && Number.isFinite(step)) {
    const rounded = Math.round(step);
    if (version === 3) return rounded <= 1 ? Math.max(0, rounded) : TOUR.account;
    if (version === 4) return rounded <= 3 ? Math.max(0, rounded) : TOUR.account;
    if (version === 5) {
      if (rounded <= 3) return Math.max(0, rounded);
      // v5 steps 4..13 (account..goal) shift by +2 after inserting librarySetup and profileSetup
      return Math.min(ONBOARDING_STEPS - 1, rounded + 2);
    }
  }
  if (version !== ONBOARDING_VERSION) return 0;
  return typeof step === 'number' && Number.isFinite(step)
    ? Math.min(ONBOARDING_STEPS - 1, Math.max(0, Math.round(step))) : 0;
}

export function getOnboardingMessage(answers: OnboardingAnswers) {
  const moment = {
    morning: 'Suas manhãs podem ganhar',
    break: 'Uma pausa no seu dia pode trazer',
    evening: 'Suas noites podem ganhar',
    flexible: 'A leitura pode ser',
  }[answers.moment ?? 'flexible'];
  const intention = {
    relax: 'um momento para desacelerar.',
    explore: 'um espaço para descobrir novas ideias.',
    consistency: 'um hábito que cabe na sua vida.',
  }[answers.intention ?? 'consistency'];
  const rhythm = {
    frequent: 'Vamos cuidar desse espaço que a leitura já tem na sua vida.',
    sometimes: 'Vamos abrir espaço para a leitura, no seu ritmo.',
    returning: 'Você pode retomar de onde está, um pouco por vez.',
  }[answers.frequency ?? 'sometimes'];
  return { title: `${moment} ${intention}`, body: rhythm };
}

export function onboardingPhase(step: number) {
  return step < TOUR.room ? { label: 'Seu perfil', index: 0 }
    : step < TOUR.goal ? { label: 'Conheça o app', index: 1 }
    : { label: 'Tudo pronto', index: 2 };
}

export function onboardingIntroProgress(step: number) {
  if (step >= TOUR.goal) return { current: 1, total: 1, ratio: 1 };
  const total = TOUR.account + 1;
  const current = Math.min(total, Math.max(1, step + 1));
  return { current, total, ratio: current / total };
}

export function guidedTourProgress(step: number): { current: number; total: number; label: string } {
  const total = 6;
  if (step <= TOUR.room) return { current: 1, total, label: 'Sala' };
  if (step === TOUR.library) return { current: 2, total, label: 'Estante' };
  if (step === TOUR.start) return { current: 3, total, label: 'Iniciar' };
  if (step === TOUR.pause || step === TOUR.resume) return { current: 4, total, label: 'Cronômetro' };
  if (step === TOUR.memory || step === TOUR.diary) return { current: 5, total, label: 'Memórias' };
  return { current: 6, total, label: 'Concluir' };
}

export function skippedTourStep(step: number) {
  if (step <= TOUR.memory) return TOUR.finish;
  if (step <= TOUR.diary) return TOUR.finish;
  return TOUR.goal;
}

export function readingTourTask(step: number, phase: 'running' | 'paused' | 'review') {
  if (phase === 'review') {
    return {
      title: 'Salve sua sessão',
      text: 'Confira em qual página você parou e toque em salvar para registrar no histórico.',
      target: 'save',
    } as const;
  }
  if (step === TOUR.finish) {
    return {
      title: 'Finalize quando quiser',
      text: 'Toque no botão ■ destacado para marcar a página final e salvar esta sessão no histórico.',
      target: 'finish',
    } as const;
  }
  return {
    title: 'No seu ritmo',
    text: 'Pause quando precisar. Toque no lápis para guardar uma citação ou ideia, ou finalize quando terminar.',
    target: 'memory',
  } as const;
}

// Reconcile only the guided portion; never turn an old saved session into a new task.
export function resumedTourStep(step: number, timerPhase?: 'running' | 'paused' | 'review', hasBook = false, path?: ReaderPath) {
  if (step === TOUR.catalogDemo) return path === 'organize' ? TOUR.library : TOUR.librarySetup;
  if (libraryTourIndex(step, path) >= 0) return step;
  if (step === TOUR.bookmark && path) return hasBook ? TOUR.bookmark : TOUR.library;
  // Versions with the habit survey saved answers at steps 1–3.
  if (step > 0 && step < TOUR.librarySetup) return TOUR.librarySetup;
  if (step < TOUR.room || step >= TOUR.goal) return step;
  if (timerPhase) {
    if (timerPhase === 'review') return TOUR.finish;
    if (step <= TOUR.resume) return TOUR.memory;
    if (step === TOUR.diary) return TOUR.finish;
    return step;
  }
  if (step === TOUR.room || step >= TOUR.start) return hasBook ? TOUR.start : TOUR.library;
  return step;
}
