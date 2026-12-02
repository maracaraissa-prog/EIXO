import { describe, expect, it } from 'vitest';
import { classesOn, elapsedMinutes, formatMinutes, minutesBySubject, slotMinutes, spacedReviewDates, subjectAverage, weekByDay } from '../src/modules/studies/calc';
import type { Assessment, StudySession, Subject } from '../src/modules/studies/types';

const NOW = '2026-12-01T10:00:00.000Z';
const s = (date: string, minutes: number, subjectId?: string): StudySession => ({ id: date + minutes, date, minutes, subjectId, createdAt: NOW });

describe('horas de estudo', () => {
  it('semana por dia e por disciplina', () => {
    const list = [s('2026-11-30', 60, 'a'), s('2026-12-01', 30, 'a'), s('2026-12-01', 45, 'b'), s('2026-12-08', 90, 'a')];
    expect(weekByDay(list, '2026-11-30').map((d) => d.minutes)).toEqual([60, 75, 0, 0, 0, 0, 0]);
    expect(minutesBySubject(list).get('a')).toBe(180);
  });

  it('formata minutos', () => {
    expect(formatMinutes(40)).toBe('40 min');
    expect(formatMinutes(60)).toBe('1h');
    expect(formatMinutes(95)).toBe('1h35');
  });

  it('cronômetro', () => {
    expect(elapsedMinutes('2026-12-01T10:00:00.000Z', new Date('2026-12-01T11:25:20.000Z'))).toBe(85);
  });
});

describe('notas', () => {
  const a = (grade: number | undefined, weight?: number, maxGrade?: number): Assessment => ({
    id: String(Math.random()),
    title: 'x',
    kind: 'prova',
    date: '2026-12-01',
    grade,
    weight,
    maxGrade,
    status: 'done',
    createdAt: NOW,
  });

  it('média simples e ponderada', () => {
    expect(subjectAverage([a(8), a(6)])).toBe(7);
    expect(subjectAverage([a(8, 2), a(5, 1)])).toBe(7);
    expect(subjectAverage([a(undefined), a(9)])).toBe(9);
    expect(subjectAverage([])).toBeNull();
  });

  it('converte notas de outra escala para 0–10', () => {
    expect(subjectAverage([a(80, 1, 100), a(6)])).toBe(7);
  });
});

describe('cronograma e revisões', () => {
  it('revisão espaçada em 1, 7 e 30 dias', () => {
    expect(spacedReviewDates('2026-12-01')).toEqual(['2026-12-02', '2026-12-08', '2026-12-31']);
  });

  it('aulas do dia em ordem de horário', () => {
    const subj = (name: string, schedule: Subject['schedule'], status: Subject['status'] = 'active'): Subject => ({ id: name, name, schedule, status, createdAt: NOW });
    const list = [
      subj('B', [{ weekday: 1, start: '10:00', end: '11:40' }]),
      subj('A', [{ weekday: 1, start: '08:00', end: '09:40' }, { weekday: 3, start: '08:00', end: '09:40' }]),
      subj('C', [{ weekday: 1, start: '07:00', end: '08:00' }], 'done'),
    ];
    expect(classesOn(list, 1).map((c) => c.subject.name)).toEqual(['A', 'B']);
    expect(slotMinutes('08:00', '09:40')).toBe(100);
  });
});
