import { describe, expect, it } from 'vitest';
import { parseDecimal } from '../src/lib/numbers';
import {
  addDays,
  bodyDiff,
  calorieBalance,
  currentStreak,
  dailySeries,
  dayTotals,
  entryKcal,
  goalFor,
  seriesStats,
  weekStart,
  weeklyFrequency,
  workoutStats,
} from '../src/modules/health/calc';
import type { BodyRecord, MealEntry, Workout } from '../src/modules/health/types';

const NOW = '2026-12-01T10:00:00.000Z';
const entry = (date: string, meal: MealEntry['meal'], kcal: number): MealEntry => ({
  id: `${date}-${meal}-${kcal}`,
  date,
  meal,
  name: 'x',
  portion: '1 porção',
  quantity: 1,
  kcalPerPortion: kcal,
  kcal,
  createdAt: NOW,
});

describe('números', () => {
  it('lê decimais com vírgula', () => {
    expect(parseDecimal('72,4')).toBe(72.4);
    expect(parseDecimal('0.5')).toBe(0.5);
    expect(parseDecimal('1.250')).toBe(1250);
    expect(parseDecimal('1,5')).toBe(1.5);
    expect(parseDecimal('abc')).toBeNull();
    expect(parseDecimal('')).toBeNull();
  });
});

describe('calorias', () => {
  it('multiplica porções e arredonda', () => {
    expect(entryKcal(1.5, 133)).toBe(200);
    expect(entryKcal(0.5, 75)).toBe(38);
  });

  it('soma por refeição', () => {
    const t = dayTotals([entry('2026-12-01', 'breakfast', 300), entry('2026-12-01', 'lunch', 650), entry('2026-12-01', 'lunch', 120)]);
    expect(t.total).toBe(1070);
    expect(t.byMeal.lunch).toBe(770);
    expect(t.byMeal.dinner).toBe(0);
  });

  it('restante = meta − consumido, sem esconder o excesso', () => {
    expect(calorieBalance(1800, 1500)).toEqual({ remaining: 300, over: false, excess: 0 });
    expect(calorieBalance(1800, 2050)).toEqual({ remaining: -250, over: true, excess: 250 });
    expect(calorieBalance(1800, 1800).over).toBe(false);
  });

  it('usa a meta vigente em cada data', () => {
    const goals = [
      { id: 'a', from: '2026-11-01', kcal: 2000 },
      { id: 'b', from: '2026-12-01', kcal: 1800 },
    ];
    expect(goalFor(goals, '2026-10-31')).toBeNull();
    expect(goalFor(goals, '2026-11-30')).toBe(2000);
    expect(goalFor(goals, '2026-12-15')).toBe(1800);
  });

  it('série diária e estatísticas consideram só dias com registro', () => {
    const goals = [{ id: 'g', from: '2026-01-01', kcal: 1800 }];
    const pts = dailySeries(
      [entry('2026-12-01', 'lunch', 1700), entry('2026-12-03', 'lunch', 2000)],
      goals,
      '2026-12-01',
      '2026-12-04',
    );
    expect(pts.map((p) => p.kcal)).toEqual([1700, 0, 2000, 0]);
    expect(seriesStats(pts)).toEqual({ daysLogged: 2, average: 1850, withinGoal: 1, overGoal: 1 });
  });
});

describe('treinos', () => {
  const w = (date: string, min?: number): Workout => ({ id: date + min, date, type: 'Musculação', durationMin: min, exercises: [], createdAt: NOW });

  it('estatísticas', () => {
    expect(workoutStats([w('2026-12-01', 60), w('2026-12-01', 30), w('2026-12-02')])).toEqual({ count: 3, days: 2, minutes: 90 });
  });

  it('sequência de dias', () => {
    expect(currentStreak(['2026-11-29', '2026-11-30', '2026-12-01'], '2026-12-01')).toBe(3);
    expect(currentStreak(['2026-11-29', '2026-11-30'], '2026-12-01')).toBe(2);
    expect(currentStreak(['2026-11-28'], '2026-12-01')).toBe(0);
  });

  it('semana começa na segunda', () => {
    expect(weekStart('2026-12-01')).toBe('2026-11-30'); // terça → segunda
    expect(weekStart('2026-12-06')).toBe('2026-11-30'); // domingo
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('frequência semanal', () => {
    const f = weeklyFrequency(['2026-11-30', '2026-12-01', '2026-12-01', '2026-11-25'], '2026-12-01', 2);
    expect(f).toEqual([
      { week: '2026-11-23', days: 1 },
      { week: '2026-11-30', days: 2 },
    ]);
  });
});

describe('corpo', () => {
  it('diferença entre registros', () => {
    const a: BodyRecord = { id: 'a', date: '2026-10-01', weightKg: 70.2, bodyFatPct: 28, measures: { cintura: 78, quadril: 100 }, createdAt: NOW };
    const b: BodyRecord = { id: 'b', date: '2026-12-01', weightKg: 68.9, measures: { cintura: 75.5 }, createdAt: NOW };
    expect(bodyDiff(a, b)).toEqual({ weightKg: -1.3, cintura: -2.5 });
  });
});
