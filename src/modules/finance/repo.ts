/**
 * Operações de Finanças no banco local. Toda gravação que envolve mais
 * de um registro acontece numa transação: ou tudo é salvo, ou nada.
 */
import { db } from '../../db/db';
import { newId, nowIso } from '../../lib/ids';
import { addMonths, currentMonth, dateInMonth, dayOf, monthOf, todayKey, type DateKey, type MonthKey } from '../../lib/dates';
import { buildTransactions, invoiceId, invoiceMonthFor, pendingOccurrences, type NewTxInput } from './calc';
import type {
  AssetKind,
  FinAsset,
  FinBudget,
  FinCard,
  FinCategory,
  FinGoal,
  FinRecurrence,
  FinSnapshot,
  FinTransaction,
  FlowType,
} from './types';

/* =========================== Categorias =========================== */

/** Sugestões opcionais — só são criadas se a usuária pedir. */
export const SUGGESTED_CATEGORIES: { name: string; kind: FlowType }[] = [
  { name: 'Moradia', kind: 'expense' },
  { name: 'Alimentação', kind: 'expense' },
  { name: 'Mercado', kind: 'expense' },
  { name: 'Transporte', kind: 'expense' },
  { name: 'Saúde', kind: 'expense' },
  { name: 'Educação', kind: 'expense' },
  { name: 'Lazer', kind: 'expense' },
  { name: 'Vestuário & beleza', kind: 'expense' },
  { name: 'Assinaturas', kind: 'expense' },
  { name: 'Doações', kind: 'expense' },
  { name: 'Outros gastos', kind: 'expense' },
  { name: 'Salário', kind: 'income' },
  { name: 'Renda extra', kind: 'income' },
  { name: 'Rendimentos', kind: 'income' },
  { name: 'Outras receitas', kind: 'income' },
];

export async function createCategory(name: string, kind: FlowType): Promise<FinCategory> {
  const cat: FinCategory = { id: newId(), name: name.trim(), kind, createdAt: nowIso() };
  await db.finCategories.add(cat);
  return cat;
}

export async function createSuggestedCategories(): Promise<number> {
  const existing = new Set((await db.finCategories.toArray()).map((c) => `${c.kind}:${c.name.toLowerCase()}`));
  const toAdd = SUGGESTED_CATEGORIES.filter((s) => !existing.has(`${s.kind}:${s.name.toLowerCase()}`)).map((s) => ({
    id: newId(),
    name: s.name,
    kind: s.kind,
    createdAt: nowIso(),
  }));
  await db.finCategories.bulkAdd(toAdd);
  return toAdd.length;
}

export async function updateCategory(id: string, patch: Partial<Pick<FinCategory, 'name' | 'archived'>>) {
  await db.finCategories.update(id, { ...patch, name: patch.name?.trim() ?? undefined });
}

export async function categoryUsage(id: string): Promise<number> {
  const [tx, rec, bud] = await Promise.all([
    db.finTransactions.where('categoryId').equals(id).count(),
    db.finRecurrences.filter((r) => r.categoryId === id).count(),
    db.finBudgets.where('categoryId').equals(id).count(),
  ]);
  return tx + rec + bud;
}

/** Exclui só se a categoria nunca foi usada; caso contrário, arquiva. */
export async function deleteOrArchiveCategory(id: string): Promise<'deleted' | 'archived'> {
  if ((await categoryUsage(id)) > 0) {
    await db.finCategories.update(id, { archived: true });
    return 'archived';
  }
  await db.finCategories.delete(id);
  return 'deleted';
}

/* =========================== Lançamentos =========================== */

export interface NewEntry extends Omit<NewTxInput, 'card'> {
  cardId?: string;
  recurring: boolean;
}

export async function addEntry(entry: NewEntry): Promise<void> {
  const card = entry.cardId ? await db.finCards.get(entry.cardId) : undefined;
  const now = nowIso();

  if (entry.recurring && entry.installments <= 1) {
    const rec: FinRecurrence = {
      id: newId(),
      type: entry.type,
      amount: entry.amount,
      description: entry.description.trim(),
      categoryId: entry.categoryId || undefined,
      cardId: card?.id,
      day: dayOf(entry.date),
      startMonth: monthOf(entry.date),
      skipped: [],
      notes: entry.notes?.trim() || undefined,
      createdAt: now,
    };
    const [first] = buildTransactions({ ...entry, card, installments: 1 }, newId, now);
    first.recurrenceId = rec.id;
    first.recurrenceMonth = rec.startMonth;
    await db.transaction('rw', db.finRecurrences, db.finTransactions, async () => {
      await db.finRecurrences.add(rec);
      await db.finTransactions.add(first);
    });
    await ensureRecurrences(addMonths(currentMonth(), 1));
    return;
  }

  const txs = buildTransactions({ ...entry, card }, newId, now);
  await db.finTransactions.bulkAdd(txs);
}

export interface TxPatch {
  type: FlowType;
  amount: number;
  description: string;
  categoryId?: string;
  date: DateKey;
  status: 'paid' | 'pending';
  cardId?: string;
  notes?: string;
}

/** Edita um único lançamento, recalculando o mês de referência. */
export async function updateTransaction(id: string, patch: TxPatch): Promise<void> {
  const current = await db.finTransactions.get(id);
  if (!current) return;
  const card = patch.cardId ? await db.finCards.get(patch.cardId) : undefined;

  let month = monthOf(patch.date);
  if (card) {
    // Parcelas preservam o deslocamento em relação à 1ª fatura.
    const offset = current.installmentNumber ? current.installmentNumber - 1 : 0;
    month = addMonths(invoiceMonthFor(patch.date, card), offset);
  }
  await db.finTransactions.update(id, {
    type: patch.type,
    amount: patch.amount,
    description: patch.description.trim(),
    categoryId: patch.categoryId || undefined,
    date: patch.date,
    month,
    status: card ? 'pending' : patch.status,
    paidAt: !card && patch.status === 'paid' ? current.paidAt ?? patch.date : undefined,
    cardId: card?.id,
    notes: patch.notes?.trim() || undefined,
    updatedAt: nowIso(),
  });
}

export async function setPaid(id: string, paid: boolean, when: DateKey = todayKey()): Promise<void> {
  await db.finTransactions.update(id, {
    status: paid ? 'paid' : 'pending',
    paidAt: paid ? when : undefined,
    updatedAt: nowIso(),
  });
}

/** Exclui um lançamento. Se vier de recorrência, o mês fica marcado para não ser recriado. */
export async function deleteTransaction(id: string): Promise<void> {
  await db.transaction('rw', db.finTransactions, db.finRecurrences, async () => {
    const tx = await db.finTransactions.get(id);
    if (!tx) return;
    if (tx.recurrenceId && tx.recurrenceMonth) {
      const rec = await db.finRecurrences.get(tx.recurrenceId);
      if (rec && !rec.skipped.includes(tx.recurrenceMonth)) {
        await db.finRecurrences.update(rec.id, { skipped: [...rec.skipped, tx.recurrenceMonth] });
      }
    }
    await db.finTransactions.delete(id);
  });
}

export async function deleteInstallmentGroup(group: string): Promise<number> {
  return db.finTransactions.where('installmentGroup').equals(group).delete();
}

/* =========================== Recorrências =========================== */

/**
 * Cria os lançamentos das recorrências até o mês indicado (sem duplicar).
 * Roda dentro de uma transação, então duas chamadas simultâneas não geram
 * lançamentos repetidos.
 */
export async function ensureRecurrences(upTo: MonthKey): Promise<number> {
  const limit = addMonths(currentMonth(), 24);
  const target = upTo > limit ? limit : upTo;
  return db.transaction('rw', db.finRecurrences, db.finTransactions, db.finCards, async () => {
    const recs = await db.finRecurrences.toArray();
    const now = nowIso();
    let created = 0;
    for (const rec of recs) {
      const existing = await db.finTransactions.where('recurrenceId').equals(rec.id).toArray();
      const months = new Set(existing.map((t) => t.recurrenceMonth).filter(Boolean) as string[]);
      const card = rec.cardId ? await db.finCards.get(rec.cardId) : undefined;
      const occ = pendingOccurrences(rec, target, months, card);
      if (!occ.length) continue;
      await db.finTransactions.bulkAdd(
        occ.map<FinTransaction>((o) => ({
          id: newId(),
          type: rec.type,
          amount: rec.amount,
          description: rec.description,
          categoryId: rec.categoryId,
          date: o.date,
          month: o.month,
          status: 'pending',
          cardId: card?.id,
          recurrenceId: rec.id,
          recurrenceMonth: o.recurrenceMonth,
          notes: rec.notes,
          createdAt: now,
          updatedAt: now,
        })),
      );
      created += occ.length;
    }
    return created;
  });
}

export interface RecurrencePatch {
  amount: number;
  description: string;
  categoryId?: string;
  day: number;
}

/** Altera a regra e os lançamentos ainda não pagos a partir de `fromMonth`. */
export async function updateRecurrence(id: string, patch: RecurrencePatch, fromMonth: MonthKey): Promise<void> {
  await db.transaction('rw', db.finRecurrences, db.finTransactions, db.finCards, async () => {
    const rec = await db.finRecurrences.get(id);
    if (!rec) return;
    await db.finRecurrences.update(id, { ...patch, description: patch.description.trim() });
    const card = rec.cardId ? await db.finCards.get(rec.cardId) : undefined;
    const txs = await db.finTransactions.where('recurrenceId').equals(id).toArray();
    for (const tx of txs) {
      if (!tx.recurrenceMonth || tx.recurrenceMonth < fromMonth || tx.status === 'paid') continue;
      const realDate = dateInMonth(tx.recurrenceMonth, patch.day);
      await db.finTransactions.update(tx.id, {
        amount: patch.amount,
        description: patch.description.trim(),
        categoryId: patch.categoryId || undefined,
        date: realDate,
        month: card ? invoiceMonthFor(realDate, card) : tx.month,
        updatedAt: nowIso(),
      });
    }
  });
}

/** Encerra a recorrência após `lastMonth` e remove ocorrências futuras não pagas. */
export async function endRecurrence(id: string, lastMonth: MonthKey): Promise<number> {
  return db.transaction('rw', db.finRecurrences, db.finTransactions, async () => {
    await db.finRecurrences.update(id, { endMonth: lastMonth });
    const future = await db.finTransactions
      .where('recurrenceId')
      .equals(id)
      .filter((t) => (t.recurrenceMonth ?? '') > lastMonth && t.status !== 'paid')
      .toArray();
    await db.finTransactions.bulkDelete(future.map((t) => t.id));
    return future.length;
  });
}

/* =========================== Cartões e faturas =========================== */

export async function saveCard(card: Omit<FinCard, 'id' | 'createdAt'> & { id?: string }): Promise<void> {
  if (card.id) {
    await db.finCards.update(card.id, { ...card, name: card.name.trim() });
  } else {
    await db.finCards.add({ ...card, name: card.name.trim(), id: newId(), createdAt: nowIso() });
  }
}

export async function deleteOrArchiveCard(id: string): Promise<'deleted' | 'archived'> {
  const used = await db.finTransactions.where('cardId').equals(id).count();
  if (used > 0) {
    await db.finCards.update(id, { archived: true });
    return 'archived';
  }
  await db.finCards.delete(id);
  return 'deleted';
}

export async function payInvoice(cardId: string, month: MonthKey, amount: number, when: DateKey = todayKey()) {
  await db.finInvoices.put({ id: invoiceId(cardId, month), cardId, month, paidAt: when, paidAmount: amount });
}

export async function unpayInvoice(cardId: string, month: MonthKey) {
  await db.finInvoices.delete(invoiceId(cardId, month));
}

/* =========================== Orçamento =========================== */

export async function setBudget(month: MonthKey, categoryId: string, amount: number | null): Promise<void> {
  const id = `${month}:${categoryId}`;
  if (amount === null || amount <= 0) await db.finBudgets.delete(id);
  else await db.finBudgets.put({ id, month, categoryId, amount });
}

/** Copia o orçamento de um mês para outro (substitui o do mês de destino). */
export async function copyBudgets(from: MonthKey, to: MonthKey): Promise<number> {
  return db.transaction('rw', db.finBudgets, async () => {
    const src = await db.finBudgets.where('month').equals(from).toArray();
    await db.finBudgets.where('month').equals(to).delete();
    await db.finBudgets.bulkAdd(src.map<FinBudget>((b) => ({ ...b, id: `${to}:${b.categoryId}`, month: to })));
    return src.length;
  });
}

/* =========================== Patrimônio =========================== */

export interface AssetInput {
  id?: string;
  name: string;
  kind: AssetKind;
  institution?: string;
  isReserve: boolean;
  notes?: string;
}

export async function saveAsset(a: AssetInput, initial?: { date: DateKey; balance: number }): Promise<string> {
  const clean = {
    name: a.name.trim(),
    kind: a.kind,
    institution: a.institution?.trim() || undefined,
    isReserve: a.isReserve,
    notes: a.notes?.trim() || undefined,
  };
  if (a.id) {
    await db.finAssets.update(a.id, clean);
    return a.id;
  }
  const asset: FinAsset = { ...clean, id: newId(), createdAt: nowIso() };
  await db.transaction('rw', db.finAssets, db.finSnapshots, async () => {
    await db.finAssets.add(asset);
    if (initial) {
      await db.finSnapshots.add({ id: newId(), assetId: asset.id, date: initial.date, balance: initial.balance, flow: 0 });
    }
  });
  return asset.id;
}

export async function saveSnapshot(s: Omit<FinSnapshot, 'id'> & { id?: string }): Promise<void> {
  const row: FinSnapshot = { ...s, id: s.id ?? newId(), note: s.note?.trim() || undefined };
  await db.finSnapshots.put(row);
}

export async function deleteSnapshot(id: string) {
  await db.finSnapshots.delete(id);
}

/** Encerra um ativo: registra saldo zero na data e o arquiva (histórico preservado). */
export async function closeAsset(id: string, date: DateKey) {
  await db.transaction('rw', db.finAssets, db.finSnapshots, async () => {
    await db.finSnapshots.add({ id: newId(), assetId: id, date, balance: 0, flow: 0, note: 'Encerrado' });
    await db.finAssets.update(id, { archived: true });
  });
}

export async function deleteAsset(id: string) {
  await db.transaction('rw', db.finAssets, db.finSnapshots, db.finGoals, async () => {
    await db.finSnapshots.where('assetId').equals(id).delete();
    await db.finAssets.delete(id);
    await db.finGoals.filter((g) => g.assetId === id).modify({ assetId: undefined });
  });
}

/* =========================== Metas =========================== */

export async function saveGoal(g: Omit<FinGoal, 'id' | 'createdAt'> & { id?: string }): Promise<void> {
  const clean = { ...g, name: g.name.trim(), notes: g.notes?.trim() || undefined, assetId: g.assetId || undefined, deadline: g.deadline || undefined };
  if (g.id) await db.finGoals.update(g.id, clean);
  else await db.finGoals.add({ ...clean, id: newId(), createdAt: nowIso() });
}

export async function addGoalEntry(goalId: string, amount: number, date: DateKey, note?: string) {
  await db.finGoalEntries.add({ id: newId(), goalId, amount, date, note: note?.trim() || undefined });
}

export async function deleteGoalEntry(id: string) {
  await db.finGoalEntries.delete(id);
}

export async function deleteGoal(id: string) {
  await db.transaction('rw', db.finGoals, db.finGoalEntries, async () => {
    await db.finGoalEntries.where('goalId').equals(id).delete();
    await db.finGoals.delete(id);
  });
}

/* =========================== Reserva de emergência =========================== */

export interface ReserveConfig {
  mode: 'months' | 'fixed';
  months: number;
  amount: number;
}

export const RESERVE_KEY = 'fin.reserve';
export const DEFAULT_RESERVE: ReserveConfig = { mode: 'months', months: 6, amount: 0 };
