import { addDays, type DateKey } from '../../lib/dates';
import { weekStart } from '../health/calc';
import type { Assessment, StudySession, Subject } from './types';

export { weekStart };

/** Minutos estudados por dia de uma semana (segunda a domingo). */
export function weekByDay(sessions: StudySession[], monday: DateKey): { date: DateKey; minutes: number }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(monday, i);
    return { date: d, minutes: sessions.filter((s) => s.date === d).reduce((a, s) => a + s.minutes, 0) };
  });
}

export function totalMinutes(sessions: StudySession[]): number {
  return sessions.reduce((a, s) => a + s.minutes, 0);
}

export function minutesBySubject(sessions: StudySession[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of sessions) m.set(s.subjectId ?? '', (m.get(s.subjectId ?? '') ?? 0) + s.minutes);
  return m;
}

/** 95 → "1h35"; 40 → "40 min" */
export function formatMinutes(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}

/**
 * Média de uma disciplina. Usa os pesos quando informados (peso vazio = 1)
 * e normaliza notas com escala diferente para 0–10.
 */
export function subjectAverage(assessments: Assessment[]): number | null {
  const graded = assessments.filter((a) => a.grade !== undefined && a.grade !== null);
  if (!graded.length) return null;
  let sum = 0;
  let weights = 0;
  for (const a of graded) {
    const w = a.weight && a.weight > 0 ? a.weight : 1;
    const scaled = a.maxGrade && a.maxGrade > 0 && a.maxGrade !== 10 ? (a.grade! / a.maxGrade) * 10 : a.grade!;
    sum += scaled * w;
    weights += w;
  }
  return Math.round((sum / weights) * 100) / 100;
}

/** Datas da revisão espaçada a partir de um estudo: 1, 7 e 30 dias depois. */
export function spacedReviewDates(from: DateKey, intervals: number[] = [1, 7, 30]): DateKey[] {
  return intervals.map((d) => addDays(from, d));
}

/** Aulas de um dia da semana, em ordem de horário. */
export function classesOn(subjects: Subject[], weekday: number) {
  return subjects
    .filter((s) => s.status === 'active')
    .flatMap((s) => s.schedule.filter((c) => c.weekday === weekday).map((c) => ({ subject: s, slot: c })))
    .sort((a, b) => a.slot.start.localeCompare(b.slot.start));
}

/** Duração de um horário de aula, em minutos ("08:00"–"09:40" → 100). */
export function slotMinutes(start: string, end: string): number {
  const [h1, m1] = start.split(':').map(Number);
  const [h2, m2] = end.split(':').map(Number);
  return Math.max(0, h2 * 60 + m2 - (h1 * 60 + m1));
}

/** Minutos decorridos desde um início (cronômetro). */
export function elapsedMinutes(startedAtIso: string, now = new Date()): number {
  return Math.max(0, Math.round((now.getTime() - new Date(startedAtIso).getTime()) / 60000));
}
