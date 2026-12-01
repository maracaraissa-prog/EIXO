/**
 * Cálculos de Saúde (puros, testados em tests/health.test.ts).
 */
import { addMonths, dateInMonth, dayDiff, monthOf, type DateKey } from '../../lib/dates';
import type { BodyRecord, CalorieGoal, MealEntry, MealSlot, Workout } from './types';

/** Calorias de um item = porções × kcal por porção, arredondado. */
export function entryKcal(quantity: number, kcalPerPortion: number): number {
  return Math.round(quantity * kcalPerPortion);
}

export interface DayTotals {
  total: number;
  byMeal: Record<MealSlot, number>;
  count: number;
}

export function dayTotals(entries: MealEntry[]): DayTotals {
  const byMeal: Record<MealSlot, number> = { breakfast: 0, lunch: 0, snack: 0, dinner: 0 };
  let total = 0;
  for (const e of entries) {
    byMeal[e.meal] += e.kcal;
    total += e.kcal;
  }
  return { total, byMeal, count: entries.length };
}

/** Meta válida numa data: a mais recente com início até aquela data. */
export function goalFor(goals: CalorieGoal[], date: DateKey): number | null {
  let best: CalorieGoal | null = null;
  for (const g of goals) {
    if (g.from <= date && (!best || g.from > best.from)) best = g;
  }
  return best ? best.kcal : null;
}

export interface Balance {
  /** meta − consumido (negativo = acima da meta). */
  remaining: number;
  over: boolean;
  /** Quanto passou da meta (0 se não passou). */
  excess: number;
}

/** Calorias restantes = meta diária − calorias consumidas. Nunca esconde o excesso. */
export function calorieBalance(goal: number, consumed: number): Balance {
  const remaining = goal - consumed;
  return { remaining, over: remaining < 0, excess: remaining < 0 ? -remaining : 0 };
}

export interface DayPoint {
  date: DateKey;
  kcal: number;
  goal: number | null;
  logged: boolean;
}

/** Série diária entre duas datas (inclusive), com a meta de cada dia. */
export function dailySeries(entries: MealEntry[], goals: CalorieGoal[], from: DateKey, to: DateKey): DayPoint[] {
  const sums = new Map<DateKey, number>();
  const logged = new Set<DateKey>();
  for (const e of entries) {
    if (e.date < from || e.date > to) continue;
    sums.set(e.date, (sums.get(e.date) ?? 0) + e.kcal);
    logged.add(e.date);
  }
  const out: DayPoint[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    out.push({ date: d, kcal: sums.get(d) ?? 0, goal: goalFor(goals, d), logged: logged.has(d) });
  }
  return out;
}

export interface SeriesStats {
  daysLogged: number;
  average: number | null;
  withinGoal: number;
  overGoal: number;
}

/** Média e aderência considerando só os dias com registro. */
export function seriesStats(points: DayPoint[]): SeriesStats {
  const logged = points.filter((p) => p.logged);
  const withGoal = logged.filter((p) => p.goal !== null);
  return {
    daysLogged: logged.length,
    average: logged.length ? Math.round(logged.reduce((a, p) => a + p.kcal, 0) / logged.length) : null,
    withinGoal: withGoal.filter((p) => p.kcal <= p.goal!).length,
    overGoal: withGoal.filter((p) => p.kcal > p.goal!).length,
  };
}

/* ------------------------------ Treinos ------------------------------ */

export interface WorkoutStats {
  count: number;
  days: number;
  minutes: number;
}

export function workoutStats(workouts: Workout[]): WorkoutStats {
  return {
    count: workouts.length,
    days: new Set(workouts.map((w) => w.date)).size,
    minutes: workouts.reduce((a, w) => a + (w.durationMin ?? 0), 0),
  };
}

/** Dias seguidos com treino, terminando hoje (ou ontem, se ainda não treinou hoje). */
export function currentStreak(dates: DateKey[], today: DateKey): number {
  const set = new Set(dates);
  let d = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

/** Semana (segunda a domingo) de uma data: retorna a segunda-feira. */
export function weekStart(date: DateKey): DateKey {
  const [y, m, d] = date.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = domingo
  return addDays(date, -((dow + 6) % 7));
}

/** Quantidade de dias com treino por semana, nas últimas N semanas. */
export function weeklyFrequency(dates: DateKey[], today: DateKey, weeks = 8): { week: DateKey; days: number }[] {
  const uniq = new Set(dates);
  const start = weekStart(today);
  const out: { week: DateKey; days: number }[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const w = addDays(start, -7 * i);
    let n = 0;
    for (let k = 0; k < 7; k++) if (uniq.has(addDays(w, k))) n++;
    out.push({ week: w, days: n });
  }
  return out;
}

/* ------------------------------ Corpo ------------------------------ */

/** Diferença entre dois registros para cada métrica presente em ambos. */
export function bodyDiff(a: BodyRecord, b: BodyRecord): Record<string, number> {
  const out: Record<string, number> = {};
  if (a.weightKg !== undefined && b.weightKg !== undefined) out.weightKg = round1(b.weightKg - a.weightKg);
  if (a.bodyFatPct !== undefined && b.bodyFatPct !== undefined) out.bodyFatPct = round1(b.bodyFatPct - a.bodyFatPct);
  for (const [k, v] of Object.entries(b.measures)) {
    const prev = a.measures[k as keyof typeof a.measures];
    if (v !== undefined && prev !== undefined) out[k] = round1(v - prev);
  }
  return out;
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/* ------------------------------ Datas ------------------------------ */

export function addDays(date: DateKey, delta: number): DateKey {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + delta));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

/** Primeiro e último dia do mês de uma data. */
export function monthRange(date: DateKey): [DateKey, DateKey] {
  const m = monthOf(date);
  return [`${m}-01`, dateInMonth(m, 31)];
}

export { dayDiff, addMonths };
