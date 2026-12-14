import { createContext, useContext } from 'react';

import { profileIsDark, profilePalette, type ProfileTheme } from './profile-theme';
import { colors, darkTheme } from './theme';
import { getReadingControlsPalette } from './utils/reading-session';

const tones = {
  night: { inputBorder: '#8999B1', raised: '#303F55', selection: '#493F32', line: '#455165' },
  bound: { inputBorder: '#D2AB81', raised: '#703946', selection: '#71412F', line: '#87505A' },
  goldDark: { inputBorder: '#AD945E', raised: '#343437', selection: '#463B29', line: '#544A3B' },
  notebook: { inputBorder: '#847353', raised: '#E6D9C1', selection: '#D9E2CD', line: '#D5C5A9' },
  gold: { inputBorder: '#977438', raised: '#ECEAE5', selection: '#F5E7C9', line: '#DED6C6' },
};

function createTheme(id: ProfileTheme, night: boolean) {
  const isNight = profileIsDark(id, night);
  const p = profilePalette(id);
  const tone = id === 'default' ? undefined : tones[id];
  const light = p && tone ? {
    ...colors, cream: p.bg, paper: p.surface, softFill: tone.raised,
    ink: p.ink, inkSoft: p.muted, muted: p.muted, mutedLight: p.muted,
    line: tone.line, inputBorder: tone.inputBorder, lineSubtle: p.ink + '16', sage: p.accent,
    sageDark: p.accent, sageSoft: tone.selection, terracotta: p.accent,
    terracottaDark: p.accent, terracottaSoft: p.accent + '18',
  } : colors;
  const dark = p && tone && isNight ? {
    ...darkTheme, bg: p.bg, surface: p.surface, surfaceElevated: tone.raised,
    text: p.ink, textMuted: p.muted, textSubtle: p.muted,
    border: tone.line, borderSubtle: p.ink + '18', inputBg: p.bg,
    danger: id === 'bound' ? '#FFB8A8' : darkTheme.danger,
    inputBorder: tone.inputBorder, primary: p.accent, selection: tone.selection,
    selectionText: p.accent, accent: p.accent, accentDark: tone.selection,
  } : darkTheme;
  return {
    id, isNight, colors: light, darkTheme: dark, palette: p,
    reading: getReadingControlsPalette(isNight, light, dark),
  };
}

export type AppTheme = ReturnType<typeof createTheme>;
const themes = new Map<string, AppTheme>();

export function appTheme(id: ProfileTheme, night: boolean) {
  const key = id === 'default' && night ? 'default-night' : id;
  const cached = themes.get(key);
  if (cached) return cached;
  const theme = createTheme(id, night);
  themes.set(key, theme);
  return theme;
}

export const AppThemeContext = createContext(appTheme('default', false));
export const useAppTheme = () => useContext(AppThemeContext);

// Each sheet is created lazily, once per palette, even in long lists.
export function makeThemeStyles<T extends object>(create: (theme: AppTheme) => T) {
  const cache = new WeakMap<AppTheme, T>();
  return function useStyles() {
    const theme = useAppTheme();
    const cached = cache.get(theme);
    if (cached) return cached;
    const styles = create(theme);
    cache.set(theme, styles);
    return styles;
  };
}
