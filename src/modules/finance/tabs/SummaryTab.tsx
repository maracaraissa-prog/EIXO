import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, EmptyState, Grid, Stat } from '../../../components/ui';
import { db } from '../../../db/db';
import { addMonths, monthLabel, monthsBetween, todayKey, type MonthKey } from '../../../lib/dates';
import { formatMoney } from '../../../lib/money';
import { isSettled, monthTotals, netWorthAt, sumByCategory } from '../calc';
import { indexById, useCategories, useMonthTransactions, usePaidInvoices } from '../data';
import { useAssetsData } from '../assetsData';
import { CategoryBars, IncomeExpenseChart, type FlowPoint } from '../charts';
import type { TxEditor } from '../FinancePage';
import styles from '../finance.module.css';

export function SummaryTab({ month, editor, goTo }: { month: MonthKey; editor: TxEditor; goTo: (tab: string) => void }) {
  const txs = useMonthTransactions(month);
  const paidInvoices = usePaidInvoices();
  const categories = useCategories();
  const assets = useAssetsData();
  const start = addMonths(month, -11);
  const yearTxs = useLiveQuery(() => db.finTransactions.where('month').between(start, month, true, true).toArray(), [start, month]);
  const anyTx = useLiveQuery(() => db.finTransactions.limit(1).count(), []);
  const catMap = useMemo(() => indexById(categories), [categories]);

  const flow = useMemo<FlowPoint[]>(() => {
    const map = new Map(monthsBetween(start, month).map((m) => [m, { month: m, income: 0, expense: 0 }]));
    for (const t of yearTxs ?? []) {
      const p = map.get(t.month);
      if (p) p[t.type] += t.amount;
    }
    // Começa no primeiro mês com movimento, para não exibir meses vazios antes do uso.
    const points = [...map.values()];
    const first = points.findIndex((p) => p.income || p.expense);
    return first < 0 ? [] : points.slice(first);
  }, [yearTxs, start, month]);

  const byCat = useMemo(() => {
    const sums = [...sumByCategory(txs ?? [], 'expense').entries()]
      .map(([id, value]) => ({ name: id ? (catMap.get(id)?.name ?? 'Categoria removida') : 'Sem categoria', value }))
      .sort((a, b) => b.value - a.value);
    if (sums.length <= 7) return sums;
    const rest = sums.slice(6).reduce((a, s) => a + s.value, 0);
    return [...sums.slice(0, 6), { name: 'Outras', value: rest }];
  }, [txs, catMap]);

  if (!txs || !paidInvoices || !categories || !assets || anyTx === undefined) return null;

  if (anyTx === 0 && assets.assets.length === 0) {
    return (
      <Card tone="flat">
        <EmptyState
          title="Suas finanças começam aqui"
          text="Registre sua primeira receita ou despesa. Os totais, gráficos e o planejamento se montam sozinhos a partir dos seus registros."
          action={
            <Button variant="primary" icon="plus" onClick={() => editor.openNew('expense')}>
              Registrar primeira despesa
            </Button>
          }
        />
      </Card>
    );
  }

  const t = monthTotals(txs, paidInvoices);
  const pendingExpense = t.expense - t.expenseSettled;
  const pendingIncome = t.income - t.incomeSettled;
  const net = netWorthAt(assets.assets, assets.snaps, todayKey());
  const overdueCount = txs.filter((x) => !isSettled(x, paidInvoices) && !x.cardId && x.date < todayKey()).length;

  return (
    <div className={styles.stack}>
      <div className={styles.stats}>
        <Stat label="Receitas" value={formatMoney(t.income)} sub={pendingIncome ? `${formatMoney(pendingIncome)} a receber` : 'Tudo recebido'} />
        <Stat label="Despesas" value={formatMoney(t.expense)} sub={pendingExpense ? `${formatMoney(pendingExpense)} a pagar` : 'Tudo pago'} />
        <Stat label="Saldo do mês" value={formatMoney(t.balance)} tone={t.balance < 0 ? 'negative' : 'default'} sub="Receitas − despesas previstas" />
        <Stat
          label="Patrimônio"
          value={assets.assets.length ? formatMoney(net) : '—'}
          sub={
            <button type="button" className={styles.linkBtn} onClick={() => goTo('patrimonio')}>
              {assets.assets.length ? 'Ver patrimônio' : 'Cadastrar patrimônio'}
            </button>
          }
        />
      </div>

      {overdueCount > 0 && (
        <Card tone="rose">
          <div className={styles.filterRow}>
            <p>
              Há <strong>{overdueCount}</strong> {overdueCount === 1 ? 'conta vencida' : 'contas vencidas'} sem pagamento registrado neste mês.
            </p>
            <Button size="sm" onClick={() => goTo('contas')}>
              Ver contas
            </Button>
          </div>
        </Card>
      )}

      <Grid min={340}>
        <Card title="Receitas e despesas" eyebrow="Últimos meses">
          {flow.length ? <IncomeExpenseChart data={flow} /> : <p className={styles.muted}>Sem movimento no período.</p>}
        </Card>
        <Card title="Para onde foi o dinheiro" eyebrow={monthLabel(month)}>
          {byCat.length ? <CategoryBars data={byCat} /> : <p className={styles.muted}>Nenhuma despesa neste mês.</p>}
        </Card>
      </Grid>
    </div>
  );
}
