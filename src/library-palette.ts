import { darkTheme } from '@/src/theme';
import type { SceneAmbience } from '@/src/types/ambience';

export type LibraryPaletteTokens = {
  background: string;
  surface: string;
  mutedSurface: string;
  text: string;
  mutedText: string;
  border: string;
  shelf: string;
  accent: string;
  isDarkSurface: boolean;
};

export type LibraryPalette = {
  id: string;
  label: string;
  swatch: string;
  isDark?: boolean;
  light: LibraryPaletteTokens;
  dark: LibraryPaletteTokens;
};

export type LibraryLightingMode = 'auto' | SceneAmbience;
export type LibraryPaletteAdaptMode = 'fixed' | 'auto';

export const LIBRARY_PALETTES: LibraryPalette[] = [
  {
    id: 'paper',
    label: 'Papel',
    swatch: '#F6EFE5',
    light: {
      background: '#F6EFE5',
      surface: '#FAF5EE',
      mutedSurface: '#EFE6D8',
      text: '#32251F',
      mutedText: '#76685D',
      border: '#E3D7C7',
      shelf: '#6A4532',
      accent: '#536149',
      isDarkSurface: false,
    },
    dark: {
      background: darkTheme.bg,
      surface: darkTheme.surface,
      mutedSurface: darkTheme.surfaceElevated,
      text: darkTheme.text,
      mutedText: darkTheme.textMuted,
      border: darkTheme.border,
      shelf: '#76523F',
      accent: darkTheme.selectionText,
      isDarkSurface: true,
    },
  },
  {
    id: 'wool',
    label: 'Creme lã',
    swatch: '#F1E2CE',
    light: {
      background: '#F2E5D4',
      surface: '#FAF2E6',
      mutedSurface: '#E7D6C0',
      text: '#36271D',
      mutedText: '#776252',
      border: '#DECBB4',
      shelf: '#7B5036',
      accent: '#7D4E33',
      isDarkSurface: false,
    },
    dark: {
      background: '#251E18',
      surface: '#322820',
      mutedSurface: '#3E3228',
      text: '#F7EFE4',
      mutedText: '#CCBBA8',
      border: '#56473B',
      shelf: '#7B5036',
      accent: '#E7C8A6',
      isDarkSurface: true,
    },
  },
  {
    id: 'sage',
    label: 'Sálvia',
    swatch: '#DCE4D6',
    light: {
      background: '#E4E9DF',
      surface: '#F5F7F1',
      mutedSurface: '#D5DED0',
      text: '#262E26',
      mutedText: '#5F6B5F',
      border: '#C8D3C3',
      shelf: '#58664F',
      accent: '#495842',
      isDarkSurface: false,
    },
    dark: {
      background: '#20231E',
      surface: '#2B2F28',
      mutedSurface: '#353B31',
      text: darkTheme.text,
      mutedText: darkTheme.textMuted,
      border: '#4B5145',
      shelf: '#59664F',
      accent: '#C9DEC0',
      isDarkSurface: true,
    },
  },
  {
    id: 'sand',
    label: 'Areia',
    swatch: '#EAE0CE',
    light: {
      background: '#EFE5D5',
      surface: '#FAF4EA',
      mutedSurface: '#E3D5BF',
      text: '#362B22',
      mutedText: '#746457',
      border: '#DECDB6',
      shelf: '#8A6345',
      accent: '#6E4C32',
      isDarkSurface: false,
    },
    dark: {
      background: '#24201A',
      surface: '#302A22',
      mutedSurface: '#3C342A',
      text: '#F6EFE5',
      mutedText: '#C9B9A6',
      border: '#574B3E',
      shelf: '#8A6345',
      accent: '#E3C9A8',
      isDarkSurface: true,
    },
  },
  {
    id: 'rose',
    label: 'Rosa antigo',
    swatch: '#EBD9D3',
    light: {
      background: '#F0E2DD',
      surface: '#FBF5F2',
      mutedSurface: '#E8D4CE',
      text: '#352725',
      mutedText: '#7A6661',
      border: '#E0CAC3',
      shelf: '#795248',
      accent: '#6F443A',
      isDarkSurface: false,
    },
    dark: {
      background: '#261F1D',
      surface: '#322926',
      mutedSurface: '#3D322E',
      text: darkTheme.text,
      mutedText: darkTheme.textMuted,
      border: '#53433D',
      shelf: '#795248',
      accent: '#E6C2B9',
      isDarkSurface: true,
    },
  },
  {
    id: 'terracotta',
    label: 'Terracota',
    swatch: '#E4C5B6',
    light: {
      background: '#EAD1C5',
      surface: '#FAF0EB',
      mutedSurface: '#E0C0B1',
      text: '#38221B',
      mutedText: '#7B5B4F',
      border: '#D7B3A3',
      shelf: '#8C4E38',
      accent: '#87432D',
      isDarkSurface: false,
    },
    dark: {
      background: '#291B17',
      surface: '#36241F',
      mutedSurface: '#442E27',
      text: '#F8EDE8',
      mutedText: '#D2B4A8',
      border: '#5B3F36',
      shelf: '#8C4E38',
      accent: '#EEBFA9',
      isDarkSurface: true,
    },
  },
  {
    id: 'blue',
    label: 'Azul névoa',
    swatch: '#D9E2E6',
    light: {
      background: '#E5ECEE',
      surface: '#F6F9F9',
      mutedSurface: '#D8E2E5',
      text: '#242E31',
      mutedText: '#5F6F73',
      border: '#C9D7DA',
      shelf: '#52666D',
      accent: '#3F565E',
      isDarkSurface: false,
    },
    dark: {
      background: '#1E2223',
      surface: '#282E30',
      mutedSurface: '#31393B',
      text: darkTheme.text,
      mutedText: darkTheme.textMuted,
      border: '#434E51',
      shelf: '#52666D',
      accent: '#BDD3DA',
      isDarkSurface: true,
    },
  },
  {
    id: 'lavender',
    label: 'Lavanda',
    swatch: '#E2DDEC',
    light: {
      background: '#EBE7F0',
      surface: '#F8F6FA',
      mutedSurface: '#DED8E8',
      text: '#2F2A36',
      mutedText: '#71687B',
      border: '#D3CCDF',
      shelf: '#65566F',
      accent: '#594766',
      isDarkSurface: false,
    },
    dark: {
      background: '#231F26',
      surface: '#2E2932',
      mutedSurface: '#39323E',
      text: darkTheme.text,
      mutedText: darkTheme.textMuted,
      border: '#4C4354',
      shelf: '#65566F',
      accent: '#D5C7E0',
      isDarkSurface: true,
    },
  },
  {
    id: 'charcoal',
    label: 'Carvão',
    swatch: '#262320',
    isDark: true,
    light: {
      background: '#1F1D1B',
      surface: '#2B2825',
      mutedSurface: '#36322E',
      text: '#F5EFE7',
      mutedText: '#BDB2A7',
      border: '#48423D',
      shelf: '#5A4A3F',
      accent: '#D4E2C8',
      isDarkSurface: true,
    },
    dark: {
      background: '#181615',
      surface: '#24211F',
      mutedSurface: '#2F2B28',
      text: '#F5EFE7',
      mutedText: '#BDB2A7',
      border: '#423C37',
      shelf: '#5A4A3F',
      accent: '#D4E2C8',
      isDarkSurface: true,
    },
  },
  {
    id: 'forest',
    label: 'Floresta',
    swatch: '#222F26',
    isDark: true,
    light: {
      background: '#1C261F',
      surface: '#26332A',
      mutedSurface: '#314136',
      text: '#EFF4EE',
      mutedText: '#B4C4B6',
      border: '#3F5244',
      shelf: '#4E624F',
      accent: '#C9E2BE',
      isDarkSurface: true,
    },
    dark: {
      background: '#151D17',
      surface: '#202B23',
      mutedSurface: '#2B392F',
      text: '#EFF4EE',
      mutedText: '#B4C4B6',
      border: '#394A3E',
      shelf: '#4E624F',
      accent: '#C9E2BE',
      isDarkSurface: true,
    },
  },
  {
    id: 'midnight',
    label: 'Meia-noite',
    swatch: '#1F2836',
    isDark: true,
    light: {
      background: '#19212D',
      surface: '#232D3D',
      mutedSurface: '#2D394C',
      text: '#EDF2F8',
      mutedText: '#B0BED0',
      border: '#3B4A60',
      shelf: '#485A73',
      accent: '#BDD5F0',
      isDarkSurface: true,
    },
    dark: {
      background: '#131922',
      surface: '#1D2532',
      mutedSurface: '#273242',
      text: '#EDF2F8',
      mutedText: '#B0BED0',
      border: '#344154',
      shelf: '#485A73',
      accent: '#BDD5F0',
      isDarkSurface: true,
    },
  },
  {
    id: 'bordeaux',
    label: 'Bordeaux',
    swatch: '#342026',
    isDark: true,
    light: {
      background: '#29191E',
      surface: '#362228',
      mutedSurface: '#452C33',
      text: '#F7EDF0',
      mutedText: '#CDB3BA',
      border: '#593A43',
      shelf: '#694049',
      accent: '#ECC4CD',
      isDarkSurface: true,
    },
    dark: {
      background: '#1F1216',
      surface: '#2C1B20',
      mutedSurface: '#3A242B',
      text: '#F7EDF0',
      mutedText: '#CDB3BA',
      border: '#4E323A',
      shelf: '#694049',
      accent: '#ECC4CD',
      isDarkSurface: true,
    },
  },
  {
    id: 'espresso',
    label: 'Cacau',
    swatch: '#2D221C',
    isDark: true,
    light: {
      background: '#241B16',
      surface: '#31251E',
      mutedSurface: '#3E3027',
      text: '#F6EDE6',
      mutedText: '#CBB9AC',
      border: '#544237',
      shelf: '#6B4E3D',
      accent: '#E5C5A8',
      isDarkSurface: true,
    },
    dark: {
      background: '#1B1410',
      surface: '#271E18',
      mutedSurface: '#342821',
      text: '#F6EDE6',
      mutedText: '#CBB9AC',
      border: '#49392F',
      shelf: '#6B4E3D',
      accent: '#E5C5A8',
      isDarkSurface: true,
    },
  },
];

export const DEFAULT_LIBRARY_PALETTE_ID = 'paper';
export const DEFAULT_LIBRARY_LIGHTING_MODE: LibraryLightingMode = 'auto';
export const DEFAULT_LIBRARY_ADAPT_MODE: LibraryPaletteAdaptMode = 'fixed';

export const getLibraryPalette = (id: string) =>
  LIBRARY_PALETTES.find((palette) => palette.id === id) ?? LIBRARY_PALETTES[0];

export const resolveLibraryAmbience = (
  globalAmbience: SceneAmbience,
  lightingMode: LibraryLightingMode = DEFAULT_LIBRARY_LIGHTING_MODE,
): SceneAmbience => (lightingMode === 'auto' ? globalAmbience : lightingMode);

const blendHex = (hexA: string, hexB: string, ratio: number) => {
  const a = hexA.replace('#', '');
  const b = hexB.replace('#', '');
  if (a.length !== 6 || b.length !== 6) return hexA;
  const na = Number.parseInt(a, 16);
  const nb = Number.parseInt(b, 16);
  const mix = (shift: number) => {
    const va = (na >> shift) & 0xff;
    const vb = (nb >> shift) & 0xff;
    return Math.round(va + (vb - va) * ratio);
  };
  return `#${((1 << 24) + (mix(16) << 16) + (mix(8) << 8) + mix(0)).toString(16).slice(1)}`;
};

const relativeLuminance = (hex: string): number | null => {
  const clean = hex.replace('#', '');
  if (clean.length !== 6 || !/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  const channel = (offset: number) => {
    const srgb = Number.parseInt(clean.slice(offset, offset + 2), 16) / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
};

export const isHexDark = (hex: string): boolean => {
  const lum = relativeLuminance(hex);
  return lum !== null ? lum < 0.24 : false;
};

export const getReadableForeground = (
  backgroundHex: string,
  light = '#FAF6F0',
  dark = '#16181C',
): string => {
  const lum = relativeLuminance(backgroundHex);
  if (lum === null) return light;
  return lum > 0.34 ? dark : light;
};

export const getLibrarySheetContrast = (palette: LibraryPaletteTokens) => {
  const darkSurface = palette.isDarkSurface || isHexDark(palette.surface);
  return {
    darkSurface,
    onAccent: getReadableForeground(palette.accent),
    grabber: darkSurface ? 'rgba(255, 255, 255, 0.26)' : 'rgba(50, 37, 31, 0.22)',
    iconChipBg: darkSurface ? 'rgba(255, 255, 255, 0.08)' : 'rgba(50, 37, 31, 0.06)',
    inputBg: darkSurface ? palette.background : palette.mutedSurface,
    secondaryBg: palette.mutedSurface,
    secondaryText: palette.text,
  };
};

export const resolveActiveLibraryPalette = (
  id: string,
  ambience: boolean | SceneAmbience,
  options?: {
    adaptMode?: LibraryPaletteAdaptMode;
    lightingMode?: LibraryLightingMode;
  },
) => {
  const baseAmbience: SceneAmbience =
    typeof ambience === 'boolean' ? (ambience ? 'night' : 'day') : ambience;
  const resolved = resolveLibraryAmbience(baseAmbience, options?.lightingMode);
  const adaptMode = options?.adaptMode ?? DEFAULT_LIBRARY_ADAPT_MODE;
  const entry = getLibraryPalette(id);

  // When unlocked ('fixed'), light themes stay light even at night (only receiving gentle evening warmth),
  // while intrinsically dark themes keep their atmospheric dark tokens in every time of day.
  const useDarkVariant = adaptMode === 'auto'
    ? resolved === 'night'
    : Boolean(entry.isDark) && resolved === 'night';
  const baseTokens = useDarkVariant ? entry.dark : entry.light;

  if (resolved === 'sunset') {
    const warmTarget = baseTokens.isDarkSurface ? '#3D271E' : '#F2D2B8';
    const warmRatio = baseTokens.isDarkSurface ? 0.22 : 0.24;
    const tokens: LibraryPaletteTokens = {
      ...baseTokens,
      background: blendHex(baseTokens.background, warmTarget, warmRatio),
      surface: blendHex(baseTokens.surface, baseTokens.isDarkSurface ? '#472F24' : '#FBF0E4', 0.22),
      mutedSurface: blendHex(baseTokens.mutedSurface, warmTarget, 0.2),
      border: blendHex(baseTokens.border, baseTokens.isDarkSurface ? '#6B4938' : '#DDB99E', 0.28),
      shelf: blendHex(baseTokens.shelf, '#9C6242', 0.2),
    };
    return {
      entry,
      tokens,
      isDarkSurface: tokens.isDarkSurface,
      sceneAmbience: resolved,
    };
  }

  if (resolved === 'night' && !baseTokens.isDarkSurface) {
    // Cozy candlelit evening softening for unlocked light palettes at night
    const tokens: LibraryPaletteTokens = {
      ...baseTokens,
      background: blendHex(baseTokens.background, '#E2D4C4', 0.14),
      surface: blendHex(baseTokens.surface, '#EFE4D6', 0.12),
      mutedSurface: blendHex(baseTokens.mutedSurface, '#D7C6B3', 0.14),
      border: blendHex(baseTokens.border, '#C4B19C', 0.16),
    };
    return {
      entry,
      tokens,
      isDarkSurface: tokens.isDarkSurface,
      sceneAmbience: resolved,
    };
  }

  return {
    entry,
    tokens: baseTokens,
    isDarkSurface: baseTokens.isDarkSurface,
    sceneAmbience: resolved,
  };
};

export type ShelfStyle = {
  id: string;
  label: string;
  swatch: string;
  woodGrain: boolean;
  light?: {
    top: string;
    front: string;
    rim: string;
    shadow: string;
  };
  dark?: {
    top: string;
    front: string;
    rim: string;
    shadow: string;
  };
};

export const SHELF_STYLES: ShelfStyle[] = [
  {
    id: 'theme',
    label: 'Do tema',
    swatch: '#9B8A7B',
    woodGrain: false,
  },
  {
    id: 'walnut',
    label: 'Nogueira',
    swatch: '#6F4934',
    woodGrain: true,
    light: { top: '#875C43', front: '#6A4532', rim: '#A5765A', shadow: 'rgba(38, 22, 14, 0.24)' },
    dark: { top: '#734E3A', front: '#563829', rim: '#8C634C', shadow: 'rgba(10, 6, 4, 0.42)' },
  },
  {
    id: 'oak',
    label: 'Carvalho',
    swatch: '#C59A6B',
    woodGrain: true,
    light: { top: '#D8B184', front: '#BA8E5F', rim: '#EAD0AE', shadow: 'rgba(65, 42, 22, 0.20)' },
    dark: { top: '#9B754E', front: '#7C5B3A', rim: '#B58E65', shadow: 'rgba(10, 6, 4, 0.38)' },
  },
  {
    id: 'espresso',
    label: 'Ébano',
    swatch: '#3E2E26',
    woodGrain: true,
    light: { top: '#523E34', front: '#392A23', rim: '#6D5549', shadow: 'rgba(24, 15, 11, 0.28)' },
    dark: { top: '#43332C', front: '#2D211C', rim: '#5A463D', shadow: 'rgba(5, 3, 2, 0.48)' },
  },
  {
    id: 'linen',
    label: 'Off-white',
    swatch: '#ECE4D8',
    woodGrain: false,
    light: { top: '#FBF7F1', front: '#E5DACB', rim: '#FFFFFF', shadow: 'rgba(50, 37, 31, 0.16)' },
    dark: { top: '#4A433E', front: '#38322E', rim: '#605851', shadow: 'rgba(8, 6, 5, 0.38)' },
  },
  {
    id: 'sage',
    label: 'Sálvia',
    swatch: '#6B7B5E',
    woodGrain: false,
    light: { top: '#7D8E6F', front: '#5E6D52', rim: '#9AAD8A', shadow: 'rgba(34, 44, 29, 0.20)' },
    dark: { top: '#5E6E52', front: '#47543E', rim: '#768968', shadow: 'rgba(8, 11, 7, 0.40)' },
  },
  {
    id: 'terracotta',
    label: 'Terracota',
    swatch: '#A95D44',
    woodGrain: false,
    light: { top: '#BE7157', front: '#9B5139', rim: '#D58C74', shadow: 'rgba(54, 25, 16, 0.22)' },
    dark: { top: '#8E4E39', front: '#6E3A2A', rim: '#A8634C', shadow: 'rgba(12, 5, 3, 0.42)' },
  },
];

export const DEFAULT_SHELF_STYLE_ID = 'walnut';

export const getShelfStyle = (id?: string) =>
  SHELF_STYLES.find((style) => style.id === id) ?? SHELF_STYLES[1];

const adjustHex = (hex: string, amount: number) => {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = Number.parseInt(clean, 16);
  const clamp = (val: number) => Math.max(0, Math.min(255, val));
  const r = clamp(((num >> 16) & 0xff) + amount);
  const g = clamp(((num >> 8) & 0xff) + amount);
  const b = clamp((num & 0xff) + amount);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
};

export const resolveShelfPlankColors = (
  backgroundId: string,
  shelfStyleId: string | undefined,
  ambience: boolean | SceneAmbience,
  options?: { adaptMode?: LibraryPaletteAdaptMode; lightingMode?: LibraryLightingMode },
) => {
  const style = getShelfStyle(shelfStyleId);
  const { tokens: palette, isDarkSurface } = resolveActiveLibraryPalette(backgroundId, ambience, options);
  if (style.id === 'theme' || !style.light || !style.dark) {
    const base = palette.shelf;
    return {
      top: adjustHex(base, isDarkSurface ? 18 : 22),
      front: base,
      rim: adjustHex(base, isDarkSurface ? 36 : 42),
      shadow: isDarkSurface ? 'rgba(6, 5, 4, 0.44)' : 'rgba(38, 24, 16, 0.20)',
      woodGrain: false,
    };
  }
  const tokens = isDarkSurface ? style.dark : style.light;
  return { ...tokens, woodGrain: style.woodGrain };
};

export type LibraryWallpaperEffect = {
  id:
    | 'solid'
    | 'fairylights'
    | 'vignette'
    | 'sunbeam'
    | 'knit'
    | 'botanical'
    | 'starlight'
    | 'stripes'
    | 'linen'
    | 'dots';
  label: string;
};

export const LIBRARY_WALLPAPER_EFFECTS: LibraryWallpaperEffect[] = [
  { id: 'solid', label: 'Liso' },
  { id: 'vignette', label: 'Abajur' },
  { id: 'sunbeam', label: 'Luz solar' },
  { id: 'knit', label: 'Tricô' },
  { id: 'botanical', label: 'Botânico' },
  { id: 'starlight', label: 'Estrelado' },
  { id: 'stripes', label: 'Boiserie' },
  { id: 'linen', label: 'Linho' },
  { id: 'dots', label: 'Pontilhado' },
  { id: 'fairylights', label: 'Luzinhas' },
];

export const WALL_SURFACE_EFFECTS = LIBRARY_WALLPAPER_EFFECTS.filter(
  (effect) => effect.id !== 'fairylights',
);

export const getWallpaperEffectLabel = (
  id: LibraryWallpaperEffect['id'],
  ambience: SceneAmbience = 'day',
) => {
  if (id === 'sunbeam') {
    if (ambience === 'night') return 'Luz lunar';
    if (ambience === 'sunset') return 'Luz do ocaso';
    return 'Luz solar';
  }
  return LIBRARY_WALLPAPER_EFFECTS.find((e) => e.id === id)?.label ?? 'Liso';
};

export const DEFAULT_WALLPAPER_EFFECT_ID: LibraryWallpaperEffect['id'] = 'solid';

export type ShelfPropId = 'christmas-candy-cane' | 'christmas-santa-hat' | 'christmas-stocking' | 'candle' | 'plant' | 'lamp' | 'mug' | 'leaves' | 'cat' | 'hourglass' | 'globe' | 'bookend';

export type ShelfPropDefinition = {
  id: ShelfPropId;
  label: string;
  description: string;
};

export const SHELF_PROPS: ShelfPropDefinition[] = [
  { id: 'christmas-candy-cane', label: 'Bengala doce', description: 'Presente de Natal' },
  { id: 'christmas-santa-hat', label: 'Gorro de Natal', description: 'Presente de Natal' },
  { id: 'christmas-stocking', label: 'Meia de Natal', description: 'Presente de Natal' },
  { id: 'candle', label: 'Vela', description: 'Chama viva independente ao toque' },
  { id: 'plant', label: 'Plantinha', description: 'Vasinho com balanço suave' },
  { id: 'lamp', label: 'Abajur', description: 'Luminária que acende ao tocar' },
  { id: 'mug', label: 'Caneca', description: 'Vapor subindo quentinho' },
  { id: 'leaves', label: 'Folhas', description: 'Folhas secas com um toque de outono' },
  { id: 'cat', label: 'Gatinho', description: 'Uma companhia tranquila para a leitura' },
  { id: 'hourglass', label: 'Ampulheta', description: 'Um pequeno lembrete de desacelerar' },
  { id: 'globe', label: 'Globo', description: 'Para quem viaja pelas páginas' },
  { id: 'bookend', label: 'Porta-livros', description: 'Madeira esculpida com detalhe botânico' },
];

// Preserve sprite aspect ratios. Hanging ornaments are larger so their attachment
// and fabric remain legible against the shelf front.
export const SHELF_PROP_DIMENSIONS: Record<ShelfPropId, { width: number; height: number }> = {
  'christmas-candy-cane': { width: 33, height: 90 },
  'christmas-santa-hat': { width: 78, height: 78 },
  'christmas-stocking': { width: 54, height: 103 },
  candle: { width: 38, height: 37 },
  plant: { width: 52, height: 80 },
  lamp: { width: 54, height: 73 },
  mug: { width: 50, height: 30 },
  leaves: { width: 42, height: 33 },
  cat: { width: 54, height: 28 },
  hourglass: { width: 44, height: 69 },
  globe: { width: 54, height: 74 },
  bookend: { width: 48, height: 61 },
};

// Standardized slot footprint on a shelf row so props and books fit deterministically without horizontal scroll.
export const SHELF_PROP_SLOT_WIDTH = 54;
export const shelfPropSlotWidth = (id: ShelfPropId) => Math.max(SHELF_PROP_SLOT_WIDTH, SHELF_PROP_DIMENSIONS[id].width);

// Hanging ornaments attach near their top, rather than standing on their bottom edge.
export const shelfPropHang = (id: ShelfPropId, scale = 1) =>
  id.startsWith('christmas-') ? Math.round((SHELF_PROP_DIMENSIONS[id].height - (id === 'christmas-santa-hat' ? 33 : 11)) * scale) : 0;

export const MAX_SHELF_PROPS = 3;

export type LibraryThemePreset = {
  id: string;
  label: string;
  subtitle: string;
  backgroundId: string;
  wallpaperId: LibraryWallpaperEffect['id'];
  shelfStyleId: string;
  lightingMode: LibraryLightingMode;
  adaptMode: LibraryPaletteAdaptMode;
  fairyLights: boolean;
  lightsOn: boolean;
  shelfProps: ShelfPropId[];
};

export type LibraryAppearance = Omit<LibraryThemePreset, 'id' | 'label' | 'subtitle'> & {
  themePresetId: string | null;
};

export const LIBRARY_THEME_PRESETS: LibraryThemePreset[] = [
  {
    id: 'classic-paper',
    label: 'Clássico Papel',
    subtitle: 'Leve e editorial',
    backgroundId: 'paper',
    wallpaperId: 'vignette',
    shelfStyleId: 'oak',
    lightingMode: 'auto',
    adaptMode: 'fixed',
    fairyLights: false,
    lightsOn: true,
    shelfProps: ['mug'],
  },
  {
    id: 'autumn-cabin',
    label: 'Cabana de Outono',
    subtitle: 'Tricô e luzinhas quentes',
    backgroundId: 'wool',
    wallpaperId: 'knit',
    shelfStyleId: 'walnut',
    lightingMode: 'sunset',
    adaptMode: 'fixed',
    fairyLights: true,
    lightsOn: true,
    shelfProps: ['candle', 'leaves', 'plant'],
  },
  {
    id: 'botanical-house',
    label: 'Estufa Botânica',
    subtitle: 'Luz filtrada e sálvia',
    backgroundId: 'sage',
    wallpaperId: 'botanical',
    shelfStyleId: 'oak',
    lightingMode: 'day',
    adaptMode: 'fixed',
    fairyLights: false,
    lightsOn: true,
    shelfProps: ['plant', 'mug'],
  },
  {
    id: 'candle-study',
    label: 'Luz de Velas',
    subtitle: 'Cacau e aconchego',
    backgroundId: 'espresso',
    wallpaperId: 'vignette',
    shelfStyleId: 'walnut',
    lightingMode: 'night',
    adaptMode: 'fixed',
    fairyLights: true,
    lightsOn: true,
    shelfProps: ['candle', 'mug'],
  },
  {
    id: 'starry-night',
    label: 'Noite Estrelada',
    subtitle: 'Céu lunar profundo',
    backgroundId: 'midnight',
    wallpaperId: 'starlight',
    shelfStyleId: 'espresso',
    lightingMode: 'night',
    adaptMode: 'fixed',
    fairyLights: true,
    lightsOn: true,
    shelfProps: ['lamp'],
  },
  {
    id: 'parisian-atelier',
    label: 'Ateliê Rosé',
    subtitle: 'Boiserie e luz natural',
    backgroundId: 'rose',
    wallpaperId: 'stripes',
    shelfStyleId: 'linen',
    lightingMode: 'day',
    adaptMode: 'fixed',
    fairyLights: false,
    lightsOn: true,
    shelfProps: ['plant', 'mug'],
  },
];

export const getLibraryThemePreset = (id?: string | null) =>
  id ? LIBRARY_THEME_PRESETS.find((preset) => preset.id === id) : undefined;
