import { roomThemes, surfaceTheme } from '../src/components/area-theme';
import { LIBRARY_PALETTES, resolveActiveLibraryPalette } from '../src/library-palette';
import { gardenInk, gardenPalettes } from '../src/components/room/garden-palette';
import assert from 'node:assert/strict';
import test from 'node:test';

import { appTheme } from '../src/app-theme';
import { profilePalette, themeNames, type ProfileTheme } from '../src/profile-theme';
import { colors, darkTheme, getReadingNotePalette } from '../src/theme';
import { INK_PRESETS, insightsPalettes, shareCardPalette, swatchInk } from '../src/utils/share-card-palette';
import { READING_NOTE_COLORS } from '../src/utils/reading-note';
import { buildBookCelebrationPalette } from '../src/utils/book-celebration-palette';

function luminance(hex: string) {
  const [r, g, b] = hex.slice(1).match(/../g)!.map(pair => {
    const channel = parseInt(pair, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

test('Padrão acompanha a iluminação e preserva as paletas originais', () => {
  assert.equal(appTheme('default', false).reading.background, colors.cream);
  assert.equal(appTheme('default', true).reading.background, darkTheme.bg);
  assert.notEqual(appTheme('default', false), appTheme('default', true));
});

for (const id of Object.keys(themeNames) as ProfileTheme[]) {
  test(id + ' mantém a identidade e o contraste dos controles', () => {
    const profile = profilePalette(id);
    for (const night of [false, true]) {
      const theme = appTheme(id, night);
      const p = theme.reading;
      const reward = buildBookCelebrationPalette('#BD7634', theme.isNight, p);
      assert.equal(reward.stageBg, p.background);
      assert.equal(reward.stageSurface, p.surface);
      if (profile) {
        assert.equal(theme, appTheme(id, !night));
        assert.equal(p.background, profile.bg);
        assert.equal(p.accent, profile.accent);
      }
      for (const background of [p.background, p.surface, p.surfaceAlt, p.selection]) {
        for (const ink of [p.text, p.muted, p.accent, p.danger]) checkContrast(ink, background);
      }
      checkContrast(p.actionText, p.accent);
      for (const ground of [p.background, p.surface, p.surfaceAlt]) {
        checkContrast(p.inputBorder, ground, 3);
      }
      const input = theme.isNight ? theme.darkTheme.inputBg : theme.colors.paper;
      checkContrast(theme.isNight ? theme.darkTheme.textSubtle : theme.colors.mutedLight, input);
      checkContrast(p.inputBorder, input, 3);
      checkContrast(p.actionText, p.action);
      checkContrast(p.actionText, p.danger);
    }
  });
}

function checkContrast(text: string, background: string, minimum = 4.5) {
  const a = luminance(text);
  const b = luminance(background);
  assert.ok((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= minimum, text + ' / ' + background);
}

test('As seis cores salvas mantêm papéis claros distintos e tinta legível', () => {
  const notes = READING_NOTE_COLORS.map(getReadingNotePalette);
  assert.equal(new Set(notes.map(note => note.surface)).size, 6);
  notes.forEach((note, index) => {
    assert.equal(note.id, READING_NOTE_COLORS[index]);
    assert.ok(luminance(note.surface) > 0.5);
    for (const ink of [note.text, note.muted, note.accent]) checkContrast(ink, note.surface);
  });
  assert.equal(getReadingNotePalette('invalid'), notes[0]);
});

for (const tone of ['light', 'dark'] as const) {
  test('Compartilhamento independente do tema do app · ' + tone, () => {
    const dark = tone === 'dark';
    const expected = appTheme('default', dark).reading;
    for (const preset of [...INK_PRESETS, ...insightsPalettes]) {
      const card = shareCardPalette(dark, preset[tone]);
      assert.equal(card.background, expected.background);
      assert.equal(card.surface, expected.surface);
      assert.equal(card.accent, preset[tone]);
      checkContrast(card.accent, card.background);
      checkContrast(card.accent, card.surface);
      checkContrast(swatchInk(preset.light), preset.light, 3);
      if ('wash' in preset) checkContrast(card.accent, dark ? preset.nightWash : preset.wash);
    }
    for (const cover of ['#FFFFFF', '#000000', '#00FF00', '#FFFF00', '#0000FF', '#FF00FF', '#FF0000']) {
      const derived = buildBookCelebrationPalette(cover, dark);
      const card = shareCardPalette(dark, derived.accent);
      checkContrast(card.accent, card.background);
      checkContrast(card.accent, card.surface);
      checkContrast(swatchInk(derived.primary), derived.primary, 3);
    }
    assert.equal(shareCardPalette(dark, expected.background).accent, expected.accent);
  });
}

for (const [phase, palette] of Object.entries(gardenPalettes)) {
  test('Jardim mantém o contraste do cartão e da navegação em ' + phase, () => {
    for (const bg of [palette.surface, palette.raised]) {
      for (const text of [gardenInk.text, gardenInk.muted, palette.accent]) checkContrast(text, bg);
    }
    checkContrast(palette.surface, gardenInk.play, 3);
    checkContrast(palette.surface, palette.accent, 3);
  });
}

test('Avisos, diálogos e controles acompanham a superfície local', () => {
  for (const phase of ['day', 'sunset', 'night'] as const) {
    const room = roomThemes[phase].reading;
    assert.equal(room.surface, gardenPalettes[phase].surface);
    checkContrast(room.text, room.surface);
    checkContrast(room.actionText, room.action);
    checkContrast(room.actionText, room.danger);
    for (const entry of LIBRARY_PALETTES) {
      for (const adaptMode of ['auto', 'fixed'] as const) {
        const { tokens } = resolveActiveLibraryPalette(entry.id, phase, { adaptMode });
        const p = surfaceTheme(tokens).reading;
        assert.equal(p.surface, tokens.surface);
        assert.equal(p.text, tokens.text);
        checkContrast(p.text, p.surface);
        checkContrast(p.accent, p.surface);
        checkContrast(p.actionText, p.action);
        checkContrast(p.actionText, p.danger);
      }
    }
  }
});
