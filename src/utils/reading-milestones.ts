import type { Book, ReadingSession } from '@/src/types/book';
import type { AnnualGoal } from '@/src/utils/reading-goal';
import { annualProgress } from '@/src/utils/reading-goal';
import { ownsDecor } from '@/src/types/room-decor';
import {
  getUnlockedPackIds,
  type RewardRecord,
  type StickerRedemption,
} from '@/src/utils/sticker-rewards';

export type MilestoneId =
  | 'first_session'
  | 'reading_days_3'
  | 'memories_3'
  | 'annual_goal';

export type MilestoneOptionKind = 'sticker_pack' | 'decoration';

export type MilestoneOption = {
  id: string;
  kind: MilestoneOptionKind;
  targetId: string;
  title: string;
  subtitle: string;
};

export type ReadingMilestone = {
  id: MilestoneId;
  order: number;
  eyebrow: string;
  title: string;
  description: string;
  options: readonly [MilestoneOption, MilestoneOption];
};

export type ClaimedMilestoneRecord = {
  choiceId: string;
  kind: MilestoneOptionKind | 'bonus_choice';
  date: string;
};

export type ClaimedMilestonesMap = Partial<Record<MilestoneId, ClaimedMilestoneRecord>>;

export const READING_MILESTONES: readonly ReadingMilestone[] = [
  {
    id: 'first_session',
    order: 2,
    eyebrow: 'Marco 2 · Primeira sessão',
    title: 'Sua primeira leitura registrada',
    description: 'Escolha um conjunto de stickers para marcar as páginas do seu Diário.',
    options: [
      {
        id: 'mare-mitologica',
        kind: 'sticker_pack',
        targetId: 'mare-mitologica',
        title: 'Maré mitológica',
        subtitle: '5 stickers · ondas, ânfora e louro',
      },
      {
        id: 'caminhos-antigos',
        kind: 'sticker_pack',
        targetId: 'caminhos-antigos',
        title: 'Caminhos antigos',
        subtitle: '4 stickers · trilha, bússola e carvalho',
      },
    ],
  },
  {
    id: 'reading_days_3',
    order: 3,
    eyebrow: 'Marco 3 · 3 dias de leitura',
    title: 'Seu cantinho está ganhando ritmo',
    description: 'Três dias lidos no seu tempo. Escolha uma peça 3D para a sua sala.',
    options: [
      {
        id: 'mare-stone-pedestal',
        kind: 'decoration',
        targetId: 'mare-stone-pedestal',
        title: 'Pedestal de pedra',
        subtitle: 'Apoio 3D de chão para expor objetos',
      },
      {
        id: 'archive-city-map',
        kind: 'decoration',
        targetId: 'archive-city-map',
        title: 'Quadro com mapa',
        subtitle: 'Peça 3D para a parede do cantinho',
      },
    ],
  },
  {
    id: 'memories_3',
    order: 4,
    eyebrow: 'Marco 4 · 3 memórias salvas',
    title: 'Guardião de memórias',
    description: 'Suas anotações dão vida às leituras. Escolha um item 3D de escrita.',
    options: [
      {
        id: 'study-ink-quill',
        kind: 'decoration',
        targetId: 'study-ink-quill',
        title: 'Tinteiro com pena',
        subtitle: 'Objeto 3D para mesa ou estante',
      },
      {
        id: 'study-clasp-book',
        kind: 'decoration',
        targetId: 'study-clasp-book',
        title: 'Livro com fecho',
        subtitle: 'Objeto 3D para mesa ou estante',
      },
    ],
  },
  {
    id: 'annual_goal',
    order: 5,
    eyebrow: 'Marco 5 · Meta anual alcançada',
    title: 'Um ano inteiro de histórias',
    description: 'Você atingiu sua meta anual. Escolha uma peça especial para celebrar.',
    options: [
      {
        id: 'archive-pocket-watch',
        kind: 'decoration',
        targetId: 'archive-pocket-watch',
        title: 'Relógio de bolso',
        subtitle: 'Peça 3D em suporte para a mesa',
      },
      {
        id: 'mare-amphora',
        kind: 'decoration',
        targetId: 'mare-amphora',
        title: 'Ânfora geométrica',
        subtitle: 'Peça 3D decorativa para a sala',
      },
    ],
  },
] as const;

export const MILESTONE_BY_ID: Record<MilestoneId, ReadingMilestone> = Object.fromEntries(
  READING_MILESTONES.map((milestone) => [milestone.id, milestone]),
) as Record<MilestoneId, ReadingMilestone>;

export const isMilestoneId = (value: unknown): value is MilestoneId =>
  typeof value === 'string' && Object.hasOwn(MILESTONE_BY_ID, value);

export function normalizeClaimedMilestones(value: unknown): ClaimedMilestonesMap {
  if (!value || typeof value !== 'object') return {};
  const result: ClaimedMilestonesMap = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!isMilestoneId(key) || !raw || typeof raw !== 'object') continue;
    const record = raw as Record<string, unknown>;
    if (
      typeof record.choiceId !== 'string' ||
      !record.choiceId.trim() ||
      typeof record.date !== 'string' ||
      !Number.isFinite(Date.parse(record.date))
    ) {
      continue;
    }
    const kind =
      record.kind === 'sticker_pack' ||
      record.kind === 'decoration' ||
      record.kind === 'bonus_choice'
        ? record.kind
        : null;
    if (!kind) continue;
    result[key] = {
      choiceId: record.choiceId,
      kind,
      date: record.date,
    };
  }
  return result;
}

export function mergeClaimedMilestones(
  local: ClaimedMilestonesMap,
  remote: ClaimedMilestonesMap,
): ClaimedMilestonesMap {
  const merged: ClaimedMilestonesMap = { ...remote };
  for (const [key, record] of Object.entries(local) as [MilestoneId, ClaimedMilestoneRecord | undefined][]) {
    if (!record) continue;
    const other = merged[key];
    if (!other || record.date.localeCompare(other.date) < 0) {
      merged[key] = record;
    }
  }
  return merged;
}

export function isMilestoneOptionOwned(
  option: MilestoneOption,
  rewards: RewardRecord[],
  redemptions: StickerRedemption[],
): boolean {
  if (option.kind === 'decoration') {
    return ownsDecor(option.targetId, redemptions);
  }
  return getUnlockedPackIds(rewards, redemptions).has(option.targetId);
}

export type MilestoneProgressInput = {
  books: Book[];
  readingSessions: ReadingSession[];
  readingDays: string[];
  annualGoal?: AnnualGoal;
  claimedMilestones: ClaimedMilestonesMap;
};

export type MilestoneProgressDetail = {
  current: number;
  target: number;
  ratio: number;
  label: string;
  needsGoal?: boolean;
};

export function getMilestoneProgress(
  id: MilestoneId,
  input: Pick<MilestoneProgressInput, 'books' | 'readingSessions' | 'readingDays' | 'annualGoal'>,
): MilestoneProgressDetail {
  if (id === 'first_session') {
    const current = Math.min(1, input.readingSessions.length);
    return {
      current,
      target: 1,
      ratio: current,
      label: current >= 1 ? '1 de 1 sessão' : '0 de 1 sessão',
    };
  }
  if (id === 'reading_days_3') {
    const current = Math.min(3, input.readingDays.length);
    return {
      current,
      target: 3,
      ratio: current / 3,
      label: `${current} de 3 dias`,
    };
  }
  if (id === 'memories_3') {
    const totalMemories = input.books.reduce(
      (sum, book) => sum + (book.readingEntries?.length ?? 0),
      0,
    );
    const current = Math.min(3, totalMemories);
    return {
      current,
      target: 3,
      ratio: current / 3,
      label: `${current} de 3 memórias`,
    };
  }
  if (!input.annualGoal || input.annualGoal.target < 1) {
    return {
      current: 0,
      target: 1,
      ratio: 0,
      label: 'Defina uma meta anual para acompanhar',
      needsGoal: true,
    };
  }
  const done = annualProgress(input.books, input.annualGoal.year);
  const target = input.annualGoal.target;
  const current = Math.min(target, done);
  return {
    current,
    target,
    ratio: current / target,
    label: `${current} de ${target} ${target === 1 ? 'livro' : 'livros'} em ${input.annualGoal.year}`,
  };
}

export function isMilestoneAchieved(
  id: MilestoneId,
  input: Pick<MilestoneProgressInput, 'books' | 'readingSessions' | 'readingDays' | 'annualGoal'>,
): boolean {
  if (id === 'first_session') {
    return input.readingSessions.length >= 1;
  }
  if (id === 'reading_days_3') {
    return input.readingDays.length >= 3;
  }
  if (id === 'memories_3') {
    const totalMemories = input.books.reduce(
      (sum, book) => sum + (book.readingEntries?.length ?? 0),
      0,
    );
    return totalMemories >= 3;
  }
  if (id === 'annual_goal') {
    if (!input.annualGoal || input.annualGoal.target < 1) return false;
    return annualProgress(input.books, input.annualGoal.year) >= input.annualGoal.target;
  }
  return false;
}

export function evaluateMilestones(input: MilestoneProgressInput) {
  const achieved: ReadingMilestone[] = [];
  const pending: ReadingMilestone[] = [];
  const claimed: ReadingMilestone[] = [];

  for (const milestone of READING_MILESTONES) {
    if (input.claimedMilestones[milestone.id]) {
      claimed.push(milestone);
      achieved.push(milestone);
      continue;
    }
    if (isMilestoneAchieved(milestone.id, input)) {
      achieved.push(milestone);
      pending.push(milestone);
    }
  }

  return {
    achieved,
    pending,
    claimed,
    nextPending: pending[0] as ReadingMilestone | undefined,
  };
}

export function createMilestoneRedemption(
  milestoneId: MilestoneId,
  option: MilestoneOption,
  date: string,
): StickerRedemption {
  if (option.kind === 'decoration') {
    return {
      id: `milestone:${milestoneId}:${option.targetId}`,
      packId: option.targetId,
      targetType: 'decoration',
      milestoneId,
      date,
      creditIds: [],
    };
  }
  return {
    id: `milestone:${milestoneId}:${option.targetId}`,
    packId: option.targetId,
    milestoneId,
    date,
    creditIds: [],
  };
}

export function createMilestoneBonusCredit(
  milestone: ReadingMilestone,
  date: string,
): RewardRecord {
  return {
    workId: `milestone-bonus:${milestone.id}`,
    bookId: `milestone:${milestone.id}`,
    title: milestone.title,
    genres: [],
    date,
    earned: true,
  };
}

const BLOCKED_MILESTONE_PATHS = new Set([
  '/account',
  '/onboarding',
  '/onboarding-reward',
  '/auth/callback',
  '/open-link',
  '/subscription',
  '/plus',
  '/notifications',
  '/book-reward',
  '/monthly-wrapped',
  '/reading-timer',
  '/book-scanner',
]);

export function shouldPromptMilestone(input: {
  hydrated: boolean;
  onboardingStatus: string;
  onboardingRewardPending: boolean;
  pathname: string;
  hasPendingMilestone: boolean;
  snoozed: boolean;
}): boolean {
  return (
    input.hydrated &&
    input.hasPendingMilestone &&
    !input.snoozed &&
    !input.onboardingRewardPending &&
    (input.onboardingStatus === 'completed' || input.onboardingStatus === 'skipped') &&
    !BLOCKED_MILESTONE_PATHS.has(input.pathname)
  );
}
