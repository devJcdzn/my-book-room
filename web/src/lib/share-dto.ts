import * as RoomOptions from "@/src/types/room-customization";
import {
  LIBRARY_PALETTES,
  LIBRARY_SHELF_STYLES,
  LIBRARY_WALLPAPERS,
  SHELF_PROPS,
  MAX_SHELF_PROPS,
  type LibraryAppearance,
} from "./library-mimos";
import { normalizeWebAmbience } from "./ambience";
import { validateOpenLibraryCoverUrl } from "./book-cover";
import type {
  RoomLayout,
  RoomPiece,
  WallFinish,
} from "@/src/types/room-layout";
import { WALL_FINISHES } from "@/src/types/room-layout";
import { WALL_PALETTES, FLOOR_PALETTES } from "@/src/types/room-customization";
import { roomModelUrls } from "./room-models";
import type { WebAmbience, WebBookStatus } from "./demo";

export type SharedLibraryAppearance = Omit<LibraryAppearance, "viewMode">;

export type SharedBook = {
  id: string;
  title: string;
  author: string;
  coverColor: string;
  coverUrl?: string;
  totalPages: number;
  status?: WebBookStatus;
  currentPage?: number;
};

export type SharedRoomDTO = {
  schemaVersion: 1;
  code: string;
  publishedAt: string;
  publicProfile: { displayName: string; handle: string };
  layout: RoomLayout;
  roomAppearance: {
    wallPaletteId: string;
    floorPaletteId: string;
    rugPaletteId: string;
    bookcasePaletteId: string;
    windowStyleId: string;
    posterFrameId: string;
    pictureFrameStyleId: string;
    catId: string;
    petPresence?: RoomOptions.PetSettings['presence'];
    wallFinish: WallFinish;
    ambienceMode: WebAmbience;
    isLampOn: boolean;
    themeId: WallFinish;
  };
  libraryAppearance?: SharedLibraryAppearance;
  libraryVisible?: boolean;
  displayedBooks: SharedBook[];
  deskBookIds: string[];
};

export type HubFeaturedCover = {
  title: string;
  author: string;
  coverColor: string;
  coverUrl?: string;
};

export type HubRoomSummary = {
  handle: string;
  displayName: string;
  libraryName: string;
  themeId: WallFinish;
  wallPaletteId: string;
  floorPaletteId: string;
  bookCount: number;
  readingCount: number;
  completedCount: number;
  featuredCovers: HubFeaturedCover[];
  publishedAt: string;
  updatedAt: string;
  isShowcase?: boolean;
};

export type HubRoomRecord = {
  dto: SharedRoomDTO;
  isListed: boolean;
  updatedAt: string;
  isShowcase: boolean;
};

export type HubListResponse = {
  rooms: HubRoomSummary[];
  total: number;
  hasMore: boolean;
  showcase: HubRoomSummary;
  source: "supabase" | "demo";
  error?: string;
};

export const SHOWCASE_HANDLE = "nookly";

export const normalizeHandle = (raw: string) =>
  raw.trim().replace(/^@+/, "").toLowerCase();

export const validHandle = (handle: string) =>
  /^[a-z0-9_]{3,20}$/.test(handle);

export const validLegacyCode = (code: string) =>
  code === "nookly-demo" || /^[A-Za-z0-9_-]{22}$/.test(code);

export const validShareCode = (code: string) => {
  const normalized = normalizeHandle(code);
  return validHandle(normalized) || validLegacyCode(code);
};

const VALID_THEMES = WALL_FINISHES.map((f) => f.id);

const object = (v: unknown): Record<string, unknown> => {
  if (!v || typeof v !== "object" || Array.isArray(v))
    throw Error("Objeto inválido");
  return v as Record<string, unknown>;
};
const text = (v: unknown, max = 100) => {
  if (typeof v !== "string" || v.length > max) throw Error("Texto inválido");
  return v;
};
const number = (v: unknown, min: number, max: number) => {
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max)
    throw Error("Número inválido");
  return v;
};
const list = (v: unknown, max: number) => {
  if (!Array.isArray(v) || v.length > max) throw Error("Lista inválida");
  return v as unknown[];
};
const choice = <const T extends string>(
  v: unknown,
  options: readonly T[],
): T => {
  if (!options.includes(v as T)) throw Error("Opção inválida");
  return v as T;
};
const safeChoice = <const T extends string>(
  v: unknown,
  options: readonly T[],
  fallback: T,
): T => (options.includes(v as T) ? (v as T) : fallback);

const color = (v: unknown) => {
  const s = text(v, 9);
  if (!/^#[a-f\d]{6}$/i.test(s)) throw Error("Cor inválida");
  return s;
};
function publicCover(value: unknown, lenient = false) {
  if (value === undefined || value === null || value === "") return undefined;
  const result =
    typeof value === "string" ? validateOpenLibraryCoverUrl(value) : undefined;
  if (!result && !lenient) throw Error("Capa pública inválida");
  return result;
}

export function sanitizeFeaturedCovers(value: unknown): HubFeaturedCover[] {
  if (!Array.isArray(value)) return [];
  const covers: HubFeaturedCover[] = [];
  for (const raw of value.slice(0, 4)) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const item = raw as Record<string, unknown>;
    const title =
      typeof item.title === "string" ? item.title.trim().slice(0, 120) : "";
    if (!title) continue;
    const author =
      typeof item.author === "string" ? item.author.trim().slice(0, 100) : "";
    const coverColor =
      typeof item.coverColor === "string" &&
      /^#[a-f\d]{6}$/i.test(item.coverColor)
        ? item.coverColor
        : "#657457";
    const coverUrl = publicCover(item.coverUrl, true);
    covers.push({
      title,
      author,
      coverColor,
      ...(coverUrl ? { coverUrl } : {}),
    });
  }
  return covers;
}

// Construct every outgoing field individually. Accept unknown; never trust a client-side projection.
export function buildSharedRoomDTO(
  input: unknown,
  code: string,
  publishedAt: string,
  options?: { lenientPieces?: boolean },
): SharedRoomDTO {
  const lenient = options?.lenientPieces === true;
  if (!validShareCode(code)) throw Error("Código inválido");
  if (new TextEncoder().encode(JSON.stringify(input)).byteLength > 262144)
    throw Error("Snapshot excede 256 KiB");
  const data = object(input),
    profile = object(data.profile ?? data.publicProfile),
    appearance = object(data.roomAppearance),
    layout = object(data.layout);
  if (layout.version !== 3) throw Error("Layout incompatível");
  const rawBooks = list(data.books ?? data.displayedBooks, 100),
    ids = new Map<string, string>();
  const includeProgress =
    data.includeProgress === true ||
    (data.includeProgress === undefined &&
      rawBooks.some(
        (b) =>
          b &&
          typeof b === "object" &&
          (b as Record<string, unknown>).status !== undefined,
      ));
  const displayedBooks = rawBooks.map((v, i): SharedBook => {
    const b = object(v),
      original = text(b.id);
    if (ids.has(original)) throw Error("Livro duplicado");
    const id = `book-${i + 1}`;
    ids.set(original, id);
    const totalPages = number(b.totalPages, 0, 100000);
    const result: SharedBook = {
      id,
      title: text(b.title, 300),
      author: text(b.author, 200),
      coverColor: color(b.coverColor),
      totalPages,
    };
    const cover = publicCover(b.coverUrl, lenient);
    if (cover) result.coverUrl = cover;
    if (includeProgress && b.status !== undefined) {
      result.status = choice(b.status, ["reading", "finished", "want_to_read"]);
      result.currentPage =
        b.currentPage !== undefined
          ? number(b.currentPage, 0, totalPages)
          : 0;
    }
    return result;
  });

  const rawPieces = list(layout.pieces, 100),
    pieceIds = new Map<string, string>();
  const acceptedRawPieces: Record<string, unknown>[] = [];
  rawPieces.forEach((v) => {
    const p = object(v);
    const id = text(p.id);
    const category = text(p.category, 30);
    const modelId = text(p.modelId);
    const knownModel =
      category === "cat" ? modelId === "cat" : Boolean(roomModelUrls[modelId]);
    if (!knownModel) {
      if (lenient) return;
      throw Error("Modelo desconhecido");
    }
    if (pieceIds.has(id)) throw Error("Peça duplicada");
    pieceIds.set(id, `piece-${acceptedRawPieces.length + 1}`);
    acceptedRawPieces.push(p);
  });

  const pieces = acceptedRawPieces.map((p): RoomPiece => {
    const position = list(p.position, 3);
    if (position.length !== 3) throw Error("Posição inválida");
    const category = choice(p.category, [
      "decoration",
      "support",
      "desk",
      "seat",
      "bookcase",
      "lamp",
      "window",
      "frame",
      "poster",
      "rug",
      "plant",
      "pillow",
      "cat",
    ]);
    const modelId = text(p.modelId);
    const piece: RoomPiece = {
      id: pieceIds.get(text(p.id))!,
      category,
      modelId,
      finish: choice(p.finish, ["original", "oak", "walnut", "sage"]),
      surface: choice(p.surface, [
        "floor",
        "back-wall",
        "left-wall",
        "desk",
        "support",
      ]),
      position: [
        number(position[0], -20, 20),
        number(position[1], -20, 20),
        number(position[2], -20, 20),
      ],
      rotation: number(p.rotation, -100, 100),
    };
    if (p.color !== undefined) piece.color = color(p.color);
    if (p.supportId !== undefined) {
      const id = pieceIds.get(text(p.supportId));
      if (id && typeof p.supportSurfaceId === "string") {
        piece.supportId = id;
        piece.supportSurfaceId = text(p.supportSurfaceId);
      } else if (!lenient) {
        throw Error("Apoio inválido");
      }
    }
    if (p.bookId !== undefined) {
      const id = ids.get(text(p.bookId));
      if (id) piece.bookId = id;
    }
    if (p.aspect !== undefined)
      piece.aspect = choice(p.aspect, ["square", "portrait"]);
    return piece;
  });

  const wallFinish = lenient
    ? safeChoice(appearance.wallFinish, VALID_THEMES, "isometric")
    : choice(appearance.wallFinish, VALID_THEMES);

  const wallPaletteId = lenient
    ? safeChoice(
        appearance.wallPaletteId,
        WALL_PALETTES.map((p) => p.id),
        RoomOptions.DEFAULT_WALL_PALETTE_ID,
      )
    : text(appearance.wallPaletteId);
  const floorPaletteId = lenient
    ? safeChoice(
        appearance.floorPaletteId,
        FLOOR_PALETTES.map((p) => p.id),
        RoomOptions.DEFAULT_FLOOR_PALETTE_ID,
      )
    : text(appearance.floorPaletteId);

  if (
    !lenient &&
    (!WALL_PALETTES.some((p) => p.id === wallPaletteId) ||
      !FLOOR_PALETTES.some((p) => p.id === floorPaletteId))
  ) {
    throw Error("Paleta inválida");
  }
  if (typeof appearance.isLampOn !== "boolean") throw Error("Luz inválida");

  const themeId = lenient
    ? safeChoice(appearance.themeId, VALID_THEMES, wallFinish)
    : choice(appearance.themeId, VALID_THEMES);

  const dto: SharedRoomDTO = {
    schemaVersion: 1,
    code,
    publishedAt,
    publicProfile: {
      displayName: text(profile.displayName, 50),
      handle: text(profile.handle, 30),
    },
    layout: {
      version: 3,
      roomSize: (() => {
        if (![6, 8, 10, 12].includes(Number(layout.roomSize)))
          throw Error("Tamanho inválido");
        return layout.roomSize as RoomLayout["roomSize"];
      })(),
      wallFinish,
      pieces,
    },
    roomAppearance: {
      wallPaletteId,
      floorPaletteId,
      rugPaletteId: safeChoice(
        appearance.rugPaletteId ?? RoomOptions.DEFAULT_RUG_PALETTE_ID,
        RoomOptions.RUG_PALETTES.map((p) => p.id),
        RoomOptions.DEFAULT_RUG_PALETTE_ID,
      ),
      bookcasePaletteId: safeChoice(
        appearance.bookcasePaletteId ?? RoomOptions.DEFAULT_BOOKCASE_PALETTE_ID,
        RoomOptions.BOOKCASE_PALETTES.map((p) => p.id),
        RoomOptions.DEFAULT_BOOKCASE_PALETTE_ID,
      ),
      windowStyleId: safeChoice(
        appearance.windowStyleId ?? RoomOptions.DEFAULT_WINDOW_STYLE_ID,
        RoomOptions.WINDOW_STYLES.map((p) => p.id),
        RoomOptions.DEFAULT_WINDOW_STYLE_ID,
      ),
      posterFrameId: safeChoice(
        appearance.posterFrameId ?? RoomOptions.DEFAULT_POSTER_FRAME_ID,
        RoomOptions.POSTER_FRAME_OPTIONS.map((p) => p.id),
        RoomOptions.DEFAULT_POSTER_FRAME_ID,
      ),
      pictureFrameStyleId: safeChoice(
        appearance.pictureFrameStyleId ??
          RoomOptions.DEFAULT_PICTURE_FRAME_STYLE_ID,
        RoomOptions.PICTURE_FRAME_STYLES.map((p) => p.id),
        RoomOptions.DEFAULT_PICTURE_FRAME_STYLE_ID,
      ),
      petPresence: appearance.petPresence === 'bold' || appearance.petPresence === 'subtle' ? appearance.petPresence : 'natural',
      catId: safeChoice(
        appearance.catId ?? RoomOptions.DEFAULT_CAT_ID,
        RoomOptions.CAT_OPTIONS.map((p) => p.id),
        RoomOptions.DEFAULT_CAT_ID,
      ),
      wallFinish,
      ambienceMode: normalizeWebAmbience(appearance.ambienceMode),
      isLampOn: appearance.isLampOn,
      themeId,
    },
    libraryVisible: data.libraryVisible !== false,
    displayedBooks,
    deskBookIds: list(data.deskBookIds, 3).flatMap((v) => {
      const id = ids.get(text(v));
      return id ? [id] : [];
    }),
  };
  if (data.libraryAppearance !== undefined)
    dto.libraryAppearance = sanitizeSharedLibraryAppearance(
      data.libraryAppearance,
      lenient,
    );
  return dto;
}

export function sanitizeSharedLibraryAppearance(
  value: unknown,
  lenient = false,
): SharedLibraryAppearance {
  const v = object(value);
  if (typeof v.fairyLights !== "boolean" || typeof v.lightsOn !== "boolean")
    throw Error("Luz da biblioteca inválida");
  const validPropIds = SHELF_PROPS.map((p) => p.id);
  const props = list(v.shelfProps, MAX_SHELF_PROPS).flatMap((id) => {
    if (validPropIds.includes(id as (typeof validPropIds)[number])) {
      return [id as (typeof validPropIds)[number]];
    }
    if (lenient) return [];
    throw Error("Opção inválida");
  });
  if (new Set(props).size !== props.length) throw Error("Mimo duplicado");
  return {
    libraryName: text(v.libraryName, 32),
    backgroundId: lenient
      ? safeChoice(
          v.backgroundId,
          LIBRARY_PALETTES.map((p) => p.id),
          LIBRARY_PALETTES[0].id,
        )
      : choice(
          v.backgroundId,
          LIBRARY_PALETTES.map((p) => p.id),
        ),
    shelfStyleId: lenient
      ? safeChoice(
          v.shelfStyleId,
          LIBRARY_SHELF_STYLES.map((p) => p.id),
          LIBRARY_SHELF_STYLES[0].id,
        )
      : choice(
          v.shelfStyleId,
          LIBRARY_SHELF_STYLES.map((p) => p.id),
        ),
    wallpaperId: lenient
      ? safeChoice(
          v.wallpaperId,
          LIBRARY_WALLPAPERS.map((p) => p.id),
          LIBRARY_WALLPAPERS[0].id,
        )
      : choice(
          v.wallpaperId,
          LIBRARY_WALLPAPERS.map((p) => p.id),
        ),
    fairyLights: v.fairyLights,
    lightsOn: v.lightsOn,
    shelfProps: props,
  };
}
