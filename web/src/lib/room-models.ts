import assets from "./room-assets.generated.json";
const core = assets.core;
export const essentialRoomModels = {
  desk: core.mesa,
  seat: core.cadeira,
  bookcase: core.estante,
  book: core.livro,
  openBook: core["livro-aberto"],
  lamp: core.luminaria,
  pillow: core.almofada,
  plant: core.planta,
  frame: core.quadro,
  rug: core.tapete,
  floor: core.piso,
  leftWall: core["parede-esquerda"],
  backWall: core["parede-direita"],
} satisfies Record<string, string>;
export const onDemandRoomModels: Record<string, string> = {
  ...assets.collections,
  ...assets.decor,
};
export const roomModelUrls: Record<string, string> = {
  ...essentialRoomModels,
  ...onDemandRoomModels,
  ...(onDemandRoomModels.poster
    ? { "isometric-poster": onDemandRoomModels.poster }
    : {}),
  ...Object.fromEntries(
    Object.entries(essentialRoomModels).map(([key, url]) => [
      `isometric-${key}`,
      url,
    ]),
  ),
};
export const roomPreviewUrls: Record<string, string> = assets.previews;
export function roomModelUrl(modelId: string) {
  return roomModelUrls[modelId];
}
export function roomPreviewUrl(themeId: string) {
  return (
    roomPreviewUrls[themeId] ??
    roomPreviewUrls[
      `${themeId === "isometric" ? "original" : themeId}-complete`
    ] ??
    roomPreviewUrls["original-complete"]
  );
}
