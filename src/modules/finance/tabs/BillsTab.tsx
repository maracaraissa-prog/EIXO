import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, EmptyState, FieldRow, IconButton, Modal, SelectField, Tag, TextField, useConfirm, useToast } from '../../../components/ui';
import { db } from '../../../db/db';
import { currentMonth, dateBR, dayDiff, monthLabel, todayKey, type DateKey, type MonthKey } from '../../../lib/dates';
import { formatMoney, formatMoneyPlain, parseMoney } from '../../../lib/money';
import { dueState, invoiceDueDate, invoiceId, type DueState } from '../calc';
import { indexById, useCards, useCategories, useMonthTransactions, usePaidInvoices } from '../data';
import { endRecurrence, payInvoice, setPaid, updateRecurrence } from '../repo';
import type { FinCard, FinRecurrence, FinTransaction } from '../types';
import type { TxEditor } from '../FinancePage';
import styles from '../finance.module.css';

type Bill =
  | { kind: 'tx'; key: string; due: DateKey; amount: number; tx: FinTransaction }
  | { kind: 'invoice'; key: string; due: DateKey; amount: number; card: FinCard; month: MonthKey };

const STATE_TAG: Record<DueState, { label: (d: number) => string; tone: 'danger' | 'warn' | 'rose' | 'neutral' }> = {
  overdue: { label: (d) => `Atrasado há ${-d} ${d === -1 ? 'dia' : 'dias'}`, tone: 'danger' },
  today: { label: () => 'Vence hoje', tone: 'warn' },
  soon: { label: (d) => `Em ${d} ${d === 1 ? 'dia' : 'dias'}`, tone: 'rose' },
  later: { label: () => '', tone: 'neutral' },
};

export function BillsTab({ month, editor }: { month: MonthKey; editor: TxEditor }) {
  const today = todayKey();
  const monthTxs = useMonthTransactions(month);
  const overdue = useLiveQuery(
    () =>
      db.finTransactions
        .where('status')
        .equals('pending')
        .filter((t) => !t.cardId && t.date < today && t.month < month)
        .toArray(),
    [today, month],
  );
  const cards = useCards();
  const paidInvoices = usePaidInvoices();
  const categories = useCategories();
  const catMap = useMemo(() => indexById(categories), [categories]);
  const toast = useToast();

  const { toPay, toReceive, settled } = useMemo(() => {
    const toPay: Bill[] = [];
    const toReceive: Bill[] = [];
    const settled: Bill[] = [];
    if (!monthTxs || !cards || !paidInvoices) return { toPay, toReceive, settled };

    const add = (b: Bill, income: boolean, isPaid: boolean) => (isPaid ? settled : income ? toReceive : toPay).push(b);

    for (const t of [...(overdue ?? []), ...monthTxs]) {
      if (t.cardId) continue;
      add({ kind: 'tx', key: t.id, due: t.date, amount: t.amount, tx: t }, t.type === 'income', t.status === 'paid');
    }
    // Faturas de cartão do mês.
    for (const card of cards) {
      const total = monthTxs.filter((t) => t.cardId === card.id).reduce((a, t) => a + (t.type === 'expense' ? t.amount : -t.amount), 0);
      if (total <= 0) continue;
      const paid = paidInvoices.has(invoiceId(card.id, month));
      add({ kind: 'invoice', key: `inv-${card.id}`, due: invoiceDueDate(month, card), amount: total, card, month }, false, paid);
    }
    const byDue = (a: Bill, b: Bill) => a.due.localeCompare(b.due);
    return { toPay: toPay.sort(byDue), toReceive: toReceive.sort(byDue), settled: settled.sort(byDue) };
  }, [monthTxs, overdue, cards, paidInvoices, month]);

  const settle = async (b: Bill) => {
    if (b.kind === 'tx') {
      await setPaid(b.tx.id, true);
      toast(b.tx.type === 'income' ? 'Marcado como recebido' : 'Marcado como pago', 'ok');
    } else {
      await payInvoice(b.card.id, b.month, b.amount);
      toast(`Fatura ${b.card.name} marcada como paga`, 'ok');
    }
  };

  const sum = (list: Bill[]) => list.reduce((a, b) => a + b.amount, 0);
  const loading = !monthTxs || !cards || !paidInvoices;

  const renderList = (list: Bill[], income: boolean) => (
    <ul className={styles.billList}>
      {list.map((b) => {
        const st = dueState(b.due, today);
        const tag = STATE_TAG[st];
        const title = b.kind === 'tx' ? b.tx.description : `Fatura ${b.card.name}`;
        const meta =
          b.kind === 'tx'
            ? [b.tx.categoryId ? catMap.get(b.tx.categoryId)?.name : 'Sem categoria', b.tx.installmentTotal ? `Parcela ${b.tx.installmentNumber}/${b.tx.installmentTotal}` : null, b.tx.recurrenceId ? 'Recorrente' : null]
                .filter(Boolean)
                .join(' · ')
            : `Cartão de crédito · ${monthLabel(b.month)}`;
        return (
          <li key={b.key} className={styles.bill}>
            <div className={styles.billDate}>
              <span className={styles.billDay}>{b.due.slice(8, 10)}</span>
              <span className={styles.billMonth}>{dateBR(b.due).slice(3)}</span>
            </div>
            <button
              type="button"
              className={styles.billMain}
              onClick={() => (b.kind === 'tx' ? editor.openEdit(b.tx) : undefined)}
              disabled={b.kind === 'invoice'}
            >
              <span className={styles.txDesc}>{title}</span>
              <span className={styles.txMeta}>{meta}</span>
              {st !== 'later' && <Tag tone={tag.tone}>{tag.label(dayDiff(b.due, today))}</Tag>}
            </button>
            <div className={styles.billRight}>
              <span className={`${styles.txAmount} ${income ? styles.amountIncome : ''}`}>{formatMoney(b.amount)}</span>
              <Button size="sm" onClick={() => settle(b)}>
                {income ? 'Recebido' : b.kind === 'invoice' ? 'Pagar fatura' : 'Pago'}
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className={styles.stack}>
      {loading ? null : (
        <>
          <Card
            title="A pagar"
            eyebrow={month === currentMonth() ? 'Neste mês e em atraso' : monthLabel(month)}
            action={toPay.length > 0 && <span className={styles.cardTotal}>{formatMoney(sum(toPay))}</span>}
          >
            {toPay.length ? renderList(toPay, false) : <p className={styles.muted}>Nenhuma conta pendente.</p>}
          </Card>

          <Card
            title="A receber"
            eyebrow={monthLabel(month)}
            action={toReceive.length > 0 && <span className={styles.cardTotal}>{formatMoney(sum(toReceive))}</span>}
          >
            {toReceive.length ? renderList(toReceive, true) : <p className={styles.muted}>Nenhum valor pendente a receber.</p>}
          </Card>

          {settled.length > 0 && (
            <details className={styles.details}>
              <summary>
                Pagos e recebidos em {monthLabel(month)} ({settled.length})
              </summary>
              <ul className={styles.billList}>
                {settled.map((b) => (
                  <li key={b.key} className={`${styles.bill} ${styles.billDone}`}>
                    <div className={styles.billDate}>
                      <span className={styles.billDay}>{b.due.slice(8, 10)}</span>
                      <span className={styles.billMonth}>{dateBR(b.due).slice(3)}</span>
                    </div>
                    <span className={styles.billMain}>
                      <span className={styles.txDesc}>{b.kind === 'tx' ? b.tx.description : `Fatura ${b.card.name}`}</span>
                    </span>
                    <div className={styles.billRight}>
                      <span className={styles.txAmount}>{formatMoney(b.amount)}</span>
                      {b.kind === 'tx' && (
                        <Button size="sm" variant="quiet" onClick={() => setPaid(b.tx.id, false)}>
                          Desfazer
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </details>
          )}

          <RecurrencesCard />
        </>
      )}
    </div>
  );
}

/* --------------------------- Recorrências --------------------------- */

function RecurrencesCard() {
  const recs = useLiveQuery(() => db.finRecurrences.toArray(), []);
  const categories = useCategories();
  const cards = useCards();
  const catMap = useMemo(() => indexById(categories), [categories]);
  const cardMap = useMemo(() => indexById(cards), [cards]);
  const [edit, setEdit] = useState<FinRecurrence | null>(null);
  const confirm = useConfirm();
  const toast = useToast();
  const cm = currentMonth();

  const active = (recs ?? []).filter((r) => !r.endMonth || r.endMonth >= cm);
  const ended = (recs ?? []).filter((r) => r.endMonth && r.endMonth < cm);

  const stop = async (r: FinRecurrence) => {
    const ok = await confirm({
      title: `Encerrar "${r.description}"?`,
      message: `A recorrência termina em ${monthLabel(cm)}. Lançamentos futuros ainda não pagos serão removidos; o histórico é mantido.`,
      confirmLabel: 'Encerrar',
      danger: true,
    });
    if (!ok) return;
    const n = await endRecurrence(r.id, cm);
    toast(n ? `Recorrência encerrada (${n} lançamentos futuros removidos)` : 'Recorrência encerrada');
  };

  return (
    <Card title="Recorrências" eyebrow="Todo mês">
      {!recs ? null : recs.length === 0 ? (
        <EmptyState
          title="Nenhuma recorrência"
          text='Ao registrar um lançamento, marque "Repetir todo mês" para contas fixas como aluguel, salário e assinaturas.'
        />
      ) : (
        <>
          <ul className={styles.billList}>
            {active.map((r) => (
              <li key={r.id} className={styles.bill}>
                <div className={styles.billDate}>
                  <span className={styles.billDay}>{String(r.day).padStart(2, '0')}</span>
                  <span className={styles.billMonth}>todo mês</span>
                </div>
                <span className={styles.billMain}>
                  <span className={styles.txDesc}>{r.description}</span>
                  <span className={styles.txMeta}>
                    {[
                      r.type === 'income' ? 'Receita' : 'Despesa',
                      r.categoryId ? catMap.get(r.categoryId)?.name : null,
                      r.cardId ? `Cartão ${cardMap.get(r.cardId)?.name ?? ''}` : null,
                      `desde ${monthLabel(r.startMonth)}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <div className={styles.billRight}>
                  <span className={`${styles.txAmount} ${r.type === 'income' ? styles.amountIncome : ''}`}>{formatMoney(r.amount)}</span>
                  <span>
                    <IconButton icon="edit" label={`Editar ${r.description}`} onClick={() => setEdit(r)} />
                    <IconButton icon="close" label={`Encerrar ${r.description}`} onClick={() => stop(r)} />
                  </span>
                </div>
              </li>
            ))}
          </ul>
          {ended.length > 0 && (
            <p className={styles.muted}>
              Encerradas: {ended.map((r) => `${r.description} (até ${monthLabel(r.endMonth!)})`).join(' · ')}
            </p>
          )}
        </>
      )}
      <RecurrenceForm rec={edit} onClose={() => setEdit(null)} />
    </Card>
  );
}

function RecurrenceForm({ rec, onClose }: { rec: FinRecurrence | null; onClose: () => void }) {
  const categories = useCategories();
  const toast = useToast();
  const [state, setState] = useState<{ id: string; amount: string; description: string; categoryId: string; day: string } | null>(null);
  const [error, setError] = useState('');

  if (rec && state?.id !== rec.id) {
    setState({ id: rec.id, amount: formatMoneyPlain(rec.amount), description: rec.description, categoryId: rec.categoryId ?? '', day: String(rec.day) });
    setError('');
  }

  const save = async () => {
    if (!rec || !state) return;
    const amount = parseMoney(state.amount);
    const day = Number(state.day);
    if (!amount || amount <= 0) return setError('Informe um valor maior que zero.');
    if (!state.description.trim()) return setError('Informe a descrição.');
    if (!(day >= 1 && day <= 31)) return setError('O dia deve estar entre 1 e 31.');
    await updateRecurrence(rec.id, { amount, description: state.description, categoryId: state.categoryId || undefined, day }, currentMonth());
    toast('Recorrência atualizada', 'ok');
    onClose();
  };

  return (
    <Modal
      open={rec !== null}
      onClose={onClose}
      eyebrow="Recorrência"
      title="Editar recorrência"
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save}>
            Salvar
          </Button>
        </>
      }
    >
      {state && rec && (
        <>
          <p className={styles.formNote}>
            As mudanças valem a partir de {monthLabel(currentMonth())}, para os lançamentos ainda não pagos. Meses anteriores
            ficam como estão.
          </p>
          <FieldRow>
            <TextField label="Valor (R$)" inputMode="decimal" value={state.amount} onChange={(e) => setState({ ...state, amount: e.target.value })} />
            <TextField
              label="Dia do mês"
              type="number"
              min={1}
              max={31}
              value={state.day}
              onChange={(e) => setState({ ...state, day: e.target.value })}
              hint="Em meses mais curtos, usa o último dia."
            />
          </FieldRow>
          <TextField label="Descrição" value={state.description} onChange={(e) => setState({ ...state, description: e.target.value })} />
          <SelectField label="Categoria" value={state.categoryId} onChange={(e) => setState({ ...state, categoryId: e.target.value })}>
            <option value="">Sem categoria</option>
            {(categories ?? [])
              .filter((c) => c.kind === rec.type && (!c.archived || c.id === state.categoryId))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </SelectField>
          {error && <p className={styles.errorText}>{error}</p>}
        </>
      )}
    </Modal>
  );
}
