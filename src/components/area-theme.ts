import { appTheme, type AppTheme } from '@/src/app-theme';
import type { LibraryPaletteTokens } from '@/src/library-palette';
import type { SceneAmbience } from '@/src/types/ambience';
import { getReadingControlsPalette } from '@/src/utils/reading-session';
import { gardenInk, gardenPalettes } from './room/garden-palette';

type Surface = Omit<LibraryPaletteTokens, 'shelf'>;

export function surfaceTheme(p: Surface): AppTheme {
  const base = appTheme('default', p.isDarkSurface);
  const light = p.isDarkSurface ? base.colors : {
    ...base.colors, paper: p.surface, cream: p.background, softFill: p.mutedSurface,
    line: p.border, lineSubtle: p.border, ink: p.text, muted: p.mutedText,
    sageDark: p.accent, sageSoft: p.mutedSurface, inputBorder: p.mutedText,
    terracotta: p.accent, terracottaDark: p.accent, terracottaSoft: p.mutedSurface,
  };
  const dark = !p.isDarkSurface ? base.darkTheme : {
    ...base.darkTheme, bg: p.background, surface: p.surface, surfaceElevated: p.mutedSurface,
    inputBg: p.mutedSurface, inputBorder: p.mutedText, text: p.text, textMuted: p.mutedText,
    textSubtle: p.mutedText, border: p.border, borderSubtle: p.border, primary: p.accent,
    accent: p.accent, selection: p.mutedSurface, selectionText: p.accent, actionText: p.surface,
  };
  return { ...base, colors: light, darkTheme: dark, reading: getReadingControlsPalette(base.isNight, light, dark) };
}

function gardenTheme(phase: SceneAmbience) {
  const p = gardenPalettes[phase];
  return surfaceTheme({
    isDarkSurface: true, background: p.surface, surface: p.surface, mutedSurface: p.raised,
    text: gardenInk.text, mutedText: gardenInk.muted, accent: p.accent, border: p.line,
  });
}

export const roomThemes = { day: gardenTheme('day'), sunset: gardenTheme('sunset'), night: gardenTheme('night') };
