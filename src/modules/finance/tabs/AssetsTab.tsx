import { useMemo, useState } from 'react';
import {
  Button,
  Card,
  Checkbox,
  EmptyState,
  FieldRow,
  IconButton,
  Modal,
  SelectField,
  Stat,
  Tag,
  TextArea,
  TextField,
  useConfirm,
  useToast,
} from '../../../components/ui';
import { addMonths, currentMonth, dateBR, monthOf, monthsBetween, todayKey } from '../../../lib/dates';
import { formatMoney, formatMoneyPlain, parseMoney } from '../../../lib/money';
import { balanceAt, netWorthAt, netWorthByMonth, totalYield, withYields } from '../calc';
import { useAssetsData } from '../assetsData';
import { closeAsset, deleteAsset, deleteSnapshot, saveAsset, saveSnapshot } from '../repo';
import { NetWorthChart } from '../charts';
import { ASSET_KIND_LABEL, type AssetKind, type FinAsset, type FinSnapshot } from '../types';
import styles from '../finance.module.css';

const KIND_ORDER: AssetKind[] = ['conta', 'investimento', 'imovel', 'veiculo', 'outro', 'divida'];

export function AssetsTab() {
  const data = useAssetsData();
  const confirm = useConfirm();
  const toast = useToast();
  const [assetForm, setAssetForm] = useState<{ open: boolean; asset: FinAsset | null }>({ open: false, asset: null });
  const [snapForm, setSnapForm] = useState<{ asset: FinAsset; snap: FinSnapshot | null } | null>(null);
  const [history, setHistory] = useState<FinAsset | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [cmpA, setCmpA] = useState(`${addMonths(currentMonth(), -1)}-01`);
  const [cmpB, setCmpB] = useState(todayKey());

  const today = todayKey();
  const series = useMemo(() => {
    if (!data) return [];
    const all = [...data.snaps.values()].flat();
    if (!all.length) return [];
    const first = all.reduce((m, s) => (s.date < m ? s.date : m), all[0].date);
    const start = monthOf(first) > addMonths(currentMonth(), -23) ? monthOf(first) : addMonths(currentMonth(), -23);
    return netWorthByMonth(data.assets, data.snaps, monthsBetween(start, currentMonth()));
  }, [data]);

  if (!data) return null;
  const { assets, snaps } = data;
  const visible = assets.filter((a) => showArchived || !a.archived);
  const netNow = netWorthAt(assets, snaps, today);
  const yieldAll = assets.filter((a) => a.kind !== 'divida').reduce((acc, a) => acc + totalYield(snaps.get(a.id) ?? []), 0);
  const debts = assets.filter((a) => a.kind === 'divida').reduce((acc, a) => acc + (balanceAt(snaps.get(a.id) ?? [], today) ?? 0), 0);
  const archivedCount = assets.filter((a) => a.archived).length;

  const close = async (a: FinAsset) => {
    const ok = await confirm({
      title: `Encerrar "${a.name}"?`,
      message: 'Registra saldo zero hoje e arquiva o item. Todo o histórico é preservado e continua nos gráficos.',
      confirmLabel: 'Encerrar',
    });
    if (!ok) return;
    await closeAsset(a.id, today);
    toast('Item encerrado e arquivado');
  };

  const remove = async (a: FinAsset) => {
    const n = snaps.get(a.id)?.length ?? 0;
    const ok = await confirm({
      title: `Excluir "${a.name}" definitivamente?`,
      message: `O item e seus ${n} registros de saldo serão apagados, alterando o histórico do patrimônio. Para preservar o histórico, use "Encerrar". Esta ação não pode ser desfeita.`,
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (!ok) return;
    await deleteAsset(a.id);
    toast('Item excluído');
  };

  if (assets.length === 0) {
    return (
      <>
        <Card tone="flat">
          <EmptyState
            title="Seu patrimônio começa aqui"
            text="Cadastre contas, investimentos, bens e dívidas. Atualize os saldos de tempos em tempos para acompanhar a evolução e os rendimentos."
            action={
              <Button icon="plus" onClick={() => setAssetForm({ open: true, asset: null })}>
                Adicionar item
              </Button>
            }
          />
        </Card>
        <AssetForm open={assetForm.open} asset={assetForm.asset} onClose={() => setAssetForm({ open: false, asset: null })} />
      </>
    );
  }

  return (
    <div className={styles.stack}>
      <div className={styles.stats}>
        <Stat label="Patrimônio líquido" value={formatMoney(netNow)} tone={netNow < 0 ? 'negative' : 'default'} sub="Bens e saldos menos dívidas" />
        <Stat label="Rendimento acumulado" value={formatMoney(yieldAll)} sub="Variação dos saldos, descontados aportes e resgates" />
        <Stat label="Dívidas" value={formatMoney(debts)} />
      </div>

      {series.length > 1 && (
        <Card title="Evolução patrimonial" eyebrow="Fim de cada mês">
          <NetWorthChart data={series} />
        </Card>
      )}

      <div className={styles.filterRow}>
        <h2 className={styles.h2}>Itens</h2>
        <Button icon="plus" onClick={() => setAssetForm({ open: true, asset: null })}>
          Adicionar item
        </Button>
      </div>

      {KIND_ORDER.map((kind) => {
        const list = visible.filter((a) => a.kind === kind);
        if (!list.length) return null;
        return (
          <Card key={kind} eyebrow={ASSET_KIND_LABEL[kind]}>
            <ul className={styles.assetList}>
              {list.map((a) => {
                const s = snaps.get(a.id) ?? [];
                const ys = withYields(s);
                const last = ys[ys.length - 1];
                return (
                  <li key={a.id} className={styles.asset}>
                    <div className={styles.assetMain}>
                      <span className={styles.txDesc}>
                        {a.name} {a.isReserve && <Tag tone="rose">Reserva</Tag>} {a.archived && <Tag>Encerrado</Tag>}
                      </span>
                      <span className={styles.txMeta}>
                        {[a.institution, last ? `atualizado em ${dateBR(last.date)}` : 'sem saldo registrado'].filter(Boolean).join(' · ')}
                        {last?.yield != null && a.kind !== 'divida' && ` · último rendimento ${formatMoney(last.yield)}`}
                      </span>
                    </div>
                    <span className={styles.assetBalance}>{last ? formatMoney(last.balance) : '—'}</span>
                    <div className={styles.assetActions}>
                      {!a.archived && (
                        <Button size="sm" onClick={() => setSnapForm({ asset: a, snap: null })}>
                          Atualizar saldo
                        </Button>
                      )}
                      <IconButton icon="search" label={`Histórico de ${a.name}`} onClick={() => setHistory(a)} />
                      <IconButton icon="edit" label={`Editar ${a.name}`} onClick={() => setAssetForm({ open: true, asset: a })} />
                      {!a.archived ? (
                        <IconButton icon="close" label={`Encerrar ${a.name}`} onClick={() => close(a)} />
                      ) : (
                        <IconButton icon="trash" label={`Excluir ${a.name}`} onClick={() => remove(a)} />
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        );
      })}

      {archivedCount > 0 && (
        <button type="button" className={styles.linkBtn} onClick={() => setShowArchived((v) => !v)}>
          {showArchived ? 'Ocultar encerrados' : `Mostrar encerrados (${archivedCount})`}
        </button>
      )}

      <Card title="Comparar datas" eyebrow="Patrimônio">
        <FieldRow>
          <TextField label="De" type="date" value={cmpA} onChange={(e) => setCmpA(e.target.value)} />
          <TextField label="Até" type="date" value={cmpB} onChange={(e) => setCmpB(e.target.value)} />
        </FieldRow>
        {cmpA && cmpB && (
          <CompareResult a={netWorthAt(assets, snaps, cmpA)} b={netWorthAt(assets, snaps, cmpB)} dateA={cmpA} dateB={cmpB} />
        )}
      </Card>

      <AssetForm open={assetForm.open} asset={assetForm.asset} onClose={() => setAssetForm({ open: false, asset: null })} />
      <SnapshotForm state={snapForm} snaps={snapForm ? (snaps.get(snapForm.asset.id) ?? []) : []} onClose={() => setSnapForm(null)} />
      <HistoryModal
        asset={history}
        snaps={history ? (snaps.get(history.id) ?? []) : []}
        onClose={() => setHistory(null)}
        onEdit={(snap) => history && setSnapForm({ asset: history, snap })}
      />
    </div>
  );
}

function CompareResult({ a, b, dateA, dateB }: { a: number; b: number; dateA: string; dateB: string }) {
  const diff = b - a;
  const pct = a !== 0 ? (diff / Math.abs(a)) * 100 : null;
  return (
    <div className={styles.compare}>
      <Stat label={dateBR(dateA)} value={formatMoney(a)} />
      <Stat label={dateBR(dateB)} value={formatMoney(b)} />
      <Stat
        label="Variação"
        value={`${diff >= 0 ? '+ ' : '− '}${formatMoney(Math.abs(diff))}`}
        tone={diff < 0 ? 'negative' : diff > 0 ? 'positive' : 'default'}
        sub={pct !== null ? `${pct >= 0 ? '+' : ''}${pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%` : undefined}
      />
    </div>
  );
}

/* ---------------------------- Formulários ---------------------------- */

function AssetForm({ open, asset, onClose }: { open: boolean; asset: FinAsset | null; onClose: () => void }) {
  const toast = useToast();
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<AssetKind>('conta');
  const [institution, setInstitution] = useState('');
  const [isReserve, setIsReserve] = useState(false);
  const [notes, setNotes] = useState('');
  const [balance, setBalance] = useState('');
  const [date, setDate] = useState(todayKey());
  const [error, setError] = useState('');

  const formKey = open ? (asset?.id ?? 'novo') : '';
  if (formKey !== key) {
    setKey(formKey);
    setName(asset?.name ?? '');
    setKind(asset?.kind ?? 'conta');
    setInstitution(asset?.institution ?? '');
    setIsReserve(asset?.isReserve ?? false);
    setNotes(asset?.notes ?? '');
    setBalance('');
    setDate(todayKey());
    setError('');
  }

  const save = async () => {
    if (!name.trim()) return setError('Dê um nome ao item.');
    const b = balance.trim() ? parseMoney(balance) : null;
    if (balance.trim() && (b === null || b < 0)) return setError('Saldo inválido. Para dívidas, informe o valor devido (positivo).');
    await saveAsset({ id: asset?.id, name, kind, institution, isReserve: kind === 'divida' ? false : isReserve, notes }, !asset && b !== null ? { date, balance: b } : undefined);
    toast(asset ? 'Item atualizado' : 'Item adicionado', 'ok');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Patrimônio"
      title={asset ? 'Editar item' : 'Novo item'}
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
      <TextField label="Nome" placeholder="Ex.: Tesouro Selic" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoFocus={!asset} />
      <FieldRow>
        <SelectField label="Tipo" value={kind} onChange={(e) => setKind(e.target.value as AssetKind)}>
          {KIND_ORDER.map((k) => (
            <option key={k} value={k}>
              {ASSET_KIND_LABEL[k]}
            </option>
          ))}
        </SelectField>
        <TextField label="Instituição (opcional)" value={institution} onChange={(e) => setInstitution(e.target.value)} maxLength={60} />
      </FieldRow>
      {!asset && (
        <FieldRow>
          <TextField
            label={kind === 'divida' ? 'Valor devido hoje' : 'Saldo atual'}
            inputMode="decimal"
            placeholder="0,00"
            value={balance}
            onChange={(e) => setBalance(e.target.value)}
            hint="Opcional — pode registrar depois."
          />
          <TextField label="Data do saldo" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </FieldRow>
      )}
      {kind !== 'divida' && (
        <Checkbox
          label="Faz parte da reserva de emergência"
          hint="O saldo deste item conta para a reserva em Metas & reserva."
          checked={isReserve}
          onChange={(e) => setIsReserve(e.target.checked)}
        />
      )}
      <TextArea label="Observações" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}

function SnapshotForm({
  state,
  snaps,
  onClose,
}: {
  state: { asset: FinAsset; snap: FinSnapshot | null } | null;
  snaps: FinSnapshot[];
  onClose: () => void;
}) {
  const toast = useToast();
  const [key, setKey] = useState('');
  const [date, setDate] = useState(todayKey());
  const [balance, setBalance] = useState('');
  const [flow, setFlow] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const formKey = state ? `${state.asset.id}:${state.snap?.id ?? 'novo'}` : '';
  if (formKey !== key) {
    setKey(formKey);
    setDate(state?.snap?.date ?? todayKey());
    setBalance(state?.snap ? formatMoneyPlain(state.snap.balance) : '');
    setFlow(state?.snap?.flow ? formatMoneyPlain(state.snap.flow) : '');
    setNote(state?.snap?.note ?? '');
    setError('');
  }

  if (!state) return null;
  const { asset, snap } = state;
  const prev = balanceAt(
    snaps.filter((s) => s.id !== snap?.id && s.date < date),
    date,
  );
  const parsedBalance = parseMoney(balance);
  const parsedFlow = flow.trim() ? parseMoney(flow) : 0;
  const preview = prev !== null && parsedBalance !== null && parsedFlow !== null ? parsedBalance - prev - parsedFlow : null;

  const save = async () => {
    if (!date) return setError('Informe a data.');
    if (parsedBalance === null || parsedBalance < 0) return setError('Informe o saldo (zero ou mais).');
    if (parsedFlow === null) return setError('Aporte/resgate inválido.');
    await saveSnapshot({ id: snap?.id, assetId: asset.id, date, balance: parsedBalance, flow: parsedFlow, note });
    toast('Saldo registrado', 'ok');
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      eyebrow={asset.name}
      title={snap ? 'Editar registro de saldo' : 'Atualizar saldo'}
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
      <TextField label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      <TextField
        label={asset.kind === 'divida' ? 'Valor devido' : 'Saldo nesta data'}
        inputMode="decimal"
        placeholder="0,00"
        value={balance}
        onChange={(e) => setBalance(e.target.value)}
        autoFocus
      />
      {asset.kind !== 'divida' && (
        <TextField
          label="Aportes (+) ou resgates (−) no período"
          inputMode="decimal"
          placeholder="0,00"
          value={flow}
          onChange={(e) => setFlow(e.target.value)}
          hint="Dinheiro que você colocou ou retirou desde o último registro. Use − para resgates."
        />
      )}
      {preview !== null && asset.kind !== 'divida' && (
        <p className={styles.formNote}>
          Saldo anterior: {formatMoney(prev!)} · rendimento calculado: <strong className="numeric">{formatMoney(preview)}</strong>
        </p>
      )}
      <TextField label="Observação (opcional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} />
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}

function HistoryModal({
  asset,
  snaps,
  onClose,
  onEdit,
}: {
  asset: FinAsset | null;
  snaps: FinSnapshot[];
  onClose: () => void;
  onEdit: (s: FinSnapshot) => void;
}) {
  const confirm = useConfirm();
  const rows = withYields(snaps).reverse();
  const remove = async (s: FinSnapshot) => {
    const ok = await confirm({ title: 'Excluir este registro de saldo?', message: `Registro de ${dateBR(s.date)}.`, confirmLabel: 'Excluir', danger: true });
    if (ok) await deleteSnapshot(s.id);
  };
  return (
    <Modal open={asset !== null} onClose={onClose} eyebrow="Histórico" title={asset?.name ?? ''} footer={<Button onClick={onClose}>Fechar</Button>}>
      {rows.length === 0 ? (
        <p className={styles.muted}>Nenhum saldo registrado.</p>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Data</th>
              <th>Saldo</th>
              {asset?.kind !== 'divida' && <th>Aporte/resgate</th>}
              {asset?.kind !== 'divida' && <th>Rendimento</th>}
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id}>
                <td>
                  {dateBR(s.date)}
                  {s.note && <span className={styles.txMeta}>{s.note}</span>}
                </td>
                <td className="numeric">{formatMoney(s.balance)}</td>
                {asset?.kind !== 'divida' && <td className="numeric">{s.flow ? formatMoney(s.flow) : '—'}</td>}
                {asset?.kind !== 'divida' && <td className="numeric">{s.yield === null ? '—' : formatMoney(s.yield)}</td>}
                <td className={styles.rowActions}>
                  <IconButton icon="edit" label="Editar registro" onClick={() => onEdit(s)} />
                  <IconButton icon="trash" label="Excluir registro" onClick={() => remove(s)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Modal>
  );
}
