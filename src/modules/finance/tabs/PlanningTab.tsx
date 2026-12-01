import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, EmptyState, ProgressBar, Stat, useConfirm, useToast } from '../../../components/ui';
import { db } from '../../../db/db';
import { addMonths, monthLabel, type MonthKey } from '../../../lib/dates';
import { formatMoney, formatMoneyPlain, parseMoney } from '../../../lib/money';
import { sumByCategory } from '../calc';
import { useCategories, useMonthTransactions } from '../data';
import { copyBudgets, setBudget } from '../repo';
import { CategoryManager } from '../CategoryManager';
import type { FinCategory, FlowType } from '../types';
import styles from '../finance.module.css';

export function PlanningTab({ month }: { month: MonthKey }) {
  const categories = useCategories();
  const txs = useMonthTransactions(month);
  const budgets = useLiveQuery(() => db.finBudgets.where('month').equals(month).toArray(), [month]);
  const prevCount = useLiveQuery(() => db.finBudgets.where('month').equals(addMonths(month, -1)).count(), [month]);
  const confirm = useConfirm();
  const toast = useToast();
  const [catsOpen, setCatsOpen] = useState(false);

  const budgetMap = useMemo(() => new Map((budgets ?? []).map((b) => [b.categoryId, b.amount])), [budgets]);
  const spent = useMemo(() => sumByCategory(txs ?? [], 'expense'), [txs]);
  const earned = useMemo(() => sumByCategory(txs ?? [], 'income'), [txs]);

  if (!categories || !txs || !budgets) return null;

  const rowsFor = (kind: FlowType) =>
    categories.filter((c) => c.kind === kind && (!c.archived || budgetMap.has(c.id) || (kind === 'expense' ? spent : earned).has(c.id)));

  const total = (kind: FlowType) => rowsFor(kind).reduce((a, c) => a + (budgetMap.get(c.id) ?? 0), 0);
  const incomePlanned = total('income');
  const expensePlanned = total('expense');
  const incomeReal = [...earned.values()].reduce((a, b) => a + b, 0);
  const expenseReal = [...spent.values()].reduce((a, b) => a + b, 0);

  const copyPrev = async () => {
    const prev = addMonths(month, -1);
    if (budgets.length) {
      const ok = await confirm({
        title: 'Substituir o planejamento deste mês?',
        message: `Os valores de ${monthLabel(month)} serão trocados pelos de ${monthLabel(prev)}.`,
        confirmLabel: 'Substituir',
      });
      if (!ok) return;
    }
    const n = await copyBudgets(prev, month);
    toast(`${n} valores copiados de ${monthLabel(prev)}`, 'ok');
  };

  if (categories.length === 0) {
    return (
      <Card tone="flat">
        <EmptyState
          title="Crie suas categorias para planejar"
          text="O orçamento é definido por categoria. Crie as suas ou comece com sugestões editáveis."
          action={<Button onClick={() => setCatsOpen(true)}>Gerenciar categorias</Button>}
        />
        <CategoryManager open={catsOpen} onClose={() => setCatsOpen(false)} />
      </Card>
    );
  }

  return (
    <div className={styles.stack}>
      <div className={styles.stats}>
        <Stat label="Receitas previstas" value={formatMoney(incomePlanned)} sub={`Recebido/lançado: ${formatMoney(incomeReal)}`} />
        <Stat label="Despesas orçadas" value={formatMoney(expensePlanned)} sub={`Gasto/lançado: ${formatMoney(expenseReal)}`} />
        <Stat
          label="Saldo planejado"
          value={formatMoney(incomePlanned - expensePlanned)}
          tone={incomePlanned - expensePlanned < 0 ? 'negative' : 'default'}
          sub={`Saldo real até agora: ${formatMoney(incomeReal - expenseReal)}`}
        />
      </div>

      <div className={styles.filterRow}>
        <p className={styles.muted}>Defina quanto pretende gastar ou receber em cada categoria. Deixe vazio para não orçar.</p>
        <span>
          {prevCount ? (
            <Button size="sm" variant="quiet" onClick={copyPrev}>
              Copiar de {monthLabel(addMonths(month, -1))}
            </Button>
          ) : null}
          <Button size="sm" variant="quiet" onClick={() => setCatsOpen(true)}>
            Categorias
          </Button>
        </span>
      </div>

      <BudgetTable title="Despesas" kind="expense" month={month} rows={rowsFor('expense')} budgetMap={budgetMap} real={spent} />
      <BudgetTable title="Receitas" kind="income" month={month} rows={rowsFor('income')} budgetMap={budgetMap} real={earned} />

      <CategoryManager open={catsOpen} onClose={() => setCatsOpen(false)} />
    </div>
  );
}

interface BudgetTableProps {
  title: string;
  kind: FlowType;
  month: MonthKey;
  rows: FinCategory[];
  budgetMap: Map<string, number>;
  real: Map<string, number>;
}

function BudgetTable({ title, kind, month, rows, budgetMap, real }: BudgetTableProps) {
  const uncategorized = real.get('') ?? 0;
  if (rows.length === 0 && !uncategorized) return null;
  return (
    <Card title={title} eyebrow={monthLabel(month)}>
      <div className={styles.budgetHead} aria-hidden="true">
        <span>Categoria</span>
        <span>{kind === 'expense' ? 'Orçado' : 'Previsto'}</span>
        <span>{kind === 'expense' ? 'Gasto' : 'Recebido'}</span>
        <span>{kind === 'expense' ? 'Restante' : 'Diferença'}</span>
      </div>
      <ul className={styles.budgetList}>
        {rows.map((c) => (
          <BudgetRow key={`${month}:${c.id}:${budgetMap.get(c.id) ?? 0}`} kind={kind} month={month} cat={c} planned={budgetMap.get(c.id) ?? 0} real={real.get(c.id) ?? 0} />
        ))}
        {uncategorized > 0 && (
          <li className={styles.budgetRow}>
            <span className={styles.budgetName}>Sem categoria</span>
            <span className={styles.muted}>—</span>
            <span className="numeric">{formatMoney(uncategorized)}</span>
            <span />
          </li>
        )}
      </ul>
    </Card>
  );
}

function BudgetRow({ kind, month, cat, planned, real }: { kind: FlowType; month: MonthKey; cat: FinCategory; planned: number; real: number }) {
  const [value, setValue] = useState(planned ? formatMoneyPlain(planned) : '');
  const [invalid, setInvalid] = useState(false);
  const diff = planned - real;

  const commit = async () => {
    if (!value.trim()) {
      setInvalid(false);
      if (planned) await setBudget(month, cat.id, null);
      return;
    }
    const v = parseMoney(value);
    if (v === null || v < 0) return setInvalid(true);
    setInvalid(false);
    setValue(v ? formatMoneyPlain(v) : '');
    if (v !== planned) await setBudget(month, cat.id, v);
  };

  const over = kind === 'expense' && planned > 0 && real > planned;

  return (
    <li className={styles.budgetRow}>
      <span className={styles.budgetName}>{cat.name}</span>
      <input
        className={`${styles.budgetInput} ${invalid ? styles.inputInvalid : ''}`}
        inputMode="decimal"
        placeholder="—"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        aria-label={`${kind === 'expense' ? 'Orçamento' : 'Previsão'} de ${cat.name}`}
      />
      <span className="numeric">{formatMoney(real)}</span>
      <span className={`numeric ${over ? styles.negative : ''}`}>
        {planned ? (over ? `− ${formatMoney(-diff)}` : formatMoney(diff)) : '—'}
      </span>
      {planned > 0 && (
        <span className={styles.budgetBar}>
          <ProgressBar value={real} max={planned} label={`${cat.name}: ${Math.round((real / planned) * 100)}%`} />
        </span>
      )}
    </li>
  );
}
