import data from "./library-catalog.generated.json";
import type {
  ShelfPropId,
  LibraryPalette,
  ShelfStyle,
  LibraryWallpaperEffect,
  LibraryThemePreset,
  ShelfPropDefinition,
} from "@/src/library-palette";
export type { ShelfPropId } from "@/src/library-palette";
export const LIBRARY_PALETTES = data.LIBRARY_PALETTES as LibraryPalette[];
export const LIBRARY_SHELF_STYLES = data.SHELF_STYLES as ShelfStyle[];
export const LIBRARY_WALLPAPERS =
  data.LIBRARY_WALLPAPER_EFFECTS as LibraryWallpaperEffect[];
export const LIBRARY_THEMES =
  data.LIBRARY_THEME_PRESETS as LibraryThemePreset[];
export const SHELF_PROPS = data.SHELF_PROPS as ShelfPropDefinition[];
export const SHELF_PROP_DIMENSIONS = data.SHELF_PROP_DIMENSIONS;
export const MAX_SHELF_PROPS = data.MAX_SHELF_PROPS;
export const libraryMimoUrls = Object.fromEntries(
  SHELF_PROPS.map((p) => [p.id, `/library-mimos/${p.id}.webp`]),
) as Record<ShelfPropId, string>;
export interface LibraryAppearance {
  libraryName: string;
  backgroundId: string;
  shelfStyleId: string;
  wallpaperId: string;
  fairyLights: boolean;
  lightsOn: boolean;
  shelfProps: ShelfPropId[];
  viewMode: "shelf" | "list";
}
export const defaultLibraryAppearance = (): LibraryAppearance => ({
  libraryName: "Biblioteca de Clara",
  backgroundId: "paper",
  shelfStyleId: "walnut",
  wallpaperId: "solid",
  fairyLights: true,
  lightsOn: true,
  shelfProps: ["plant", "mug", "cat"],
  viewMode: "shelf",
});
export function normalizeLibraryAppearance(value: unknown): LibraryAppearance {
  const defaults = defaultLibraryAppearance();
  const v =
    value && typeof value === "object"
      ? (value as Partial<LibraryAppearance>)
      : {};
  return {
    libraryName:
      typeof v.libraryName === "string"
        ? v.libraryName.trim().slice(0, 32)
        : defaults.libraryName,
    backgroundId: LIBRARY_PALETTES.some((p) => p.id === v.backgroundId)
      ? v.backgroundId!
      : defaults.backgroundId,
    shelfStyleId: LIBRARY_SHELF_STYLES.some((p) => p.id === v.shelfStyleId)
      ? v.shelfStyleId!
      : defaults.shelfStyleId,
    wallpaperId: LIBRARY_WALLPAPERS.some((p) => p.id === v.wallpaperId)
      ? v.wallpaperId!
      : defaults.wallpaperId,
    fairyLights:
      typeof v.fairyLights === "boolean" ? v.fairyLights : defaults.fairyLights,
    lightsOn: typeof v.lightsOn === "boolean" ? v.lightsOn : defaults.lightsOn,
    shelfProps: Array.isArray(v.shelfProps)
      ? [...new Set(v.shelfProps)]
          .filter((id) => SHELF_PROPS.some((p) => p.id === id))
          .slice(0, MAX_SHELF_PROPS)
      : defaults.shelfProps,
    viewMode: v.viewMode === "list" ? "list" : "shelf",
  };
}
