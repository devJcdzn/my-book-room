import { getReadingControlsPalette } from '@/src/utils/reading-session';
import { colors, darkTheme } from '@/src/theme';
import type { Book } from '@/src/types/book';
import { bookFaces } from '@/src/types/book-artwork';

export type BookCelebrationPalette = {
  primary: string;
  glow: string;
  glowOuter: string;
  accent: string;
  sparkPrimary: string;
  sparkSecondary: string;
  ribbon: string;
  stageBg: string;
  stageSurface: string;
  stageBorder: string;
  badgeBg: string;
  badgeText: string;
  ink: string;
  muted: string;
  actionBg: string;
  actionText: string;
  selectionBg: string;
  isDarkStage: boolean;
};

type Rgb = { r: number; g: number; b: number };
type Hsl = { h: number; s: number; l: number };

const HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

function parseHex(hex?: string | null): Rgb | null {
  if (!hex || typeof hex !== 'string') return null;
  const match = HEX_RE.exec(hex.trim());
  if (!match) return null;
  const raw = match[1];
  const full =
    raw.length === 3
      ? `${raw[0]}${raw[0]}${raw[1]}${raw[1]}${raw[2]}${raw[2]}`
      : raw;
  const num = Number.parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgbToHex({ r, g, b }: Rgb): string {
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${clampByte(r).toString(16).padStart(2, '0')}${clampByte(g)
    .toString(16)
    .padStart(2, '0')}${clampByte(b).toString(16).padStart(2, '0')}`.toUpperCase();
}

function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: (h * 60) % 360, s, l };
}

function hslToRgb({ h, s, l }: Hsl): Rgb {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const light = Math.max(0, Math.min(1, l));
  if (sat === 0) {
    const v = Math.round(light * 255);
    return { r: v, g: v, b: v };
  }
  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
  const p = 2 * light - q;
  const toChannel = (t: number) => {
    let tc = t;
    if (tc < 0) tc += 1;
    if (tc > 1) tc -= 1;
    if (tc < 1 / 6) return p + (q - p) * 6 * tc;
    if (tc < 1 / 2) return q;
    if (tc < 2 / 3) return p + (q - p) * (2 / 3 - tc) * 6;
    return p;
  };
  const hn = hue / 360;
  return {
    r: toChannel(hn + 1 / 3) * 255,
    g: toChannel(hn) * 255,
    b: toChannel(hn - 1 / 3) * 255,
  };
}

function hslHex(h: number, s: number, l: number): string {
  return rgbToHex(hslToRgb({ h, s, l }));
}

function rgbaFromHex(hex: string, alpha: number): string {
  const rgb = parseHex(hex) ?? { r: 109, g: 118, b: 87 };
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

/**
 * Returns true ONLY when the book has at least one custom scanned artwork face
 * (cover, spine, edge, or back). Open Library covers or manual color covers return false.
 */
export function hasScannedBookArtwork(
  book: Pick<Book, 'artwork'> | null | undefined,
): boolean {
  const faces = book?.artwork?.faces;
  if (!faces) return false;
  return bookFaces.some((face) => {
    const photo = faces[face];
    return Boolean(photo && photo.source === 'custom' && (photo.localUri || photo.storagePath));
  });
}

/**
 * Keeps Nookly's warm minimalist paper/night background intact while deriving
 * refined thematic accents (glow, sparks, stars, tint, CTA) from the book's cover color.
 */
export function buildBookCelebrationPalette(
  rawColor: string | undefined,
  isNight: boolean,
): BookCelebrationPalette {
  const base = getReadingControlsPalette(isNight);
  const parsed = parseHex(rawColor) ?? parseHex('#6D7657')!;
  const hsl = rgbToHsl(parsed);

  const isNeutral = hsl.s < 0.08;
  const baseHue = isNeutral ? 36 : hsl.h;
  const vividSat = isNeutral ? 0.34 : Math.max(0.28, Math.min(0.68, hsl.s));
  const softSat = isNeutral ? 0.16 : Math.max(0.14, Math.min(0.32, hsl.s * 0.55));

  if (isNight) {
    const primary = hslHex(baseHue, vividSat, 0.58);
    const accent = hslHex(baseHue, Math.min(0.7, vividSat + 0.05), 0.72);
    const sparkSecondary = '#E9C786';
    const selectionBg = hslHex(baseHue, softSat, 0.21);

    return {
      primary,
      glow: rgbaFromHex(primary, 0.34),
      glowOuter: rgbaFromHex(sparkSecondary, 0.12),
      accent,
      sparkPrimary: accent,
      sparkSecondary,
      ribbon: rgbaFromHex(accent, 0.24),
      stageBg: darkTheme.bg,
      stageSurface: base.surface,
      stageBorder: base.border,
      badgeBg: selectionBg,
      badgeText: accent,
      ink: base.text,
      muted: base.muted,
      actionBg: accent,
      actionText: '#181615',
      selectionBg,
      isDarkStage: true,
    };
  }

  const primary = hslHex(baseHue, vividSat, 0.42);
  const accent = hslHex(baseHue, Math.min(0.66, vividSat + 0.04), 0.35);
  const sparkSecondary = '#A87932';
  const selectionBg = hslHex(baseHue, softSat, 0.90);

  return {
    primary,
    glow: rgbaFromHex(primary, 0.24),
    glowOuter: rgbaFromHex(sparkSecondary, 0.10),
    accent,
    sparkPrimary: primary,
    sparkSecondary,
    ribbon: rgbaFromHex(accent, 0.20),
    stageBg: base.background,
    stageSurface: colors.paper,
    stageBorder: base.border,
    badgeBg: selectionBg,
    badgeText: accent,
    ink: base.text,
    muted: base.muted,
    actionBg: accent,
    actionText: colors.paper,
    selectionBg,
    isDarkStage: false,
  };
}
