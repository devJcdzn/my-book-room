export const ONBOARDING_VERSION = 6;
export const ONBOARDING_STEPS = 16;

export const TOUR = {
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

export type OnboardingAnswers = {
  frequency?: 'frequent' | 'sometimes' | 'returning';
  intention?: 'relax' | 'explore' | 'consistency';
  moment?: 'morning' | 'break' | 'evening' | 'flexible';
};

export function normalizeOnboardingAnswers(value: unknown): OnboardingAnswers {
  if (!value || typeof value !== 'object') return {};
  return Object.fromEntries(HABIT_QUESTIONS.flatMap((question) => {
    const answer = (value as Record<string, unknown>)[question.key];
    return question.options.some((option) => option.id === answer)
      ? [[question.key, answer]] : [];
  }));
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
  if (step <= TOUR.resume) return TOUR.memory;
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
  if (step === TOUR.diary) {
    return {
      title: 'Veja sua memória no Diário',
      text: 'Tudo que você anota durante a leitura fica organizado no Diário do livro.',
      target: 'diary',
    } as const;
  }
  if (step === TOUR.finish) {
    return {
      title: 'Finalize a sessão',
      text: 'Toque no botão ■ destacado para revisar a página final e encerrar o cronômetro.',
      target: 'finish',
    } as const;
  }
  if (step >= TOUR.memory) {
    return {
      title: 'Guarde uma memória',
      text: 'Toque no lápis destacado para salvar uma citação, ideia ou impressão desta leitura.',
      target: 'memory',
    } as const;
  }
  return phase === 'paused'
    ? {
      title: 'Retome quando quiser',
      text: 'Toque em ▶ para continuar contando — o tempo lido fica sempre salvo.',
      target: 'toggle',
    } as const
    : {
      title: 'Experimente pausar',
      text: 'Toque no botão ❚❚ destacado. Você pode pausar ou sair do app sem perder o tempo.',
      target: 'toggle',
    } as const;
}

// Reconcile only the guided portion; never turn an old saved session into a new task.
export function resumedTourStep(step: number, timerPhase?: 'running' | 'paused' | 'review', hasBook = false) {
  if (step < TOUR.room || step >= TOUR.goal) return step;
  if (timerPhase) {
    if (timerPhase === 'review') return TOUR.finish;
    if (step <= TOUR.start) return timerPhase === 'paused' ? TOUR.resume : TOUR.pause;
    if (step === TOUR.pause && timerPhase === 'paused') return TOUR.resume;
    if (step === TOUR.resume && timerPhase === 'running') return TOUR.memory;
    return step;
  }
  if (step >= TOUR.start) return hasBook ? TOUR.start : TOUR.library;
  return step;
}
