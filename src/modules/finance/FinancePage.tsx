import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button, MonthNav, PageHeader, Tabs } from '../../components/ui';
import { addMonths, currentMonth, type MonthKey } from '../../lib/dates';
import { sectionNumber } from '../../app/sections';
import { ensureRecurrences } from './repo';
import { TxForm } from './TxForm';
import { SummaryTab } from './tabs/SummaryTab';
import { TransactionsTab } from './tabs/TransactionsTab';
import { BillsTab } from './tabs/BillsTab';
import { CardsTab } from './tabs/CardsTab';
import { PlanningTab } from './tabs/PlanningTab';
import { AssetsTab } from './tabs/AssetsTab';
import { GoalsTab } from './tabs/GoalsTab';
import type { FinTransaction, FlowType } from './types';
import styles from './finance.module.css';

const TABS = [
  { value: 'resumo', label: 'Resumo' },
  { value: 'lancamentos', label: 'Lançamentos' },
  { value: 'contas', label: 'Contas a pagar' },
  { value: 'cartoes', label: 'Cartões' },
  { value: 'planejamento', label: 'Planejamento' },
  { value: 'patrimonio', label: 'Patrimônio' },
  { value: 'metas', label: 'Metas & reserva' },
] as const;

type TabId = (typeof TABS)[number]['value'];
/** Abas que dependem do mês selecionado. */
const MONTH_TABS: TabId[] = ['resumo', 'lancamentos', 'contas', 'cartoes', 'planejamento'];

export interface TxEditor {
  openNew: (type: FlowType) => void;
  openEdit: (tx: FinTransaction) => void;
}

export function FinancePage() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find((t) => t.value === params.get('aba'))?.value ?? 'resumo') as TabId;
  const month = (/^\d{4}-\d{2}$/.test(params.get('mes') ?? '') ? params.get('mes')! : currentMonth()) as MonthKey;

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) next.delete(k);
      else next.set(k, v);
    }
    setParams(next, { replace: true });
  };

  // Gera os lançamentos de recorrências até o mês visto (ou o próximo).
  useEffect(() => {
    const upTo = month > addMonths(currentMonth(), 1) ? month : addMonths(currentMonth(), 1);
    ensureRecurrences(upTo).catch((e) => console.error('[EIXO] recorrências', e));
  }, [month]);

  const [form, setForm] = useState<{ open: boolean; tx: FinTransaction | null; type: FlowType }>({
    open: false,
    tx: null,
    type: 'expense',
  });
  const editor: TxEditor = {
    openNew: (type) => setForm({ open: true, tx: null, type }),
    openEdit: (tx) => setForm({ open: true, tx, type: tx.type }),
  };

  // Atalho da Visão geral: /financas?novo=despesa abre o formulário direto.
  const novo = params.get('novo');
  useEffect(() => {
    if (novo !== 'despesa' && novo !== 'receita') return;
    setForm({ open: true, tx: null, type: novo === 'receita' ? 'income' : 'expense' });
    update({ novo: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [novo]);

  return (
    <>
      <PageHeader
        eyebrow={`Área ${sectionNumber('finance')}`}
        title="Finanças"
        subtitle="Receitas, despesas, patrimônio e planos."
        actions={
          <>
            <Button variant="primary" icon="plus" onClick={() => editor.openNew('expense')}>
              Despesa
            </Button>
            <Button icon="plus" onClick={() => editor.openNew('income')}>
              Receita
            </Button>
          </>
        }
      />

      <Tabs label="Seções de Finanças" value={tab} onChange={(v) => update({ aba: v === 'resumo' ? null : v })} options={[...TABS]} />

      {MONTH_TABS.includes(tab) && (
        <div className={styles.monthBar}>
          <MonthNav value={month} onChange={(m) => update({ mes: m === currentMonth() ? null : m })} />
        </div>
      )}

      {tab === 'resumo' && <SummaryTab month={month} editor={editor} goTo={(t) => update({ aba: t })} />}
      {tab === 'lancamentos' && <TransactionsTab month={month} editor={editor} />}
      {tab === 'contas' && <BillsTab month={month} editor={editor} />}
      {tab === 'cartoes' && <CardsTab month={month} editor={editor} />}
      {tab === 'planejamento' && <PlanningTab month={month} />}
      {tab === 'patrimonio' && <AssetsTab />}
      {tab === 'metas' && <GoalsTab />}

      <TxForm open={form.open} tx={form.tx} defaultType={form.type} onClose={() => setForm((f) => ({ ...f, open: false }))} />
    </>
  );
}
