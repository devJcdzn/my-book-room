import type { Book, ReadingSession } from '@/src/types/book';
import { isReadingDate, localDateKey } from './reading-days';

export type HabitUnit = 'minutes' | 'pages' | 'sessions';
export type ReadingGoal = { type: 'annual'; target: number; year: number }
  | { type: 'habit'; target: number; unit: HabitUnit; days: 3 | 5 | 7; startedOn: string };

export const goalUnits = {
  minutes: ['minuto', 'minutos'],
  pages: ['página', 'páginas'],
  sessions: ['sessão', 'sessões'],
} as const;

export function normalizeReadingGoal(profile: { goal?: ReadingGoal; readingGoal?: number; readingGoalUnit?: string }, now = new Date()): ReadingGoal | undefined {
  const unit = profile.readingGoalUnit === 'hours' ? 'minutes' : profile.readingGoalUnit;
  const target = profile.readingGoalUnit === 'hours' && profile.readingGoal && profile.readingGoal > 0 ? Math.max(1, Math.round(profile.readingGoal * 60)) : profile.readingGoal;
  const goal = profile.goal ?? (target && (unit
    ? { type: 'habit', target, unit, days: 7, startedOn: localDateKey(now) }
    : { type: 'annual', target, year: now.getFullYear() }));
  if (!goal || !Number.isInteger(goal.target) || goal.target < 1) return;
  if (goal.type === 'annual' && goal.target <= 999 && Number.isInteger(goal.year) && goal.year >= 1900 && goal.year <= 9999) return goal;
  if (goal.type === 'habit' && Object.hasOwn(goalUnits, goal.unit) && [3, 5, 7].includes(goal.days)
    && goal.target <= (goal.unit === 'minutes' ? 1440 : 999) && isReadingDate(goal.startedOn)) return goal as ReadingGoal;
}

export function habitProgress(goal: Extract<ReadingGoal, { type: 'habit' }>, sessions: readonly ReadingSession[], today: string) {
  const totals = new Map<string, number>();
  for (const session of sessions) {
    const day = session.readingDate;
    if (day < goal.startedOn || day > today) continue;
    const pages = Math.max(0, session.endingPage - session.startingPage);
    const seconds = Math.max(0, session.durationSeconds ?? 0);
    const value = goal.unit === 'minutes' ? seconds : goal.unit === 'pages' ? pages : Number(pages > 0 || seconds > 0);
    totals.set(day, (totals.get(day) ?? 0) + value);
  }
  const divisor = goal.unit === 'minutes' ? 60 : 1;
  const reached = [...totals].filter(([, value]) => value >= goal.target * divisor).map(([day]) => day).sort();
  const monday = new Date(today + 'T12:00:00');
  monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
  return { value: Math.floor((totals.get(today) ?? 0) / divisor), reached, week: reached.filter(day => day >= localDateKey(monday)).length };
}

export function annualCompletedBooks<T extends Pick<Book, 'id' | 'completedOn' | 'completions'>>(
  books: readonly T[],
  year: number,
): T[] {
  const prefix = year + '-';
  const seen = new Set<string>();
  return books.filter(book => {
    if (seen.has(book.id)) return false;
    const matched = book.completedOn?.startsWith(prefix)
      || book.completions?.some(item => item.date.startsWith(prefix));
    if (!matched) return false;
    seen.add(book.id);
    return true;
  });
}

export function annualProgress(books: readonly Pick<Book, 'id' | 'completedOn' | 'completions'>[], year: number) {
  return annualCompletedBooks(books, year).length;
}

export function readingGoalReached(goal: ReadingGoal | undefined, before: readonly ReadingSession[], after: readonly ReadingSession[], date: string) {
  const today = localDateKey(new Date());
  return goal?.type === 'habit' && date === today
    && habitProgress(goal, before, today).value < goal.target
    && habitProgress(goal, after, today).value >= goal.target;
}

export type AnnualGoal = Extract<ReadingGoal, { type: 'annual' }>;
export type HabitGoal = Extract<ReadingGoal, { type: 'habit' }>;
export type HabitCycle = HabitGoal & { endedOn: string };

export function routineProgress(goal: HabitGoal, history: readonly HabitCycle[], sessions: readonly ReadingSession[], today: string) {
  const current = habitProgress(goal, sessions, today);
  const reached = new Set(current.reached);
  for (const cycle of history) {
    for (const day of habitProgress(cycle, sessions.filter(session => session.readingDate < cycle.endedOn), today).reached) reached.add(day);
  }
  const monday = new Date(today + 'T12:00:00');
  monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
  const weekStart = localDateKey(monday);
  return { ...current, reached: [...reached].sort(), week: [...reached].filter(day => day >= weekStart).length, monday };
}

export function goalSessionFeedback(profile: { habitGoal?: HabitGoal; habitHistory?: HabitCycle[] },
  before: readonly ReadingSession[], after: readonly ReadingSession[], date: string, hasPlus: boolean) {
  const goal = profile.habitGoal;
  if (!hasPlus || !goal || !readingGoalReached(goal, before, after, date)) return 'Leitura salva';
  const history = profile.habitHistory ?? [];
  return routineProgress(goal, history, before, date).week < goal.days && routineProgress(goal, history, after, date).week >= goal.days
    ? 'Meta semanal alcançada' : 'Meta diária alcançada';
}
