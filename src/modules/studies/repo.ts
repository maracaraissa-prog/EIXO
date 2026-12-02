import { db } from '../../db/db';
import { newId, nowIso } from '../../lib/ids';
import { todayKey, type DateKey } from '../../lib/dates';
import { getSetting, setSetting } from '../../services/settings';
import { elapsedMinutes, spacedReviewDates } from './calc';
import type { Assessment, ClassSlot, Course, Material, StudyNote, Subject } from './types';

const t = (s?: string) => s?.trim() || undefined;

/* ============================== Graduação ============================== */

export async function saveCourse(c: Omit<Course, 'id' | 'createdAt'> & { id?: string }) {
  const clean = { ...c, name: c.name.trim(), institution: t(c.institution), modality: t(c.modality), notes: t(c.notes), expectedEnd: c.expectedEnd || undefined };
  if (c.id) await db.courses.update(c.id, clean);
  else await db.courses.add({ ...clean, id: newId(), createdAt: nowIso() });
}

export async function deleteCourse(id: string) {
  await db.transaction('rw', db.courses, db.subjects, async () => {
    await db.courses.delete(id);
    await db.subjects.where('courseId').equals(id).modify({ courseId: undefined });
  });
}

/* ============================== Disciplinas ============================== */

export async function saveSubject(s: Omit<Subject, 'id' | 'createdAt'> & { id?: string }) {
  const schedule: ClassSlot[] = s.schedule.filter((c) => c.start && c.end).map((c) => ({ ...c, room: t(c.room) }));
  const clean = { ...s, name: s.name.trim(), professor: t(s.professor), notes: t(s.notes), courseId: s.courseId || undefined, schedule };
  if (s.id) await db.subjects.update(s.id, clean);
  else await db.subjects.add({ ...clean, id: newId(), createdAt: nowIso() });
}

/** Exclui a disciplina; sessões, provas, anotações e materiais continuam, sem o vínculo. */
export async function deleteSubject(id: string) {
  await db.transaction('rw', [db.subjects, db.studySessions, db.assessments, db.reviews, db.studyNotes, db.materials], async () => {
    await db.subjects.delete(id);
    for (const name of ['studySessions', 'assessments', 'reviews', 'studyNotes', 'materials']) {
      await db.table(name).where('subjectId').equals(id).modify({ subjectId: undefined });
    }
  });
}

/* ============================== Sessões ============================== */

export async function saveSession(
  s: { id?: string; date: DateKey; minutes: number; subjectId?: string; topic?: string; notes?: string },
  scheduleReviews = false,
): Promise<string> {
  const clean = { date: s.date, minutes: Math.max(1, Math.round(s.minutes)), subjectId: s.subjectId || undefined, topic: t(s.topic), notes: t(s.notes) };
  if (s.id) {
    await db.studySessions.update(s.id, clean);
    return s.id;
  }
  const id = newId();
  await db.transaction('rw', db.studySessions, db.reviews, async () => {
    await db.studySessions.add({ ...clean, id, createdAt: nowIso() });
    if (scheduleReviews && clean.topic) {
      await db.reviews.bulkAdd(
        spacedReviewDates(s.date).map((d) => ({ id: newId(), subjectId: clean.subjectId, topic: clean.topic!, dueDate: d, done: false, sessionId: id, createdAt: nowIso() })),
      );
    }
  });
  return id;
}

export async function deleteSession(id: string) {
  await db.studySessions.delete(id);
}

/* ---------- Cronômetro (persistente: continua contando mesmo se fechar o app) ---------- */

export const TIMER_KEY = 'studies.timer';
export interface TimerState {
  startedAt: string;
  subjectId?: string;
}

export async function startTimer(subjectId?: string) {
  await setSetting(TIMER_KEY, { startedAt: nowIso(), subjectId } satisfies TimerState);
}

export async function cancelTimer() {
  await setSetting(TIMER_KEY, null);
}

/** Para o cronômetro e devolve os minutos (a sessão é salva pelo formulário). */
export async function stopTimer(): Promise<{ minutes: number; subjectId?: string; date: DateKey } | null> {
  const st = await getSetting<TimerState | null>(TIMER_KEY, null);
  if (!st) return null;
  await setSetting(TIMER_KEY, null);
  return { minutes: Math.max(1, elapsedMinutes(st.startedAt)), subjectId: st.subjectId, date: todayKey(new Date(st.startedAt)) };
}

export const WEEKLY_GOAL_KEY = 'studies.weeklyGoalMin';

/* ============================== Provas e trabalhos ============================== */

export async function saveAssessment(a: Omit<Assessment, 'id' | 'createdAt'> & { id?: string }) {
  const clean = { ...a, title: a.title.trim(), notes: t(a.notes), subjectId: a.subjectId || undefined, time: a.time || undefined };
  if (a.id) await db.assessments.update(a.id, clean);
  else await db.assessments.add({ ...clean, id: newId(), createdAt: nowIso() });
}

export async function deleteAssessment(id: string) {
  await db.assessments.delete(id);
}

/* ============================== Revisões ============================== */

export async function addReview(r: { subjectId?: string; topic: string; dueDate: DateKey }) {
  await db.reviews.add({ id: newId(), subjectId: r.subjectId || undefined, topic: r.topic.trim(), dueDate: r.dueDate, done: false, createdAt: nowIso() });
}

export async function toggleReview(id: string, done: boolean) {
  await db.reviews.update(id, { done, doneAt: done ? todayKey() : undefined });
}

export async function deleteReview(id: string) {
  await db.reviews.delete(id);
}

/* ============================== Anotações e materiais ============================== */

export async function saveNote(n: { id?: string; subjectId?: string; title: string; text: string }) {
  const now = nowIso();
  const clean = { subjectId: n.subjectId || undefined, title: n.title.trim(), text: n.text, updatedAt: now };
  if (n.id) await db.studyNotes.update(n.id, clean);
  else await db.studyNotes.add({ ...clean, id: newId(), createdAt: now } satisfies StudyNote);
}

export async function deleteNote(id: string) {
  await db.studyNotes.delete(id);
}

/** Aceita "site.com" e completa com https:// */
export function normalizeUrl(u?: string): string | undefined {
  const s = u?.trim();
  if (!s) return undefined;
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
}

export async function saveMaterial(m: Omit<Material, 'id' | 'createdAt'> & { id?: string }) {
  const clean = { ...m, title: m.title.trim(), url: normalizeUrl(m.url), notes: t(m.notes), subjectId: m.subjectId || undefined };
  if (m.id) await db.materials.update(m.id, clean);
  else await db.materials.add({ ...clean, id: newId(), createdAt: nowIso() });
}

export async function deleteMaterial(id: string) {
  await db.materials.delete(id);
}
