import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import type { MonthKey } from '../../lib/dates';
import type { FinCard, FinCategory, FinTransaction } from './types';

const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name, 'pt-BR');

export function useCategories(): FinCategory[] | undefined {
  return useLiveQuery(async () => (await db.finCategories.toArray()).sort(byName), []);
}

export function useCards(): FinCard[] | undefined {
  return useLiveQuery(async () => (await db.finCards.toArray()).sort(byName), []);
}

/** Conjunto de faturas pagas ("cartão:mês"). */
export function usePaidInvoices(): Set<string> | undefined {
  return useLiveQuery(async () => new Set((await db.finInvoices.toArray()).map((i) => i.id)), []);
}

export function useMonthTransactions(month: MonthKey): FinTransaction[] | undefined {
  return useLiveQuery(() => db.finTransactions.where('month').equals(month).toArray(), [month]);
}

export function indexById<T extends { id: string }>(rows: T[] | undefined): Map<string, T> {
  return new Map((rows ?? []).map((r) => [r.id, r]));
}

/** Ordena por data (mais recente primeiro) e, no empate, pela criação. */
export const byDateDesc = (a: FinTransaction, b: FinTransaction) =>
  a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date);
