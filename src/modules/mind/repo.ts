import { db as defaultDb, type EixoDB } from '../../db/db';
import { newId, nowIso } from '../../lib/ids';
import { addDays, todayKey, type DateKey, type MonthKey } from '../../lib/dates';
import type { Achievement, Commitment, Horizon, LifeGoal, MonthPlan, MonthPriority, Reflection, ReflectionKind, Season } from './types';

let db: EixoDB = defaultDb;
/** Apenas para testes automáticos. */
export function __setDb(d: EixoDB) {
  db = d;
}

/* ============================== Temporadas ============================== */

export type SeasonInput = Partial<Omit<Season, 'id' | 'status' | 'createdAt' | 'updatedAt'>> & { name: string; startDate: DateKey };

const emptySeason = {
  feeling: '',
  happening: '',
  priorities: '',
  objectives: '',
  toConquer: '',
  toChange: '',
  toLeaveBehind: '',
  habits: [] as string[],
  letter: '',
};

export async function getActiveSeason(): Promise<Season | undefined> {
  return db.seasons.where('status').equals('active').first();
}

/**
 * Começa uma temporada. Se já houver uma ativa, ela é encerrada no dia
 * anterior ao início da nova — nada do que foi escrito nela é perdido.
 */
export async function startSeason(input: SeasonInput): Promise<string> {
  const now = nowIso();
  const id = newId();
  await db.transaction('rw', db.seasons, async () => {
    const actives = await db.seasons.where('status').equals('active').toArray();
    for (const a of actives) {
      const end = addDays(input.startDate, -1);
      await db.seasons.update(a.id, { status: 'closed', endDate: end < a.startDate ? a.startDate : end, updatedAt: now });
    }
    await db.seasons.add({
      ...emptySeason,
      ...input,
      name: input.name.trim(),
      habits: (input.habits ?? []).map((h) => h.trim()).filter(Boolean),
      id,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });
  });
  return id;
}

export async function updateSeason(id: string, patch: Partial<Omit<Season, 'id' | 'createdAt'>>) {
  await db.seasons.update(id, {
    ...patch,
    ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
    ...(patch.habits ? { habits: patch.habits.map((h) => h.trim()).filter(Boolean) } : {}),
    updatedAt: nowIso(),
  });
}

/** Encerra a temporada, guardando a reflexão final. Todo o conteúdo é preservado. */
export async function closeSeason(id: string, endDate: DateKey, reflection?: string) {
  await db.seasons.update(id, { status: 'closed', endDate, closingReflection: reflection?.trim() || undefined, updatedAt: nowIso() });
}

/** Reabre uma temporada encerrada por engano (só se não houver outra ativa). */
export async function reopenSeason(id: string): Promise<boolean> {
  return db.transaction('rw', db.seasons, async () => {
    if (await db.seasons.where('status').equals('active').count()) return false;
    await db.seasons.update(id, { status: 'active', endDate: undefined, updatedAt: nowIso() });
    return true;
  });
}

export async function deleteSeason(id: string) {
  await db.transaction('rw', [db.seasons, db.lifeGoals, db.achievements, db.reflections], async () => {
    await db.seasons.delete(id);
    // Os registros ligados continuam existindo, apenas sem vínculo.
    await db.lifeGoals.where('seasonId').equals(id).modify({ seasonId: undefined });
    await db.achievements.where('seasonId').equals(id).modify({ seasonId: undefined });
    await db.reflections.where('seasonId').equals(id).modify({ seasonId: undefined });
  });
}

async function activeSeasonId(): Promise<string | undefined> {
  return (await getActiveSeason())?.id;
}

/* ============================== Objetivos ============================== */

export interface GoalInput {
  id?: string;
  title: string;
  description?: string;
  horizon: Horizon;
  area?: string;
  dueDate?: DateKey;
}

export async function saveLifeGoal(g: GoalInput) {
  const clean = {
    title: g.title.trim(),
    description: g.description?.trim() || undefined,
    horizon: g.horizon,
    area: g.area?.trim() || undefined,
    dueDate: g.dueDate || undefined,
  };
  if (g.id) await db.lifeGoals.update(g.id, clean);
  else await db.lifeGoals.add({ ...clean, id: newId(), status: 'active', seasonId: await activeSeasonId(), createdAt: nowIso() });
}

export async function setGoalStatus(id: string, status: LifeGoal['status']) {
  await db.lifeGoals.update(id, { status, doneAt: status === 'done' ? todayKey() : undefined });
}

export async function deleteLifeGoal(id: string) {
  await db.lifeGoals.delete(id);
}

/* ============================== Planejamento mensal ============================== */

export function emptyPlan(month: MonthKey): MonthPlan {
  return { id: month, focus: '', priorities: [], notes: '', review: '', updatedAt: nowIso() };
}

export async function updateMonthPlan(month: MonthKey, patch: Partial<Omit<MonthPlan, 'id'>>) {
  await db.transaction('rw', db.monthPlans, async () => {
    const current = (await db.monthPlans.get(month)) ?? emptyPlan(month);
    await db.monthPlans.put({ ...current, ...patch, id: month, updatedAt: nowIso() });
  });
}

export async function addPriority(month: MonthKey, text: string) {
  await db.transaction('rw', db.monthPlans, async () => {
    const current = (await db.monthPlans.get(month)) ?? emptyPlan(month);
    const p: MonthPriority = { id: newId(), text: text.trim(), done: false };
    await db.monthPlans.put({ ...current, priorities: [...current.priorities, p], updatedAt: nowIso() });
  });
}

export async function updatePriorities(month: MonthKey, fn: (list: MonthPriority[]) => MonthPriority[]) {
  await db.transaction('rw', db.monthPlans, async () => {
    const current = (await db.monthPlans.get(month)) ?? emptyPlan(month);
    await db.monthPlans.put({ ...current, priorities: fn(current.priorities), updatedAt: nowIso() });
  });
}

/* ============================== Compromissos ============================== */

export async function saveCommitment(c: Omit<Commitment, 'id' | 'createdAt' | 'done'> & { id?: string; done?: boolean }) {
  const clean = { title: c.title.trim(), date: c.date, time: c.time || undefined, notes: c.notes?.trim() || undefined, done: c.done ?? false };
  if (c.id) await db.commitments.update(c.id, clean);
  else await db.commitments.add({ ...clean, id: newId(), createdAt: nowIso() });
}

export async function toggleCommitment(id: string, done: boolean) {
  await db.commitments.update(id, { done });
}

export async function deleteCommitment(id: string) {
  await db.commitments.delete(id);
}

/* ============================== Conquistas ============================== */

export async function addAchievement(a: { id?: string; title: string; date: DateKey; description?: string }) {
  const clean = { title: a.title.trim(), date: a.date, description: a.description?.trim() || undefined };
  if (a.id) await db.achievements.update(a.id, clean);
  else await db.achievements.add({ ...clean, id: newId(), seasonId: await seasonOn(a.date), createdAt: nowIso() } satisfies Achievement);
}

export async function deleteAchievement(id: string) {
  await db.achievements.delete(id);
}

/** Temporada vigente numa data (ativa ou encerrada que cubra a data). */
async function seasonOn(date: DateKey): Promise<string | undefined> {
  const all = await db.seasons.toArray();
  return all.find((s) => s.startDate <= date && (!s.endDate || s.endDate >= date))?.id;
}

/* ============================== Reflexões ============================== */

export async function saveReflection(r: { id?: string; date: DateKey; kind: ReflectionKind; title?: string; text: string }) {
  const now = nowIso();
  const clean = { date: r.date, kind: r.kind, title: r.title?.trim() || undefined, text: r.text.trim(), updatedAt: now };
  if (r.id) await db.reflections.update(r.id, clean);
  else await db.reflections.add({ ...clean, id: newId(), seasonId: await seasonOn(r.date), createdAt: now } satisfies Reflection);
}

export async function deleteReflection(id: string) {
  await db.reflections.delete(id);
}
