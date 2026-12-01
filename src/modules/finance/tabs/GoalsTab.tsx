import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Button,
  Card,
  EmptyState,
  FieldRow,
  IconButton,
  Modal,
  ProgressBar,
  SelectField,
  Stat,
  Tag,
  TextArea,
  TextField,
  useConfirm,
  useToast,
} from '../../../components/ui';
import { db } from '../../../db/db';
import { currentMonth, dateBR, todayKey } from '../../../lib/dates';
import { formatMoney, formatMoneyPlain, parseMoney } from '../../../lib/money';
import { useSetting, setSetting } from '../../../services/settings';
import { averageMonthlyExpense, balanceAt, monthlyNeeded } from '../calc';
import { useAssetsData } from '../assetsData';
import { addGoalEntry, deleteGoal, deleteGoalEntry, DEFAULT_RESERVE, RESERVE_KEY, saveGoal, type ReserveConfig } from '../repo';
import type { FinGoal } from '../types';
import styles from '../finance.module.css';

/** Despesas totais por mês (para a média da reserva). */
export function useExpenseByMonth() {
  return useLiveQuery(async () => {
    const map = new Map<string, number>();
    await db.finTransactions
      .where('type')
      .equals('expense')
      .each((t) => map.set(t.month, (map.get(t.month) ?? 0) + t.amount));
    return map;
  }, []);
}

export function GoalsTab() {
  return (
    <div className={styles.stack}>
      <ReserveCard />
      <GoalsSection />
    </div>
  );
}

/* --------------------------- Reserva de emergência --------------------------- */

function ReserveCard() {
  const data = useAssetsData();
  const expenses = useExpenseByMonth();
  const config = useSetting<ReserveConfig>(RESERVE_KEY, DEFAULT_RESERVE);
  const [editing, setEditing] = useState(false);

  if (!data || !expenses || !config) return null;
  const avg = averageMonthlyExpense(expenses, currentMonth());
  const target = config.mode === 'fixed' ? config.amount : avg ? avg * config.months : 0;
  const current = data.reserveNow;
  const coveredMonths = avg ? current / avg : null;
  const reserveAssets = data.assets.filter((a) => a.isReserve && !a.archived);

  return (
    <Card
      title="Reserva de emergência"
      eyebrow="Segurança"
      tone="rose"
      action={
        <Button size="sm" variant="quiet" icon="edit" onClick={() => setEditing(true)}>
          Ajustar meta
        </Button>
      }
    >
      <div className={styles.stats}>
        <Stat label="Reserva atual" value={formatMoney(current)} sub={reserveAssets.length ? reserveAssets.map((a) => a.name).join(', ') : 'Nenhum item marcado como reserva'} />
        <Stat
          label="Meta"
          value={target ? formatMoney(target) : '—'}
          sub={
            config.mode === 'fixed'
              ? 'Valor fixo definido por você'
              : avg
                ? `${config.months} meses × média de ${formatMoney(avg)}`
                : 'Registre despesas para calcular a média'
          }
        />
        <Stat
          label="Cobertura"
          value={coveredMonths !== null ? `${coveredMonths.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} meses` : '—'}
          sub="Quantos meses de despesas a reserva cobre"
        />
      </div>
      {target > 0 && (
        <div className={styles.limit}>
          <ProgressBar value={current} max={target} label="Progresso da reserva" />
          <p className={styles.muted}>
            {current >= target ? 'Meta atingida.' : `Faltam ${formatMoney(target - current)} (${Math.floor((current / target) * 100)}% concluído).`}
          </p>
        </div>
      )}
      {reserveAssets.length === 0 && (
        <p className={styles.formNote}>
          Para acompanhar a reserva, cadastre (ou edite) um item em Patrimônio e marque “Faz parte da reserva de emergência”.
        </p>
      )}
      <ReserveForm open={editing} config={config} onClose={() => setEditing(false)} />
    </Card>
  );
}

function ReserveForm({ open, config, onClose }: { open: boolean; config: ReserveConfig; onClose: () => void }) {
  const [mode, setMode] = useState(config.mode);
  const [months, setMonths] = useState(String(config.months));
  const [amount, setAmount] = useState(config.amount ? formatMoneyPlain(config.amount) : '');
  const [error, setError] = useState('');
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setMode(config.mode);
      setMonths(String(config.months));
      setAmount(config.amount ? formatMoneyPlain(config.amount) : '');
      setError('');
    }
  }

  const save = async () => {
    const m = Number(months);
    const a = parseMoney(amount) ?? 0;
    if (mode === 'months' && !(m >= 1 && m <= 36)) return setError('Escolha entre 1 e 36 meses.');
    if (mode === 'fixed' && a <= 0) return setError('Informe o valor da meta.');
    await setSetting(RESERVE_KEY, { mode, months: m || 6, amount: a } satisfies ReserveConfig);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Reserva de emergência"
      title="Meta da reserva"
      size="sm"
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
      <SelectField label="Como definir a meta" value={mode} onChange={(e) => setMode(e.target.value as ReserveConfig['mode'])}>
        <option value="months">Meses de despesas (média dos últimos 3 meses)</option>
        <option value="fixed">Valor fixo</option>
      </SelectField>
      {mode === 'months' ? (
        <TextField label="Quantos meses" type="number" min={1} max={36} value={months} onChange={(e) => setMonths(e.target.value)} hint="O comum é entre 6 e 12 meses." />
      ) : (
        <TextField label="Valor da meta" inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} />
      )}
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}

/* ------------------------------- Metas ------------------------------- */

function GoalsSection() {
  const goals = useLiveQuery(() => db.finGoals.toArray(), []);
  const entries = useLiveQuery(() => db.finGoalEntries.toArray(), []);
  const assets = useAssetsData();
  const confirm = useConfirm();
  const toast = useToast();
  const [form, setForm] = useState<{ open: boolean; goal: FinGoal | null }>({ open: false, goal: null });
  const [entryGoal, setEntryGoal] = useState<FinGoal | null>(null);
  const [historyGoal, setHistoryGoal] = useState<FinGoal | null>(null);
  const today = todayKey();

  const progressOf = useMemo(() => {
    return (g: FinGoal): number => {
      if (g.assetId && assets) return balanceAt(assets.snaps.get(g.assetId) ?? [], today) ?? 0;
      return (entries ?? []).filter((e) => e.goalId === g.id).reduce((a, e) => a + e.amount, 0);
    };
  }, [assets, entries, today]);

  if (!goals || !entries || !assets) return null;

  const remove = async (g: FinGoal) => {
    const ok = await confirm({
      title: `Excluir a meta "${g.name}"?`,
      message: 'A meta e os valores registrados nela serão apagados. Esta ação não pode ser desfeita.',
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (!ok) return;
    await deleteGoal(g.id);
    toast('Meta excluída');
  };

  return (
    <>
      <div className={styles.filterRow}>
        <h2 className={styles.h2}>Metas financeiras</h2>
        <Button icon="plus" onClick={() => setForm({ open: true, goal: null })}>
          Nova meta
        </Button>
      </div>

      {goals.length === 0 ? (
        <Card tone="flat">
          <EmptyState title="Nenhuma meta ainda" text="Uma viagem, um curso, a troca do carro… Defina o valor, o prazo e acompanhe quanto já guardou." />
        </Card>
      ) : (
        <div className={styles.goalGrid}>
          {goals.map((g) => {
            const p = progressOf(g);
            const remaining = Math.max(g.target - p, 0);
            const perMonth = monthlyNeeded(remaining, today, g.deadline);
            const done = p >= g.target;
            const asset = g.assetId ? assets.assets.find((a) => a.id === g.assetId) : undefined;
            return (
              <Card
                key={g.id}
                title={g.name}
                eyebrow={g.deadline ? `Até ${dateBR(g.deadline)}` : 'Sem prazo'}
                action={done ? <Tag tone="ok">Atingida</Tag> : undefined}
              >
                <p className={styles.goalValue}>
                  <span className="numeric">{formatMoney(p)}</span>
                  <span className={styles.muted}> de {formatMoney(g.target)}</span>
                </p>
                <ProgressBar value={p} max={g.target} label={`Progresso de ${g.name}`} />
                <p className={styles.muted}>
                  {done
                    ? 'Parabéns — meta alcançada.'
                    : `Faltam ${formatMoney(remaining)}${perMonth ? ` · cerca de ${formatMoney(perMonth)} por mês` : ''}.`}
                </p>
                {asset && <p className={styles.txMeta}>Acompanha o saldo de “{asset.name}”.</p>}
                <div className={styles.goalActions}>
                  {!g.assetId && (
                    <Button size="sm" onClick={() => setEntryGoal(g)}>
                      Guardar valor
                    </Button>
                  )}
                  {!g.assetId && <IconButton icon="search" label="Histórico" onClick={() => setHistoryGoal(g)} />}
                  <IconButton icon="edit" label={`Editar ${g.name}`} onClick={() => setForm({ open: true, goal: g })} />
                  <IconButton icon="trash" label={`Excluir ${g.name}`} onClick={() => remove(g)} />
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <GoalForm open={form.open} goal={form.goal} onClose={() => setForm({ open: false, goal: null })} />
      <EntryForm goal={entryGoal} onClose={() => setEntryGoal(null)} />
      <Modal open={historyGoal !== null} onClose={() => setHistoryGoal(null)} eyebrow="Histórico" title={historyGoal?.name ?? ''} footer={<Button onClick={() => setHistoryGoal(null)}>Fechar</Button>}>
        {historyGoal && (
          <ul className={styles.catList}>
            {entries
              .filter((e) => e.goalId === historyGoal.id)
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((e) => (
                <li key={e.id}>
                  <span className={styles.catName}>
                    {dateBR(e.date)} · <span className="numeric">{formatMoney(e.amount)}</span>
                    {e.note && <span className={styles.txMeta}> · {e.note}</span>}
                  </span>
                  <IconButton icon="trash" label="Excluir valor" onClick={() => deleteGoalEntry(e.id)} />
                </li>
              ))}
          </ul>
        )}
      </Modal>
    </>
  );
}

function GoalForm({ open, goal, onClose }: { open: boolean; goal: FinGoal | null; onClose: () => void }) {
  const assets = useAssetsData();
  const toast = useToast();
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [deadline, setDeadline] = useState('');
  const [assetId, setAssetId] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const formKey = open ? (goal?.id ?? 'nova') : '';
  if (formKey !== key) {
    setKey(formKey);
    setName(goal?.name ?? '');
    setTarget(goal ? formatMoneyPlain(goal.target) : '');
    setDeadline(goal?.deadline ?? '');
    setAssetId(goal?.assetId ?? '');
    setNotes(goal?.notes ?? '');
    setError('');
  }

  const save = async () => {
    const t = parseMoney(target);
    if (!name.trim()) return setError('Dê um nome à meta.');
    if (!t || t <= 0) return setError('Informe o valor da meta.');
    await saveGoal({ id: goal?.id, name, target: t, deadline: deadline || undefined, assetId: assetId || undefined, notes });
    toast(goal ? 'Meta atualizada' : 'Meta criada', 'ok');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Metas"
      title={goal ? 'Editar meta' : 'Nova meta'}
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
      <TextField label="Nome" placeholder="Ex.: Viagem de férias" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoFocus={!goal} />
      <FieldRow>
        <TextField label="Valor da meta" inputMode="decimal" placeholder="0,00" value={target} onChange={(e) => setTarget(e.target.value)} />
        <TextField label="Prazo (opcional)" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
      </FieldRow>
      <SelectField
        label="Como acompanhar"
        value={assetId}
        onChange={(e) => setAssetId(e.target.value)}
        hint="Vincule a um item do Patrimônio para usar o saldo dele, ou registre os valores guardados manualmente."
      >
        <option value="">Registrar valores guardados manualmente</option>
        {(assets?.assets ?? [])
          .filter((a) => !a.archived && a.kind !== 'divida')
          .map((a) => (
            <option key={a.id} value={a.id}>
              Saldo de {a.name}
            </option>
          ))}
      </SelectField>
      <TextArea label="Observações" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}

function EntryForm({ goal, onClose }: { goal: FinGoal | null; onClose: () => void }) {
  const toast = useToast();
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayKey());
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [forId, setForId] = useState('');
  if ((goal?.id ?? '') !== forId) {
    setForId(goal?.id ?? '');
    setAmount('');
    setDate(todayKey());
    setNote('');
    setError('');
  }

  const save = async () => {
    const v = parseMoney(amount);
    if (!v) return setError('Informe um valor (use − para retirada).');
    await addGoalEntry(goal!.id, v, date, note);
    toast(v > 0 ? 'Valor guardado' : 'Retirada registrada', 'ok');
    onClose();
  };

  return (
    <Modal
      open={goal !== null}
      onClose={onClose}
      eyebrow={goal?.name}
      title="Guardar valor"
      size="sm"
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
      <TextField label="Valor" inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} hint="Use − para registrar uma retirada." autoFocus />
      <TextField label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      <TextField label="Observação (opcional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} />
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}
