import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

/**
 * Datas "de calendário" no EIXO são texto:
 *   dia  → "2026-12-01"  (DateKey)
 *   mês  → "2026-12"     (MonthKey)
 * Isso evita problemas de fuso horário e facilita buscas e ordenação.
 */
export type DateKey = string;
export type MonthKey = string;

const pad = (n: number) => String(n).padStart(2, '0');

export function todayKey(now = new Date()): DateKey {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function currentMonth(now = new Date()): MonthKey {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
}

export function monthOf(date: DateKey): MonthKey {
  return date.slice(0, 7);
}

export function parseMonth(m: MonthKey): { y: number; m: number } {
  const [y, mm] = m.split('-').map(Number);
  return { y, m: mm };
}

export function addMonths(m: MonthKey, delta: number): MonthKey {
  const { y, m: mm } = parseMonth(m);
  const idx = y * 12 + (mm - 1) + delta;
  return `${Math.floor(idx / 12)}-${pad((idx % 12) + 1)}`;
}

/** Diferença em meses: monthDiff("2027-03", "2026-12") = 3 */
export function monthDiff(a: MonthKey, b: MonthKey): number {
  const A = parseMonth(a);
  const B = parseMonth(b);
  return A.y * 12 + A.m - (B.y * 12 + B.m);
}

export function daysInMonth(m: MonthKey): number {
  const { y, m: mm } = parseMonth(m);
  return new Date(y, mm, 0).getDate();
}

/** Dia do mês respeitando meses curtos: dia 31 em fevereiro → 28/29. */
export function dateInMonth(m: MonthKey, day: number): DateKey {
  const d = Math.min(Math.max(1, Math.floor(day)), daysInMonth(m));
  return `${m}-${pad(d)}`;
}

export function dayOf(date: DateKey): number {
  return Number(date.slice(8, 10));
}

/** Soma meses a uma data, mantendo o dia (ajustado ao tamanho do mês). */
export function addMonthsToDate(date: DateKey, delta: number): DateKey {
  return dateInMonth(addMonths(monthOf(date), delta), dayOf(date));
}

export function monthsBetween(from: MonthKey, to: MonthKey): MonthKey[] {
  const out: MonthKey[] = [];
  for (let m = from; m <= to; m = addMonths(m, 1)) out.push(m);
  return out;
}

export function lastDayOfMonth(m: MonthKey): DateKey {
  return dateInMonth(m, 31);
}

/** Diferença em dias entre duas datas: dayDiff("2026-12-05","2026-12-01") = 4 */
export function dayDiff(a: DateKey, b: DateKey): number {
  const A = Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10));
  const B = Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10));
  return Math.round((A - B) / 86_400_000);
}

/** Soma dias a uma data: addDays("2026-12-31", 1) = "2027-01-01" */
export function addDays(date: DateKey, delta: number): DateKey {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + delta));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

const toDate = (k: DateKey) => new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10));

/** "dezembro de 2026" */
export function monthLabel(m: MonthKey): string {
  const { y, m: mm } = parseMonth(m);
  return format(new Date(y, mm - 1, 1), "MMMM 'de' yyyy", { locale: ptBR });
}

/** "dez/26" */
export function monthShort(m: MonthKey): string {
  const { y, m: mm } = parseMonth(m);
  return format(new Date(y, mm - 1, 1), 'MMM/yy', { locale: ptBR });
}

/** "1 dez" */
export function dayMonthShort(d: DateKey): string {
  return format(toDate(d), 'd MMM', { locale: ptBR });
}

/** "segunda-feira, 1 de dezembro" */
export function dayLong(d: DateKey): string {
  return format(toDate(d), "EEEE, d 'de' MMMM", { locale: ptBR });
}

/** "01/12/2026" */
export function dateBR(d: DateKey): string {
  return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
}
