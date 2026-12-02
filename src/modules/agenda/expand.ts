/**
 * Expansão de itens recorrentes num intervalo de datas (funções puras,
 * testadas em tests/agenda.test.ts).
 */
import { addDays, dayDiff, type DateKey } from '../../lib/dates';
import type { AgendaEvent } from './types';

const weekdayOf = (d: DateKey) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))).getUTCDay();

/** Todas as datas entre from e to (inclusive). */
export function eachDay(from: DateKey, to: DateKey): DateKey[] {
  const out: DateKey[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Datas em que um evento aparece no intervalo (vários dias e repetição anual). */
export function eventOccurrences(e: Pick<AgendaEvent, 'date' | 'endDate' | 'yearly'>, from: DateKey, to: DateKey): DateKey[] {
  const span = e.endDate && e.endDate > e.date ? dayDiff(e.endDate, e.date) : 0;
  const starts: DateKey[] = [];
  if (e.yearly) {
    for (let y = Number(from.slice(0, 4)) - 1; y <= Number(to.slice(0, 4)); y++) {
      if (y < Number(e.date.slice(0, 4))) continue;
      let md = e.date.slice(5);
      if (md === '02-29' && !(y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0))) md = '02-28';
      starts.push(`${y}-${md}`);
    }
  } else {
    starts.push(e.date);
  }
  const out: DateKey[] = [];
  for (const s of starts) {
    for (let i = 0; i <= span; i++) {
      const d = addDays(s, i);
      if (d >= from && d <= to) out.push(d);
    }
  }
  return out;
}

/** Datas no intervalo que caem num dia da semana (0 = domingo). */
export function weekdayDates(weekday: number, from: DateKey, to: DateKey): DateKey[] {
  return eachDay(from, to).filter((d) => weekdayOf(d) === weekday);
}

/** Dias previstos de uma novena ainda não rezados, a partir de hoje. */
export function novenaPlannedDates(
  n: { startDate: DateKey; totalDays: number; done: { day: number }[] },
  from: DateKey,
  to: DateKey,
  today: DateKey,
): { date: DateKey; day: number }[] {
  const done = new Set(n.done.map((d) => d.day));
  const out: { date: DateKey; day: number }[] = [];
  // Dias ainda pendentes são distribuídos a partir de hoje (ou do início, se for futuro).
  let cursor = n.startDate > today ? n.startDate : today;
  for (let day = 1; day <= n.totalDays; day++) {
    if (done.has(day)) continue;
    if (cursor >= from && cursor <= to) out.push({ date: cursor, day });
    cursor = addDays(cursor, 1);
  }
  return out;
}

/** Grade do mês para o calendário: semanas de segunda a domingo. */
export function monthGrid(month: string): DateKey[][] {
  const first = `${month}-01`;
  const startOffset = (weekdayOf(first) + 6) % 7;
  let d = addDays(first, -startOffset);
  const weeks: DateKey[][] = [];
  do {
    const week: DateKey[] = [];
    for (let i = 0; i < 7; i++) {
      week.push(d);
      d = addDays(d, 1);
    }
    weeks.push(week);
  } while (d.slice(0, 7) === month);
  return weeks;
}
