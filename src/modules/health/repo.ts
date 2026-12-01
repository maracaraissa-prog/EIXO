import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { newId, nowIso } from '../../lib/ids';
import type { DateKey } from '../../lib/dates';
import { deletePhotosOf } from '../../services/photos';
import { entryKcal, goalFor } from './calc';
import type { BodyRecord, Food, MealEntry, MealSlot, Workout, WorkoutExercise } from './types';

/* ============================== Alimentos ============================== */

export interface FoodInput {
  id?: string;
  name: string;
  portion: string;
  kcal: number;
  verified: boolean;
  notes?: string;
}

export async function saveFood(f: FoodInput): Promise<Food> {
  const now = nowIso();
  const clean = { name: f.name.trim(), portion: f.portion.trim(), kcal: Math.round(f.kcal), verified: f.verified, notes: f.notes?.trim() || undefined };
  if (f.id) {
    await db.healthFoods.update(f.id, { ...clean, updatedAt: now });
    return (await db.healthFoods.get(f.id))!;
  }
  const food: Food = { ...clean, id: newId(), createdAt: now, updatedAt: now };
  await db.healthFoods.add(food);
  return food;
}

/** Exclui do catálogo; se já foi usado, só arquiva (as refeições guardam cópia dos valores). */
export async function deleteOrArchiveFood(id: string): Promise<'deleted' | 'archived'> {
  const used = await db.healthMeals.where('foodId').equals(id).count();
  if (used) {
    await db.healthFoods.update(id, { archived: true });
    return 'archived';
  }
  await db.healthFoods.delete(id);
  return 'deleted';
}

/* ============================== Refeições ============================== */

export interface EntryInput {
  id?: string;
  date: DateKey;
  meal: MealSlot;
  foodId?: string;
  name: string;
  portion: string;
  quantity: number;
  kcalPerPortion: number;
  notes?: string;
}

export async function saveMealEntry(e: EntryInput): Promise<void> {
  const row: MealEntry = {
    id: e.id ?? newId(),
    date: e.date,
    meal: e.meal,
    foodId: e.foodId || undefined,
    name: e.name.trim(),
    portion: e.portion.trim(),
    quantity: e.quantity,
    kcalPerPortion: Math.round(e.kcalPerPortion),
    kcal: entryKcal(e.quantity, e.kcalPerPortion),
    notes: e.notes?.trim() || undefined,
    createdAt: e.id ? ((await db.healthMeals.get(e.id))?.createdAt ?? nowIso()) : nowIso(),
  };
  await db.healthMeals.put(row);
}

export async function deleteMealEntry(id: string) {
  await db.healthMeals.delete(id);
}

/** Copia os itens de uma refeição de outro dia para o dia escolhido. */
export async function copyMeal(fromDate: DateKey, toDate: DateKey, meal: MealSlot): Promise<number> {
  const src = await db.healthMeals.where('[date+meal]').equals([fromDate, meal]).toArray();
  const now = nowIso();
  await db.healthMeals.bulkAdd(src.map((e) => ({ ...e, id: newId(), date: toDate, createdAt: now })));
  return src.length;
}

/* ============================== Meta diária ============================== */

/** Define a meta a partir de uma data (substitui outra meta que comece no mesmo dia). */
export async function setCalorieGoal(kcal: number, from: DateKey) {
  await db.transaction('rw', db.healthGoals, async () => {
    await db.healthGoals.where('from').equals(from).delete();
    await db.healthGoals.add({ id: newId(), from, kcal: Math.round(kcal) });
  });
}

export function useGoals() {
  return useLiveQuery(() => db.healthGoals.toArray(), []);
}

export function useGoalFor(date: DateKey): number | null | undefined {
  const goals = useGoals();
  return goals ? goalFor(goals, date) : undefined;
}

/* ============================== Treinos ============================== */

export interface WorkoutInput {
  id?: string;
  date: DateKey;
  type: string;
  durationMin?: number;
  exercises: WorkoutExercise[];
  notes?: string;
}

export async function saveWorkout(w: WorkoutInput) {
  const row: Workout = {
    id: w.id ?? newId(),
    date: w.date,
    type: w.type.trim(),
    durationMin: w.durationMin && w.durationMin > 0 ? Math.round(w.durationMin) : undefined,
    exercises: w.exercises.map((x) => ({ name: x.name.trim(), detail: x.detail?.trim() || undefined })).filter((x) => x.name),
    notes: w.notes?.trim() || undefined,
    createdAt: w.id ? ((await db.healthWorkouts.get(w.id))?.createdAt ?? nowIso()) : nowIso(),
  };
  await db.healthWorkouts.put(row);
}

export async function deleteWorkout(id: string) {
  await db.healthWorkouts.delete(id);
}

/* ============================== Corpo ============================== */

export const BODY_PHOTO_OWNER = 'body';

export async function saveBodyRecord(r: Omit<BodyRecord, 'id' | 'createdAt'> & { id?: string }): Promise<string> {
  const id = r.id ?? newId();
  const existing = r.id ? await db.healthBody.get(r.id) : undefined;
  await db.healthBody.put({
    id,
    date: r.date,
    weightKg: r.weightKg,
    bodyFatPct: r.bodyFatPct,
    measures: r.measures,
    notes: r.notes?.trim() || undefined,
    createdAt: existing?.createdAt ?? nowIso(),
  });
  return id;
}

export async function deleteBodyRecord(id: string) {
  await deletePhotosOf(BODY_PHOTO_OWNER, id);
  await db.healthBody.delete(id);
}
