import { colors, darkTheme } from '@/src/theme';
import type { Genre } from '@/src/utils/sticker-rewards';
import { getReadingControlsPalette } from '@/src/utils/reading-session';

export type CelebrationMotif =
  | 'observatory'
  | 'teahouse'
  | 'botanical-plus'
  | 'candlelight'
  | 'waves'
  | 'lunar-garden'
  | 'storm'
  | 'embers'
  | 'compass-map'
  | 'winter-snow'
  | 'mystery-clock'
  | 'orient-artdeco'
  | 'paper-horror';

export type WorldTone = {
  background: string;
  stageBg: string;
  surface: string;
  border: string;
  ink: string;
  muted: string;
  accent: string;
  secondaryAccent: string;
  glow: string;
  selectionBg: string;
  actionBg: string;
  actionText: string;
  grainColor: string;
  isDark: boolean;
};

export type CelebrationWorld = {
  id: string;
  motif: CelebrationMotif;
  eyebrow: string;
  tagline: string;
  day: WorldTone;
  night: WorldTone;
};

const DAY_BASE = getReadingControlsPalette(false);
const NIGHT_BASE = getReadingControlsPalette(true);

function makeMinimalistTone(params: {
  isNight: boolean;
  stageBg: string;
  accent: string;
  secondaryAccent: string;
  glow: string;
  selectionBg: string;
  actionBg: string;
  actionText: string;
  inkOverride?: string;
}): WorldTone {
  const base = params.isNight ? NIGHT_BASE : DAY_BASE;
  return {
    background: base.background,
    stageBg: params.stageBg,
    surface: params.isNight ? darkTheme.surface : colors.paper,
    border: base.border,
    ink: params.inkOverride ?? base.text,
    muted: base.muted,
    accent: params.accent,
    secondaryAccent: params.secondaryAccent,
    glow: params.glow,
    selectionBg: params.selectionBg,
    actionBg: params.actionBg,
    actionText: params.actionText,
    grainColor: params.accent,
    isDark: params.isNight,
  };
}

const WORLDS: Record<string, CelebrationWorld> = {
  observatory: {
    id: 'observatory',
    motif: 'observatory',
    eyebrow: 'Observatório',
    tagline: 'Experimente os móveis e acabamentos do Observatório na sua sala.',
    day: makeMinimalistTone({
      isNight: false,
      stageBg: '#E5EAF0',
      accent: '#8D713D',
      secondaryAccent: '#4C6382',
      glow: 'rgba(141, 113, 61, 0.22)',
      selectionBg: '#E5EAF0',
      actionBg: '#34465E',
      actionText: colors.paper,
      inkOverride: '#34465E',
    }),
    night: makeMinimalistTone({
      isNight: true,
      stageBg: '#26313F',
      accent: '#D6BD85',
      secondaryAccent: '#8DA9D4',
      glow: 'rgba(214, 189, 133, 0.24)',
      selectionBg: 'rgba(214, 189, 133, 0.16)',
      actionBg: '#D6BD85',
      actionText: '#181615',
    }),
  },
  teahouse: {
    id: 'teahouse',
    motif: 'teahouse',
    eyebrow: 'Casa de Chá',
    tagline: 'Experimente os móveis e acabamentos da Casa de Chá na sua sala.',
    day: makeMinimalistTone({
      isNight: false,
      stageBg: colors.sageSoft,
      accent: colors.sageDark,
      secondaryAccent: '#B58463',
      glow: 'rgba(92, 114, 84, 0.20)',
      selectionBg: colors.sageSoft,
      actionBg: DAY_BASE.action,
      actionText: DAY_BASE.actionText,
    }),
    night: makeMinimalistTone({
      isNight: true,
      stageBg: '#343B32',
      accent: NIGHT_BASE.accent,
      secondaryAccent: '#C9A882',
      glow: 'rgba(167, 196, 155, 0.20)',
      selectionBg: NIGHT_BASE.selection,
      actionBg: NIGHT_BASE.action,
      actionText: NIGHT_BASE.actionText,
    }),
  },
  'botanical-plus': {
    id: 'botanical-plus',
    motif: 'botanical-plus',
    eyebrow: 'Nookly+',
    tagline: 'Calendário de capas, livros favoritos na estante e diários compartilháveis liberados.',
    day: makeMinimalistTone({
      isNight: false,
      stageBg: colors.sageSoft,
      accent: colors.sageDark,
      secondaryAccent: '#B5893E',
      glow: 'rgba(92, 114, 84, 0.22)',
      selectionBg: colors.sageSoft,
      actionBg: colors.sageDark,
      actionText: colors.paper,
    }),
    night: makeMinimalistTone({
      isNight: true,
      stageBg: '#2A3329',
      accent: NIGHT_BASE.accent,
      secondaryAccent: '#D9B56B',
      glow: 'rgba(167, 196, 155, 0.22)',
      selectionBg: NIGHT_BASE.selection,
      actionBg: NIGHT_BASE.accent,
      actionText: '#181615',
    }),
  },
  'estudo-encantado': {
    id: 'estudo-encantado',
    motif: 'candlelight',
    eyebrow: 'Estudo encantado',
    tagline: 'Tinta fresca, luz de velas e segredos entre páginas antigas.',
    day: makeMinimalistTone({
      isNight: false,
      stageBg: '#EFE4D2',
      accent: '#8C5820',
      secondaryAccent: '#C4923E',
      glow: 'rgba(196, 146, 62, 0.24)',
      selectionBg: '#EFE4D2',
      actionBg: '#7A4B19',
      actionText: colors.paper,
    }),
    night: makeMinimalistTone({
      isNight: true,
      stageBg: '#2C231A',
      accent: '#E2B464',
      secondaryAccent: '#C48445',
      glow: 'rgba(226, 180, 100, 0.24)',
      selectionBg: 'rgba(226, 180, 100, 0.16)',
      actionBg: '#E2B464',
      actionText: '#181615',
    }),
  },
  'mare-mitologica': {
    id: 'mare-mitologica',
    motif: 'waves',
    eyebrow: 'Maré mitológica',
    tagline: 'Águas antigas, bronze e memórias de grandes travessias.',
    day: makeMinimalistTone({
      isNight: false,
      stageBg: '#E3ECEE',
      accent: '#34697A',
      secondaryAccent: '#B08240',
      glow: 'rgba(52, 105, 122, 0.20)',
      selectionBg: '#E3ECEE',
      actionBg: '#2D5C6B',
      actionText: colors.paper,
    }),
    night: makeMinimalistTone({
      isNight: true,
      stageBg: '#222F35',
      accent: '#87C1D1',
      secondaryAccent: '#D8AD68',
      glow: 'rgba(135, 193, 209, 0.22)',
      selectionBg: 'rgba(135, 193, 209, 0.16)',
      actionBg: '#87C1D1',
      actionText: '#181615',
    }),
  },
  'jardim-lunar': {
    id: 'jardim-lunar',
    motif: 'lunar-garden',
    eyebrow: 'Jardim lunar',
    tagline: 'Pétalas prensadas, luar calmo e cartas guardadas no diário.',
    day: makeMinimalistTone({
      isNight: false,
      stageBg: '#EAE4EE',
      accent: '#684E82',
      secondaryAccent: '#B57F96',
      glow: 'rgba(104, 78, 130, 0.20)',
      selectionBg: '#EAE4EE',
      actionBg: '#5B4273',
      actionText: colors.paper,
    }),
    night: makeMinimalistTone({
      isNight: true,
      stageBg: '#2B2434',
      accent: '#C5B0DF',
      secondaryAccent: '#DCA8BC',
      glow: 'rgba(197, 176, 223, 0.22)',
      selectionBg: 'rgba(197, 176, 223, 0.16)',
      actionBg: '#C5B0DF',
      actionText: '#181615',
    }),
  },
  'ceu-de-tempestade': {
    id: 'ceu-de-tempestade',
    motif: 'storm',
    eyebrow: 'Céu de tempestade',
    tagline: 'Ventos altos, nuvens carregadas e clarões dourados no horizonte.',
    day: makeMinimalistTone({
      isNight: false,
      stageBg: '#E4E8EF',
      accent: '#3F547A',
      secondaryAccent: '#C28A38',
      glow: 'rgba(63, 84, 122, 0.20)',
      selectionBg: '#E4E8EF',
      actionBg: '#36496B',
      actionText: colors.paper,
    }),
    night: makeMinimalistTone({
      isNight: true,
      stageBg: '#232B38',
      accent: '#DFB060',
      secondaryAccent: '#97B0D8',
      glow: 'rgba(223, 176, 96, 0.22)',
      selectionBg: 'rgba(151, 176, 216, 0.16)',
      actionBg: '#DFB060',
      actionText: '#181615',
    }),
  },
  'sinais-de-resistencia': {
    id: 'sinais-de-resistencia',
    motif: 'embers',
    eyebrow: 'Sinais de resistência',
    tagline: 'Brasas acesas, mapas dobrados e coragem entre capítulos.',
    day: makeMinimalistTone({
      isNight: false,
      stageBg: '#EFE2DA',
      accent: '#A34828',
      secondaryAccent: '#C88438',
      glow: 'rgba(163, 72, 40, 0.20)',
      selectionBg: '#EFE2DA',
      actionBg: '#913E20',
      actionText: colors.paper,
    }),
    night: makeMinimalistTone({
      isNight: true,
      stageBg: '#2E221E',
      accent: '#E59162',
      secondaryAccent: '#E0B25E',
      glow: 'rgba(229, 145, 98, 0.22)',
      selectionBg: 'rgba(229, 145, 98, 0.16)',
      actionBg: '#E59162',
      actionText: '#181615',
    }),
  },
  'caminhos-antigos': {
    id: 'caminhos-antigos',
    motif: 'compass-map',
    eyebrow: 'Caminhos antigos',
    tagline: 'Trilhas desenhadas à mão, latão e folhas de longas jornadas.',
    day: makeMinimalistTone({
      isNight: false,
      stageBg: '#E4E9DC',
      accent: '#4F6943',
      secondaryAccent: '#AC813E',
      glow: 'rgba(79, 105, 67, 0.20)',
      selectionBg: '#E4E9DC',
      actionBg: '#435B38',
      actionText: colors.paper,
    }),
    night: makeMinimalistTone({
      isNight: true,
      stageBg: '#252E23',
      accent: '#A6C296',
      secondaryAccent: '#D4AB62',
      glow: 'rgba(166, 194, 150, 0.22)',
      selectionBg: 'rgba(166, 194, 150, 0.16)',
      actionBg: '#A6C296',
      actionText: '#181615',
    }),
  },
  'bosque-de-inverno': {
    id: 'bosque-de-inverno',
    motif: 'winter-snow',
    eyebrow: 'Bosque de inverno',
    tagline: 'Silêncio de neve, pinheiros e sinos prateados na mata.',
    day: makeMinimalistTone({
      isNight: false,
      stageBg: '#E3ECF1',
      accent: '#3F6A8A',
      secondaryAccent: '#7CA3BF',
      glow: 'rgba(63, 106, 138, 0.20)',
      selectionBg: '#E3ECF1',
      actionBg: '#355B77',
      actionText: colors.paper,
    }),
    night: makeMinimalistTone({
      isNight: true,
      stageBg: '#222E38',
      accent: '#A6CBE3',
      secondaryAccent: '#D2E4F0',
      glow: 'rgba(166, 203, 227, 0.22)',
      selectionBg: 'rgba(166, 203, 227, 0.16)',
      actionBg: '#A6CBE3',
      actionText: '#181615',
    }),
  },
  'arquivo-de-misterios': {
    id: 'arquivo-de-misterios',
    motif: 'mystery-clock',
    eyebrow: 'Arquivo de mistérios',
    tagline: 'Pistas cifradas, relógios de bolso e notas de investigação.',
    day: makeMinimalistTone({
      isNight: false,
      stageBg: '#EAE2D3',
      accent: '#755632',
      secondaryAccent: '#A8834B',
      glow: 'rgba(117, 86, 50, 0.20)',
      selectionBg: '#EAE2D3',
      actionBg: '#634727',
      actionText: colors.paper,
    }),
    night: makeMinimalistTone({
      isNight: true,
      stageBg: '#2B251E',
      accent: '#D2B27C',
      secondaryAccent: '#9E8764',
      glow: 'rgba(210, 178, 124, 0.22)',
      selectionBg: 'rgba(210, 178, 124, 0.16)',
      actionBg: '#D2B27C',
      actionText: '#181615',
    }),
  },
  'misterio-a-mesa': {
    id: 'misterio-a-mesa',
    motif: 'orient-artdeco',
    eyebrow: 'Mistério à mesa',
    tagline: 'Bilhetes de trem, chá quente e elegância de salão antigo.',
    day: makeMinimalistTone({
      isNight: false,
      stageBg: '#EDE1DF',
      accent: '#823D44',
      secondaryAccent: '#B88F46',
      glow: 'rgba(130, 61, 68, 0.20)',
      selectionBg: '#EDE1DF',
      actionBg: '#703238',
      actionText: colors.paper,
    }),
    night: makeMinimalistTone({
      isNight: true,
      stageBg: '#2F2124',
      accent: '#DAB674',
      secondaryAccent: '#C47A83',
      glow: 'rgba(218, 182, 116, 0.22)',
      selectionBg: 'rgba(218, 182, 116, 0.16)',
      actionBg: '#DAB674',
      actionText: '#181615',
    }),
  },
  'terror-de-papel': {
    id: 'terror-de-papel',
    motif: 'paper-horror',
    eyebrow: 'Terror de papel',
    tagline: 'Sombras recortadas, lua encoberta e mistérios à meia-noite.',
    day: makeMinimalistTone({
      isNight: false,
      stageBg: '#E6E2EA',
      accent: '#574B68',
      secondaryAccent: '#768B6E',
      glow: 'rgba(87, 75, 104, 0.20)',
      selectionBg: '#E6E2EA',
      actionBg: '#493E58',
      actionText: colors.paper,
    }),
    night: makeMinimalistTone({
      isNight: true,
      stageBg: '#26212E',
      accent: '#AFC9A5',
      secondaryAccent: '#D8935B',
      glow: 'rgba(175, 201, 165, 0.22)',
      selectionBg: 'rgba(175, 201, 165, 0.16)',
      actionBg: '#AFC9A5',
      actionText: '#181615',
    }),
  },
};

const GENRE_FALLBACK_WORLD: Record<Genre, string> = {
  fantasy: 'estudo-encantado',
  romance: 'jardim-lunar',
  dystopia: 'sinais-de-resistencia',
  mystery: 'arquivo-de-misterios',
  horror: 'terror-de-papel',
  science_fiction: 'observatory',
  adventure: 'caminhos-antigos',
  contemporary: 'teahouse',
  nonfiction: 'arquivo-de-misterios',
};

const DECOR_COLLECTION_WORLD: Record<string, string> = {
  'Estudo encantado': 'estudo-encantado',
  'Maré mitológica': 'mare-mitologica',
  'Arquivo de mistérios': 'arquivo-de-misterios',
  'Terror de papel': 'terror-de-papel',
};

export function getCelebrationWorld(id: string): CelebrationWorld {
  return WORLDS[id] ?? WORLDS['estudo-encantado'];
}

export function resolveStickerPackWorld(
  packId: string,
  genres: readonly Genre[] = [],
): CelebrationWorld {
  if (WORLDS[packId]) return WORLDS[packId];
  const fallbackId = genres[0] ? GENRE_FALLBACK_WORLD[genres[0]] : 'estudo-encantado';
  return WORLDS[fallbackId] ?? WORLDS['estudo-encantado'];
}

export function resolveDecorWorld(
  collectionName: string,
  genres: readonly Genre[] = [],
): CelebrationWorld {
  const mapped = DECOR_COLLECTION_WORLD[collectionName];
  if (mapped && WORLDS[mapped]) return WORLDS[mapped];
  const fallbackId = genres[0] ? GENRE_FALLBACK_WORLD[genres[0]] : 'estudo-encantado';
  return WORLDS[fallbackId] ?? WORLDS['estudo-encantado'];
}

export function resolveWorldTone(world: CelebrationWorld, isNight: boolean): WorldTone {
  return isNight ? world.night : world.day;
}
