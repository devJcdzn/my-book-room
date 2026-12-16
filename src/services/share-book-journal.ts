import type { Book, ReadingEntry, ReadingSession } from '@/src/types/book';
import { localDateKey } from '@/src/utils/reading-days';
import { getReadingNoteText, READING_NOTE_COLORS } from '@/src/utils/reading-note';

export type BookJournalShareFormat = 'story' | 'feed';
export type BookJournalShareTone = 'light' | 'dark';
export type BookJournalAccentId = 'cover' | 'paper' | 'sage' | 'terracotta' | 'blue' | 'honey';
export type BookJournalPaperTexture = 'solid' | 'linen' | 'dots' | 'botanical';
export type BookJournalSortOrder = 'chronological' | 'recent';

export type JournalSharePalette = {
  isDark: boolean;
  background: string;
  surface: string;
  surfaceMuted: string;
  noteSurface: string;
  text: string;
  muted: string;
  accent: string;
  rail: string;
  border: string;
  swatchColor: string;
};

type PresetStationery = {
  id: Exclude<BookJournalAccentId, 'cover'>;
  label: string;
  swatch: string;
  light: Omit<JournalSharePalette, 'isDark' | 'swatchColor'>;
  dark: Omit<JournalSharePalette, 'isDark' | 'swatchColor'>;
};

const PRESET_STATIONERY: readonly PresetStationery[] = [
  {
    id: 'paper',
    label: 'Papel',
    swatch: '#E7DCCB',
    light: {
      background: '#F6EFE5',
      surface: '#FCF9F3',
      surfaceMuted: '#EAE0D1',
      noteSurface: '#EFE6D8',
      text: '#2E221C',
      muted: '#74665C',
      accent: '#536149',
      rail: 'rgba(83, 97, 73, 0.28)',
      border: 'rgba(50, 37, 31, 0.11)',
    },
    dark: {
      background: '#1E1B19',
      surface: '#2A2522',
      surfaceMuted: '#352F2B',
      noteSurface: '#2C2724',
      text: '#F6EFE5',
      muted: '#BFB2A5',
      accent: '#D4E2C8',
      rail: 'rgba(212, 226, 200, 0.28)',
      border: 'rgba(246, 239, 229, 0.12)',
    },
  },
  {
    id: 'sage',
    label: 'Sálvia',
    swatch: '#7B9075',
    light: {
      background: '#E3ECE1',
      surface: '#F3F8F2',
      surfaceMuted: '#D3E1D0',
      noteSurface: '#D9E6D6',
      text: '#202B22',
      muted: '#57695B',
      accent: '#3F5C43',
      rail: 'rgba(63, 92, 67, 0.30)',
      border: 'rgba(32, 43, 34, 0.12)',
    },
    dark: {
      background: '#18211B',
      surface: '#222E26',
      surfaceMuted: '#2C3B31',
      noteSurface: '#243128',
      text: '#EEF4EC',
      muted: '#AFC1B2',
      accent: '#BDD6B4',
      rail: 'rgba(189, 214, 180, 0.30)',
      border: 'rgba(238, 244, 236, 0.12)',
    },
  },
  {
    id: 'terracotta',
    label: 'Terracota',
    swatch: '#C2745A',
    light: {
      background: '#F2E3DA',
      surface: '#FBF4EF',
      surfaceMuted: '#E6CFC2',
      noteSurface: '#EBD6C9',
      text: '#35211B',
      muted: '#7B5B50',
      accent: '#91462E',
      rail: 'rgba(145, 70, 46, 0.30)',
      border: 'rgba(53, 33, 27, 0.12)',
    },
    dark: {
      background: '#241916',
      surface: '#31231F',
      surfaceMuted: '#3E2D28',
      noteSurface: '#342520',
      text: '#F8EDE8',
      muted: '#CFB2A6',
      accent: '#E8A88D',
      rail: 'rgba(232, 168, 141, 0.30)',
      border: 'rgba(248, 237, 232, 0.12)',
    },
  },
  {
    id: 'blue',
    label: 'Azul',
    swatch: '#62889E',
    light: {
      background: '#E2EBF0',
      surface: '#F4F8FA',
      surfaceMuted: '#D1DFE7',
      noteSurface: '#D7E4EC',
      text: '#1E2A31',
      muted: '#576B76',
      accent: '#2F556B',
      rail: 'rgba(47, 85, 107, 0.30)',
      border: 'rgba(30, 42, 49, 0.12)',
    },
    dark: {
      background: '#161F26',
      surface: '#202C36',
      surfaceMuted: '#2A3945',
      noteSurface: '#22303B',
      text: '#ECF3F7',
      muted: '#ABBEC9',
      accent: '#B3D3E6',
      rail: 'rgba(179, 211, 230, 0.30)',
      border: 'rgba(236, 243, 247, 0.12)',
    },
  },
  {
    id: 'honey',
    label: 'Mel',
    swatch: '#C49A4C',
    light: {
      background: '#F4EBD7',
      surface: '#FCF8EE',
      surfaceMuted: '#E7DAB9',
      noteSurface: '#EDE0C4',
      text: '#312718',
      muted: '#75644B',
      accent: '#7E5A1E',
      rail: 'rgba(126, 90, 30, 0.30)',
      border: 'rgba(49, 39, 24, 0.12)',
    },
    dark: {
      background: '#221D14',
      surface: '#2E271C',
      surfaceMuted: '#3B3224',
      noteSurface: '#322A1E',
      text: '#F7F1E3',
      muted: '#C8BCA2',
      accent: '#ECD093',
      rail: 'rgba(236, 208, 147, 0.30)',
      border: 'rgba(247, 241, 227, 0.12)',
    },
  },
];

export const JOURNAL_SHARE_ACCENTS: readonly {
  id: BookJournalAccentId;
  label: string;
  swatch: string;
}[] = [
  { id: 'cover', label: 'Cor da capa', swatch: '#536149' },
  ...PRESET_STATIONERY.map((item) => ({
    id: item.id,
    label: item.label,
    swatch: item.swatch,
  })),
];

export const JOURNAL_SHARE_TEXTURES: readonly {
  id: BookJournalPaperTexture;
  label: string;
}[] = [
  { id: 'solid', label: 'Liso' },
  { id: 'linen', label: 'Linho' },
  { id: 'dots', label: 'Pontilhado' },
  { id: 'botanical', label: 'Botânico' },
] as const;

function parseHexRgb(hex?: string): [number, number, number] | null {
  if (!hex) return null;
  const clean = hex.trim().replace(/^#/, '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  return [
    Number.parseInt(full.slice(0, 2), 16),
    Number.parseInt(full.slice(2, 4), 16),
    Number.parseInt(full.slice(4, 6), 16),
  ];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
  else if (max === gn) h = ((bn - rn) / d + 2) / 6;
  else h = ((rn - gn) / d + 4) / 6;
  return [h, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  let r: number;
  let g: number;
  let b: number;
  if (s === 0) {
    r = g = b = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  const toHex = (value: number) =>
    Math.round(Math.max(0, Math.min(1, value)) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hexToRgba(hex: string, alpha: number): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return `rgba(83, 97, 73, ${alpha})`;
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

/**
 * Derives a calm, legible editorial ink tone from a book's cover color,
 * clamped to safe contrast ranges for both light dyed paper and dark cloth paper.
 */
export function deriveCoverAccentHex(bookColor: string | undefined, isDark: boolean): string {
  const rgb = parseHexRgb(bookColor);
  if (!rgb) return isDark ? '#D4E2C8' : '#536149';
  const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  const isNeutral = s < 0.08;
  const hue = isNeutral ? 0.08 : h;
  const clampedS = isNeutral ? (isDark ? 0.16 : 0.14) : Math.max(0.28, Math.min(0.56, s));
  const clampedL = isDark
    ? Math.max(0.68, Math.min(0.80, l < 0.5 ? 0.74 : l))
    : Math.max(0.28, Math.min(0.42, l > 0.55 ? 0.35 : l));
  return hslToHex(hue, clampedS, clampedL);
}

export function resolveJournalSharePalette(
  tone: BookJournalShareTone,
  accentId: BookJournalAccentId,
  bookColor?: string,
): JournalSharePalette {
  const isDark = tone === 'dark';

  if (accentId === 'cover') {
    const rgb = parseHexRgb(bookColor);
    if (!rgb) {
      const fallback = PRESET_STATIONERY[0];
      return {
        isDark,
        ...(isDark ? fallback.dark : fallback.light),
        swatchColor: fallback.swatch,
      };
    }
    const [h, s] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
    const isNeutral = s < 0.08;
    const hue = isNeutral ? 0.08 : h;
    const accent = deriveCoverAccentHex(bookColor, isDark);
    const swatchColor = deriveCoverAccentHex(bookColor, false);

    if (isDark) {
      const bgS = isNeutral ? 0.12 : Math.max(0.20, Math.min(0.32, s * 0.55));
      const textHex = hslToHex(hue, 0.18, 0.95);
      return {
        isDark: true,
        background: hslToHex(hue, bgS, 0.13),
        surface: hslToHex(hue, bgS, 0.18),
        surfaceMuted: hslToHex(hue, bgS, 0.24),
        noteSurface: hslToHex(hue, bgS + 0.02, 0.20),
        text: textHex,
        muted: hslToHex(hue, Math.min(0.18, bgS), 0.72),
        accent,
        rail: hexToRgba(accent, 0.32),
        border: hexToRgba(textHex, 0.12),
        swatchColor,
      };
    }

    const paperS = isNeutral ? 0.16 : Math.max(0.22, Math.min(0.36, s * 0.55));
    const inkHex = hslToHex(hue, Math.min(0.28, paperS), 0.15);
    return {
      isDark: false,
      background: hslToHex(hue, paperS, 0.91),
      surface: hslToHex(hue, Math.max(0.16, paperS * 0.72), 0.96),
      surfaceMuted: hslToHex(hue, paperS, 0.85),
      noteSurface: hslToHex(hue, paperS + 0.02, 0.87),
      text: inkHex,
      muted: hslToHex(hue, Math.min(0.22, paperS), 0.40),
      accent,
      rail: hexToRgba(accent, 0.30),
      border: hexToRgba(inkHex, 0.11),
      swatchColor,
    };
  }

  const preset = PRESET_STATIONERY.find((item) => item.id === accentId) ?? PRESET_STATIONERY[0];
  return {
    isDark,
    ...(isDark ? preset.dark : preset.light),
    swatchColor: preset.swatch,
  };
}

export type JournalShareTimelineItem =
  | {
      kind: 'session';
      id: string;
      day: string;
      timestamp: string;
      title: string;
      pagesRead: number;
      startingPercent?: number;
      endingPercent?: number;
      startingPage: number;
      endingPage: number;
      durationSeconds?: number;
    }
  | {
      kind: 'note';
      id: string;
      day: string;
      timestamp: string;
      title: string;
      text: string;
      page?: number;
      isFavorite?: boolean;
      color: string;
      stickerIds: string[];
    }
  | {
      kind: 'completion';
      id: string;
      day: string;
      timestamp: string;
      rating?: number;
      notes?: string;
    };

export type BookJournalSummary = {
  totalSessions: number;
  totalDurationSeconds: number;
  totalMemories: number;
  totalEntries: number;
  readingDaysCount: number;
  pagesRead: number;
  progressPercent: number;
  rating?: number;
  statusLabel: string;
  dateRangeLabel?: string;
  hasSessions: boolean;
  hasStickers: boolean;
};

const shortDayMonth = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });
const shortMonthYear = new Intl.DateTimeFormat('pt-BR', { month: 'short', year: 'numeric' });

function formatDayShort(dayKey: string): string {
  const date = new Date(`${dayKey}T12:00:00`);
  if (Number.isNaN(date.getTime())) return dayKey;
  return shortDayMonth.format(date).replace(/\.$/, '');
}

function formatDateRange(dayKeys: string[]): string | undefined {
  if (!dayKeys.length) return undefined;
  const sorted = [...new Set(dayKeys)].sort();
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (first === last) return formatDayShort(first);
  if (first.slice(0, 4) === last.slice(0, 4)) {
    return `${formatDayShort(first)} a ${formatDayShort(last)}`;
  }
  const firstDate = new Date(`${first}T12:00:00`);
  const lastDate = new Date(`${last}T12:00:00`);
  if (Number.isNaN(firstDate.getTime()) || Number.isNaN(lastDate.getTime())) {
    return `${formatDayShort(first)} a ${formatDayShort(last)}`;
  }
  return `${shortMonthYear.format(firstDate).replace(/\.$/, '')} a ${shortMonthYear.format(lastDate).replace(/\.$/, '')}`;
}

function toNoteColor(entry: ReadingEntry, index: number): string {
  return entry.color ?? READING_NOTE_COLORS[index % READING_NOTE_COLORS.length];
}

export function computeBookJournalSummary(
  book: Book,
  sessions: readonly ReadingSession[],
): BookJournalSummary {
  const bookSessions = sessions.filter((s) => s.bookId === book.id);
  const notes = book.readingEntries ?? [];
  const completions = book.completions ?? [];

  const totalDurationSeconds = bookSessions.reduce(
    (sum, session) => sum + (session.durationSeconds ?? 0),
    0,
  );

  const dayKeys = [
    ...bookSessions.map((s) => s.readingDate),
    ...notes.map((n) => localDateKey(new Date(n.createdAt))),
    ...completions.map((c) => c.date),
  ].filter(Boolean);

  const readingDaysCount = new Set(dayKeys).size;
  const totalPages = Math.max(0, book.totalPages || 0);
  const pagesRead =
    book.status === 'completed'
      ? totalPages
      : Math.min(totalPages || book.currentPage || 0, Math.max(0, book.currentPage || 0));
  const progressPercent =
    book.status === 'completed'
      ? 100
      : book.currentPercent ?? (totalPages > 0 ? Math.min(100, Math.round(pagesRead / totalPages * 100)) : 0);

  const latestCompletionRating = [...completions]
    .sort((a, b) => b.date.localeCompare(a.date))
    .find((c) => c.rating)?.rating;
  const rating = latestCompletionRating ?? book.rating;

  const statusLabel =
    book.status === 'completed'
      ? 'Concluído'
      : book.status === 'reading'
        ? 'Lendo agora'
        : 'Quero ler';

  const hasStickers = notes.some((note) => Boolean(note.stickerIds?.length));

  return {
    totalSessions: bookSessions.length,
    totalDurationSeconds,
    totalMemories: notes.length,
    totalEntries: bookSessions.length + notes.length + completions.length,
    readingDaysCount,
    pagesRead,
    progressPercent,
    rating,
    statusLabel,
    dateRangeLabel: formatDateRange(dayKeys),
    hasSessions: bookSessions.length > 0,
    hasStickers,
  };
}

export function getJournalTimelineCapacity(
  format: BookJournalShareFormat,
  showStats: boolean,
): number {
  return format === 'story' ? (showStats ? 4 : 5) : showStats ? 2 : 3;
}

export function buildAllJournalTimelineItems(
  book: Book,
  sessions: readonly ReadingSession[],
  options: { includeSessions?: boolean; sortOrder?: BookJournalSortOrder } = {},
): JournalShareTimelineItem[] {
  const { includeSessions = true, sortOrder = 'chronological' } = options;

  const all: JournalShareTimelineItem[] = [
    ...(includeSessions
      ? sessions
          .filter((session) => session.bookId === book.id)
          .map((session) => ({
            kind: 'session' as const,
            id: `session-${session.id}`,
            day: session.readingDate,
            timestamp: session.createdAt,
            title: session.name || 'Sessão de leitura',
            pagesRead: session.pagesRead,
            startingPercent: session.startingPercent,
            endingPercent: session.endingPercent,
            startingPage: session.startingPage,
            endingPage: session.endingPage,
            durationSeconds: session.durationSeconds,
          }))
      : []),
    ...(book.readingEntries ?? [])
      .map((note, index) => ({
        kind: 'note' as const,
        id: `note-${note.id}`,
        day: localDateKey(new Date(note.createdAt)),
        timestamp: note.createdAt,
        title: note.title || 'Memória',
        text: getReadingNoteText(note).trim(),
        page: note.page,
        isFavorite: note.isFavorite,
        color: toNoteColor(note, index),
        stickerIds: note.stickerIds ?? [],
      }))
      .filter((note) => note.text.length > 0),
    ...(book.completions ?? []).map((completion) => ({
      kind: 'completion' as const,
      id: `completion-${completion.id}`,
      day: completion.date,
      timestamp: completion.createdAt ?? '',
      rating: completion.rating,
      notes: completion.notes?.trim() || undefined,
    })),
  ];

  return all.sort((a, b) => {
    const cmp = a.day.localeCompare(b.day) || a.timestamp.localeCompare(b.timestamp);
    return sortOrder === 'chronological' ? cmp : -cmp;
  });
}

export function selectJournalShareTimeline(
  book: Book,
  sessions: readonly ReadingSession[],
  format: BookJournalShareFormat,
  options: {
    includeSessions?: boolean;
    showStats?: boolean;
    sortOrder?: BookJournalSortOrder;
    selectedIds?: readonly string[];
  } = {},
): { items: JournalShareTimelineItem[]; extraCount: number; capacity: number } {
  const {
    includeSessions = true,
    showStats = true,
    sortOrder = 'chronological',
    selectedIds,
  } = options;

  const all = buildAllJournalTimelineItems(book, sessions, { includeSessions, sortOrder });
  const capacity = getJournalTimelineCapacity(format, showStats);

  if (selectedIds && selectedIds.length > 0) {
    const selectedSet = new Set(selectedIds);
    const curated = all.filter((item) => selectedSet.has(item.id));
    if (curated.length > 0) {
      return {
        items: curated.slice(0, capacity),
        extraCount: Math.max(0, all.length - Math.min(curated.length, capacity)),
        capacity,
      };
    }
  }

  return {
    items: all.slice(0, capacity),
    extraCount: Math.max(0, all.length - capacity),
    capacity,
  };
}

export function formatJournalDurationCompact(seconds: number): string {
  const totalMinutes = Math.max(0, Math.round(seconds / 60));
  if (totalMinutes < 60) return `${totalMinutes}min`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

export function formatBookJournalShareMessage(
  book: Book,
  summary: BookJournalSummary,
  readerName?: string,
): string {
  const name = readerName?.trim();
  const header = name
    ? `Diário de leitura de ${name}: ${book.title}`
    : `Diário de leitura: ${book.title}`;
  const parts = [header, book.author];
  if (summary.rating) {
    parts.push(`Avaliação: ${summary.rating}/5`);
  }
  if (summary.totalMemories > 0) {
    parts.push(
      `${summary.totalMemories} ${summary.totalMemories === 1 ? 'memória' : 'memórias'}`,
    );
  }
  return `${parts.join(' · ')} · Nookly`;
}

export function entryPreviewLabel(item: JournalShareTimelineItem): string {
  if (item.kind === 'note') return item.text;
  if (item.kind === 'completion') {
    return item.notes ? `Leitura concluída · ${item.notes}` : 'Leitura concluída';
  }
  if (item.endingPercent !== undefined) return `${item.title} (${item.endingPercent}%)`;
  return `${item.title} (${item.pagesRead} ${item.pagesRead === 1 ? 'pág.' : 'págs.'})`;
}
