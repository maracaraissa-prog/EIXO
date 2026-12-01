import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, Checkbox, EmptyState, FieldRow, Modal, ProgressBar, Tag, TextField, useConfirm, useToast } from '../../../components/ui';
import { db } from '../../../db/db';
import { dateBR, monthLabel, todayKey, type MonthKey } from '../../../lib/dates';
import { formatMoney, formatMoneyPlain, parseMoney } from '../../../lib/money';
import { invoiceClosingDate, invoiceDueDate, invoiceId } from '../calc';
import { byDateDesc, indexById, useCards, useCategories, useMonthTransactions, usePaidInvoices } from '../data';
import { deleteOrArchiveCard, payInvoice, saveCard, unpayInvoice } from '../repo';
import { TxRow } from '../TxRow';
import type { FinCard } from '../types';
import type { TxEditor } from '../FinancePage';
import styles from '../finance.module.css';

export function CardsTab({ month, editor }: { month: MonthKey; editor: TxEditor }) {
  const cards = useCards();
  const monthTxs = useMonthTransactions(month);
  const paidInvoices = usePaidInvoices();
  const categories = useCategories();
  const catMap = useMemo(() => indexById(categories), [categories]);
  const cardMap = useMemo(() => indexById(cards), [cards]);
  const [form, setForm] = useState<{ open: boolean; card: FinCard | null }>({ open: false, card: null });
  const [showArchived, setShowArchived] = useState(false);

  // Limite comprometido: tudo o que está no cartão em faturas ainda não pagas.
  const committed = useLiveQuery(async () => {
    const paid = new Set((await db.finInvoices.toArray()).map((i) => i.id));
    const map = new Map<string, number>();
    await db.finTransactions
      .filter((t) => Boolean(t.cardId))
      .each((t) => {
        if (paid.has(invoiceId(t.cardId!, t.month))) return;
        map.set(t.cardId!, (map.get(t.cardId!) ?? 0) + (t.type === 'expense' ? t.amount : -t.amount));
      });
    return map;
  }, []);

  if (!cards || !monthTxs || !paidInvoices) return null;
  const visible = cards.filter((c) => showArchived || !c.archived);
  const archivedCount = cards.filter((c) => c.archived).length;

  return (
    <div className={styles.stack}>
      <div className={styles.filterRow}>
        <p className={styles.muted}>Faturas identificadas pelo mês de vencimento.</p>
        <Button icon="plus" onClick={() => setForm({ open: true, card: null })}>
          Novo cartão
        </Button>
      </div>

      {visible.length === 0 ? (
        <Card tone="flat">
          <EmptyState
            title="Nenhum cartão cadastrado"
            text="Cadastre seus cartões com os dias de fechamento e vencimento. As compras e parcelas cairão automaticamente na fatura certa."
            action={
              <Button icon="plus" onClick={() => setForm({ open: true, card: null })}>
                Cadastrar cartão
              </Button>
            }
          />
        </Card>
      ) : (
        visible.map((card) => {
          const items = monthTxs.filter((t) => t.cardId === card.id).sort(byDateDesc);
          const total = items.reduce((a, t) => a + (t.type === 'expense' ? t.amount : -t.amount), 0);
          const paid = paidInvoices.has(invoiceId(card.id, month));
          const closing = invoiceClosingDate(month, card);
          const due = invoiceDueDate(month, card);
          const closed = todayKey() >= closing;
          const used = committed?.get(card.id) ?? 0;

          return (
            <Card
              key={card.id}
              eyebrow={`Fecha dia ${card.closingDay} · vence dia ${card.dueDay}`}
              title={card.name}
              action={
                <Button size="sm" variant="quiet" icon="edit" onClick={() => setForm({ open: true, card })}>
                  Editar
                </Button>
              }
            >
              <div className={styles.invoiceHead}>
                <div>
                  <p className="eyebrow">Fatura de {monthLabel(month)}</p>
                  <p className={styles.invoiceTotal}>{formatMoney(Math.max(total, 0))}</p>
                  <p className={styles.muted}>
                    Fecha em {dateBR(closing)} · vence em {dateBR(due)}
                  </p>
                </div>
                <div className={styles.invoiceActions}>
                  {paid ? <Tag tone="ok">Paga</Tag> : closed ? <Tag tone="warn">Fechada</Tag> : <Tag>Aberta</Tag>}
                  {card.archived && <Tag>Arquivado</Tag>}
                  {total > 0 &&
                    (paid ? (
                      <Button size="sm" variant="quiet" onClick={() => unpayInvoice(card.id, month)}>
                        Desfazer pagamento
                      </Button>
                    ) : (
                      <Button size="sm" variant="primary" onClick={() => payInvoice(card.id, month, total)}>
                        Marcar como paga
                      </Button>
                    ))}
                </div>
              </div>

              {card.limit ? (
                <div className={styles.limit}>
                  <ProgressBar value={used} max={card.limit} label="Limite utilizado" />
                  <p className={styles.muted}>
                    {formatMoney(used)} comprometidos de {formatMoney(card.limit)} · disponível{' '}
                    <strong className="numeric">{formatMoney(card.limit - used)}</strong>
                  </p>
                </div>
              ) : null}

              {items.length ? (
                <ul className={styles.txList}>
                  {items.map((t) => (
                    <TxRow key={t.id} tx={t} categories={catMap} cards={cardMap} paidInvoices={paidInvoices} onEdit={editor.openEdit} showDate />
                  ))}
                </ul>
              ) : (
                <p className={styles.muted}>Nenhuma compra nesta fatura.</p>
              )}
            </Card>
          );
        })
      )}

      {archivedCount > 0 && (
        <button type="button" className={styles.linkBtn} onClick={() => setShowArchived((v) => !v)}>
          {showArchived ? 'Ocultar cartões arquivados' : `Mostrar cartões arquivados (${archivedCount})`}
        </button>
      )}

      <CardForm open={form.open} card={form.card} onClose={() => setForm({ open: false, card: null })} />
    </div>
  );
}

function CardForm({ open, card, onClose }: { open: boolean; card: FinCard | null; onClose: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [closingDay, setClosingDay] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [limit, setLimit] = useState('');
  const [archived, setArchived] = useState(false);
  const [error, setError] = useState('');

  const formKey = open ? (card?.id ?? 'novo') : '';
  if (formKey !== key) {
    setKey(formKey);
    setName(card?.name ?? '');
    setClosingDay(card ? String(card.closingDay) : '');
    setDueDay(card ? String(card.dueDay) : '');
    setLimit(card?.limit ? formatMoneyPlain(card.limit) : '');
    setArchived(card?.archived ?? false);
    setError('');
  }

  const save = async () => {
    const c = Number(closingDay);
    const d = Number(dueDay);
    const l = limit.trim() ? parseMoney(limit) : null;
    if (!name.trim()) return setError('Dê um nome ao cartão.');
    if (!(c >= 1 && c <= 31) || !(d >= 1 && d <= 31)) return setError('Os dias devem estar entre 1 e 31.');
    if (c === d) return setError('O fechamento e o vencimento precisam ser em dias diferentes.');
    if (limit.trim() && (l === null || l < 0)) return setError('Limite inválido.');
    await saveCard({ id: card?.id, name, closingDay: c, dueDay: d, limit: l ?? undefined, archived });
    toast(card ? 'Cartão atualizado' : 'Cartão cadastrado', 'ok');
    onClose();
  };

  const remove = async () => {
    if (!card) return;
    const ok = await confirm({
      title: `Remover o cartão ${card.name}?`,
      message: 'Se houver compras registradas nele, o cartão será arquivado e o histórico preservado. Caso contrário, será excluído.',
      confirmLabel: 'Remover',
      danger: true,
    });
    if (!ok) return;
    const r = await deleteOrArchiveCard(card.id);
    toast(r === 'archived' ? 'Cartão arquivado (possui compras)' : 'Cartão excluído');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Cartão de crédito"
      title={card ? 'Editar cartão' : 'Novo cartão'}
      footer={
        <>
          {card && (
            <Button variant="quiet" icon="trash" onClick={remove} className={styles.footLeft}>
              Remover
            </Button>
          )}
          <Button variant="quiet" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save}>
            Salvar
          </Button>
        </>
      }
    >
      <TextField label="Nome do cartão" placeholder="Ex.: Nubank" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus={!card} />
      <FieldRow>
        <TextField label="Dia do fechamento" type="number" min={1} max={31} value={closingDay} onChange={(e) => setClosingDay(e.target.value)} />
        <TextField label="Dia do vencimento" type="number" min={1} max={31} value={dueDay} onChange={(e) => setDueDay(e.target.value)} />
      </FieldRow>
      <TextField label="Limite (opcional)" inputMode="decimal" placeholder="0,00" value={limit} onChange={(e) => setLimit(e.target.value)} />
      {card && (
        <>
          <p className={styles.formNote}>Mudar os dias afeta apenas compras registradas a partir de agora.</p>
          <Checkbox label="Arquivar cartão" hint="Deixa de aparecer nas opções de pagamento." checked={archived} onChange={(e) => setArchived(e.target.checked)} />
        </>
      )}
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}
