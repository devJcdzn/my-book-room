import type { Book, ReadingSession } from '../types/book';
import { isReadingDate, localDateKey } from './reading-days';

export type ReadingPlan = {
  mode: 'deadline' | 'pace' | 'time';
  minutes?: number;
  deadline: string;
  days: number[];
  pace?: number;
  paused: boolean;
  referenceDate: string;
  referencePage: number;
};

export function validPlan(plan?: ReadingPlan): plan is ReadingPlan {
  return !!plan && isReadingDate(plan.deadline) && isReadingDate(plan.referenceDate)
    && Number.isInteger(plan.referencePage) && plan.referencePage >= 0 && typeof plan.paused === 'boolean'
    && Array.isArray(plan.days) && plan.days.length > 0 && new Set(plan.days).size === plan.days.length
    && plan.days.every(day => Number.isInteger(day) && day >= 0 && day <= 6)
    && (plan.mode === 'deadline' || (
      (plan.mode === 'pace' || (plan.mode === 'time' && Number.isInteger(plan.minutes) && Number(plan.minutes) > 0 && Number(plan.minutes) <= 1440))
      && Number.isInteger(plan.pace) && Number(plan.pace) > 0));
}

// Civil days, independent of daylight saving. Skip whole weeks for long plans.
const dayMs = 86400000;
function offsets(date: string, days: number[]) {
  const first = new Date(date).getUTCDay();
  return days.map(day => (day - first + 7) % 7).sort((a, b) => a - b);
}

export function projectedDeadline(today: string, days: number[], remaining: number, pace: number) {
  if (!days.length || !Number.isInteger(pace) || pace <= 0 || remaining <= 0) return '';
  const last = Math.ceil(remaining / pace) - 1;
  const offset = Math.floor(last / days.length) * 7 + offsets(today, days)[last % days.length];
  return new Date(Date.parse(today) + offset * dayMs).toISOString().slice(0, 10);
}

export function planProgress(plan: ReadingPlan, book: Pick<Book, 'currentPage' | 'totalPages'>, today: string) {
  const span = Math.max(0, (Date.parse(plan.deadline) - Date.parse(today)) / dayMs + 1);
  const dates = offsets(today, plan.days);
  const slots = Math.floor(span / 7) * dates.length + dates.filter(n => n < span % 7).length;
  const done = plan.referenceDate === today ? Math.max(0, book.currentPage - plan.referencePage) : 0;
  const remaining = Math.max(0, book.totalPages - book.currentPage);
  const start = remaining + done;
  const average = slots ? Math.ceil(start / slots) : 0;
  // Keep the chosen pace while on schedule, leaving a shorter last day.
  const pace = plan.mode === 'deadline' ? undefined : plan.pace;
  const target = pace && slots && Math.ceil(start / pace) === slots ? Math.min(start, pace) : average;
  const status = !remaining ? 'finished' : plan.paused ? 'paused' : !slots ? 'expired'
    : dates[0] !== 0 ? 'free' : done >= target ? 'reached' : 'today';
  return { status, target, done, remaining, slots };
}

export function withProgress(book: Book, currentPage: number, date: string, today = localDateKey(new Date())): Book {
  const plan = book.readingPlan;
  if (!plan || plan.paused || currentPage === book.currentPage) return { ...book, currentPage };
  const base = plan.referenceDate === today ? plan.referencePage : book.currentPage;
  const referencePage = date === today ? base : base + currentPage - book.currentPage;
  return { ...book, currentPage, readingPlan: { ...plan, referenceDate: today, referencePage: Math.min(currentPage, referencePage) } };
}

export function planFeedback(book?: Book, today = localDateKey(new Date())) {
  if (!book?.readingPlan) return;
  const { status, target, done } = planProgress(book.readingPlan, book, today);
  if (status !== 'today' && status !== 'reached') return;
  const gap = target - done;
  if (!gap) return 'Planejamento de hoje concluído!';
  if (gap < 0) return Math.abs(gap) === 1 ? 'Você adiantou uma página.' : `Você adiantou ${-gap} páginas.`;
  return gap === 1 ? 'Falta uma página para hoje.' : `Faltam ${gap} páginas para hoje.`;
}

export function secondsPerPage(sessions: readonly ReadingSession[], bookId: string) {
  let pages = 0, seconds = 0, ownPages = 0, ownSeconds = 0;
  for (const s of sessions) {
    if (s.source !== 'timer' || s.pagesRead <= 0 || s.durationSeconds <= 0) continue;
    pages += s.pagesRead;
    seconds += s.durationSeconds;
    if (s.bookId === bookId) {
      ownPages += s.pagesRead;
      ownSeconds += s.durationSeconds;
    }
  }
  if (ownPages >= 5 && ownSeconds >= 60) return ownSeconds / ownPages;
  return pages >= 5 && seconds >= 60 ? seconds / pages : undefined;
}

export function paceForMinutes(minutes: number, speed?: number) {
  return speed && minutes > 0 && minutes <= 1440 ? Math.floor(minutes * 60 / speed) : 0;
}

export function suggestedRhythms(sessions: readonly ReadingSession[], time: boolean) {
  const totals = new Map<string, number>();
  for (const session of sessions) {
    if (session.pagesRead <= 0 || (time && session.source !== 'timer')) continue;
    const value = time ? (session.durationSeconds ?? 0) / 60 : session.pagesRead;
    if (value > 0) totals.set(session.readingDate, (totals.get(session.readingDate) ?? 0) + value);
  }
  const sample = [...totals.keys()].sort().slice(-14).map(date => totals.get(date)!).sort((a,b) => a - b);
  if (!sample.length) return [];
  const middle = Math.floor(sample.length / 2);
  const median = (sample[middle] + sample[Math.floor((sample.length - 1) / 2)]) / 2;
  const usual = Math.max(2, Math.min(time ? 1439 : 99998, Math.round(median)));
  const delta = Math.max(1, Math.round(usual / 4));
  return [usual - delta, usual, Math.min(time ? 1440 : 99999, usual + delta)];
}

export function offsetDate(key: string, days: number) {
  return new Date(Date.parse(key) + days * dayMs).toISOString().slice(0, 10);
}

// Reserve today's unfinished pages before distributing the rest over future days.
export function planWeek(plan: ReadingPlan, today: string, remaining: number, index: number, currentPage = plan.referencePage) {
  const { slots, target, done, status } = planProgress(plan, { currentPage, totalPages: currentPage + remaining }, today);
  if (!slots || status === 'paused' || status === 'finished') return [];
  const dates = offsets(today, plan.days);
  const scheduled = dates[0] === 0;
  const due = scheduled ? Math.max(0, target - done) : 0;
  const future = slots - Number(scheduled);
  const rest = remaining - due;
  const pace = plan.mode !== 'deadline' && plan.pace && Math.ceil(rest / plan.pace) === future ? plan.pace : 0;
  const base = future ? Math.floor(rest / future) : 0;
  const through = (n: number) => {
    if (!n) return currentPage;
    const count = n - Number(scheduled);
    const extra = pace ? Math.min(rest, count * pace) : base * count + Math.min(count, future ? rest % future : 0);
    return currentPage + due + extra;
  };
  let count = Math.min(slots, index * dates.length);
  return Array.from({ length: 7 }, (_, day) => {
    const date = offsetDate(today, index * 7 + day);
    const before = through(count);
    if (date <= plan.deadline && dates.includes(day)) count++;
    return { date, pages: through(count) - before, page: through(count) };
  });
}
