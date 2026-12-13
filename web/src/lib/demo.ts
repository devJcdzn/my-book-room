import { defaultLibraryAppearance } from "./library-mimos";
import {
  DEFAULT_RUG_PALETTE_ID,
  DEFAULT_BOOKCASE_PALETTE_ID,
  DEFAULT_WINDOW_STYLE_ID,
  DEFAULT_POSTER_FRAME_ID,
  DEFAULT_PICTURE_FRAME_STYLE_ID,
  DEFAULT_CAT_ID,
} from "@/src/types/room-customization";
import catalog from "./demo-catalog.json";
import type { Book } from "@/src/types/book";
import {
  type WallFinish,
  createDefaultRoomLayout,
} from "@/src/types/room-layout";
export type WebBookStatus = "reading" | "finished" | "want_to_read";
export type WebBook = Omit<Book, "status" | "notes" | "readingEntries"> & {
  status: WebBookStatus;
  workKey?: string;
  editionKey?: string;
  openLibraryDetails?: import("@/src/services/open-library").OpenLibraryBookDetails;
};
export type DemoNote = {
  id: string;
  bookId: string;
  text: string;
  createdAt: string;
  isDemo: true;
};
export type WebAmbience = import("@/src/types/ambience").AmbienceMode;
export function createDemoLibrary() {
  const titles: [string, string, number][] = [
    ["Dom Casmurro", "Machado de Assis", 256],
    ["O Pequeno Príncipe", "Antoine de Saint-Exupéry", 96],
    ["A Hora da Estrela", "Clarice Lispector", 88],
    ["Capitães da Areia", "Jorge Amado", 280],
    ["Vidas Secas", "Graciliano Ramos", 176],
    ["Memórias Póstumas de Brás Cubas", "Machado de Assis", 240],
    ["O Hobbit", "J. R. R. Tolkien", 336],
    ["Orgulho e Preconceito", "Jane Austen", 424],
    ["A Metamorfose", "Franz Kafka", 104],
    ["O Cortiço", "Aluísio Azevedo", 304],
  ];
  const books: WebBook[] = titles.map(([title, author, totalPages], i) => ({
    id: `demo-${i + 1}`,
    source: "open-library",
    workKey: catalog[i].workKey,
    editionKey: catalog[i].editionKey,
    isbn: catalog[i].isbn ?? undefined,
    coverId: catalog[i].coverId,
    coverUrl: catalog[i].coverUrl,
    firstPublishYear: catalog[i].firstPublishYear ?? undefined,
    openLibraryWorkKey: catalog[i].workKey,
    openLibraryEditionKey: catalog[i].editionKey,
    title,
    author,
    totalPages,
    status: i < 3 ? "reading" : i < 6 ? "finished" : "want_to_read",
    currentPage: i < 3 ? Math.round(totalPages * 0.35) : i < 6 ? totalPages : 0,
    coverColor: ["#657457", "#92616B", "#34465E", "#9A734D"][i % 4],
  }));
  return {
    isDemoSeed: true as const,
    profile: { displayName: "Clara Mendes", handle: "clara.leituras" },
    books,
    notes: [
      {
        id: "demo-note-1",
        bookId: "demo-1",
        text: "Anotação demonstrativa: observar como a memória conduz a narrativa.",
        createdAt: "2026-01-01T12:00:00.000Z",
        isDemo: true as const,
      },
    ],
    layout: createDefaultRoomLayout(),
    deskBookIds: ["demo-1", "demo-2"],
    libraryAppearance: defaultLibraryAppearance(),
    roomAppearance: {
      rugPaletteId: DEFAULT_RUG_PALETTE_ID,
      bookcasePaletteId: DEFAULT_BOOKCASE_PALETTE_ID,
      windowStyleId: DEFAULT_WINDOW_STYLE_ID,
      posterFrameId: DEFAULT_POSTER_FRAME_ID,
      pictureFrameStyleId: DEFAULT_PICTURE_FRAME_STYLE_ID,
      catId: DEFAULT_CAT_ID,
      wallPaletteId: "botanic-sage",
      floorPaletteId: "golden-oak",
      wallFinish: "isometric" as WallFinish,
      ambienceMode: "auto" as WebAmbience,
      isLampOn: true,
      themeId: "isometric",
    },
  };
}
export type WebLibraryData = ReturnType<typeof createDemoLibrary>;
