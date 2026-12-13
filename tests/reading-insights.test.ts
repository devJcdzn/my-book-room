import assert from 'node:assert/strict';
import test from 'node:test';

import type { Book, ReadingSession } from '../src/types/book';
import {
  estimateRemainingReadingSeconds,
  getCompletedBooksSummary,
  getGenreBreakdown,
  getReadingInsights,
  getReadingStreaks,
  getReliablePagesPerHour,
  getWeekdayDistribution,
} from '../src/utils/reading-insights';
import { annualProgress, habitProgress, normalizeReadingGoal, routineProgress } from "../src/utils/reading-goal";

function session(date: string, bookId = 'book'): ReadingSession {
  return {
    id: `${date}:${bookId}`, bookId, bookTitle: bookId, bookAuthor: '', coverColor: '#483326',
    source: 'manual', readingDate: date, createdAt: `${date}T12:00:00Z`, name: 'Leitura',
    totalPages: 100, startingPage: 0, endingPage: 20, pagesRead: 20, durationSeconds: 1800,
  };
}

test('navegar para um mês anterior isola as sessões e agrupa as capas por dia', () => {
  const now = new Date(2026, 2, 10, 12);
  const sessions = [
    session('2026-01-31'), session('2026-02-28'), session('2026-02-28', 'outro'),
    session('2026-03-01'), session('2026-03-11'),
  ];
  const february = getReadingInsights(sessions, 'month', now, -1);
  assert.equal(february.days.length, 28);
  assert.equal(february.byDay.get('2026-02-28')?.length, 2);
  assert.equal(february.current.totalPages, 40);
  assert.equal(february.previous.totalPages, 20);
  assert.equal(february.buckets.at(-1)?.pagesPerHour, 40);
  assert.equal(getReadingInsights(sessions, 'year', now).buckets[2].totalPages, 20);
  const week = getReadingInsights(sessions, 'week', now, -2);
  assert.equal(week.days.length, 7);
  assert.equal(week.byDay.get('2026-02-28')?.length, 2);
});

test('meta de hábito soma sessões e conta cada dia atingido apenas uma vez', () => {
  const today = '2026-03-10';
  const sessions = [session('2026-03-08'), session('2026-03-09'), session(today), session(today, 'outro')];
  for (const [unit, target] of [['minutes', 30], ['pages', 20], ['sessions', 1]] as const) {
    const goal = { type: 'habit', target, unit, days: 5, startedOn: '2026-03-09' } as const;
    assert.equal(habitProgress(goal, [], today).value, 0);
    assert.equal(habitProgress(goal, [sessions[2]], today).value, target);
    assert.deepEqual(habitProgress(goal, sessions, today), {
      value: target * 2, reached: ['2026-03-09', today], week: 2,
    });
  }
});

test('meta anual conta livros distintos e migra configurações anteriores', () => {
  const now = new Date(2026, 2, 10, 12);
  assert.deepEqual(normalizeReadingGoal({ readingGoal: 24 }, now), { type: 'annual', target: 24, year: 2026 });
  assert.deepEqual(normalizeReadingGoal({ readingGoal: 0.5, readingGoalUnit: 'hours' }, now), {
    type: 'habit', unit: 'minutes', target: 30, days: 7, startedOn: '2026-03-10',
  });
  const books = [{ id: 'a', completedOn: '2026-01-01', completions: [{ id: 'one', date: '2026-02-01' }] }];
  assert.equal(annualProgress(books, 2026), 1);
  assert.equal(annualProgress(books, 2027), 0);
});

test('alterar o hábito preserva os dias atingidos sob o alvo anterior e recalcula após excluir uma sessão', () => {
  const goal = { type: 'habit', unit: 'pages', target: 30, days: 3, startedOn: '2026-03-11' } as const;
  const old = { ...goal, target: 20, startedOn: '2026-03-09', endedOn: goal.startedOn };
  const sessions = [session('2026-03-10'), session('2026-03-11'), session('2026-03-11', 'outro')];
  const progress = routineProgress(goal, [old], sessions, '2026-03-11');
  assert.equal(progress.value, 40);
  assert.deepEqual(progress.reached, ['2026-03-10', '2026-03-11']);
  assert.equal(progress.week, 2);
  assert.equal(routineProgress(goal, [old], sessions.slice(0, 2), '2026-03-11').week, 1);
  assert.equal(routineProgress(goal, [old], sessions, '2026-03-16').week, 0);
});

test('atalho pula períodos vazios e encontra a leitura anterior na mesma escala', () => {
  const now = new Date(2027, 0, 11, 12);
  const sessions = [session('2026-12-27'), session('2026-10-01'), session('2027-01-12')];
  for (const period of ['week', 'month', 'year'] as const) {
    const { lastOffset, lastReading } = getReadingInsights(sessions, period, now);
    assert.equal(lastReading, '2026-12-27');
    assert.equal(lastOffset, period === 'week' ? -3 : -1);
    assert.ok(getReadingInsights(sessions, period, now, lastOffset).byDay.has(lastReading));
    assert.equal(getReadingInsights([], period, now).lastOffset, undefined);
  }
});

test('velocidade confiável ignora sessões curtíssimas e evita previsões irreais', () => {
  assert.equal(getReliablePagesPerHour(2, 26), null);
  assert.equal(getReliablePagesPerHour(100, 120), null); // 3000 pág/h fora da faixa realista
  assert.equal(getReliablePagesPerHour(20, 1800), 40);

  const book: Pick<Book, 'id' | 'currentPage' | 'totalPages'> = { id: 'b1', currentPage: 5, totalPages: 400 };
  const tinySession: ReadingSession = { ...session('2026-11-27', 'b1'), endingPage: 2, pagesRead: 2, durationSeconds: 26 };
  assert.equal(estimateRemainingReadingSeconds(book, [tinySession]), null);

  const realSession: ReadingSession = { ...session('2026-11-27', 'b1'), endingPage: 20, pagesRead: 20, durationSeconds: 1800 };
  const estimate = estimateRemainingReadingSeconds(book, [realSession]);
  assert.ok(estimate !== null && Math.round(estimate) === Math.round((395 / 40) * 3600));
});

test('gêneros, sequências, distribuição semanal e conclusões calculam insights consistentes', () => {
  const books: Book[] = [
    {
      id: 'b1', source: 'manual', title: 'Fantasia 1', author: 'A', coverColor: '#536149',
      totalPages: 300, currentPage: 300, status: 'completed', genres: ['fantasy', 'adventure'],
      completions: [{ id: 'c1', date: '2026-11-15', rating: 5 }],
    },
    {
      id: 'b2', source: 'manual', title: 'Fantasia 2', author: 'B', coverColor: '#536149',
      totalPages: 250, currentPage: 120, status: 'reading', genres: ['fantasy'],
    },
    {
      id: 'b3', source: 'manual', title: 'Quero ler', author: 'C', coverColor: '#536149',
      totalPages: 200, currentPage: 0, status: 'want-to-read', genres: ['romance'],
    },
  ];
  const sessions = [
    session('2026-11-10', 'b2'),
    session('2026-11-11', 'b2'),
    session('2026-11-12', 'b2'),
    session('2026-11-26', 'b2'),
    session('2026-11-27', 'b2'),
  ];

  const allGenres = getGenreBreakdown(books, sessions, 'all');
  assert.equal(allGenres.categorizedBooks, 2);
  assert.equal(allGenres.items[0]?.id, 'fantasy');
  assert.equal(allGenres.items[0]?.count, 2);
  assert.equal(allGenres.items[1]?.id, 'adventure');

  const periodGenres = getGenreBreakdown(books, sessions, 'period', '2026-11-01', '2026-12-01');
  assert.equal(periodGenres.categorizedBooks, 2);

  const streaks = getReadingStreaks(sessions, '2026-11-27');
  assert.equal(streaks.currentStreak, 2);
  assert.equal(streaks.bestStreak, 3);

  const weekday = getWeekdayDistribution(sessions);
  assert.equal(weekday.counts.reduce((sum, n) => sum + n, 0), 5);
  assert.ok(weekday.peakIndex >= 0);

  const completed = getCompletedBooksSummary(books, '2026-11-01', '2026-12-01');
  assert.equal(completed.completedCount, 1);
  assert.equal(completed.averageRating, 5);
});
