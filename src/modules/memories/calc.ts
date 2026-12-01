import type { DateKey, MonthKey } from '../../lib/dates';

/** Agrupa itens por mês (mais recente primeiro), mantendo a ordem decrescente dentro do mês. */
export function groupByMonth<T extends { date: DateKey }>(items: T[]): { month: MonthKey; items: T[] }[] {
  const sorted = [...items].sort((a, b) => b.date.localeCompare(a.date));
  const out: { month: MonthKey; items: T[] }[] = [];
  for (const it of sorted) {
    const m = it.date.slice(0, 7);
    const last = out[out.length - 1];
    if (last && last.month === m) last.items.push(it);
    else out.push({ month: m, items: [it] });
  }
  return out;
}
