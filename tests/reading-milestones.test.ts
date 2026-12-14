import assert from 'node:assert/strict';
import test from 'node:test';

import {
  evaluateMilestones,
  getMilestoneProgress,
  mergeClaimedMilestones,
  normalizeClaimedMilestones,
  shouldPromptMilestone,
} from '../src/utils/reading-milestones';
import { createCloudLibrarySnapshot } from '../src/services/library-sync';
import {
  getCurrentLibrarySnapshot,
  replaceLibrarySnapshot,
  useLibraryStore,
} from '../src/store/library-store';
import { ownsDecor } from '../src/types/room-decor';
import { getCreditBalance, getUnlockedPackIds } from '../src/utils/sticker-rewards';
import type { Book, ReadingSession } from '../src/types/book';

const makeBook = (id: string, overrides: Partial<Book> = {}): Book => ({
  id,
  title: id,
  author: 'Autora',
  source: 'manual',
  totalPages: 200,
  currentPage: 50,
  status: 'reading',
  coverColor: '#536149',
  ...overrides,
});

const makeSession = (id: string, bookId: string, readingDate = '2026-12-01'): ReadingSession => ({
  id,
  source: 'manual',
  bookId,
  bookTitle: bookId,
  bookAuthor: 'Autora',
  coverColor: '#536149',
  totalPages: 200,
  name: 'Sessão',
  startingPage: 0,
  endingPage: 12,
  pagesRead: 12,
  readingDate,
  createdAt: `${readingDate}T18:00:00.000Z`,
  durationSeconds: 600,
});

test('milestones: detecta marcos para usuários novos e legados sem perder nenhuma conquista', () => {
  const books = [
    makeBook('b1', {
      status: 'completed',
      currentPage: 200,
      completedOn: '2026-12-03',
      completions: [{ id: 'c1', date: '2026-12-03' }],
      readingEntries: [
        { id: 'e1', title: 'Nota 1', text: 'A', createdAt: '2026-12-01T10:00:00.000Z', isFavorite: false },
        { id: 'e2', title: 'Nota 2', text: 'B', createdAt: '2026-12-02T10:00:00.000Z', isFavorite: false },
        { id: 'e3', title: 'Nota 3', text: 'C', createdAt: '2026-12-03T10:00:00.000Z', isFavorite: false },
      ],
    }),
  ];
  const result = evaluateMilestones({
    books,
    readingSessions: [makeSession('s1', 'b1', '2026-12-01')],
    readingDays: ['2026-12-01', '2026-12-02', '2026-12-03'],
    annualGoal: { type: 'annual', target: 1, year: 2026 },
    claimedMilestones: {},
  });

  assert.deepEqual(
    result.pending.map((m) => m.id),
    ['first_session', 'reading_days_3', 'memories_3', 'annual_goal'],
  );
  assert.equal(result.nextPending?.id, 'first_session');
});

test('milestones: escolher 1 de 2 opções libera o item sem gastar créditos, preserva a outra opção e sobrevive ao sync', () => {
  const initial = getCurrentLibrarySnapshot();
  try {
    replaceLibrarySnapshot({
      ...initial,
      onboardingStatus: 'completed',
      books: [
        makeBook('b1', {
          status: 'completed',
          currentPage: 200,
          completedOn: '2026-12-03',
          completions: [{ id: 'c1', date: '2026-12-03' }],
          readingEntries: [
            { id: 'e1', title: '1', text: 'A', createdAt: '2026-12-01T10:00:00.000Z', isFavorite: false },
            { id: 'e2', title: '2', text: 'B', createdAt: '2026-12-02T10:00:00.000Z', isFavorite: false },
            { id: 'e3', title: '3', text: 'C', createdAt: '2026-12-03T10:00:00.000Z', isFavorite: false },
          ],
        }),
      ],
      readingSessions: [makeSession('s1', 'b1', '2026-12-01')],
      readingDays: ['2026-12-01', '2026-12-02', '2026-12-03'],
      stickerRewards: [],
      stickerRedemptions: [],
      claimedMilestones: {},
    });

    // User has 1 reading choice from completed book b1.
    assert.equal(
      getCreditBalance(
        useLibraryStore.getState().stickerRewards,
        useLibraryStore.getState().stickerRedemptions,
      ).total,
      1,
    );

    // Claim Marco 2 (sticker pack choice: caminhos-antigos) — costs 0 reading choices!
    const stickerClaim = useLibraryStore.getState().claimMilestoneChoice('first_session', 'caminhos-antigos');
    assert.equal(stickerClaim.ok, true);
    assert.equal(stickerClaim.ok && stickerClaim.kind, 'sticker_pack');

    // Claim Marco 4 (3 memories: study-ink-quill vs study-clasp-book)
    const decorClaim = useLibraryStore.getState().claimMilestoneChoice('memories_3', 'study-ink-quill');
    assert.equal(decorClaim.ok, true);
    assert.equal(decorClaim.ok && decorClaim.kind, 'decoration');

    // Double-claiming the same milestone is rejected.
    assert.equal(useLibraryStore.getState().claimMilestoneChoice('memories_3', 'study-clasp-book').ok, false);

    const after = useLibraryStore.getState();
    assert.equal(getUnlockedPackIds(after.stickerRewards, after.stickerRedemptions).has('caminhos-antigos'), true);
    assert.equal(ownsDecor('study-ink-quill', after.stickerRedemptions), true);
    // Unchosen option remains locked (available to redeem with reading choices later).
    assert.equal(ownsDecor('study-clasp-book', after.stickerRedemptions), false);
    // Reading choice balance from b1 is still untouched (1)!
    assert.equal(getCreditBalance(after.stickerRewards, after.stickerRedemptions).total, 1);

    // Verify cloud snapshot round-trip preserves both claimedMilestones and milestone redemptions.
    const cloud = createCloudLibrarySnapshot(getCurrentLibrarySnapshot());
    // Switching to an empty account snapshot must isolate claimedMilestones (no cross-account leak).
    replaceLibrarySnapshot({ ...initial, books: [], stickerRewards: [], stickerRedemptions: [], claimedMilestones: {} });
    assert.deepEqual(useLibraryStore.getState().claimedMilestones, {});
    replaceLibrarySnapshot(cloud);
    const restored = useLibraryStore.getState();
    assert.equal(restored.claimedMilestones.first_session?.choiceId, 'caminhos-antigos');
    assert.equal(restored.claimedMilestones.memories_3?.choiceId, 'study-ink-quill');
    assert.equal(ownsDecor('study-ink-quill', restored.stickerRedemptions), true);
    assert.equal(getUnlockedPackIds(restored.stickerRewards, restored.stickerRedemptions).has('caminhos-antigos'), true);
  } finally {
    replaceLibrarySnapshot(initial);
  }
});

test('milestones: usuário veterano que já possui ambas as opções ganha +1 escolha livre bônus', () => {
  const initial = getCurrentLibrarySnapshot();
  try {
    replaceLibrarySnapshot({
      ...initial,
      onboardingStatus: 'completed',
      books: [
        makeBook('b1', {
          status: 'completed',
          currentPage: 200,
          completedOn: '2026-12-01',
          readingEntries: [
            { id: 'e1', title: '1', text: 'A', createdAt: '2026-12-01T10:00:00.000Z', isFavorite: false },
            { id: 'e2', title: '2', text: 'B', createdAt: '2026-12-02T10:00:00.000Z', isFavorite: false },
            { id: 'e3', title: '3', text: 'C', createdAt: '2026-12-03T10:00:00.000Z', isFavorite: false },
          ],
        }),
        makeBook('b2', { status: 'completed', currentPage: 200, completedOn: '2026-12-02' }),
      ],
      stickerRewards: [],
      stickerRedemptions: [],
      claimedMilestones: {},
    });

    // Redeem both options of memories_3 beforehand using the 2 completed books.
    assert.equal(useLibraryStore.getState().redeemRoomDecor('study-ink-quill'), true);
    assert.equal(useLibraryStore.getState().redeemRoomDecor('study-clasp-book'), true);
    assert.equal(
      getCreditBalance(
        useLibraryStore.getState().stickerRewards,
        useLibraryStore.getState().stickerRedemptions,
      ).total,
      0,
    );

    const bonus = useLibraryStore.getState().claimMilestoneChoice('memories_3');
    assert.equal(bonus.ok, true);
    assert.equal(bonus.ok && bonus.kind, 'bonus_choice');
    assert.equal(
      getCreditBalance(
        useLibraryStore.getState().stickerRewards,
        useLibraryStore.getState().stickerRedemptions,
      ).total,
      1,
    );
  } finally {
    replaceLibrarySnapshot(initial);
  }
});

test('milestones: normalização, merge entre aparelhos e guardas de exibição', () => {
  const normalized = normalizeClaimedMilestones({
    first_session: { choiceId: 'mare-mitologica', kind: 'sticker_pack', date: '2026-12-01T10:00:00.000Z' },
    invalid_id: { choiceId: 'x', kind: 'decoration', date: '2026-12-01T10:00:00.000Z' },
  });
  assert.deepEqual(Object.keys(normalized), ['first_session']);

  const merged = mergeClaimedMilestones(
    { first_session: { choiceId: 'mare-mitologica', kind: 'sticker_pack', date: '2026-12-01T10:00:00.000Z' } },
    { memories_3: { choiceId: 'study-ink-quill', kind: 'decoration', date: '2026-12-02T10:00:00.000Z' } },
  );
  assert.equal(merged.first_session?.choiceId, 'mare-mitologica');
  assert.equal(merged.memories_3?.choiceId, 'study-ink-quill');

  assert.equal(
    shouldPromptMilestone({
      hydrated: true,
      onboardingStatus: 'completed',
      onboardingRewardPending: false,
      pathname: '/',
      hasPendingMilestone: true,
      snoozed: false,
    }),
    true,
  );
  assert.equal(
    shouldPromptMilestone({
      hydrated: true,
      onboardingStatus: 'completed',
      onboardingRewardPending: false,
      pathname: '/reading-timer',
      hasPendingMilestone: true,
      snoozed: false,
    }),
    false,
  );
});

test('milestones: getMilestoneProgress calcula progresso real e sinaliza meta anual ausente', () => {
  const empty = getMilestoneProgress('annual_goal', {
    books: [],
    readingSessions: [],
    readingDays: [],
    annualGoal: undefined,
  });
  assert.equal(empty.needsGoal, true);
  assert.equal(empty.ratio, 0);

  const partialDays = getMilestoneProgress('reading_days_3', {
    books: [],
    readingSessions: [],
    readingDays: ['2026-12-01', '2026-12-02'],
    annualGoal: undefined,
  });
  assert.equal(partialDays.current, 2);
  assert.equal(partialDays.target, 3);
  assert.equal(partialDays.label, '2 de 3 dias');

  const partialMemories = getMilestoneProgress('memories_3', {
    books: [
      makeBook('b1', {
        readingEntries: [
          { id: 'e1', title: '1', text: 'A', createdAt: '2026-12-01T10:00:00.000Z', isFavorite: false },
        ],
      }),
    ],
    readingSessions: [],
    readingDays: [],
    annualGoal: undefined,
  });
  assert.equal(partialMemories.current, 1);
  assert.equal(partialMemories.target, 3);
  assert.equal(partialMemories.label, '1 de 3 memórias');
});
