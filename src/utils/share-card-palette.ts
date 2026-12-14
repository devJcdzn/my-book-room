import { colors, darkTheme } from '../theme';
import { contrast } from './book-details-palette';
import { getReadingControlsPalette } from './reading-session';

export type InkId = 'cover' | 'sage' | 'terracotta' | 'ocean' | 'honey';

export const INK_PRESETS: readonly {
  id: InkId;
  label: string;
  light: string;
  dark: string;
}[] = [
  { id: 'cover', label: 'Cor da capa', light: colors.sageDark, dark: darkTheme.selectionText },
  { id: 'sage', label: 'Sálvia', light: '#5E6E54', dark: '#AEC4A2' },
  { id: 'terracotta', label: 'Terracota', light: '#A6543C', dark: '#E29880' },
  { id: 'ocean', label: 'Azul', light: '#3D6478', dark: '#92BDD2' },
  { id: 'honey', label: 'Mel', light: '#855F23', dark: '#E2BD78' },
];

export const insightsPalettes = [
  { name: 'Sálvia', light: '#536149', dark: '#D4E2C8', wash: '#E0E5DA', nightWash: '#364137' },
  { name: 'Azul', light: '#365A70', dark: '#BDD8E8', wash: '#DFEAF0', nightWash: '#293E4A' },
  { name: 'Ameixa', light: '#704C73', dark: '#E7C9E8', wash: '#ECE0EE', nightWash: '#48354A' },
  { name: 'Mel', light: '#795920', dark: '#F0D498', wash: '#F1E5CB', nightWash: '#483B29' },
] as const;

// The shared image follows its own tone, independently of the surrounding sheet.
export function shareCardPalette(dark: boolean, requested: string) {
  const base = getReadingControlsPalette(dark);
  const readable = contrast(requested, base.background) >= 4.5 && contrast(requested, base.surface) >= 4.5;
  return { ...base, accent: readable ? requested : base.accent };
}

export function swatchInk(background: string) {
  return contrast(background, colors.white) >= 3 ? colors.white : darkTheme.actionText;
}
