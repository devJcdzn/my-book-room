import { PLANT_VARIANTS } from "@/src/types/room-layout";
import type { RoomPiece } from "@/src/types/room-layout";
import { DECOR_MODELS } from "@/src/types/room-decor";
import { roomModelUrls } from "./room-models";
export const roomCollections = [
  { id: "isometric", name: "Original" },
  { id: "botanic", name: "Botânica" },
  { id: "atelier", name: "Ateliê" },
  { id: "library", name: "Biblioteca" },
  { id: "observatory", name: "Observatório" },
  { id: "teahouse", name: "Casa de Chá" },
].map((collection) => ({
  ...collection,
  variants: Object.entries(roomModelUrls).flatMap(([modelId, url]) => {
    if (!modelId.startsWith(`${collection.id}-`)) return [];
    const category = (
      [
        "bookcase",
        "desk",
        "seat",
        "lamp",
        "rug",
        "plant",
        "pillow",
        "frame",
        "poster",
        "window",
      ] as const
    ).find((c) => modelId.endsWith(`-${c}`));
    return category ? [{ modelId, category, url }] : [];
  }),
}));
export const roomDecorations = DECOR_MODELS.filter(
  (m) => roomModelUrls[m.id],
).map((m) => ({
  id: m.id,
  name: m.name,
  collection: m.collection,
  placement: m.placement,
  url: roomModelUrls[m.id],
  bounds: m.bounds,
}));
export function categoryForModel(
  modelId: string,
): RoomPiece["category"] | undefined {
  const decor = DECOR_MODELS.find((d) => d.id === modelId);
  if (decor && roomModelUrls[modelId])
    return decor.cost === 0 ? "support" : "decoration";
  return (
    roomCollections
      .flatMap((c) => c.variants)
      .find((v) => v.modelId === modelId)?.category ??
    (roomModelUrls[modelId] && modelId.endsWith("-plant") ? "plant" : undefined)
  );
}

export const roomPlants = PLANT_VARIANTS.filter((p) => roomModelUrls[p.id]).map(
  (p) => ({
    modelId: p.id,
    name: p.name,
    category: "plant" as const,
    url: roomModelUrls[p.id],
  }),
);
