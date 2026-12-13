import { READING_NOTE_COLORS } from '@/src/utils/reading-note';

import { Platform, StyleSheet, type TextStyle, type ViewStyle } from 'react-native';

export const nooklyWordmark = { fontWeight: '600', tracking: -0.05 } as const;

export const colors = {
  ink: '#32251F',
  inkSoft: '#504138',
  muted: '#71645A',
  mutedLight: '#776B63',
  cream: '#F6EFE5',
  paper: '#FAF5EE',
  softFill: '#EFE6D8',
  sunsetBackdrop: '#D8B5A3',
  line: '#E3D7C7',
  lineSubtle: 'rgba(50, 37, 31, 0.07)',
  terracotta: '#B65A3D',
  terracottaDark: '#8C3F2B',
  terracottaSoft: 'rgba(182, 90, 61, 0.09)',
  danger: '#B64135',
  plusGold: '#BC853E',
  plusGoldDark: '#A56B2C',
  plusGoldLight: '#EDC47D',
  sage: '#657457',
  sageDark: '#536149',
  sageSoft: '#E0E5DA',
  white: '#FFFFFF',
};

export const darkTheme = {
  bg: '#24211F',
  surface: '#312B28',
  surfaceElevated: '#393330',
  border: '#665146',
  borderSubtle: 'rgba(238, 229, 216, 0.08)',
  text: '#F6EFE5',
  textMuted: '#C6B7A9',
  textSubtle: '#B5A496',
  inputBg: '#2B2725',
  inputBorder: '#807268',
  primary: '#EBDACA',
  selection: '#364137',
  selectionText: '#D4E2C8',
  accent: '#D99573',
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

const NIGHT_NOTE_COLORS = [
  { surface: '#383329', border: '#5C5039' },
  { surface: '#352C34', border: '#594652' },
  { surface: '#3B3028', border: '#604C3B' },
  { surface: '#2E352B', border: '#4A5841' },
  { surface: '#3B2D2A', border: '#614840' },
  { surface: '#2B3537', border: '#46595C' },
];

export function getReadingNotePalette(color: string, isNight: boolean) {
  const index = READING_NOTE_COLORS.findIndex((value) => value === color);
  const night = NIGHT_NOTE_COLORS[index < 0 ? 0 : index];
  return {
    surface: isNight ? night.surface : color,
    border: isNight ? night.border : 'rgba(50,37,31,0.12)',
    text: isNight ? darkTheme.text : colors.ink,
    muted: isNight ? darkTheme.textMuted : colors.inkSoft,
  };
}
