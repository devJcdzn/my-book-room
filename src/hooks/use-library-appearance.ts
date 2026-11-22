import {
  resolveActiveLibraryPalette,
  type LibraryPaletteAdaptMode,
  type LibraryLightingMode,
  type LibraryPaletteTokens,
  type LibraryWallpaperEffect,
  type ShelfPropId,
} from '@/src/library-palette';
import { useLibraryStore } from '@/src/store/library-store';
import { resolveSceneAmbience, type SceneAmbience } from '@/src/types/ambience';

export type ResolvedLibraryAppearance = {
  backgroundId: string;
  shelfStyleId: string;
  wallpaperId: LibraryWallpaperEffect['id'];
  lightingMode: LibraryLightingMode;
  adaptMode: LibraryPaletteAdaptMode;
  lightsOn: boolean;
  fairyLightsActive: boolean;
  shelfProps: ShelfPropId[];
  themePresetId: string | null;
  sceneAmbience: SceneAmbience;
  isDarkSurface: boolean;
  palette: LibraryPaletteTokens;
};

export function useLibraryAppearance(): ResolvedLibraryAppearance {
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);
  const backgroundId = useLibraryStore((state) => state.libraryBackgroundId);
  const shelfStyleId = useLibraryStore((state) => state.libraryShelfStyleId);
  const wallpaperId = useLibraryStore((state) => state.libraryWallpaperId);
  const lightingMode = useLibraryStore((state) => state.libraryLightingMode);
  const adaptMode = useLibraryStore((state) => state.libraryPaletteAdaptMode);
  const lightsOn = useLibraryStore((state) => state.libraryLightsOn);
  const fairyLights = useLibraryStore((state) => state.libraryFairyLights);
  const shelfProps = useLibraryStore((state) => state.libraryShelfProps);
  const themePresetId = useLibraryStore((state) => state.libraryThemePresetId);

  const globalAmbience = resolveSceneAmbience(ambienceMode);
  const resolved = resolveActiveLibraryPalette(backgroundId, globalAmbience, {
    adaptMode,
    lightingMode,
  });

  return {
    backgroundId,
    shelfStyleId,
    wallpaperId,
    lightingMode,
    adaptMode,
    lightsOn,
    fairyLightsActive: fairyLights || wallpaperId === 'fairylights',
    shelfProps,
    themePresetId,
    sceneAmbience: resolved.sceneAmbience,
    isDarkSurface: resolved.isDarkSurface,
    palette: resolved.tokens,
  };
}
