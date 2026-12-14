import { CHRISTMAS_CAMPAIGN_ID, CHRISTMAS_STICKERS, christmasRedemption } from './christmas-rewards';
import { decorModel } from '../types/room-decor';
import type { Book } from "../types/book";
export const GENRES = {
  fantasy: "Fantasia",
  romance: "Romance",
  dystopia: "Distopia",
  mystery: "Mistério",
  horror: "Terror",
  science_fiction: "Ficção científica",
  adventure: "Aventura",
  contemporary: "Ficção contemporânea",
  nonfiction: "Não ficção",
} as const;
export type Genre = keyof typeof GENRES;
export const genresOf = (value: unknown): Genre[] =>
  Array.isArray(value)
    ? [
        ...new Set(
          value.filter(
            (id): id is Genre => typeof id === "string" && Object.hasOwn(GENRES, id),
          ),
        ),
      ]
    : [];
export type StickerPack = {
  id: string;
  name: string;
  genres: Genre[];
  series: string;
  campaign?: string;
  stickers: { id: string; label: string }[];
};
export const STICKER_PACKS: StickerPack[] = [
  {
    id: "estudo-encantado",
    name: "Estudo encantado",
    genres: ["fantasy"],
    series: "Harry Potter",
    stickers: [
      {
        id: "estudo-encantado/book-with-clasp",
        label: "Livro com fecho",
      },
      {
        id: "estudo-encantado/quill",
        label: "Pena",
      },
      {
        id: "estudo-encantado/ink-bottle",
        label: "Frasco de tinta",
      },
      {
        id: "estudo-encantado/candle",
        label: "Vela",
      },
      {
        id: "estudo-encantado/star-chart",
        label: "Mapa celeste",
      },
    ],
  },
  {
    id: "mare-mitologica",
    name: "Maré mitológica",
    genres: ["fantasy"],
    series: "Percy Jackson e os Olimpianos",
    stickers: [
      {
        id: "mare-mitologica/wave-spiral",
        label: "Espiral de onda",
      },
      {
        id: "mare-mitologica/amphora",
        label: "Ânfora",
      },
      {
        id: "mare-mitologica/laurel-sprig",
        label: "Ramo de louro",
      },
      {
        id: "mare-mitologica/broken-column",
        label: "Coluna antiga",
      },
      {
        id: "mare-mitologica/bronze-coin",
        label: "Moeda de bronze",
      },
    ],
  },
  {
    id: "jardim-lunar",
    name: "Jardim lunar",
    genres: ["fantasy", "romance"],
    series: "ACOTAR",
    stickers: [
      {
        id: "jardim-lunar/pressed-flower",
        label: "Flor prensada",
      },
      {
        id: "jardim-lunar/crescent-moon",
        label: "Lua crescente",
      },
      {
        id: "jardim-lunar/crystal",
        label: "Cristal",
      },
      {
        id: "jardim-lunar/leafy-arch",
        label: "Arco com folhagem",
      },
      {
        id: "jardim-lunar/ribbon-letter",
        label: "Carta com fita",
      },
    ],
  },
  {
    id: "ceu-de-tempestade",
    name: "Céu de tempestade",
    genres: ["fantasy", "romance"],
    series: "A Empyriana",
    stickers: [
      {
        id: "ceu-de-tempestade/feather",
        label: "Pena",
      },
      {
        id: "ceu-de-tempestade/abstract-scales",
        label: "Padrão abstrato de escamas",
      },
      {
        id: "ceu-de-tempestade/storm-cloud",
        label: "Nuvem de tempestade",
      },
      {
        id: "ceu-de-tempestade/flight-path",
        label: "Caminho de voo",
      },
    ],
  },
  {
    id: "sinais-de-resistencia",
    name: "Sinais de resistência",
    genres: ["dystopia"],
    series: "Jogos Vorazes",
    stickers: [
      {
        id: "sinais-de-resistencia/sprout-through-asphalt",
        label: "Broto no asfalto",
      },
      {
        id: "sinais-de-resistencia/folded-map",
        label: "Mapa dobrado",
      },
      {
        id: "sinais-de-resistencia/compass",
        label: "Bússola",
      },
      {
        id: "sinais-de-resistencia/ember",
        label: "Brasa",
      },
      {
        id: "sinais-de-resistencia/worn-hourglass",
        label: "Ampulheta gasta",
      },
    ],
  },
  {
    id: "caminhos-antigos",
    name: "Caminhos antigos",
    genres: ["fantasy"],
    series: "O Senhor dos Anéis",
    stickers: [
      {
        id: "caminhos-antigos/mountain-pass",
        label: "Passagem de montanha",
      },
      {
        id: "caminhos-antigos/trail-map",
        label: "Mapa de trilha",
      },
      {
        id: "caminhos-antigos/brass-compass",
        label: "Bússola de latão",
      },
      {
        id: "caminhos-antigos/oak-leaf",
        label: "Folha de carvalho",
      },
    ],
  },
  {
    id: "bosque-de-inverno",
    name: "Bosque de inverno",
    genres: ["fantasy"],
    series: "As Crônicas de Nárnia",
    stickers: [
      {
        id: "bosque-de-inverno/snowflake",
        label: "Floco de neve",
      },
      {
        id: "bosque-de-inverno/pine-bough",
        label: "Ramo de pinheiro",
      },
      {
        id: "bosque-de-inverno/silver-bell",
        label: "Sino prateado",
      },
      {
        id: "bosque-de-inverno/footprints-in-snow",
        label: "Pegadas na neve",
      },
      {
        id: "bosque-de-inverno/ivy-stone-arch",
        label: "Arco de pedra com hera",
      },
    ],
  },
  {
    id: "arquivo-de-misterios",
    name: "Arquivo de mistérios",
    genres: ["mystery"],
    series: "Sherlock Holmes",
    stickers: [
      {
        id: "arquivo-de-misterios/magnifying-glass",
        label: "Lupa",
      },
      {
        id: "arquivo-de-misterios/fingerprint",
        label: "Impressão digital",
      },
      {
        id: "arquivo-de-misterios/coded-note",
        label: "Bilhete cifrado",
      },
      {
        id: "arquivo-de-misterios/pocket-watch",
        label: "Relógio de bolso",
      },
      {
        id: "arquivo-de-misterios/city-map",
        label: "Mapa da cidade",
      },
    ],
  },
  {
    id: "misterio-a-mesa",
    name: "Mistério à mesa",
    genres: ["mystery"],
    series: "Hercule Poirot",
    stickers: [
      {
        id: "misterio-a-mesa/train-ticket",
        label: "Bilhete de trem",
      },
      {
        id: "misterio-a-mesa/teacup",
        label: "Xícara de chá",
      },
      {
        id: "misterio-a-mesa/luggage-tag",
        label: "Etiqueta de mala",
      },
      {
        id: "misterio-a-mesa/desk-clock",
        label: "Relógio de mesa",
      },
      {
        id: "misterio-a-mesa/brass-key",
        label: "Chave antiga",
      },
    ],
  },
  {
    id: "terror-de-papel",
    name: "Terror de papel",
    genres: ["horror"],
    series: "Goosebumps original",
    stickers: [
      {
        id: "terror-de-papel/moon-behind-cloud",
        label: "Lua encoberta",
      },
      {
        id: "terror-de-papel/crooked-tree",
        label: "Árvore torta",
      },
      {
        id: "terror-de-papel/sheet-ghost",
        label: "Fantasma de lençol",
      },
      {
        id: "terror-de-papel/spiderweb",
        label: "Teia de aranha",
      },
      {
        id: "terror-de-papel/blank-book",
        label: "Livro fechado sem título",
      },
    ],
  },
  { id: CHRISTMAS_CAMPAIGN_ID, name: "Natal no seu cantinho", genres: [], series: "", campaign: CHRISTMAS_CAMPAIGN_ID, stickers: CHRISTMAS_STICKERS },
];
export const STARTER_STICKER_PACK_ID = "estudo-encantado";

export type RewardRecord = {
  workId: string;
  bookId: string;
  title: string;
  genres: Genre[];
  date: string;
  earned: boolean;
  /** Present only while reading a pre-credit snapshot during its one-time migration. */
  packId?: string;
};

export type StickerRedemption = {
  id: string;
  packId: string;
  /** Decoration model IDs share the existing ledger and packId field. Absent means sticker pack. */
  targetType?: 'decoration' | 'seasonal';
  /** Present when unlocked directly via a reading milestone choice (costs 0 reading credits). */
  milestoneId?: string;
  date: string;
  creditIds: string[];
  waivedCredits?: number;
  legacy?: boolean;
};

export type StickerCreditMigrationSummary = {
  version: 1;
  creditsCompensated: number;
  finalBalance: number;
};

export const STICKER_CREDIT_VERSION = 1;

type NormalizeRewardOptions = { preserveLegacyPackIds?: boolean };

export function normalizeRewards(
  value: unknown,
  options: NormalizeRewardOptions = {},
): RewardRecord[] {
  if (!Array.isArray(value)) return [];
  const works = new Set<string>();
  return value.flatMap((raw) => {
    if (
      !raw ||
      typeof raw.workId !== "string" ||
      works.has(raw.workId) ||
      typeof raw.bookId !== "string" ||
      typeof raw.date !== "string" ||
      !Number.isFinite(Date.parse(raw.date))
    ) return [];
    const genres = genresOf(raw.genres);
    works.add(raw.workId);
    const legacyPack = options.preserveLegacyPackIds
      ? STICKER_PACKS.find((pack) => pack.id === raw.packId)
      : undefined;
    return [{
      workId: raw.workId,
      bookId: raw.bookId,
      title: typeof raw.title === "string" ? raw.title : "",
      date: raw.date,
      genres,
      earned: raw.earned === true,
      ...(legacyPack && raw.earned === true ? { packId: legacyPack.id } : {}),
    }];
  });
}

export function reconcileRewards(
  books: Book[],
  previous: RewardRecord[],
): RewardRecord[] {
  const records = [...previous];
  const seen = new Set(records.map((record) => record.workId));
  const dateOf = (book: Book) => [
    ...(book.completions ?? []).map((completion) => completion.date),
    ...(book.completedOn ? [book.completedOn] : []),
  ].sort()[0] ?? "1970-01-01";

  for (const book of [...books].sort(
    (a, b) => dateOf(a).localeCompare(dateOf(b)) || a.id.localeCompare(b.id),
  )) {
    const workId = book.openLibraryWorkKey || book.id;
    if (seen.has(workId) || (book.status !== "completed" && !book.completions?.length)) continue;
    seen.add(workId);
    records.push({
      workId,
      bookId: book.id,
      title: book.title,
      genres: book.genresConfirmed ? genresOf(book.genres) : [],
      date: dateOf(book),
      earned: true,
    });
  }
  return records;
}

const compareCredits = (a: RewardRecord, b: RewardRecord) =>
  a.date.localeCompare(b.date) || a.workId.localeCompare(b.workId);

export const getPackCost = (pack: Pick<StickerPack, "id" | "genres"> & { cost?: number }): number =>
  pack.cost ?? (pack.id === STARTER_STICKER_PACK_ID || pack.id === CHRISTMAS_CAMPAIGN_ID ? 0 : 1);

export const getAvailableCredits = (
  records: RewardRecord[],
  redemptions: StickerRedemption[] = [],
): RewardRecord[] => {
  const spent = new Set(redemptions.flatMap((redemption) => redemption.creditIds));
  return records.filter((record) => record.earned && !spent.has(record.workId)).sort(compareCredits);
};

export const getCreditTypeLabel = (credit: Pick<RewardRecord, "genres">): string => {
  const genres = genresOf(credit.genres);
  if (!genres.length) return "Universal";
  if (genres.length === 1) return GENRES[genres[0]];
  return `${genres.map((genre) => GENRES[genre]).join(" ou ")}`;
};

export const getCreditBalance = (
  records: RewardRecord[],
  redemptions: StickerRedemption[] = [],
) => {
  const credits = getAvailableCredits(records, redemptions);
  const specific = {} as Partial<Record<Genre, number>>;
  const mixed = new Map<string, { genres: Genre[]; count: number }>();
  let universal = 0;

  for (const credit of credits) {
    const genres = genresOf(credit.genres);
    if (!genres.length) {
      universal += 1;
    } else if (genres.length === 1) {
      specific[genres[0]] = (specific[genres[0]] ?? 0) + 1;
    } else {
      const key = [...genres].sort().join("+");
      const group = mixed.get(key) ?? { genres, count: 0 };
      group.count += 1;
      mixed.set(key, group);
    }
  }

  return {
    total: credits.length,
    specific,
    mixed: [...mixed.values()].sort((a, b) => a.genres.join().localeCompare(b.genres.join())),
    universal,
  };
};

const canPayGenre = (credit: RewardRecord, genre: Genre) => credit.genres.includes(genre);

export const getStickerRedemptionPlan = (
  pack: Pick<StickerPack, "id" | "genres"> & { cost?: number },
  records: RewardRecord[],
  redemptions: StickerRedemption[] = [],
  initialCredits: RewardRecord[] = [],
) => {
  const cost = getPackCost(pack);
  const available = getAvailableCredits(records, redemptions);
  const selected: RewardRecord[] = initialCredits.slice(0, cost);
  const selectedIds = new Set(selected.map((credit) => credit.workId));
  const covered = new Set<Genre>();
  const choose = (credit: RewardRecord, genre?: Genre) => {
    if (selectedIds.has(credit.workId) || selected.length >= cost) return;
    selected.push(credit);
    selectedIds.add(credit.workId);
    if (genre) covered.add(genre);
  };
  const genres = [...new Set(pack.genres)];
  for (const credit of selected) {
    if (credit.genres.length === 1 && genres.includes(credit.genres[0])) {
      covered.add(credit.genres[0]);
    } else if (credit.genres.length > 1) {
      const genre = genres.find((candidate) => !covered.has(candidate) && canPayGenre(credit, candidate));
      if (genre) covered.add(genre);
    }
  }

  // 1. A single-genre credit first covers its matching pack genre.
  for (const genre of genres) {
    const exact = available.find((credit) => credit.genres.length === 1 && credit.genres[0] === genre);
    if (exact) choose(exact, genre);
  }

  // 2. A mixed credit can cover one remaining compatible genre only.
  for (const credit of available.filter((item) => item.genres.length > 1)) {
    if (selected.length >= cost) break;
    const genre = genres.find((candidate) => !covered.has(candidate) && canPayGenre(credit, candidate));
    if (genre) choose(credit, genre);
  }

  // 3. Repeat a specific genre already represented by the pack if needed.
  for (const credit of available) {
    if (selected.length >= cost) break;
    if (!selectedIds.has(credit.workId) && credit.genres.length === 1 && genres.includes(credit.genres[0])) {
      choose(credit);
    }
  }

  // 4. Universal credits before cross-genre credits.
  for (const credit of available) {
    if (selected.length >= cost) break;
    if (!selectedIds.has(credit.workId) && credit.genres.length === 0) choose(credit);
  }

  // 5. Universal choice rule: any remaining reading credit can unlock any pack or 3D decor item.
  for (const credit of available) {
    if (selected.length >= cost) break;
    if (!selectedIds.has(credit.workId)) choose(credit);
  }

  const compatibleCount = available.length;
  const selectedSpecificGenres = selected
    .filter((credit) => credit.genres.length === 1)
    .map((credit) => credit.genres[0]);
  const hasSubstitution = genres.length > 0 &&
    (selectedSpecificGenres.some((genre) => !genres.includes(genre))
      || selected.some((credit) => credit.genres.length === 0));

  return {
    packId: pack.id,
    cost,
    credits: selected,
    compatibleCount,
    missingCredits: Math.max(0, cost - selected.length),
    complete: selected.length === cost,
    hasSubstitution,
  };
};

export function matchesReaderGenres(itemGenres: readonly Genre[], readerGenres: readonly Genre[]): boolean {
  if (!itemGenres.length || !readerGenres.length) return false;
  const set = new Set(readerGenres);
  return itemGenres.some((genre) => set.has(genre));
}

export function normalizeRedemptions(
  value: unknown,
  records: RewardRecord[],
  packs = STICKER_PACKS,
): StickerRedemption[] {
  if (!Array.isArray(value)) return [];
  const creditIds = new Set(records.filter((record) => record.earned).map((record) => record.workId));
  const spent = new Set<string>();
  const unlocked = new Set<string>();
  return value
    .filter((raw) => raw && typeof raw === "object")
    .slice()
    .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.id).localeCompare(String(b.id)))
    .flatMap<StickerRedemption>((raw) => {
      if (typeof raw.id !== "string" || typeof raw.packId !== "string" ||
          typeof raw.date !== "string" || !Number.isFinite(Date.parse(raw.date))) return [];
      if (raw.targetType === 'seasonal') {
        if (raw.packId !== CHRISTMAS_CAMPAIGN_ID || unlocked.has(raw.packId)) return [];
        unlocked.add(raw.packId);
        return [christmasRedemption(raw.date)];
      }
      const pack = raw.targetType === "decoration" ? decorModel(raw.packId) : packs.find((item) => item.id === raw.packId);
      if (!pack || getPackCost(pack) === 0 || pack.id === STARTER_STICKER_PACK_ID || unlocked.has(pack.id)) return [];
      const milestoneId = typeof raw.milestoneId === "string" && raw.milestoneId.trim().length > 0
        ? raw.milestoneId.trim()
        : undefined;
      if (milestoneId) {
        unlocked.add(pack.id);
        return [{
          id: raw.id,
          packId: pack.id,
          ...(raw.targetType === "decoration" ? { targetType: "decoration" as const } : {}),
          milestoneId,
          date: raw.date,
          creditIds: [],
        }];
      }
      const used: string[] = [];
      if (Array.isArray(raw.creditIds)) {
        for (const value of raw.creditIds as unknown[]) {
          if (typeof value === "string" && creditIds.has(value) && !spent.has(value) && !used.includes(value)) used.push(value);
        }
      }
      const legacy = raw.targetType !== "decoration" && raw.legacy === true;
      const waivedCredits = legacy && Number.isInteger(raw.waivedCredits) && raw.waivedCredits > 0
        ? raw.waivedCredits as number
        : 0;
      if (used.length + waivedCredits < getPackCost(pack)) return [];
      used.forEach((id) => spent.add(id));
      unlocked.add(pack.id);
      return [{
        id: raw.id,
        packId: pack.id,
        ...(raw.targetType === "decoration" ? { targetType: "decoration" as const } : {}),
        date: raw.date,
        creditIds: used,
        ...(waivedCredits ? { waivedCredits } : {}),
        ...(legacy ? { legacy: true } : {}),
      }];
    });
}

export function migrateLegacyStickerCredits(
  rewards: RewardRecord[],
  packs = STICKER_PACKS,
): { rewards: RewardRecord[]; redemptions: StickerRedemption[]; summary?: StickerCreditMigrationSummary } {
  const legacyClaims = rewards
    .filter((reward) => reward.earned && reward.packId && packs.some((pack) => pack.id === reward.packId))
    .sort(compareCredits);
  const creditRewards = rewards.map(({ packId: _legacyPackId, ...reward }) => reward);
  if (!legacyClaims.length) return { rewards: creditRewards, redemptions: [] };

  const used = new Set<string>();
  const claimedPacks = new Set<string>();
  const reservedCreditIds = new Set(legacyClaims.map((claim) => claim.workId));
  const redemptions: StickerRedemption[] = [];
  let creditsCompensated = 0;

  for (const claim of legacyClaims) {
    const pack = packs.find((item) => item.id === claim.packId);
    if (!pack || claimedPacks.has(pack.id)) continue;
    claimedPacks.add(pack.id);
    const cost = getPackCost(pack);
    // Keep the original legacy choice attached to its source book, then top up
    // from free credits with the normal genre-priority rules.
    const sourceCredit = creditRewards.find((reward) => reward.workId === claim.workId);
    reservedCreditIds.delete(claim.workId);
    const available = creditRewards.filter((reward) => !used.has(reward.workId) && !reservedCreditIds.has(reward.workId));
    const plan = getStickerRedemptionPlan(pack, available, [], sourceCredit ? [sourceCredit] : []);
    const creditIds = plan.credits.map((credit) => credit.workId);
    creditIds.forEach((id) => used.add(id));
    const waivedCredits = Math.max(0, cost - creditIds.length);
    creditsCompensated += waivedCredits;
    redemptions.push({
      id: `legacy:${pack.id}`,
      packId: pack.id,
      date: claim.date,
      creditIds,
      ...(waivedCredits ? { waivedCredits, legacy: true } : { legacy: true }),
    });
  }

  const totalCredits = creditRewards.filter((reward) => reward.earned).length;
  return {
    rewards: creditRewards,
    redemptions,
    summary: {
      version: STICKER_CREDIT_VERSION,
      creditsCompensated,
      finalBalance: Math.max(0, totalCredits - used.size),
    },
  };
}

export const normalizeStickerCreditState = (input: {
  books: Book[];
  rewards: unknown;
  redemptions: unknown;
  version: unknown;
  migrationSummary: unknown;
}) => {
  const version = typeof input.version === "number" && Number.isFinite(input.version)
    ? Math.max(0, Math.floor(input.version))
    : 0;
  const legacyRewards = normalizeRewards(input.rewards, { preserveLegacyPackIds: version < STICKER_CREDIT_VERSION });
  const reconciled = reconcileRewards(input.books, legacyRewards);

  if (version < STICKER_CREDIT_VERSION) {
    const migrated = migrateLegacyStickerCredits(reconciled);
    return {
      rewards: migrated.rewards,
      redemptions: normalizeRedemptions([...migrated.redemptions, ...(Array.isArray(input.redemptions) ? input.redemptions.filter(record => record?.targetType === 'seasonal') : [])], migrated.rewards),
      version: STICKER_CREDIT_VERSION,
      migrationSummary: migrated.summary,
    };
  }

  const rewards = normalizeRewards(reconciled);
  const migrationSummary = input.migrationSummary && typeof input.migrationSummary === "object"
    ? input.migrationSummary as Partial<StickerCreditMigrationSummary>
    : undefined;
  return {
    rewards,
    redemptions: normalizeRedemptions(input.redemptions, rewards),
    version: Math.max(STICKER_CREDIT_VERSION, version),
    migrationSummary: migrationSummary?.version === STICKER_CREDIT_VERSION &&
      Number.isInteger(migrationSummary.creditsCompensated) && migrationSummary.creditsCompensated! >= 0 &&
      Number.isInteger(migrationSummary.finalBalance) && migrationSummary.finalBalance! >= 0
      ? {
          version: 1 as const,
          creditsCompensated: migrationSummary.creditsCompensated!,
          finalBalance: migrationSummary.finalBalance!,
        }
      : undefined,
  };
};

export const getUnlockedPackIds = (
  records: RewardRecord[],
  redemptions: StickerRedemption[] = [],
  packs = STICKER_PACKS,
): Set<string> => {
  const validIds = new Set(packs.map((pack) => pack.id));
  const unlocked = new Set<string>();
  if (validIds.has(STARTER_STICKER_PACK_ID)) unlocked.add(STARTER_STICKER_PACK_ID);
  redemptions.forEach((redemption) => {
    if (validIds.has(redemption.packId) && (redemption.packId !== CHRISTMAS_CAMPAIGN_ID || redemption.targetType === 'seasonal')) unlocked.add(redemption.packId);
  });
  return unlocked;
};

export const getStickerProgress = (
  records: RewardRecord[],
  redemptions: StickerRedemption[] = [],
  packs = STICKER_PACKS,
) => {
  const unlockedPackIds = getUnlockedPackIds(records, redemptions, packs);
  const lockedPacks = packs.filter((pack) => !unlockedPackIds.has(pack.id));
  return {
    unlockedPackIds,
    unlockedCount: unlockedPackIds.size,
    totalPacks: packs.length,
    lockedCount: lockedPacks.length,
    creditBalance: getCreditBalance(records, redemptions),
  };
};

export const ownedStickerIds = (records: RewardRecord[], redemptions: StickerRedemption[] = []) => {
  const unlocked = getUnlockedPackIds(records, redemptions);
  return new Set(
    STICKER_PACKS.filter((p) => unlocked.has(p.id)).flatMap((p) =>
      p.stickers.map((s) => s.id),
    ),
  );
};
export const allowedStickers = (
  value: unknown,
  records: RewardRecord[],
  limit = 3,
  redemptions: StickerRedemption[] = [],
): string[] => {
  const owned = ownedStickerIds(records, redemptions);
  return Array.isArray(value)
    ? [
        ...new Set(
          value.filter(
            (id): id is string => typeof id === "string" && owned.has(id),
          ),
        ),
      ].slice(0, limit)
    : [];
};
export function suggestedGenres(book: Book): Genre[] {
  if (book.genresConfirmed) return genresOf(book.genres);
  const key = (book.series?.title ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const aliases = [
    "harry potter",
    "percy jackson",
    "a court of thorns|acotar|corte de espinhos",
    "empyrean|empyriana|empyreana",
    "hunger games|jogos vorazes",
    "lord of the rings|senhor dos aneis",
    "narnia",
    "sherlock",
    "poirot",
    "goosebumps",
  ];
  const index = aliases.findIndex(
    (pattern) => key && new RegExp(`^(?:${pattern})$`).test(key),
  );
  return genresOf(index >= 0 ? STICKER_PACKS[index].genres : book.genres);
}

// Match explicit catalog labels only. Subjects such as “magic realism”,
// “romance languages” or “history of science fiction” do not classify a book.
export function genresFromSubjects(subjects: string[]): Genre[] {
  const labels: Record<string, Genre> = {
    fantasy: "fantasy",
    fantasia: "fantasy",
    "fantasy fiction": "fantasy",
    romance: "romance",
    "romance fiction": "romance",
    "romantic fiction": "romance",
    "love stories": "romance",
    dystopia: "dystopia",
    dystopian: "dystopia",
    distopia: "dystopia",
    "dystopian fiction": "dystopia",
    mystery: "mystery",
    misterio: "mystery",
    "mystery fiction": "mystery",
    "detective fiction": "mystery",
    "mystery and detective stories": "mystery",
    horror: "horror",
    terror: "horror",
    "horror fiction": "horror",
    "ghost stories": "horror",
    "science fiction": "science_fiction",
    "ficcao cientifica": "science_fiction",
    adventure: "adventure",
    aventura: "adventure",
    "adventure fiction": "adventure",
    "adventure stories": "adventure",
    "contemporary fiction": "contemporary",
    "ficcao contemporanea": "contemporary",
    nonfiction: "nonfiction",
    "non-fiction": "nonfiction",
    "nao ficcao": "nonfiction",
    biography: "nonfiction",
    biografia: "nonfiction",
  };
  return genresOf(
    subjects.flatMap((subject) => {
      const label = subject
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
      // Google Books categories use slash-separated taxonomy labels.
      return label
        .split(/\s*\/\s*/)
        .flatMap((part) => (labels[part] ? [labels[part]] : []));
    }),
  );
}
