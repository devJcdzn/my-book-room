import assert from "node:assert/strict";
import test from "node:test";
import {
  GENRES,
  STARTER_STICKER_PACK_ID,
  STICKER_CREDIT_VERSION,
  STICKER_PACKS,
  allowedStickers,
  getCreditBalance,
  getCreditTypeLabel,
  getPackCost,
  getStickerProgress,
  getStickerRedemptionPlan,
  getUnlockedPackIds,
  migrateLegacyStickerCredits,
  normalizeStickerCreditState,
  reconcileRewards,
  type RewardRecord,
} from "../src/utils/sticker-rewards";
import type { Book } from "../src/types/book";

const book = (id: string, genres: Book["genres"] = [], confirmed = genres.length > 0): Book => ({
  id,
  title: id,
  author: "A",
  source: "manual",
  totalPages: 100,
  currentPage: 100,
  status: "completed",
  coverColor: "#ffffff",
  genres,
  genresConfirmed: confirmed,
  completedOn: "2026-01-01",
});

const credit = (workId: string, genres: RewardRecord["genres"], date = "2026-01-01"): RewardRecord => ({
  workId,
  bookId: workId,
  title: workId,
  genres,
  date,
  earned: true,
});

const pack = (id: string) => STICKER_PACKS.find((item) => item.id === id)!;
const twoGenrePack = pack("jardim-lunar");

test("starter set is free and the initial sticker remains available", () => {
  const starter = pack(STARTER_STICKER_PACK_ID);
  const locked = pack("mare-mitologica");
  const unlocked = getUnlockedPackIds([]);
  assert.equal(getPackCost(starter), 0);
  assert.equal(getPackCost(locked), 1);
  assert.equal(unlocked.has(STARTER_STICKER_PACK_ID), true);
  assert.equal(unlocked.has(locked.id), false);
  assert.deepEqual(allowedStickers([starter.stickers[0].id, locked.stickers[0].id], []), [starter.stickers[0].id]);
  assert.equal(getStickerProgress([]).creditBalance.total, 0);
});

test("each completed work earns one specific, mixed, or universal credit", () => {
  const fantasy = { ...book("fantasy", ["fantasy"]), openLibraryWorkKey: "/works/one" };
  const duplicate = { ...book("duplicate", ["fantasy"]), openLibraryWorkKey: "/works/one" };
  const mixed = book("mixed", ["fantasy", "romance"]);
  const unknown = book("unknown", [], false);
  const unconfirmedSuggestion = book("suggestion", ["mystery"], false);
  const records = reconcileRewards([fantasy, duplicate, mixed, unknown, unconfirmedSuggestion], []);
  assert.equal(records.length, 4);
  assert.deepEqual(records.find((record) => record.workId === "/works/one")?.genres, ["fantasy"]);
  assert.equal(getCreditTypeLabel(credit("fantasy", ["fantasy"])), GENRES.fantasy);
  assert.equal(getCreditTypeLabel(credit("mixed", ["fantasy", "romance"])), "Fantasia ou Romance");
  assert.equal(getCreditTypeLabel(credit("unknown", [])), "Universal");
  assert.equal(getCreditBalance(records).total, 4);
  assert.equal(getCreditBalance(records).mixed.length, 1);
  assert.equal(getCreditBalance(records).universal, 2);
  assert.deepEqual(reconcileRewards([], records), records);
});

test("mixed pack costs one credit per distinct genre", () => {
  assert.equal(getPackCost(pack("mare-mitologica")), 1);
  assert.equal(getPackCost(twoGenrePack), 2);
  assert.equal(getPackCost(pack("ceu-de-tempestade")), 2);
  assert.equal(getPackCost(pack(STARTER_STICKER_PACK_ID)), 0);
});

test("two-genre payment follows exact, mixed, repeated, then universal priority", () => {
  const fantasy = credit("f", ["fantasy"]);
  const romance = credit("r", ["romance"]);
  const mixed = credit("mix", ["fantasy", "romance"]);
  const universal = credit("u", []);
  const mysteryA = credit("m1", ["mystery"]);
  const mysteryB = credit("m2", ["mystery"], "2026-01-02");

  assert.deepEqual(getStickerRedemptionPlan(twoGenrePack, [fantasy, romance]).credits.map((item) => item.workId), ["f", "r"]);
  assert.deepEqual(getStickerRedemptionPlan(twoGenrePack, [fantasy, mixed]).credits.map((item) => item.workId), ["f", "mix"]);
  assert.deepEqual(getStickerRedemptionPlan(twoGenrePack, [fantasy, credit("f2", ["fantasy"], "2026-01-02")]).credits.map((item) => item.workId), ["f", "f2"]);
  assert.deepEqual(getStickerRedemptionPlan(twoGenrePack, [fantasy, universal]).credits.map((item) => item.workId), ["f", "u"]);
  assert.equal(getStickerRedemptionPlan(twoGenrePack, [fantasy]).missingCredits, 1);
  assert.equal(getStickerRedemptionPlan(twoGenrePack, [mysteryA, mysteryB]).compatibleCount, 0);
  assert.equal(getStickerRedemptionPlan(twoGenrePack, [mixed]).complete, false);
});

test("payment suggestions use oldest compatible credits and each mixed credit once", () => {
  const newer = credit("new", ["fantasy"], "2026-02-01");
  const older = credit("old", ["fantasy"], "2026-01-01");
  const plan = getStickerRedemptionPlan(pack("mare-mitologica"), [newer, older]);
  assert.deepEqual(plan.credits.map((item) => item.workId), ["old"]);
  assert.equal(getCreditBalance([credit("flex", ["fantasy", "romance"])]).total, 1);
  assert.deepEqual(getStickerRedemptionPlan(twoGenrePack, [credit("flex", ["fantasy", "romance"])]).credits.map((item) => item.workId), ["flex"]);
});

test("legacy grants preserve owned packs and top up with free compatible credits", () => {
  const source = { ...credit("legacy-origin", ["fantasy"]), packId: "jardim-lunar" };
  const fantasy = credit("fantasy-free", ["fantasy"], "2026-01-02");
  const romance = credit("romance-free", ["romance"], "2026-01-03");
  const migrated = migrateLegacyStickerCredits([source, fantasy, romance]);
  assert.deepEqual(migrated.redemptions[0].creditIds, ["legacy-origin", "romance-free"]);
  assert.equal(migrated.redemptions[0].waivedCredits, undefined);
  assert.equal(migrated.summary?.creditsCompensated, 0);
  assert.equal(getStickerProgress(migrated.rewards, migrated.redemptions).unlockedPackIds.has("jardim-lunar"), true);
  assert.equal(getCreditBalance(migrated.rewards, migrated.redemptions).total, 1);
});

test("legacy shortfall is forgiven once and later credits are not charged retroactively", () => {
  const source = { ...credit("legacy-origin", ["fantasy"]), packId: "jardim-lunar" };
  const first = normalizeStickerCreditState({
    books: [], rewards: [source], redemptions: [], version: 0, migrationSummary: undefined,
  });
  const second = normalizeStickerCreditState({
    books: [], rewards: first.rewards, redemptions: first.redemptions,
    version: first.version, migrationSummary: first.migrationSummary,
  });
  assert.equal(first.version, STICKER_CREDIT_VERSION);
  assert.equal(first.redemptions[0].waivedCredits, 1);
  assert.equal(first.migrationSummary?.creditsCompensated, 1);
  assert.equal(first.migrationSummary?.finalBalance, 0);
  assert.deepEqual(second, first);
  const laterCredit = credit("later", ["romance"], "2026-03-01");
  assert.equal(getCreditBalance([...first.rewards, laterCredit], first.redemptions).total, 1);
});

test("store validates redemptions, preserves ledger in cloud snapshots, and gates applied stickers", async () => {
  const { useLibraryStore, getCurrentLibrarySnapshot, replaceLibrarySnapshot } = await import("../src/store/library-store");
  const { createCloudLibrarySnapshot } = await import("../src/services/library-sync");
  const initial = getCurrentLibrarySnapshot();
  try {
    replaceLibrarySnapshot({
      ...initial,
      books: [book("fantasy", ["fantasy"]), book("romance", ["romance"])],
      stickerRewards: [],
      stickerRedemptions: [],
      stickerCreditVersion: STICKER_CREDIT_VERSION,
    });

    const state = useLibraryStore.getState();
    assert.equal(state.stickerRewards.length, 2);
    assert.equal(state.redeemStickerPack(STARTER_STICKER_PACK_ID), false);
    assert.equal(state.redeemStickerPack("jardim-lunar"), true);
    assert.equal(useLibraryStore.getState().redeemStickerPack("jardim-lunar"), false);
    assert.equal(useLibraryStore.getState().redeemStickerPack("misterio-a-mesa"), false);

    const starterSticker = pack(STARTER_STICKER_PACK_ID).stickers[0].id;
    const earnedSticker = twoGenrePack.stickers[0].id;
    const stillLockedSticker = pack("terror-de-papel").stickers[0].id;
    assert.deepEqual(
      allowedStickers([starterSticker, earnedSticker, stillLockedSticker], useLibraryStore.getState().stickerRewards, 3, useLibraryStore.getState().stickerRedemptions),
      [starterSticker, earnedSticker],
    );

    const cloud = createCloudLibrarySnapshot(getCurrentLibrarySnapshot());
    assert.equal(cloud.stickerCreditVersion, STICKER_CREDIT_VERSION);
    assert.equal(cloud.stickerRedemptions?.[0].creditIds.length, 2);
    replaceLibrarySnapshot({ ...initial, books: [], stickerRewards: [], stickerRedemptions: [] });
    replaceLibrarySnapshot(cloud);
    assert.equal(useLibraryStore.getState().stickerRedemptions[0].packId, "jardim-lunar");
    assert.equal(getCreditBalance(useLibraryStore.getState().stickerRewards, useLibraryStore.getState().stickerRedemptions).total, 0);
    assert.deepEqual(useLibraryStore.getState().books.length, 2);
  } finally {
    replaceLibrarySnapshot(initial);
  }
});

test("genre corrections update free credits only and deleting a book keeps the ledger", async () => {
  const { useLibraryStore, getCurrentLibrarySnapshot, replaceLibrarySnapshot } = await import("../src/store/library-store");
  const initial = getCurrentLibrarySnapshot();
  try {
    replaceLibrarySnapshot({
      ...initial,
      books: [
        { ...book("free", ["fantasy"]), completedOn: "2026-01-02" },
        { ...book("spent-f", ["fantasy"]), completedOn: "2026-01-01" },
        { ...book("spent-r", ["romance"]), completedOn: "2026-01-03" },
      ],
      stickerRewards: [],
      stickerRedemptions: [],
      stickerCreditVersion: STICKER_CREDIT_VERSION,
    });
    assert.equal(useLibraryStore.getState().redeemStickerPack("jardim-lunar"), true);
    useLibraryStore.getState().setBookGenres("free", ["mystery"]);
    useLibraryStore.getState().setBookGenres("spent-f", ["mystery"]);
    const beforeDelete = useLibraryStore.getState().stickerRewards;
    assert.deepEqual(beforeDelete.find((item) => item.bookId === "free")?.genres, ["mystery"]);
    assert.deepEqual(beforeDelete.find((item) => item.bookId === "spent-f")?.genres, ["fantasy"]);
    useLibraryStore.getState().removeBook("free");
    assert.equal(useLibraryStore.getState().stickerRewards.some((item) => item.bookId === "free"), true);
  } finally {
    replaceLibrarySnapshot(initial);
  }
});
