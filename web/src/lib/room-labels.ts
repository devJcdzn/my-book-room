import type { WebBookStatus } from "~/lib/demo";
import { ROOM_CATEGORIES, ROOM_FINISHES, type RoomPiece } from "@/src/types/room-layout";

export const BOOK_STATUS_LABEL: Record<WebBookStatus, string> = {
  reading: "Lendo",
  finished: "Concluído",
  want_to_read: "Quero ler",
};

export const COLLECTION_THEMES = [
  { id: "isometric", name: "Original" },
  { id: "botanic", name: "Botânica" },
  { id: "atelier", name: "Ateliê" },
  { id: "library", name: "Biblioteca" },
  { id: "observatory", name: "Observatório" },
  { id: "teahouse", name: "Casa de Chá" },
] as const;

export function categoryLabel(category: RoomPiece["category"]): string {
  return (
    ROOM_CATEGORIES.find((c) => c.id === category)?.name ??
    category
  );
}

export function finishLabel(finish: RoomPiece["finish"]): string {
  return ROOM_FINISHES.find((f) => f.id === finish)?.name ?? finish;
}

export function themeLabel(modelId: string): string {
  const prefix = modelId.split("-")[0];
  return (
    COLLECTION_THEMES.find((t) => t.id === prefix)?.name ?? "Original"
  );
}
