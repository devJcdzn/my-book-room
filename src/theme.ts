import { READING_NOTE_COLORS } from '@/src/utils/reading-note';

import { Platform, StyleSheet, type TextStyle, type ViewStyle } from 'react-native';

export const nooklyWordmark = { fontWeight: '600', tracking: -0.05 } as const;

export const colors = {
  ink: '#32251F',
  inkSoft: '#504138',
  muted: '#706359',
  mutedLight: '#776B63',
  cream: '#F6EFE5',
  paper: '#FAF5EE',
  softFill: '#EFE6D8',
  sunsetBackdrop: '#D8B5A3',
  line: '#E3D7C7',
  inputBorder: '#887866',
  lineSubtle: 'rgba(50, 37, 31, 0.07)',
  terracotta: '#B65A3D',
  terracottaDark: '#8C3F2B',
  terracottaSoft: 'rgba(182, 90, 61, 0.09)',
  danger: '#A4342A',
  plusGold: '#BC853E',
  plusGoldDark: '#A56B2C',
  plusGoldLight: '#EDC47D',
  sage: '#657457',
  sageDark: '#536149',
  sageSoft: '#E0E5DA',
  white: '#FFFFFF',
};

export const darkTheme = {
  bg: '#191717',
  surface: '#292523',
  surfaceElevated: '#35302C',
  border: '#5D5147',
  borderSubtle: 'rgba(238, 229, 216, 0.08)',
  text: '#F8EFE0',
  textMuted: '#D2C3B1',
  textSubtle: '#B8A996',
  inputBg: '#211E1C',
  inputBorder: '#958371',
  primary: '#EED9B8',
  selection: '#344334',
  selectionText: '#DDEACB',
  accent: '#E9AE7C',
  accentDark: '#8F543F',
  danger: '#EE9B8D',
  actionText: '#211C18',
};

export const typography = {
  // Playfair Display é incorporada ao build pelo plugin expo-font.
  editorial: 'Playfair Display',
  // Tipografia de interface limpa, calorosa e sem ruído visual
  ui: Platform.select({
    ios: 'System',
    android: 'sans-serif',
    default: 'sans-serif',
  }),
};

export const radii = { small: 10, medium: 16, large: 22, full: 999 };

// Mesma geometria em todos os modos de cor; a paleta fica a cargo de cada tela.
export const controls = {
  input: { minHeight: 50, borderRadius: radii.medium, borderCurve: 'continuous', paddingHorizontal: 14, paddingVertical: 13, fontSize: 15, borderWidth: StyleSheet.hairlineWidth },
  button: { minHeight: 48, borderRadius: radii.medium, borderCurve: 'continuous', paddingHorizontal: 16, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  buttonPressed: { opacity: 0.76 },
  buttonDisabled: { opacity: 0.45 },
  buttonText: { fontSize: 15, fontWeight: '500' },
  iconButton: { width: 44, height: 44, borderRadius: 22, borderCurve: 'circular', alignItems: 'center', justifyContent: 'center' },
  timerButton: { width: 56, height: 56, borderRadius: 28, borderCurve: 'circular', alignItems: 'center', justifyContent: 'center' },
  pageValue: { minWidth: 54, paddingVertical: 0, fontSize: 20, fontWeight: '700', textAlign: 'center', fontVariant: ['tabular-nums'] },
} satisfies Record<string, ViewStyle | TextStyle>;

// Persisted colors identify the paper. Keep them stable across palette changes.
const noteSurfaces = ['#FFE399', '#F5C7E2', '#FFCEA0', '#C5E5AD', '#FFBDB1', '#AFE1EC'];
const notePalettes = READING_NOTE_COLORS.map((id, index) => ({
  id, surface: noteSurfaces[index], border: 'rgba(50,37,31,0.18)',
  text: colors.ink, muted: colors.inkSoft, accent: '#673D25',
}));

export function getReadingNotePalette(color: string) {
  return notePalettes.find(paper => paper.id === color) ?? notePalettes[0];
}
