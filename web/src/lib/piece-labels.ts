import type { RoomPiece } from "@/src/types/room-layout";
import { roomDecorations, roomPlants } from "./room-catalog";
import { categoryLabel, themeLabel } from "./room-labels";

export function pieceDisplayName(piece: RoomPiece): string {
  if (piece.category === "cat") return "Gato (Niko)";
  const decor = roomDecorations.find((d) => d.id === piece.modelId);
  if (decor) return decor.name;
  const plant = roomPlants.find((p) => p.modelId === piece.modelId);
  if (plant) return plant.name;
  return `${categoryLabel(piece.category)} · ${themeLabel(piece.modelId)}`;
}

export function surfaceDisplayName(surface: RoomPiece["surface"]): string {
  switch (surface) {
    case "floor":
      return "No piso";
    case "desk":
      return "Sobre a mesa";
    case "support":
      return "Sobre um apoio";
    case "back-wall":
      return "Parede do fundo";
    case "left-wall":
      return "Parede esquerda";
    default:
      return surface;
  }
}

export function placementLabel(placement: "floor" | "wall" | "support"): string {
  switch (placement) {
    case "support":
      return "Mesa / prateleira";
    case "wall":
      return "Parede";
    case "floor":
      return "Chão";
  }
}
