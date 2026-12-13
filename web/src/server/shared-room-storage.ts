import { readFile } from "node:fs/promises";
import path from "node:path";
import { WALL_FINISHES, type WallFinish } from "@/src/types/room-layout";
import { createDemoLibrary } from "../lib/demo";
import {
  SHOWCASE_HANDLE,
  buildSharedRoomDTO,
  normalizeHandle,
  sanitizeFeaturedCovers,
  validHandle,
  validLegacyCode,
  type HubListResponse,
  type HubRoomRecord,
  type HubRoomSummary,
  type SharedRoomDTO,
} from "../lib/share-dto";

const VALID_THEMES = new Set<string>(WALL_FINISHES.map((f) => f.id));
const REQUEST_TIMEOUT_MS = 10_000;

export type HubListParams = {
  query?: string;
  themeId?: string;
  limit?: number;
  offset?: number;
};

type SupabaseConfig = {
  url: string;
  key: string;
};

function getSupabaseConfig(): SupabaseConfig | null {
  const url = (
    process.env.SUPABASE_URL ??
    process.env.VITE_SUPABASE_URL ??
    process.env.EXPO_PUBLIC_SUPABASE_URL ??
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const key = (
    process.env.SUPABASE_PUBLISHABLE_KEY ??
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    ""
  ).trim();
  if (!url || !key) return null;
  return { url, key };
}

async function callSupabaseRpc<T>(
  config: SupabaseConfig,
  fnName: string,
  body: Record<string, unknown>,
  fetchImpl: typeof fetch = fetch,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetchImpl(`${config.url}/rest/v1/rpc/${fnName}`, {
      method: "POST",
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${config.key}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Supabase RPC ${fnName} falhou (${response.status})`);
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export function buildShowcaseRoomRecord(): HubRoomRecord {
  const seed = createDemoLibrary();
  const publishedAt = "2026-12-01T15:00:00.000Z";
  const dto = buildSharedRoomDTO(
    {
      ...seed,
      profile: { displayName: "Clara Mendes", handle: SHOWCASE_HANDLE },
      libraryAppearance: {
        ...seed.libraryAppearance,
        libraryName: "Cantinho da Clara",
      },
      includeProgress: true,
    },
    SHOWCASE_HANDLE,
    publishedAt,
  );
  return {
    dto,
    isListed: true,
    updatedAt: publishedAt,
    isShowcase: true,
  };
}

export function buildShowcaseRoomSummary(): HubRoomSummary {
  const { dto, updatedAt } = buildShowcaseRoomRecord();
  const readingCount = dto.displayedBooks.filter(
    (b) => b.status === "reading",
  ).length;
  const completedCount = dto.displayedBooks.filter(
    (b) => b.status === "finished",
  ).length;
  return {
    handle: SHOWCASE_HANDLE,
    displayName: dto.publicProfile.displayName,
    libraryName: dto.libraryAppearance?.libraryName ?? "Biblioteca",
    themeId: dto.roomAppearance.themeId,
    wallPaletteId: dto.roomAppearance.wallPaletteId,
    floorPaletteId: dto.roomAppearance.floorPaletteId,
    bookCount: dto.displayedBooks.length,
    readingCount,
    completedCount,
    featuredCovers: dto.displayedBooks.slice(0, 4).map((book) => ({
      title: book.title,
      author: book.author,
      coverColor: book.coverColor,
      ...(book.coverUrl ? { coverUrl: book.coverUrl } : {}),
    })),
    publishedAt: dto.publishedAt,
    updatedAt,
    isShowcase: true,
  };
}

function mapSupabaseRoomRow(row: Record<string, unknown>): HubRoomRecord | null {
  const handle = normalizeHandle(String(row.handle ?? ""));
  if (!validHandle(handle)) return null;
  const snapshot = row.snapshot;
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) {
    return null;
  }
  const snap = snapshot as Record<string, unknown>;
  const publishedAt = String(row.published_at ?? snap.publishedAt ?? new Date().toISOString());
  const updatedAt = String(row.updated_at ?? publishedAt);
  const includeProgress = row.include_progress === true;

  const dto = buildSharedRoomDTO(
    {
      profile: {
        displayName: String(
          row.display_name ??
            (snap.publicProfile as Record<string, unknown> | undefined)?.displayName ??
            "Leitor(a)",
        ).slice(0, 50),
        handle,
      },
      layout: snap.layout,
      roomAppearance: snap.roomAppearance,
      libraryVisible: snap.libraryVisible !== false,
      libraryAppearance: snap.libraryAppearance,
      books: snap.displayedBooks ?? snap.books ?? [],
      deskBookIds: snap.deskBookIds ?? [],
      includeProgress,
    },
    handle,
    publishedAt,
    { lenientPieces: true },
  );

  return {
    dto,
    isListed: row.is_listed === true,
    updatedAt,
    isShowcase: false,
  };
}

function mapSupabaseSummaryRow(row: Record<string, unknown>): HubRoomSummary | null {
  const handle = normalizeHandle(String(row.handle ?? ""));
  if (!validHandle(handle)) return null;
  const rawTheme = String(row.theme_id ?? "isometric");
  const themeId = (VALID_THEMES.has(rawTheme) ? rawTheme : "isometric") as WallFinish;
  return {
    handle,
    displayName: String(row.display_name ?? "Leitor(a)").trim().slice(0, 50) || "Leitor(a)",
    libraryName: String(row.library_name ?? "").trim().slice(0, 32),
    themeId,
    wallPaletteId: String(row.wall_palette_id ?? "warm-cream").slice(0, 40),
    floorPaletteId: String(row.floor_palette_id ?? "golden-oak").slice(0, 40),
    bookCount: Math.max(0, Math.min(100, Number(row.book_count) || 0)),
    readingCount: Math.max(0, Math.min(100, Number(row.reading_count) || 0)),
    completedCount: Math.max(0, Math.min(100, Number(row.completed_count) || 0)),
    featuredCovers: sanitizeFeaturedCovers(row.featured_covers),
    publishedAt: String(row.published_at ?? ""),
    updatedAt: String(row.updated_at ?? row.published_at ?? ""),
  };
}

async function getLegacyLocalRoom(code: string): Promise<HubRoomRecord | null> {
  if (!validLegacyCode(code) || code === "nookly-demo") return null;
  const dir = path.resolve(process.cwd(), ".data/shared-rooms");
  try {
    const raw = JSON.parse(
      await readFile(path.join(dir, `${code}.json`), "utf8"),
    ) as SharedRoomDTO;
    const dto = buildSharedRoomDTO(
      {
        profile: raw.publicProfile,
        layout: raw.layout,
        roomAppearance: raw.roomAppearance,
        libraryVisible: raw.libraryVisible !== false,
        libraryAppearance: raw.libraryAppearance,
        books: raw.displayedBooks,
        deskBookIds: raw.deskBookIds,
        includeProgress: raw.displayedBooks.some(
          (book) => book.status !== undefined,
        ),
      },
      raw.code,
      raw.publishedAt,
      { lenientPieces: true },
    );
    return {
      dto,
      isListed: false,
      updatedAt: dto.publishedAt,
      isShowcase: false,
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function getHubRoom(
  handleOrCode: string,
  options?: { fetchImpl?: typeof fetch; config?: SupabaseConfig | null },
): Promise<HubRoomRecord | null> {
  const raw = handleOrCode.trim();
  if (!raw) return null;

  if (raw === "nookly-demo") {
    return buildShowcaseRoomRecord();
  }

  const normalized = normalizeHandle(raw);
  const config =
    options?.config !== undefined ? options.config : getSupabaseConfig();

  if (validHandle(normalized) && config) {
    try {
      const rows = await callSupabaseRpc<Record<string, unknown>[]>(
        config,
        "get_public_shared_room",
        { p_handle: normalized },
        options?.fetchImpl,
      );
      const first = Array.isArray(rows) ? rows[0] : null;
      if (first && typeof first === "object") {
        const mapped = mapSupabaseRoomRow(first);
        if (mapped) return mapped;
      }
    } catch (error) {
      if (normalized === SHOWCASE_HANDLE) {
        return buildShowcaseRoomRecord();
      }
      throw error;
    }
  }

  if (normalized === SHOWCASE_HANDLE) {
    return buildShowcaseRoomRecord();
  }

  return getLegacyLocalRoom(raw);
}

export async function listHubRoomsStore(
  params: HubListParams = {},
  options?: { fetchImpl?: typeof fetch; config?: SupabaseConfig | null },
): Promise<HubListResponse> {
  const showcase = buildShowcaseRoomSummary();
  const config =
    options?.config !== undefined ? options.config : getSupabaseConfig();
  const limit = Math.max(1, Math.min(24, Number(params.limit) || 12));
  const offset = Math.max(0, Number(params.offset) || 0);
  const cleanQuery = params.query?.trim().slice(0, 60) || undefined;
  const cleanTheme =
    params.themeId && VALID_THEMES.has(params.themeId)
      ? params.themeId
      : undefined;

  if (!config) {
    return {
      rooms: [],
      total: 0,
      hasMore: false,
      showcase,
      source: "demo",
    };
  }

  try {
    const rows = await callSupabaseRpc<Record<string, unknown>[]>(
      config,
      "list_public_shared_rooms",
      {
        p_query: cleanQuery ?? null,
        p_theme_id: cleanTheme ?? null,
        p_limit: limit,
        p_offset: offset,
      },
      options?.fetchImpl,
    );
    const list = Array.isArray(rows) ? rows : [];
    const total =
      list.length > 0 ? Math.max(0, Number(list[0].total_count) || list.length) : 0;
    const rooms = list
      .map(mapSupabaseSummaryRow)
      .filter((item): item is HubRoomSummary => item !== null);
    return {
      rooms,
      total,
      hasMore: offset + rooms.length < total,
      showcase,
      source: "supabase",
    };
  } catch {
    return {
      rooms: [],
      total: 0,
      hasMore: false,
      showcase,
      source: "supabase",
      error: "Não foi possível carregar os cantinhos da comunidade agora.",
    };
  }
}
