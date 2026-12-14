import { create } from 'zustand';
import { resolveActiveLibraryPalette, type LibraryAppearance, type LibraryPaletteTokens } from '@/src/library-palette';
import { type CollectionId, useLibraryStore } from '@/src/store/library-store';
import { resolveAmbience, type SceneAmbience } from '@/src/types/ambience';

// This store is deliberately separate from the persisted library.
export const useAppearanceEditor = create<{ collection?: CollectionId; draft: LibraryAppearance | null }>(() => ({ draft: null }));

export type ResolvedLibraryAppearance = LibraryAppearance & {
  fairyLightsActive: boolean;
  hasActivatableLights: boolean;
  sceneAmbience: SceneAmbience;
  isDarkSurface: boolean;
  palette: LibraryPaletteTokens;
};

/** Resolves full palette tokens, ambience, and lighting flags for a saved library appearance. */
export function resolveLibraryAppearanceSettings(
  settings: LibraryAppearance,
  globalAmbience: SceneAmbience,
): ResolvedLibraryAppearance {
  const resolved = resolveActiveLibraryPalette(settings.backgroundId, globalAmbience, settings);
  const fairyLightsActive = settings.fairyLights || settings.wallpaperId === 'fairylights';
  const hasLightProp = settings.shelfProps.includes('candle') || settings.shelfProps.includes('lamp');
  const hasActivatableLights = fairyLightsActive || settings.wallpaperId === 'vignette' || hasLightProp;
  return {
    ...settings,
    fairyLightsActive,
    hasActivatableLights,
    sceneAmbience: resolved.sceneAmbience,
    isDarkSurface: resolved.isDarkSurface,
    palette: resolved.tokens,
  };
}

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

  const draft = useAppearanceEditor(state => state.draft);
  const collection = useAppearanceEditor(state => state.collection);
  const saved = useLibraryStore(state => collection && state.collections?.[collection]);
  const settings = draft ?? saved?.appearance ?? {
    backgroundId, shelfStyleId, wallpaperId, lightingMode, adaptMode,
    lightsOn, fairyLights, shelfProps, themePresetId,
  };
  return resolveLibraryAppearanceSettings(settings, resolveAmbience(ambienceMode));
}
