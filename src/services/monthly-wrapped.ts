import type { Book, ReadingSession } from '@/src/types/book';
import { localDateKey } from '@/src/utils/reading-days';
import {
  annualProgress,
  routineProgress,
  type AnnualGoal,
  type HabitCycle,
  type HabitGoal,
} from '@/src/utils/reading-goal';
import { getReadingNoteText, READING_NOTE_COLORS } from '@/src/utils/reading-note';
import { formatReadingDuration } from '@/src/utils/reading-session';
import { GENRES, STICKER_PACKS, type Genre } from '@/src/utils/sticker-rewards';

export type WrappedSlideId =
  | 'cover'
  | 'time-evolution'
  | 'consistency'
  | 'books'
  | 'memories-genres'
  | 'summary';

export type WrappedThemeId = 'cover' | 'sage' | 'terracotta' | 'paper' | 'night';

export type WrappedBookSummary = {
  book: Book;
  pagesInMonth: number;
  secondsInMonth: number;
  sessionsInMonth: number;
  completedInMonth: boolean;
  completionDate?: string;
  completionRating?: number;
  completionNotes?: string;
  progressPercent: number;
};

export type WrappedReadingStatus = {
  badge: string;
  title: string;
  phrase: string;
};

export type WrappedMarkpoint = {
  id: string;
  label: string;
  value: string;
};

export type WrappedCalendarDay = {
  date: string;
  dayNumber: number;
  /** Monday = 0 ... Sunday = 6 */
  weekdayIndex: number;
  pages: number;
  seconds: number;
  sessions: number;
  hasActivity: boolean;
  hasCompletion: boolean;
};

export type WrappedWeeklyBucket = {
  label: string;
  pages: number;
  seconds: number;
};

export type WrappedFeaturedMemory = {
  id: string;
  text: string;
  color: string;
  page?: number;
  stickerIds: string[];
  bookTitle: string;
  bookAuthor: string;
  isFavorite: boolean;
};

export type WrappedTopGenre = {
  id: Genre;
  label: string;
  bookCount: number;
  stickerId: string;
};

export type WrappedReaderPersona = {
  title: string;
  subtitle: string;
  icon: 'sunny-outline' | 'partly-sunny-outline' | 'moon-outline' | 'sparkles-outline' | 'flame-outline';
};

export type MonthlyWrappedData = {
  monthKey: string;
  monthName: string;
  shortMonth: string;
  year: string;
  fullLabel: string;
  hasActivity: boolean;

  // Activity
  totalSeconds: number;
  timedSeconds: number;
  manualSeconds: number;
  totalPages: number;
  sessionCount: number;
  pagesPerHour: number | null;
  pagesPerSession: number | null;
  activeDaysCount: number;
  daysInMonth: number;
  longestStreak: number;
  bestDay: {
    date: string;
    dayNumber: number;
    pages: number;
    seconds: number;
    sessions: number;
  } | null;
  weeklyBuckets: WrappedWeeklyBucket[];
  calendarDays: WrappedCalendarDay[];
  peakHour: number | null;
  persona: WrappedReaderPersona;
  readingStatus: WrappedReadingStatus;
  markpoints: WrappedMarkpoint[];

  // Evolution vs previous month
  previousMonthKey: string;
  previousMonthName: string;
  hasPreviousData: boolean;
  pagesDelta: number;
  pagesDeltaPercent: number | null;
  secondsDelta: number;
  secondsDeltaPercent: number | null;
  activeDaysDelta: number;
  paceDelta: number | null;
  evolutionHeadline: string;

  // Books & Progress
  books: WrappedBookSummary[];
  completedBooks: WrappedBookSummary[];
  inProgressBooks: WrappedBookSummary[];
  featuredBook: WrappedBookSummary | null;
  habitDaysReached: number | null;
  annualGoal: { completedInYear: number; target: number; year: number } | null;

  // Memories & Genres
  memoriesCount: number;
  featuredMemory: WrappedFeaturedMemory | null;
  topGenre: WrappedTopGenre | null;

  // Dynamic slide order
  slides: WrappedSlideId[];
};

export type MonthlyWrappedProfile = {
  name?: string;
  annualGoal?: AnnualGoal;
  habitGoal?: HabitGoal;
  habitHistory?: HabitCycle[];
};

export type MonthlyWrappedInput = {
  books: readonly Book[];
  sessions: readonly ReadingSession[];
  profile?: MonthlyWrappedProfile;
  readingDays?: readonly string[];
  legacyReadingDays?: readonly string[];
  readingHistoryVersion?: number;
};

const MONTH_KEY_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

const capitalize = (value: string) =>
  value ? value.charAt(0).toUpperCase() + value.slice(1) : value;

function positive(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

function sessionPages(session: ReadingSession): number {
  const { startingPage, endingPage, totalPages } = session;
  if (
    Number.isInteger(startingPage) &&
    Number.isInteger(endingPage) &&
    startingPage >= 0 &&
    endingPage <= totalPages
  ) {
    return positive(endingPage - startingPage);
  }
  return positive(session.pagesRead);
}

export function getCurrentMonthKey(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getPreviousMonthKey(now = new Date()): string {
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1, 12);
  const year = prev.getFullYear();
  const month = String(prev.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const match = MONTH_KEY_RE.exec(monthKey);
  if (!match) return monthKey;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const shifted = new Date(year, month + deltaMonths, 1, 12);
  return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, '0')}`;
}

export function isValidWrappedMonth(month: unknown, now = new Date()): month is string {
  if (typeof month !== 'string') return false;
  const match = MONTH_KEY_RE.exec(month);
  if (!match) return false;
  const year = Number(match[1]);
  if (year < 1900) return false;
  return month < getCurrentMonthKey(now);
}

export function formatWrappedMonthLabel(monthKey: string) {
  const match = MONTH_KEY_RE.exec(monthKey);
  if (!match) {
    return { monthName: monthKey, shortMonth: monthKey, year: '', fullLabel: monthKey };
  }
  const date = new Date(Number(match[1]), Number(match[2]) - 1, 15, 12);
  const rawMonth = new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(date);
  const rawShort = new Intl.DateTimeFormat('pt-BR', { month: 'short' })
    .format(date)
    .replace(/\.$/, '');
  const monthName = capitalize(rawMonth);
  const year = match[1];
  return {
    monthName,
    shortMonth: rawShort.toLowerCase(),
    year,
    fullLabel: `${monthName} ${year}`,
  };
}

function legacyDaysForInput(input: MonthlyWrappedInput): readonly string[] {
  return (input.readingHistoryVersion ?? 0) >= 1
    ? (input.legacyReadingDays ?? [])
    : (input.readingDays ?? []);
}

export function getAvailableWrappedMonths(
  input: MonthlyWrappedInput,
  now = new Date(),
): string[] {
  const currentMonth = getCurrentMonthKey(now);
  const months = new Set<string>();

  for (const session of input.sessions) {
    const pages = sessionPages(session);
    const seconds = positive(session.durationSeconds);
    if (pages === 0 && seconds === 0) continue;
    const key = session.readingDate.slice(0, 7);
    if (MONTH_KEY_RE.test(key) && key < currentMonth) months.add(key);
  }

  for (const book of input.books) {
    for (const completion of book.completions ?? []) {
      const key = completion.date.slice(0, 7);
      if (MONTH_KEY_RE.test(key) && key < currentMonth) months.add(key);
    }
    if (book.completedOn) {
      const key = book.completedOn.slice(0, 7);
      if (MONTH_KEY_RE.test(key) && key < currentMonth) months.add(key);
    }
    for (const entry of book.readingEntries ?? []) {
      const created = new Date(entry.createdAt);
      if (Number.isNaN(created.getTime())) continue;
      const key = localDateKey(created).slice(0, 7);
      if (MONTH_KEY_RE.test(key) && key < currentMonth) months.add(key);
    }
  }

  for (const day of legacyDaysForInput(input)) {
    if (typeof day !== 'string') continue;
    const key = day.slice(0, 7);
    if (MONTH_KEY_RE.test(key) && key < currentMonth) months.add(key);
  }

  return [...months].sort((a, b) => b.localeCompare(a));
}

function summarizeSessionsBasic(sessions: readonly ReadingSession[]) {
  let timedSeconds = 0;
  let manualSeconds = 0;
  let totalPages = 0;
  let pacePages = 0;
  let paceSeconds = 0;
  let sessionCount = 0;
  const activeDays = new Set<string>();
  const hours = Array<number>(24).fill(0);

  for (const session of sessions) {
    const pages = sessionPages(session);
    const seconds = positive(session.durationSeconds);
    if (!pages && !seconds) continue;
    sessionCount += 1;
    totalPages += pages;
    activeDays.add(session.readingDate);
    if (session.source === 'timer') {
      timedSeconds += seconds;
      const started = new Date(session.startedAt);
      const hour = started.getHours();
      if (!Number.isNaN(started.getTime()) && Number.isInteger(hour) && hour >= 0 && hour < 24) {
        hours[hour] += 1;
      }
    } else {
      manualSeconds += seconds;
    }
    if (pages > 0 && seconds > 0) {
      pacePages += pages;
      paceSeconds += seconds;
    }
  }

  const totalSeconds = timedSeconds + manualSeconds;
  return {
    timedSeconds,
    manualSeconds,
    totalSeconds,
    totalPages,
    sessionCount,
    activeDays,
    hours,
    pagesPerHour: paceSeconds > 0 ? (pacePages * 3600) / paceSeconds : null,
    pagesPerSession: sessionCount > 0 ? totalPages / sessionCount : null,
  };
}

function resolveReaderPersona(
  peakHour: number | null,
  longestStreak: number,
  activeDaysCount: number,
): WrappedReaderPersona {
  if (peakHour !== null) {
    if (peakHour >= 5 && peakHour < 12) {
      return {
        title: 'Leitor matinal',
        subtitle: `Seu horário favorito foi às ${peakHour}h`,
        icon: 'sunny-outline',
      };
    }
    if (peakHour >= 12 && peakHour < 18) {
      return {
        title: 'Leitor da tarde',
        subtitle: `Seu horário favorito foi às ${peakHour}h`,
        icon: 'partly-sunny-outline',
      };
    }
    if (peakHour >= 18 && peakHour < 23) {
      return {
        title: 'Leitor noturno',
        subtitle: `Seu horário favorito foi às ${peakHour}h`,
        icon: 'moon-outline',
      };
    }
    return {
      title: 'Coruja literária',
      subtitle: `Você leu mais por volta das ${peakHour}h`,
      icon: 'moon-outline',
    };
  }
  if (longestStreak >= 5) {
    return {
      title: 'Ritmo constante',
      subtitle: `${longestStreak} dias seguidos de leitura`,
      icon: 'flame-outline',
    };
  }
  return {
    title: activeDaysCount >= 12 ? 'Presença firme' : 'Leitura no seu tempo',
    subtitle: `${activeDaysCount} ${activeDaysCount === 1 ? 'dia ativo' : 'dias ativos'} no mês`,
    icon: 'sparkles-outline',
  };
}

function resolveMonthlyReadingStatus(params: {
  totalPages: number;
  totalSeconds: number;
  sessionCount: number;
  pagesPerHour: number | null;
  activeDaysCount: number;
  longestStreak: number;
  completedCount: number;
  memoriesCount: number;
  pagesDeltaPercent: number | null;
  peakHour: number | null;
  hasPreviousData: boolean;
}): { readingStatus: WrappedReadingStatus; markpoints: WrappedMarkpoint[] } {
  const {
    totalPages,
    totalSeconds,
    sessionCount,
    pagesPerHour,
    activeDaysCount,
    longestStreak,
    completedCount,
    memoriesCount,
    pagesDeltaPercent,
    peakHour,
    hasPreviousData,
  } = params;

  // Build unlocked milestone markpoints (covering all possible reading profiles)
  const markpoints: WrappedMarkpoint[] = [];

  if (totalPages >= 1000) {
    markpoints.push({ id: 'pages-1000', label: 'Volume', value: '1.000+ págs' });
  } else if (totalPages >= 500) {
    markpoints.push({ id: 'pages-500', label: 'Volume', value: '500+ págs' });
  } else if (totalPages >= 250) {
    markpoints.push({ id: 'pages-250', label: 'Volume', value: '250+ págs' });
  } else if (totalPages >= 100) {
    markpoints.push({ id: 'pages-100', label: 'Volume', value: '100+ págs' });
  } else if (totalPages > 0) {
    markpoints.push({ id: 'pages-any', label: 'Volume', value: `${totalPages} págs` });
  }

  if (totalSeconds >= 20 * 3600) {
    markpoints.push({ id: 'time-20h', label: 'Imersão', value: '20h+ lidas' });
  } else if (totalSeconds >= 10 * 3600) {
    markpoints.push({ id: 'time-10h', label: 'Imersão', value: '10h+ lidas' });
  } else if (totalSeconds >= 3 * 3600) {
    markpoints.push({ id: 'time-3h', label: 'Imersão', value: formatReadingDuration(totalSeconds) });
  }

  if (longestStreak >= 14) {
    markpoints.push({ id: 'streak-14', label: 'Sequência', value: `${longestStreak}d seguidos` });
  } else if (longestStreak >= 7) {
    markpoints.push({ id: 'streak-7', label: 'Sequência', value: `${longestStreak}d seguidos` });
  } else if (longestStreak >= 3) {
    markpoints.push({ id: 'streak-3', label: 'Sequência', value: `${longestStreak}d seguidos` });
  }

  if (completedCount >= 3) {
    markpoints.push({ id: 'done-3', label: 'Finais', value: `${completedCount} concluídos` });
  } else if (completedCount > 0) {
    markpoints.push({
      id: 'done-any',
      label: 'Conquista',
      value: completedCount === 1 ? '1 livro fechado' : `${completedCount} livros fechados`,
    });
  }

  if (pagesPerHour !== null) {
    if (pagesPerHour >= 45) {
      markpoints.push({ id: 'pace-fast', label: 'Ritmo', value: 'Veloz' });
    } else if (pagesPerHour >= 25) {
      markpoints.push({ id: 'pace-steady', label: 'Ritmo', value: `${Math.round(pagesPerHour)} pág/h` });
    } else {
      markpoints.push({ id: 'pace-calm', label: 'Ritmo', value: 'Contemplativo' });
    }
  }

  if (hasPreviousData && pagesDeltaPercent !== null && pagesDeltaPercent >= 25) {
    markpoints.push({ id: 'growth', label: 'Evolução', value: `+${pagesDeltaPercent}%` });
  }

  if (memoriesCount >= 3) {
    markpoints.push({ id: 'memories', label: 'Diário', value: `${memoriesCount} memórias` });
  } else if (memoriesCount > 0) {
    markpoints.push({
      id: 'memories-any',
      label: 'Diário',
      value: memoriesCount === 1 ? '1 memória' : `${memoriesCount} memórias`,
    });
  }

  if (markpoints.length === 0 && activeDaysCount > 0) {
    markpoints.push({
      id: 'days',
      label: 'Presença',
      value: activeDaysCount === 1 ? '1 dia ativo' : `${activeDaysCount} dias ativos`,
    });
  }

  // Primary Editorial Status Title & Personalized Literary Phrase (exhaustive tiers)
  let readingStatus: WrappedReadingStatus;

  if (totalPages >= 1000 || totalSeconds >= 25 * 3600) {
    readingStatus = {
      badge: 'MARCO DE MARATONA',
      title: 'Maratonista Literário',
      phrase: 'Você atravessou capítulos como quem viaja sem pressa de voltar. Um mês raro de imersão.',
    };
  } else if (longestStreak >= 14) {
    readingStatus = {
      badge: 'MARCO DE CONSTÂNCIA',
      title: 'Chama Inabalável',
      phrase: `${longestStreak} dias seguidos com um livro aberto — a leitura virou parte do seu dia.`,
    };
  } else if (hasPreviousData && pagesDeltaPercent !== null && pagesDeltaPercent >= 50 && totalPages >= 120) {
    readingStatus = {
      badge: 'MARCO DE EVOLUÇÃO',
      title: 'Salto de Leitura',
      phrase: `Você leu ${pagesDeltaPercent}% mais páginas do que no mês anterior e elevou seu ritmo.`,
    };
  } else if (totalPages >= 500 || completedCount >= 3) {
    readingStatus = {
      badge: 'MARCO DE VOLUME',
      title: 'Devorador de Capítulos',
      phrase: 'Histórias inteiras ganharam espaço na sua rotina e deixaram marcas na estante.',
    };
  } else if (longestStreak >= 7) {
    readingStatus = {
      badge: 'MARCO DE HÁBITO',
      title: 'Ritual de Leitura',
      phrase: 'Mais de uma semana seguida lendo: constância gentil vale mais do que pressa.',
    };
  } else if (pagesPerHour !== null && pagesPerHour >= 45 && totalPages >= 120) {
    readingStatus = {
      badge: 'MARCO DE RITMO',
      title: 'Folheando no Vento',
      phrase: 'Sessões concentradas e ritmo ágil — quando a trama prende, as páginas voam.',
    };
  } else if (pagesPerHour !== null && pagesPerHour < 22 && totalSeconds >= 3600) {
    readingStatus = {
      badge: 'MARCO DE IMERSÃO',
      title: 'Leitura Contemplativa',
      phrase: 'Você saboreou cada parágrafo no seu tempo, sem transformar leitura em corrida.',
    };
  } else if (totalPages >= 250 || totalSeconds >= 6 * 3600) {
    readingStatus = {
      badge: 'MARCO DE PRESENÇA',
      title: 'Em Pleno Embale',
      phrase: 'Um mês firme entre páginas, construindo história um capítulo após o outro.',
    };
  } else if (completedCount >= 2) {
    readingStatus = {
      badge: 'MARCO DE CONQUISTA',
      title: 'Dose Dupla',
      phrase: 'Dois livros fechados no mesmo mês e eternizados na sua estante.',
    };
  } else if (completedCount === 1 && totalPages === 0 && totalSeconds === 0) {
    readingStatus = {
      badge: 'MARCO DE CONQUISTA',
      title: 'Capítulo Fechado',
      phrase: 'Um livro levado até a última página já basta para tornar o mês memorável.',
    };
  } else if (memoriesCount >= 3) {
    readingStatus = {
      badge: 'MARCO EDITORIAL',
      title: 'Curador de Memórias',
      phrase: 'Mais do que ler, você guardou trechos e impressões que merecem ser relidos.',
    };
  } else if (peakHour !== null && (peakHour >= 22 || peakHour < 5)) {
    readingStatus = {
      badge: 'MARCO NOTURNO',
      title: 'Guardião da Madrugada',
      phrase: 'Quando a casa silenciou, seus livros ganharam voz.',
    };
  } else if (peakHour !== null && peakHour >= 5 && peakHour < 11) {
    readingStatus = {
      badge: 'MARCO MATINAL',
      title: 'Café e Primeiras Páginas',
      phrase: 'Começar o dia lendo deu um tom mais calmo para o mês inteiro.',
    };
  } else if (sessionCount >= 3 || activeDaysCount >= 4) {
    readingStatus = {
      badge: 'MARCO DE RITMO',
      title: 'Boa Companhia',
      phrase: 'Encontros frequentes com suas histórias, no ritmo certo da sua rotina.',
    };
  } else {
    readingStatus = {
      badge: 'MARCO INICIAL',
      title: 'Páginas de Respiro',
      phrase: 'Um mês mais calmo, mas com espaço reservado para voltar às suas histórias.',
    };
  }

  return { readingStatus, markpoints: markpoints.slice(0, 4) };
}

function stickerForGenre(genre: Genre): string {
  const pack = STICKER_PACKS.find((item) => item.genres.includes(genre));
  return pack?.stickers[0]?.id ?? 'estudo-encantado/book-with-clasp';
}

function buildEvolutionHeadline(
  hasPreviousData: boolean,
  previousMonthName: string,
  pagesDelta: number,
  pagesDeltaPercent: number | null,
  secondsDelta: number,
  activeDaysDelta: number,
): string {
  const prevLower = previousMonthName.toLowerCase();
  if (!hasPreviousData) {
    return 'Um novo capítulo ganhou ritmo neste mês.';
  }
  if (pagesDeltaPercent !== null && pagesDeltaPercent >= 10) {
    return `+${pagesDeltaPercent}% páginas em relação a ${prevLower}.`;
  }
  if (secondsDelta >= 1800) {
    return `+${formatReadingDuration(secondsDelta)} de leitura comparado a ${prevLower}.`;
  }
  if (activeDaysDelta >= 3) {
    return `+${activeDaysDelta} dias ativos a mais que em ${prevLower}.`;
  }
  if (pagesDelta >= 0 && secondsDelta >= 0) {
    return `Ritmo constante em relação a ${prevLower}.`;
  }
  return `Um mês mais tranquilo depois de ${prevLower}.`;
}

export function computeMonthlyWrapped(
  input: MonthlyWrappedInput,
  monthKey: string,
): MonthlyWrappedData {
  const match = MONTH_KEY_RE.exec(monthKey);
  const yearNum = match ? Number(match[1]) : new Date().getFullYear();
  const monthIdx = match ? Number(match[2]) - 1 : new Date().getMonth();
  const daysInMonth = new Date(yearNum, monthIdx + 1, 0).getDate();
  const prefix = `${monthKey}-`;

  const previousMonthKey = shiftMonthKey(monthKey, -1);
  const previousPrefix = `${previousMonthKey}-`;
  const labels = formatWrappedMonthLabel(monthKey);
  const prevLabels = formatWrappedMonthLabel(previousMonthKey);

  const monthSessions = input.sessions.filter(
    (session) =>
      session.readingDate.startsWith(prefix) &&
      (sessionPages(session) > 0 || positive(session.durationSeconds) > 0),
  );
  const prevSessions = input.sessions.filter(
    (session) =>
      session.readingDate.startsWith(previousPrefix) &&
      (sessionPages(session) > 0 || positive(session.durationSeconds) > 0),
  );

  const currentSummary = summarizeSessionsBasic(monthSessions);
  const prevSummary = summarizeSessionsBasic(prevSessions);

  const legacyDays = new Set(
    legacyDaysForInput(input).filter((day) => typeof day === 'string' && day.startsWith(prefix)),
  );
  const prevLegacyDays = new Set(
    legacyDaysForInput(input).filter(
      (day) => typeof day === 'string' && day.startsWith(previousPrefix),
    ),
  );

  // Per-day breakdown + completions
  const dayStats = new Map<
    string,
    { pages: number; seconds: number; sessions: number; hasCompletion: boolean }
  >();
  for (const session of monthSessions) {
    const existing = dayStats.get(session.readingDate) ?? {
      pages: 0,
      seconds: 0,
      sessions: 0,
      hasCompletion: false,
    };
    existing.pages += sessionPages(session);
    existing.seconds += positive(session.durationSeconds);
    existing.sessions += 1;
    dayStats.set(session.readingDate, existing);
  }

  const completionsByBookId = new Map<
    string,
    { date: string; rating?: number; notes?: string }
  >();
  for (const book of input.books) {
    const monthCompletions = (book.completions ?? []).filter((item) =>
      item.date.startsWith(prefix),
    );
    if (monthCompletions.length > 0) {
      const latest = monthCompletions[monthCompletions.length - 1];
      completionsByBookId.set(book.id, {
        date: latest.date,
        rating: latest.rating ?? book.rating,
        notes: latest.notes?.trim() || undefined,
      });
      for (const completion of monthCompletions) {
        const existing = dayStats.get(completion.date) ?? {
          pages: 0,
          seconds: 0,
          sessions: 0,
          hasCompletion: false,
        };
        existing.hasCompletion = true;
        dayStats.set(completion.date, existing);
      }
    } else if (book.completedOn?.startsWith(prefix)) {
      completionsByBookId.set(book.id, {
        date: book.completedOn,
        rating: book.rating,
      });
      const existing = dayStats.get(book.completedOn) ?? {
        pages: 0,
        seconds: 0,
        sessions: 0,
        hasCompletion: false,
      };
      existing.hasCompletion = true;
      dayStats.set(book.completedOn, existing);
    }
  }

  // Build calendar days & longest streak inside month
  const calendarDays: WrappedCalendarDay[] = [];
  let longestStreak = 0;
  let runningStreak = 0;
  let activeDaysCount = 0;
  let bestDay: MonthlyWrappedData['bestDay'] = null;

  for (let day = 1; day <= daysInMonth; day++) {
    const date = `${monthKey}-${String(day).padStart(2, '0')}`;
    const dObj = new Date(yearNum, monthIdx, day, 12);
    const weekdayIndex = (dObj.getDay() + 6) % 7;
    const stats = dayStats.get(date);
    const hasActivity = Boolean(stats || legacyDays.has(date));
    const pages = stats?.pages ?? 0;
    const seconds = stats?.seconds ?? 0;
    const sessions = stats?.sessions ?? 0;
    const hasCompletion = stats?.hasCompletion ?? false;

    if (hasActivity) {
      activeDaysCount += 1;
      runningStreak += 1;
      if (runningStreak > longestStreak) longestStreak = runningStreak;
    } else {
      runningStreak = 0;
    }

    if (
      (pages > 0 || seconds > 0) &&
      (!bestDay ||
        pages > bestDay.pages ||
        (pages === bestDay.pages && seconds > bestDay.seconds))
    ) {
      bestDay = { date, dayNumber: day, pages, seconds, sessions };
    }

    calendarDays.push({
      date,
      dayNumber: day,
      weekdayIndex,
      pages,
      seconds,
      sessions,
      hasActivity,
      hasCompletion,
    });
  }

  // Weekly buckets (4–5 crisp bands across the month)
  const weeklyBuckets: WrappedWeeklyBucket[] = [];
  for (let startDay = 1; startDay <= daysInMonth; startDay += 7) {
    const endDay = Math.min(daysInMonth, startDay + 6);
    let pages = 0;
    let seconds = 0;
    for (let day = startDay; day <= endDay; day++) {
      const entry = calendarDays[day - 1];
      pages += entry.pages;
      seconds += entry.seconds;
    }
    weeklyBuckets.push({
      label: startDay === endDay ? `${startDay}` : `${startDay}–${endDay}`,
      pages,
      seconds,
    });
  }

  // Peak hour & reader persona
  const maxHourCount = Math.max(...currentSummary.hours);
  const peakHour = maxHourCount > 0 ? currentSummary.hours.indexOf(maxHourCount) : null;
  const persona = resolveReaderPersona(peakHour, longestStreak, activeDaysCount);

  // Evolution vs previous month
  const prevActiveDays = new Set([...prevSummary.activeDays, ...prevLegacyDays]).size;
  const hasPreviousData =
    prevSummary.totalPages > 0 || prevSummary.totalSeconds > 0 || prevActiveDays > 0;
  const pagesDelta = currentSummary.totalPages - prevSummary.totalPages;
  const pagesDeltaPercent =
    prevSummary.totalPages > 0
      ? Math.round((pagesDelta / prevSummary.totalPages) * 100)
      : null;
  const secondsDelta = currentSummary.totalSeconds - prevSummary.totalSeconds;
  const secondsDeltaPercent =
    prevSummary.totalSeconds > 0
      ? Math.round((secondsDelta / prevSummary.totalSeconds) * 100)
      : null;
  const activeDaysDelta = activeDaysCount - prevActiveDays;
  const paceDelta =
    currentSummary.pagesPerHour !== null && prevSummary.pagesPerHour !== null
      ? Math.round(currentSummary.pagesPerHour - prevSummary.pagesPerHour)
      : null;
  const evolutionHeadline = buildEvolutionHeadline(
    hasPreviousData,
    prevLabels.monthName,
    pagesDelta,
    pagesDeltaPercent,
    secondsDelta,
    activeDaysDelta,
  );

  // Books aggregation
  const libraryById = new Map(input.books.map((book) => [book.id, book]));
  const bookMetrics = new Map<
    string,
    { pages: number; seconds: number; sessions: number }
  >();
  for (const session of monthSessions) {
    const existing = bookMetrics.get(session.bookId) ?? { pages: 0, seconds: 0, sessions: 0 };
    existing.pages += sessionPages(session);
    existing.seconds += positive(session.durationSeconds);
    existing.sessions += 1;
    bookMetrics.set(session.bookId, existing);
  }
  const bookIdsInMonth = new Set<string>([
    ...bookMetrics.keys(),
    ...completionsByBookId.keys(),
  ]);

  const books: WrappedBookSummary[] = [];
  for (const bookId of bookIdsInMonth) {
    const book = libraryById.get(bookId);
    if (!book) continue;
    const metrics = bookMetrics.get(bookId) ?? { pages: 0, seconds: 0, sessions: 0 };
    const completion = completionsByBookId.get(bookId);
    const completedInMonth = Boolean(completion);
    const progressPercent = completedInMonth
      ? 100
      : book.totalPages > 0
        ? Math.min(100, Math.round((book.currentPage / book.totalPages) * 100))
        : 0;
    books.push({
      book,
      pagesInMonth: metrics.pages,
      secondsInMonth: metrics.seconds,
      sessionsInMonth: metrics.sessions,
      completedInMonth,
      completionDate: completion?.date,
      completionRating: completion?.rating,
      completionNotes: completion?.notes,
      progressPercent,
    });
  }

  books.sort(
    (a, b) =>
      Number(b.completedInMonth) - Number(a.completedInMonth) ||
      b.pagesInMonth - a.pagesInMonth ||
      b.secondsInMonth - a.secondsInMonth,
  );

  const completedBooks = books.filter((item) => item.completedInMonth);
  const inProgressBooks = books.filter((item) => !item.completedInMonth);
  const featuredBook = books[0] ?? null;

  // Habit & Annual goals
  const monthEndDate = `${monthKey}-${String(daysInMonth).padStart(2, '0')}`;
  let habitDaysReached: number | null = null;
  if (input.profile?.habitGoal) {
    const routine = routineProgress(
      input.profile.habitGoal,
      input.profile.habitHistory ?? [],
      input.sessions,
      monthEndDate,
    );
    habitDaysReached = routine.reached.filter((day) => day.startsWith(prefix)).length;
  }

  let annualGoal: MonthlyWrappedData['annualGoal'] = null;
  if (input.profile?.annualGoal && input.profile.annualGoal.year === yearNum) {
    annualGoal = {
      completedInYear: annualProgress(input.books, yearNum),
      target: input.profile.annualGoal.target,
      year: yearNum,
    };
  }

  // Memories & Top Genre
  const monthMemories: WrappedFeaturedMemory[] = [];
  for (const book of input.books) {
    (book.readingEntries ?? []).forEach((entry, index) => {
      const created = new Date(entry.createdAt);
      if (Number.isNaN(created.getTime())) return;
      if (!localDateKey(created).startsWith(prefix)) return;
      const text = getReadingNoteText(entry).trim();
      if (!text) return;
      monthMemories.push({
        id: entry.id,
        text,
        color: entry.color ?? READING_NOTE_COLORS[index % READING_NOTE_COLORS.length],
        page: entry.page,
        stickerIds: entry.stickerIds ?? [],
        bookTitle: book.title,
        bookAuthor: book.author,
        isFavorite: Boolean(entry.isFavorite),
      });
    });
  }

  monthMemories.sort(
    (a, b) =>
      Number(b.isFavorite) - Number(a.isFavorite) ||
      Number(b.stickerIds.length > 0) - Number(a.stickerIds.length > 0) ||
      b.text.length - a.text.length,
  );
  const featuredMemory = monthMemories[0] ?? null;

  const genreCounts = new Map<Genre, number>();
  for (const item of books) {
    if (!item.book.genresConfirmed || !item.book.genres?.length) continue;
    for (const genre of item.book.genres) {
      genreCounts.set(genre, (genreCounts.get(genre) ?? 0) + 1);
    }
  }
  let topGenre: WrappedTopGenre | null = null;
  for (const [genre, count] of genreCounts.entries()) {
    if (!topGenre || count > topGenre.bookCount) {
      topGenre = {
        id: genre,
        label: GENRES[genre],
        bookCount: count,
        stickerId: stickerForGenre(genre),
      };
    }
  }

  const { readingStatus, markpoints } = resolveMonthlyReadingStatus({
    totalPages: currentSummary.totalPages,
    totalSeconds: currentSummary.totalSeconds,
    sessionCount: currentSummary.sessionCount,
    pagesPerHour: currentSummary.pagesPerHour,
    activeDaysCount,
    longestStreak,
    completedCount: completedBooks.length,
    memoriesCount: monthMemories.length,
    pagesDeltaPercent,
    peakHour,
    hasPreviousData,
  });

  const hasActivity =
    currentSummary.totalPages > 0 ||
    currentSummary.totalSeconds > 0 ||
    activeDaysCount > 0 ||
    books.length > 0 ||
    monthMemories.length > 0;

  const slides: WrappedSlideId[] = ['cover'];
  if (hasActivity) {
    slides.push('time-evolution');
  }
  if (activeDaysCount > 0) {
    slides.push('consistency');
  }
  if (books.length > 0) {
    slides.push('books');
  }
  if (monthMemories.length > 0 || topGenre) {
    slides.push('memories-genres');
  }
  slides.push('summary');

  return {
    monthKey,
    monthName: labels.monthName,
    shortMonth: labels.shortMonth,
    year: labels.year,
    fullLabel: labels.fullLabel,
    hasActivity,

    totalSeconds: currentSummary.totalSeconds,
    timedSeconds: currentSummary.timedSeconds,
    manualSeconds: currentSummary.manualSeconds,
    totalPages: currentSummary.totalPages,
    sessionCount: currentSummary.sessionCount,
    pagesPerHour: currentSummary.pagesPerHour,
    pagesPerSession: currentSummary.pagesPerSession,
    activeDaysCount,
    daysInMonth,
    longestStreak,
    bestDay,
    weeklyBuckets,
    calendarDays,
    peakHour,
    persona,
    readingStatus,
    markpoints,

    previousMonthKey,
    previousMonthName: prevLabels.monthName,
    hasPreviousData,
    pagesDelta,
    pagesDeltaPercent,
    secondsDelta,
    secondsDeltaPercent,
    activeDaysDelta,
    paceDelta,
    evolutionHeadline,

    books,
    completedBooks,
    inProgressBooks,
    featuredBook,
    habitDaysReached,
    annualGoal,

    memoriesCount: monthMemories.length,
    featuredMemory,
    topGenre,

    slides,
  };
}

export function formatWrappedShareMessage(
  wrapped: MonthlyWrappedData,
  readerName: string,
): string {
  const parts: string[] = [];
  if (wrapped.totalPages > 0) {
    parts.push(`${wrapped.totalPages.toLocaleString('pt-BR')} páginas`);
  }
  if (wrapped.totalSeconds > 0) {
    parts.push(formatReadingDuration(wrapped.totalSeconds));
  }
  if (wrapped.completedBooks.length > 0) {
    parts.push(
      `${wrapped.completedBooks.length} ${
        wrapped.completedBooks.length === 1 ? 'livro concluído' : 'livros concluídos'
      }`,
    );
  }
  const intro = readerName.trim()
    ? `Meu Wrapped de ${wrapped.fullLabel} no Nookly`
    : `Wrapped de ${wrapped.fullLabel} no Nookly`;
  return parts.length > 0 ? `${intro}: ${parts.join(' · ')}.` : `${intro}.`;
}

export type WrappedYearGroup = {
  year: string;
  months: string[];
};

export function groupWrappedMonthsByYear(months: readonly string[]): WrappedYearGroup[] {
  const unique = [...new Set(months.filter((month) => MONTH_KEY_RE.test(month)))].sort((a, b) =>
    b.localeCompare(a),
  );
  const groups = new Map<string, string[]>();
  for (const month of unique) {
    const year = month.slice(0, 4);
    const list = groups.get(year) ?? [];
    list.push(month);
    groups.set(year, list);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([year, yearMonths]) => ({ year, months: yearMonths }));
}

export const WRAPPED_DIALOG_SAFE_ROUTES = new Set([
  '/',
  '/(tabs)',
  '/books',
  '/diary',
  '/activity',
  '/profile',
]);

export type WrappedLaunchDialogInput = {
  isLoaded: boolean;
  previousMonthKey: string;
  hasPreviousMonthActivity: boolean;
  seenMonth?: string | null;
  dialogHandledMonth?: string | null;
  onboardingStatus: string;
  onboardingRewardPending?: boolean;
  completingBookId?: string;
  coverRewardBookId?: string;
  notificationHydrated: boolean;
  notificationInvitation?: 'unseen' | 'pending' | 'resolved';
  hasPendingDeepLink?: boolean;
  hasActiveTimer?: boolean;
  hasUnlockedCollection?: boolean;
  isOrganizingRoom?: boolean;
  hasOpenDialog?: boolean;
  isAuthLoading?: boolean;
  pathname: string;
};

export function shouldShowWrappedLaunchDialog(input: WrappedLaunchDialogInput): boolean {
  if (!input.isLoaded || !input.hasPreviousMonthActivity) return false;
  if (!MONTH_KEY_RE.test(input.previousMonthKey)) return false;
  if (input.seenMonth === input.previousMonthKey) return false;
  if (input.dialogHandledMonth === input.previousMonthKey) return false;
  if (input.onboardingStatus !== 'completed' && input.onboardingStatus !== 'skipped') return false;
  if (input.onboardingRewardPending || input.completingBookId || input.coverRewardBookId) return false;
  if (!input.notificationHydrated || input.notificationInvitation === 'pending') return false;
  if (
    input.hasPendingDeepLink ||
    input.hasActiveTimer ||
    input.hasUnlockedCollection ||
    input.isOrganizingRoom ||
    input.hasOpenDialog ||
    input.isAuthLoading
  ) {
    return false;
  }
  return WRAPPED_DIALOG_SAFE_ROUTES.has(input.pathname);
}
