/**
 * Cálculos financeiros puros (sem banco, sem tela) — testados em
 * tests/finance.test.ts. Todos os valores em centavos.
 */
import {
  addMonths,
  addMonthsToDate,
  dateInMonth,
  dayDiff,
  dayOf,
  lastDayOfMonth,
  monthOf,
  monthsBetween,
  type DateKey,
  type MonthKey,
} from '../../lib/dates';
import { splitInstallments } from '../../lib/money';
import type { FinAsset, FinCard, FinRecurrence, FinSnapshot, FinTransaction, FlowType } from './types';

/* ------------------------------------------------------------------
 * Cartão de crédito
 * ------------------------------------------------------------------ */

/**
 * Em qual fatura (identificada pelo MÊS DE VENCIMENTO) cai uma compra.
 * Compras feitas a partir do dia de fechamento vão para o ciclo seguinte.
 * Ex.: fecha dia 3, vence dia 10 → compra em 02/12 cai na fatura de dez;
 *      compra em 05/12 cai na fatura de jan.
 */
export function invoiceMonthFor(date: DateKey, card: Pick<FinCard, 'closingDay' | 'dueDay'>): MonthKey {
  const m = monthOf(date);
  const closingThisMonth = dayOf(dateInMonth(m, card.closingDay));
  const closingMonth = dayOf(date) >= closingThisMonth ? addMonths(m, 1) : m;
  return card.dueDay > card.closingDay ? closingMonth : addMonths(closingMonth, 1);
}

export function invoiceDueDate(month: MonthKey, card: Pick<FinCard, 'dueDay'>): DateKey {
  return dateInMonth(month, card.dueDay);
}

export function invoiceClosingDate(month: MonthKey, card: Pick<FinCard, 'closingDay' | 'dueDay'>): DateKey {
  const closingMonth = card.dueDay > card.closingDay ? month : addMonths(month, -1);
  return dateInMonth(closingMonth, card.closingDay);
}

export const invoiceId = (cardId: string, month: MonthKey) => `${cardId}:${month}`;

/* ------------------------------------------------------------------
 * Criação de lançamentos (à vista, parcelado, no cartão)
 * ------------------------------------------------------------------ */

export interface NewTxInput {
  type: FlowType;
  amount: number; // total
  description: string;
  categoryId?: string;
  date: DateKey;
  paid: boolean;
  card?: FinCard;
  installments: number;
  notes?: string;
}

/**
 * Gera os lançamentos de uma compra/receita. Parcelado → N lançamentos
 * ligados pelo mesmo grupo; no cartão, cada parcela cai numa fatura
 * seguinte; fora do cartão, cada parcela vence um mês depois da anterior
 * (só a 1ª pode já estar paga).
 */
export function buildTransactions(input: NewTxInput, newId: () => string, now: string): FinTransaction[] {
  const n = Math.max(1, Math.floor(input.installments || 1));
  const parts = splitInstallments(input.amount, n);
  const group = n > 1 ? newId() : undefined;
  const firstInvoice = input.card ? invoiceMonthFor(input.date, input.card) : undefined;

  return parts.map((amount, i) => {
    const date = input.card ? input.date : addMonthsToDate(input.date, i);
    const month = input.card ? addMonths(firstInvoice!, i) : monthOf(date);
    const paid = !input.card && input.paid && i === 0;
    return {
      id: newId(),
      type: input.type,
      amount,
      description: input.description.trim(),
      categoryId: input.categoryId || undefined,
      date,
      month,
      status: input.card ? 'pending' : paid ? 'paid' : 'pending',
      paidAt: paid ? date : undefined,
      cardId: input.card?.id,
      installmentGroup: group,
      installmentNumber: group ? i + 1 : undefined,
      installmentTotal: group ? n : undefined,
      notes: input.notes?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    } satisfies FinTransaction;
  });
}

/* ------------------------------------------------------------------
 * Recorrências
 * ------------------------------------------------------------------ */

export interface Occurrence {
  recurrenceMonth: MonthKey;
  date: DateKey;
  month: MonthKey;
}

/** Ocorrências que ainda faltam gerar, do início da recorrência até `upTo`. */
export function pendingOccurrences(
  rec: FinRecurrence,
  upTo: MonthKey,
  existing: Set<MonthKey>,
  card?: Pick<FinCard, 'closingDay' | 'dueDay'>,
): Occurrence[] {
  const last = rec.endMonth && rec.endMonth < upTo ? rec.endMonth : upTo;
  if (last < rec.startMonth) return [];
  const skipped = new Set(rec.skipped);
  return monthsBetween(rec.startMonth, last)
    .filter((m) => !existing.has(m) && !skipped.has(m))
    .map((m) => {
      const date = dateInMonth(m, rec.day);
      return { recurrenceMonth: m, date, month: card ? invoiceMonthFor(date, card) : m };
    });
}

/* ------------------------------------------------------------------
 * Situação e totais
 * ------------------------------------------------------------------ */

/** Lançamento já quitado? No cartão, depende da fatura estar paga. */
export function isSettled(tx: FinTransaction, paidInvoices: Set<string>): boolean {
  if (tx.cardId) return paidInvoices.has(invoiceId(tx.cardId, tx.month));
  return tx.status === 'paid';
}

export interface MonthTotals {
  income: number;
  expense: number;
  incomeSettled: number;
  expenseSettled: number;
  /** Receitas − despesas previstas no mês. */
  balance: number;
}

export function monthTotals(txs: FinTransaction[], paidInvoices: Set<string>): MonthTotals {
  const t = { income: 0, expense: 0, incomeSettled: 0, expenseSettled: 0, balance: 0 };
  for (const tx of txs) {
    const settled = isSettled(tx, paidInvoices);
    if (tx.type === 'income') {
      t.income += tx.amount;
      if (settled) t.incomeSettled += tx.amount;
    } else {
      t.expense += tx.amount;
      if (settled) t.expenseSettled += tx.amount;
    }
  }
  t.balance = t.income - t.expense;
  return t;
}

/** Soma por categoria (id vazio = "Sem categoria"). */
export function sumByCategory(txs: FinTransaction[], type: FlowType): Map<string, number> {
  const map = new Map<string, number>();
  for (const tx of txs) {
    if (tx.type !== type) continue;
    const k = tx.categoryId ?? '';
    map.set(k, (map.get(k) ?? 0) + tx.amount);
  }
  return map;
}

export type DueState = 'overdue' | 'today' | 'soon' | 'later';

/** Situação de um vencimento em relação a hoje. "soon" = próximos 7 dias. */
export function dueState(due: DateKey, today: DateKey): DueState {
  const d = dayDiff(due, today);
  if (d < 0) return 'overdue';
  if (d === 0) return 'today';
  if (d <= 7) return 'soon';
  return 'later';
}

/* ------------------------------------------------------------------
 * Patrimônio
 * ------------------------------------------------------------------ */

/** Saldo de um ativo numa data = último registro até aquela data. */
export function balanceAt(snapshots: FinSnapshot[], date: DateKey): number | null {
  let best: FinSnapshot | null = null;
  for (const s of snapshots) {
    if (s.date <= date && (!best || s.date > best.date || (s.date === best.date && s.id > best.id))) best = s;
  }
  return best ? best.balance : null;
}

const sign = (a: Pick<FinAsset, 'kind'>) => (a.kind === 'divida' ? -1 : 1);

/** Patrimônio líquido numa data (dívidas entram negativas). */
export function netWorthAt(assets: FinAsset[], snapsByAsset: Map<string, FinSnapshot[]>, date: DateKey): number {
  let total = 0;
  for (const a of assets) {
    const b = balanceAt(snapsByAsset.get(a.id) ?? [], date);
    if (b !== null) total += sign(a) * b;
  }
  return total;
}

/** Patrimônio ao fim de cada mês. */
export function netWorthByMonth(
  assets: FinAsset[],
  snapsByAsset: Map<string, FinSnapshot[]>,
  months: MonthKey[],
): { month: MonthKey; value: number }[] {
  return months.map((m) => ({ month: m, value: netWorthAt(assets, snapsByAsset, lastDayOfMonth(m)) }));
}

export interface SnapshotWithYield extends FinSnapshot {
  /** Rendimento desde o registro anterior = variação − aportes/resgates. */
  yield: number | null;
}

export function withYields(snapshots: FinSnapshot[]): SnapshotWithYield[] {
  const sorted = [...snapshots].sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date.localeCompare(b.date)));
  return sorted.map((s, i) => ({
    ...s,
    yield: i === 0 ? null : s.balance - sorted[i - 1].balance - s.flow,
  }));
}

/** Rendimento acumulado de um ativo em todo o histórico. */
export function totalYield(snapshots: FinSnapshot[]): number {
  return withYields(snapshots).reduce((acc, s) => acc + (s.yield ?? 0), 0);
}

/* ------------------------------------------------------------------
 * Reserva de emergência e metas
 * ------------------------------------------------------------------ */

/** Média de despesas dos últimos N meses fechados que tenham lançamentos. */
export function averageMonthlyExpense(expenseByMonth: Map<MonthKey, number>, beforeMonth: MonthKey, n = 3): number | null {
  const values: number[] = [];
  for (let i = 1; i <= 24 && values.length < n; i++) {
    const v = expenseByMonth.get(addMonths(beforeMonth, -i));
    if (v && v > 0) values.push(v);
  }
  if (values.length === 0) return null;
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}

/** Quanto falta por mês para atingir uma meta até o prazo. */
export function monthlyNeeded(remaining: number, today: DateKey, deadline?: DateKey): number | null {
  if (!deadline || remaining <= 0) return null;
  const months = Math.max(1, Math.ceil(dayDiff(deadline, today) / 30.44));
  return Math.ceil(remaining / months);
}
