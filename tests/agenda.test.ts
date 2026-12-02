import { describe, expect, it } from 'vitest';
import { eventOccurrences, monthGrid, novenaPlannedDates, weekdayDates } from '../src/modules/agenda/expand';
import { projectProgress } from '../src/modules/projects/calc';

describe('agenda', () => {
  it('evento simples e de vários dias', () => {
    expect(eventOccurrences({ date: '2026-12-10', yearly: false }, '2026-12-01', '2026-12-31')).toEqual(['2026-12-10']);
    expect(eventOccurrences({ date: '2026-11-30', endDate: '2026-12-02', yearly: false }, '2026-12-01', '2026-12-31')).toEqual(['2026-12-01', '2026-12-02']);
  });

  it('data importante que se repete todo ano', () => {
    expect(eventOccurrences({ date: '1990-12-25', yearly: true }, '2026-12-01', '2027-01-31')).toEqual(['2026-12-25']);
    expect(eventOccurrences({ date: '2028-02-29', yearly: true }, '2029-02-01', '2029-02-28')).toEqual(['2029-02-28']);
    expect(eventOccurrences({ date: '2027-05-01', yearly: true }, '2026-05-01', '2026-05-31')).toEqual([]);
  });

  it('dias da semana (aulas)', () => {
    expect(weekdayDates(3, '2026-11-30', '2026-12-13')).toEqual(['2026-12-02', '2026-12-09']);
  });

  it('dias previstos da novena a partir de hoje', () => {
    const n = { startDate: '2026-11-29', totalDays: 9, done: [{ day: 1 }, { day: 2 }] };
    const plan = novenaPlannedDates(n, '2026-12-01', '2026-12-31', '2026-12-02');
    expect(plan[0]).toEqual({ date: '2026-12-02', day: 3 });
    expect(plan[plan.length - 1]).toEqual({ date: '2026-12-08', day: 9 });
  });

  it('grade do mês começa na segunda', () => {
    const g = monthGrid('2026-12');
    expect(g[0][0]).toBe('2026-11-30');
    expect(g[g.length - 1][6]).toBe('2027-01-03');
    expect(g).toHaveLength(5);
  });
});

describe('projetos', () => {
  it('progresso pelas tarefas', () => {
    expect(projectProgress([])).toBe(0);
    expect(projectProgress([{ done: true }, { done: false }, { done: true }, { done: true }])).toBe(75);
  });
});
