import type { SceneAmbience } from "@/src/types/ambience";
import type { LibraryPaletteTokens } from "@/src/library-palette";
import {
  LIBRARY_PALETTES,
  LIBRARY_SHELF_STYLES,
  LIBRARY_WALLPAPERS,
} from "./library-mimos";

function blendHex(hexA: string, hexB: string, ratio: number): string {
  const a = hexA.replace("#", "");
  const b = hexB.replace("#", "");
  if (a.length !== 6 || b.length !== 6) return hexA;
  const na = Number.parseInt(a, 16);
  const nb = Number.parseInt(b, 16);
  const mix = (shift: number) => {
    const va = (na >> shift) & 0xff;
    const vb = (nb >> shift) & 0xff;
    return Math.round(va + (vb - va) * ratio);
  };
  return `#${((1 << 24) + (mix(16) << 16) + (mix(8) << 8) + mix(0))
    .toString(16)
    .slice(1)}`;
}

function adjustHex(hex: string, amount: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return hex;
  const num = Number.parseInt(clean, 16);
  const clamp = (val: number) => Math.max(0, Math.min(255, val));
  const r = clamp(((num >> 16) & 0xff) + amount);
  const g = clamp(((num >> 8) & 0xff) + amount);
  const b = clamp((num & 0xff) + amount);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b)
    .toString(16)
    .slice(1)}`;
}

export function resolveLibraryPaletteTokens(
  backgroundId: string,
  ambience: SceneAmbience = "day",
): { tokens: LibraryPaletteTokens; isDarkSurface: boolean; label: string } {
  const entry =
    LIBRARY_PALETTES.find((p) => p.id === backgroundId) ?? LIBRARY_PALETTES[0];
  const useDark = Boolean(entry.isDark) && ambience === "night";
  const baseTokens = useDark ? entry.dark : entry.light;

  if (ambience === "sunset") {
    const warmTarget = baseTokens.isDarkSurface ? "#3D271E" : "#F2D2B8";
    const warmRatio = baseTokens.isDarkSurface ? 0.22 : 0.24;
    const tokens: LibraryPaletteTokens = {
      ...baseTokens,
      background: blendHex(baseTokens.background, warmTarget, warmRatio),
      surface: blendHex(
        baseTokens.surface,
        baseTokens.isDarkSurface ? "#472F24" : "#FBF0E4",
        0.22,
      ),
      mutedSurface: blendHex(baseTokens.mutedSurface, warmTarget, 0.2),
      border: blendHex(
        baseTokens.border,
        baseTokens.isDarkSurface ? "#6B4938" : "#DDB99E",
        0.28,
      ),
      shelf: blendHex(baseTokens.shelf, "#9C6242", 0.2),
    };
    return {
      tokens,
      isDarkSurface: tokens.isDarkSurface,
      label: entry.label,
    };
  }

  if (ambience === "night" && !baseTokens.isDarkSurface) {
    const tokens: LibraryPaletteTokens = {
      ...baseTokens,
      background: blendHex(baseTokens.background, "#E2D4C4", 0.14),
      surface: blendHex(baseTokens.surface, "#EFE4D6", 0.12),
      mutedSurface: blendHex(baseTokens.mutedSurface, "#D7C6B3", 0.14),
      border: blendHex(baseTokens.border, "#C4B19C", 0.16),
    };
    return {
      tokens,
      isDarkSurface: tokens.isDarkSurface,
      label: entry.label,
    };
  }

  return {
    tokens: baseTokens,
    isDarkSurface: baseTokens.isDarkSurface,
    label: entry.label,
  };
}

export type ResolvedShelfPlank = {
  top: string;
  front: string;
  rim: string;
  shadow: string;
  woodGrain: boolean;
  label: string;
};

export function resolveShelfPlankStyle(
  backgroundId: string,
  shelfStyleId: string,
  ambience: SceneAmbience = "day",
): ResolvedShelfPlank {
  const style =
    LIBRARY_SHELF_STYLES.find((s) => s.id === shelfStyleId) ??
    LIBRARY_SHELF_STYLES[1];
  const { tokens, isDarkSurface } = resolveLibraryPaletteTokens(
    backgroundId,
    ambience,
  );
  if (style.id === "theme" || !style.light || !style.dark) {
    const base = tokens.shelf;
    return {
      top: adjustHex(base, isDarkSurface ? 18 : 22),
      front: base,
      rim: adjustHex(base, isDarkSurface ? 36 : 42),
      shadow: isDarkSurface
        ? "rgba(6, 5, 4, 0.44)"
        : "rgba(38, 24, 16, 0.20)",
      woodGrain: false,
      label: style.label,
    };
  }
  const paletteTokens = isDarkSurface ? style.dark : style.light;
  return {
    ...paletteTokens,
    woodGrain: style.woodGrain,
    label: style.label,
  };
}

export function getLibraryWallpaperLabel(
  wallpaperId: string,
  ambience: SceneAmbience = "day",
): string {
  if (wallpaperId === "sunbeam") {
    if (ambience === "night") return "Luz lunar";
    if (ambience === "sunset") return "Luz do ocaso";
    return "Luz solar";
  }
  return (
    LIBRARY_WALLPAPERS.find((w) => w.id === wallpaperId)?.label ?? "Liso"
  );
}
