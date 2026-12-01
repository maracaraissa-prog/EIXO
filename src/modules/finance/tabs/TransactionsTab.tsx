import { useMemo, useState } from 'react';
import { Button, Card, EmptyState, Segmented, SelectField, TextField } from '../../../components/ui';
import { dayLong, type MonthKey } from '../../../lib/dates';
import { formatMoney } from '../../../lib/money';
import { byDateDesc, indexById, useCards, useCategories, useMonthTransactions, usePaidInvoices } from '../data';
import { isSettled, monthTotals } from '../calc';
import { TxRow } from '../TxRow';
import { CategoryManager } from '../CategoryManager';
import type { TxEditor } from '../FinancePage';
import styles from '../finance.module.css';

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

export function TransactionsTab({ month, editor }: { month: MonthKey; editor: TxEditor }) {
  const txs = useMonthTransactions(month);
  const categories = useCategories();
  const cards = useCards();
  const paidInvoices = usePaidInvoices();
  const [type, setType] = useState<'all' | 'income' | 'expense'>('all');
  const [cat, setCat] = useState('');
  const [status, setStatus] = useState<'all' | 'settled' | 'pending'>('all');
  const [query, setQuery] = useState('');
  const [catsOpen, setCatsOpen] = useState(false);

  const catMap = useMemo(() => indexById(categories), [categories]);
  const cardMap = useMemo(() => indexById(cards), [cards]);

  const filtered = useMemo(() => {
    if (!txs || !paidInvoices) return [];
    const q = normalize(query.trim());
    return txs
      .filter((t) => type === 'all' || t.type === type)
      .filter((t) => !cat || (cat === '__none' ? !t.categoryId : t.categoryId === cat))
      .filter((t) => status === 'all' || (status === 'settled') === isSettled(t, paidInvoices))
      .filter((t) => !q || normalize(`${t.description} ${t.notes ?? ''}`).includes(q))
      .sort(byDateDesc);
  }, [txs, paidInvoices, type, cat, status, query]);

  const groups = useMemo(() => {
    const map = new Map<string, typeof filtered>();
    for (const t of filtered) {
      const list = map.get(t.date) ?? [];
      list.push(t);
      map.set(t.date, list);
    }
    return [...map.entries()];
  }, [filtered]);

  const totals = paidInvoices ? monthTotals(filtered, paidInvoices) : null;
  const loading = !txs || !categories || !cards || !paidInvoices;
  const filtering = type !== 'all' || cat || status !== 'all' || query;

  return (
    <div className={styles.stack}>
      <div className={styles.filters}>
        <TextField label="Pesquisar" placeholder="Descrição ou observação" value={query} onChange={(e) => setQuery(e.target.value)} />
        <SelectField label="Categoria" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">Todas</option>
          <option value="__none">Sem categoria</option>
          {(categories ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
        <SelectField label="Situação" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="all">Todas</option>
          <option value="settled">Pagas / recebidas</option>
          <option value="pending">Pendentes</option>
        </SelectField>
      </div>
      <div className={styles.filterRow}>
        <Segmented
          label="Tipo"
          value={type}
          onChange={setType}
          options={[
            { value: 'all', label: 'Todos' },
            { value: 'expense', label: 'Despesas' },
            { value: 'income', label: 'Receitas' },
          ]}
        />
        <Button size="sm" variant="quiet" onClick={() => setCatsOpen(true)}>
          Gerenciar categorias
        </Button>
      </div>

      {loading ? null : filtered.length === 0 ? (
        <Card tone="flat">
          <EmptyState
            title={filtering ? 'Nenhum lançamento encontrado' : 'Nenhum lançamento neste mês'}
            text={filtering ? 'Ajuste os filtros para ver outros registros.' : 'Registre receitas e despesas pelos botões no topo da página.'}
            action={
              !filtering && (
                <Button icon="plus" onClick={() => editor.openNew('expense')}>
                  Registrar despesa
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <>
          {groups.map(([date, list]) => (
            <section key={date} className={styles.dayGroup}>
              <h3 className={styles.dayTitle}>{dayLong(date)}</h3>
              <ul className={styles.txList}>
                {list.map((t) => (
                  <TxRow key={t.id} tx={t} categories={catMap} cards={cardMap} paidInvoices={paidInvoices!} onEdit={editor.openEdit} />
                ))}
              </ul>
            </section>
          ))}
          {totals && (
            <div className={styles.totalsBar}>
              <span>
                {filtered.length} {filtered.length === 1 ? 'lançamento' : 'lançamentos'}
              </span>
              <span>
                Receitas <strong className="numeric">{formatMoney(totals.income)}</strong>
              </span>
              <span>
                Despesas <strong className="numeric">{formatMoney(totals.expense)}</strong>
              </span>
              <span>
                Saldo <strong className="numeric">{formatMoney(totals.balance)}</strong>
              </span>
            </div>
          )}
        </>
      )}

      <CategoryManager open={catsOpen} onClose={() => setCatsOpen(false)} />
    </div>
  );
}
