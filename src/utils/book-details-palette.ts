const rgb = (hex: string) => hex.slice(1).match(/../g)!.map((channel) => parseInt(channel, 16));

const mix = (base: string, tint: string, weight: number) => {
  const target = rgb(tint);
  return `#${rgb(base).map((channel, index) => Math.round(channel * (1 - weight) + target[index] * weight).toString(16).padStart(2, '0')).join('')}`;
};

const luminance = (hex: string) => rgb(hex).reduce((sum, channel, index) => {
  const value = channel / 255;
  return sum + (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][index];
}, 0);

export const contrast = (a: string, b: string) => {
  const values = [luminance(a), luminance(b)];
  return (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05);
};

export function getBookDetailsPalette(coverColor: string | undefined, isNight: boolean) {
  const cover = coverColor && /^#[\da-f]{6}$/i.test(coverColor) ? coverColor : '#F6EFE5';
  let background = isNight ? mix(cover, '#201E1C', 0.55) : cover;
  const isDark = contrast(background, '#FFFFFF') > contrast(background, '#000000');
  const text = isDark ? '#FFFFFF' : '#000000';
  const opposite = isDark ? '#000000' : '#FFFFFF';
  // Leave extra contrast for the cover image visible behind the header.
  while (contrast(text, background) < 7) background = mix(background, opposite, 0.08);
  const surface = mix(background, opposite, 0.18);
  const surfaceStrong = mix(background, opposite, 0.32);
  const backgrounds = [background, surface, surfaceStrong];
  let muted = text;
  // Soften secondary text only as far as its contrast allows on every surface.
  for (let weight = 0.05; weight <= 0.35; weight += 0.05) {
    const candidate = mix(text, background, weight);
    if (backgrounds.some((color) => contrast(candidate, color) < 4.5)) break;
    muted = candidate;
  }
  const brandAccent = isDark ? '#D99573' : '#8C3F2B';
  const accent = backgrounds.every((color) => contrast(brandAccent, color) >= 4.5) ? brandAccent : text;
  return {
    background, isDark, text, muted, surface, surfaceStrong, accent,
    border: mix(surface, text, 0.25),
    fill: isDark ? '#D99573' : '#8C3F2B',
    actionText: isDark ? '#211C18' : '#FFFFFF',
  };
}

const toHex = (channels: number[]) =>
  `#${channels.map((channel) => Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, '0')).join('')}`;

export const hexToRgba = (hex: string, alpha: number) => {
  const [r, g, b] = rgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
};

const liftChromatic = (hex: string) => {
  const channels = rgb(hex);
  const peak = Math.max(...channels);
  const spread = peak - Math.min(...channels);
  if (spread < 12 || peak === 0 || peak >= 150) return hex;
  const factor = Math.min(2.6, 155 / peak);
  return toHex(channels.map((c) => c * factor));
};

export type PreviewLighting = {
  background: string;
  mid: string;
  center: string;
  accent: string;
  text: string;
  mutedText: string;
  dockSurface: string;
  dockBorder: string;
  primaryBg: string;
  primaryText: string;
  closeBg: string;
};

export function getPreviewLighting(base: string, accent?: string): PreviewLighting {
  const cover = /^#[\da-f]{6}$/i.test(base) ? base : '#24211F';
  const validAccent = accent && /^#[\da-f]{6}$/i.test(accent) ? accent : undefined;
  const channels = rgb(cover);
  const isNeutralCover = Math.max(...channels) - Math.min(...channels) < 36;
  const primaryHue = isNeutralCover && validAccent ? validAccent : cover;
  const liftedPrimary = liftChromatic(primaryHue);
  const secondaryHue = validAccent ? liftChromatic(validAccent) : liftedPrimary;

  // Deep velvety vignette tinted by the book's own cover hue
  let background = mix('#121115', liftedPrimary, 0.28);
  while (contrast(background, '#C6B7A9') < 5.0) {
    background = mix(background, '#0C0B0E', 0.14);
  }

  let mid = mix('#18161D', liftedPrimary, 0.42);
  while (contrast(mid, '#FAF5EE') < 5.4) {
    mid = mix(mid, '#100E13', 0.14);
  }

  // Luminous atmospheric halo behind the 3D book using the cover's chromatic character
  let center = mix(luminance(cover) < 0.08 ? '#3E3645' : '#24202B', liftedPrimary, 0.56);
  if (validAccent && !isNeutralCover) {
    center = mix(center, secondaryHue, 0.22);
  }
  while (contrast(center, '#FAF5EE') < 4.7) {
    center = mix(center, '#141218', 0.14);
  }

  // Cover-harmonized accent for the active face indicator & subtle highlights
  let accentColor = mix(secondaryHue, '#FAF5EE', 0.24);
  while (contrast(accentColor, background) < 4.8) {
    accentColor = mix(accentColor, '#FAF5EE', 0.14);
  }

  // Opaque cover-tinted dock surface & luminous hairline edge
  let dockBase = mix(background, liftedPrimary, 0.3);
  while (contrast(dockBase, '#FAF5EE') < 7.0) {
    dockBase = mix(dockBase, '#0D0C10', 0.14);
  }

  const text = '#FAF5EE';
  let mutedText = mix(text, background, 0.26);
  while (contrast(mutedText, background) < 5.0 || contrast(mutedText, dockBase) < 4.5) {
    mutedText = mix(mutedText, text, 0.12);
  }

  // Primary CTA pill harmonized with the cover's warm/cool aura
  const primaryBg = mix('#FAF6F0', secondaryHue, 0.18);
  let primaryText = mix('#1B1715', liftedPrimary, 0.42);
  while (contrast(primaryBg, primaryText) < 7.5) {
    primaryText = mix(primaryText, '#0D0B0E', 0.18);
  }

  const edgeHighlight = mix(accentColor, '#FFFFFF', 0.32);

  return {
    background,
    mid,
    center,
    accent: accentColor,
    text,
    mutedText,
    dockSurface: dockBase,
    dockBorder: hexToRgba(edgeHighlight, 0.24),
    primaryBg,
    primaryText,
    closeBg: hexToRgba(dockBase, 0.66),
  };
}


// Keep the cover's second pigment visible without sacrificing legibility.
export function sessionCardPalette(base?: string, accent?: string) {
  if (typeof base !== 'string' || !/^#[0-9a-f]{6}$/i.test(base)) return;
  // Restore chroma lost when small details are averaged into the cover sample.
  const channels = rgb(base);
  const mean = (channels[0] + channels[1] + channels[2]) / 3;
  const spread = Math.max(...channels) - Math.min(...channels);
  const saturation = spread < 10 ? 1 : Math.min(2.4, 1 + 42 / spread);
  const vivid = toHex(channels.map(value => mean + (value - mean) * saturation));
  const palette = getBookDetailsPalette(vivid, false);
  const pigment = typeof accent === 'string' && /^#[0-9a-f]{6}$/i.test(accent) ? accent : palette.accent;
  const inks = [palette.text, palette.muted, palette.accent];
  let end = palette.surfaceStrong;
  for (let weight = 0.55; weight > 0; weight -= 0.05) {
    const candidate = mix(palette.surfaceStrong, pigment, weight);
    if (inks.every(ink => contrast(candidate, ink) >= 4.5)) {
      end = candidate;
      break;
    }
  }
  return { ...palette, end, pigment };
}
