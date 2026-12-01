import { db } from '../../db/db';
import { newId, nowIso } from '../../lib/ids';
import { todayKey, type DateKey } from '../../lib/dates';
import type { Intention, Novena, Practice, Prayer, ReligiousDate } from './types';

/* ============================== Orações ============================== */

export async function savePrayer(p: { id?: string; title: string; text: string; category?: string; favorite: boolean; personal: boolean }) {
  const now = nowIso();
  const clean = { title: p.title.trim(), text: p.text.trim(), category: p.category?.trim() || undefined, favorite: p.favorite, personal: p.personal, updatedAt: now };
  if (p.id) await db.prayers.update(p.id, clean);
  else await db.prayers.add({ ...clean, id: newId(), createdAt: now } satisfies Prayer);
}

export async function toggleFavorite(p: Prayer) {
  await db.prayers.update(p.id, { favorite: !p.favorite });
}

export async function deletePrayer(id: string) {
  await db.transaction('rw', db.prayers, db.novenas, db.practices, async () => {
    await db.prayers.delete(id);
    await db.novenas.filter((n) => n.prayerId === id).modify({ prayerId: undefined });
    await db.practices.filter((n) => n.prayerId === id).modify({ prayerId: undefined });
  });
}

/* ============================== Novenas ============================== */

export async function saveNovena(n: { id?: string; title: string; intention?: string; totalDays: number; startDate: DateKey; prayerId?: string; notes?: string }) {
  const clean = {
    title: n.title.trim(),
    intention: n.intention?.trim() || undefined,
    totalDays: Math.max(1, Math.min(60, Math.round(n.totalDays))),
    startDate: n.startDate,
    prayerId: n.prayerId || undefined,
    notes: n.notes?.trim() || undefined,
  };
  if (n.id) await db.novenas.update(n.id, clean);
  else await db.novenas.add({ ...clean, id: newId(), done: [], status: 'active', createdAt: nowIso() } satisfies Novena);
}

/**
 * Marca o próximo dia da novena como rezado (gravado imediatamente no
 * banco — o progresso nunca se perde ao fechar o aplicativo).
 */
export async function markNovenaDay(id: string, date: DateKey = todayKey()): Promise<{ day: number; completed: boolean } | null> {
  return db.transaction('rw', db.novenas, async () => {
    const n = await db.novenas.get(id);
    if (!n || n.status !== 'active') return null;
    const doneDays = new Set(n.done.map((d) => d.day));
    let next = 0;
    for (let i = 1; i <= n.totalDays; i++) {
      if (!doneDays.has(i)) {
        next = i;
        break;
      }
    }
    if (!next) return null;
    const done = [...n.done, { day: next, date }];
    const completed = done.length >= n.totalDays;
    await db.novenas.update(id, { done, ...(completed ? { status: 'completed', completedAt: date } : {}) });
    return { day: next, completed };
  });
}

/** Desfaz o último dia marcado. */
export async function undoNovenaDay(id: string) {
  await db.transaction('rw', db.novenas, async () => {
    const n = await db.novenas.get(id);
    if (!n || !n.done.length) return;
    const lastDay = Math.max(...n.done.map((d) => d.day));
    await db.novenas.update(id, { done: n.done.filter((d) => d.day !== lastDay), status: 'active', completedAt: undefined });
  });
}

export async function setNovenaStatus(id: string, status: Novena['status']) {
  await db.novenas.update(id, { status, completedAt: status === 'completed' ? todayKey() : undefined });
}

export async function deleteNovena(id: string) {
  await db.novenas.delete(id);
}

/* ============================== Práticas / terços ============================== */

export async function savePractice(p: Omit<Practice, 'id' | 'createdAt'> & { id?: string }) {
  const clean = {
    date: p.date,
    time: p.time || undefined,
    kind: p.kind,
    mysteries: p.kind === 'terco' ? p.mysteries : undefined,
    prayerId: p.prayerId || undefined,
    intentionId: p.intentionId || undefined,
    notes: p.notes?.trim() || undefined,
  };
  if (p.id) await db.practices.update(p.id, clean);
  else await db.practices.add({ ...clean, id: newId(), createdAt: nowIso() });
}

export async function deletePractice(id: string) {
  await db.practices.delete(id);
}

/* ============================== Intenções ============================== */

export async function saveIntention(i: { id?: string; forWhom: string; kind: Intention['kind']; text?: string }) {
  const clean = { forWhom: i.forWhom.trim(), kind: i.kind, text: i.text?.trim() || undefined };
  if (i.id) await db.intentions.update(i.id, clean);
  else await db.intentions.add({ ...clean, id: newId(), status: 'open', createdAt: nowIso() } satisfies Intention);
}

export async function setIntentionStatus(id: string, status: Intention['status'], answerNote?: string) {
  await db.intentions.update(id, {
    status,
    answeredAt: status === 'answered' ? todayKey() : undefined,
    answerNote: status === 'answered' ? answerNote?.trim() || undefined : undefined,
  });
}

export async function deleteIntention(id: string) {
  await db.transaction('rw', db.intentions, db.practices, async () => {
    await db.intentions.delete(id);
    await db.practices.filter((p) => p.intentionId === id).modify({ intentionId: undefined });
  });
}

/* ============================== Agradecimentos ============================== */

export async function addGratitude(text: string, date: DateKey = todayKey()) {
  await db.gratitude.add({ id: newId(), date, text: text.trim(), createdAt: nowIso() });
}

export async function updateGratitude(id: string, text: string, date: DateKey) {
  await db.gratitude.update(id, { text: text.trim(), date });
}

export async function deleteGratitude(id: string) {
  await db.gratitude.delete(id);
}

/* ============================== Diário espiritual ============================== */

export async function saveSpiritualEntry(e: { id?: string; date: DateKey; title?: string; text: string }) {
  const now = nowIso();
  const clean = { date: e.date, title: e.title?.trim() || undefined, text: e.text.trim(), updatedAt: now };
  if (e.id) await db.spiritualJournal.update(e.id, clean);
  else await db.spiritualJournal.add({ ...clean, id: newId(), createdAt: now });
}

export async function deleteSpiritualEntry(id: string) {
  await db.spiritualJournal.delete(id);
}

/* ============================== Datas religiosas ============================== */

export async function saveReligiousDate(r: { id?: string; title: string; date: DateKey; yearly: boolean; notes?: string }) {
  const clean = { title: r.title.trim(), date: r.date, yearly: r.yearly, notes: r.notes?.trim() || undefined };
  if (r.id) await db.religiousDates.update(r.id, clean);
  else await db.religiousDates.add({ ...clean, id: newId(), createdAt: nowIso() } satisfies ReligiousDate);
}

export async function deleteReligiousDate(id: string) {
  await db.religiousDates.delete(id);
}

/** Ocorrência de uma data pessoal num ano (respeita "repete todo ano"). */
export function occurrenceIn(r: ReligiousDate, year: number): DateKey | null {
  if (!r.yearly) return r.date.startsWith(String(year)) ? r.date : null;
  const md = r.date.slice(5);
  if (md === '02-29' && !(year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0))) return `${year}-02-28`;
  return `${year}-${md}`;
}
