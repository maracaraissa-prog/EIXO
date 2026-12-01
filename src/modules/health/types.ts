import type { DateKey } from '../../lib/dates';

/** Saúde — todos os valores nutricionais são digitados pela usuária. */

export type MealSlot = 'breakfast' | 'lunch' | 'snack' | 'dinner';

export const MEALS: { id: MealSlot; label: string }[] = [
  { id: 'breakfast', label: 'Café da manhã' },
  { id: 'lunch', label: 'Almoço' },
  { id: 'snack', label: 'Lanche' },
  { id: 'dinner', label: 'Jantar' },
];

export const mealLabel = (m: MealSlot) => MEALS.find((x) => x.id === m)!.label;

/** Alimento do catálogo pessoal. Calorias por porção. */
export interface Food {
  id: string;
  name: string;
  /** Descrição da porção: "1 fatia (30 g)", "100 g", "1 xícara". */
  portion: string;
  /** Calorias (kcal) de UMA porção. */
  kcal: number;
  /** Marcado quando a usuária conferiu o valor (rótulo, tabela, nutricionista). */
  verified: boolean;
  notes?: string;
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Item consumido numa refeição. Guarda uma cópia dos valores do momento. */
export interface MealEntry {
  id: string;
  date: DateKey;
  meal: MealSlot;
  /** Alimento de origem (se veio do catálogo). */
  foodId?: string;
  name: string;
  portion: string;
  /** Quantidade de porções (pode ser fracionada: 0,5; 1,5…). */
  quantity: number;
  kcalPerPortion: number;
  /** Total do item (arredondado). */
  kcal: number;
  notes?: string;
  createdAt: string;
}

/** Meta diária de calorias, válida a partir de uma data. */
export interface CalorieGoal {
  id: string;
  from: DateKey;
  kcal: number;
}

export interface WorkoutExercise {
  name: string;
  /** Livre: "3×12 · 20 kg", "5 km", "30 min". */
  detail?: string;
}

export interface Workout {
  id: string;
  date: DateKey;
  /** Tipo de atividade: musculação, corrida, pilates… (texto livre). */
  type: string;
  durationMin?: number;
  exercises: WorkoutExercise[];
  notes?: string;
  createdAt: string;
}

/** Medidas corporais em centímetros. */
export const BODY_MEASURES = [
  { id: 'busto', label: 'Busto' },
  { id: 'cintura', label: 'Cintura' },
  { id: 'abdomen', label: 'Abdômen' },
  { id: 'quadril', label: 'Quadril' },
  { id: 'bracoD', label: 'Braço direito' },
  { id: 'bracoE', label: 'Braço esquerdo' },
  { id: 'coxaD', label: 'Coxa direita' },
  { id: 'coxaE', label: 'Coxa esquerda' },
  { id: 'panturrilha', label: 'Panturrilha' },
] as const;

export type MeasureId = (typeof BODY_MEASURES)[number]['id'];

export interface BodyRecord {
  id: string;
  date: DateKey;
  weightKg?: number;
  bodyFatPct?: number;
  measures: Partial<Record<MeasureId, number>>;
  notes?: string;
  createdAt: string;
}
