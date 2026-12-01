import { useEffect, useMemo, useState } from 'react';
import { Button, Checkbox, FieldRow, Modal, Segmented, SelectField, TextArea, TextField, useConfirm, useToast } from '../../components/ui';
import { formatMoney, formatMoneyPlain, parseMoney } from '../../lib/money';
import { todayKey } from '../../lib/dates';
import { useCards, useCategories } from './data';
import {
  addEntry,
  createCategory,
  deleteInstallmentGroup,
  deleteTransaction,
  updateTransaction,
} from './repo';
import type { FinTransaction, FlowType } from './types';
import styles from './finance.module.css';

interface TxFormProps {
  open: boolean;
  onClose: () => void;
  /** Lançamento a editar; ausente = novo. */
  tx?: FinTransaction | null;
  defaultType?: FlowType;
}

const NEW_CAT = '__nova__';

export function TxForm({ open, onClose, tx, defaultType = 'expense' }: TxFormProps) {
  const categories = useCategories();
  const cards = useCards();
  const toast = useToast();
  const confirm = useConfirm();
  const editing = Boolean(tx);

  const [type, setType] = useState<FlowType>(defaultType);
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [newCatName, setNewCatName] = useState('');
  const [date, setDate] = useState(todayKey());
  const [cardId, setCardId] = useState('');
  const [paid, setPaid] = useState(true);
  const [installments, setInstallments] = useState('1');
  const [recurring, setRecurring] = useState(false);
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [paidTouched, setPaidTouched] = useState(false);

  // Preenche o formulário ao abrir.
  useEffect(() => {
    if (!open) return;
    setErrors({});
    setSaving(false);
    setNewCatName('');
    setPaidTouched(false);
    if (tx) {
      setType(tx.type);
      setAmount(formatMoneyPlain(tx.amount));
      setDescription(tx.description);
      setCategoryId(tx.categoryId ?? '');
      setDate(tx.date);
      setCardId(tx.cardId ?? '');
      setPaid(tx.status === 'paid');
      setInstallments('1');
      setRecurring(false);
      setNotes(tx.notes ?? '');
    } else {
      setType(defaultType);
      setAmount('');
      setDescription('');
      setCategoryId('');
      setDate(todayKey());
      setCardId('');
      setPaid(true);
      setInstallments('1');
      setRecurring(false);
      setNotes('');
    }
  }, [open, tx, defaultType]);

  // Data futura → por padrão "ainda não pago" (até a usuária escolher).
  useEffect(() => {
    if (!editing && !paidTouched) setPaid(date <= todayKey());
  }, [date, editing, paidTouched]);

  const catOptions = useMemo(
    () => (categories ?? []).filter((c) => c.kind === type && (!c.archived || c.id === categoryId)),
    [categories, type, categoryId],
  );
  const activeCards = (cards ?? []).filter((c) => !c.archived || c.id === cardId);
  const nInstallments = Math.max(1, Math.min(120, Number(installments) || 1));
  const parsedAmount = parseMoney(amount);
  const isCard = type === 'expense' && Boolean(cardId);

  const save = async () => {
    const e: Record<string, string> = {};
    if (parsedAmount === null || parsedAmount <= 0) e.amount = 'Informe um valor maior que zero.';
    if (!description.trim()) e.description = 'Dê um nome ao lançamento.';
    if (!date) e.date = 'Informe a data.';
    if (categoryId === NEW_CAT && !newCatName.trim()) e.category = 'Digite o nome da nova categoria.';
    setErrors(e);
    if (Object.keys(e).length) return;

    setSaving(true);
    try {
      let catId = categoryId;
      if (categoryId === NEW_CAT) catId = (await createCategory(newCatName, type)).id;

      if (tx) {
        await updateTransaction(tx.id, {
          type,
          amount: parsedAmount!,
          description,
          categoryId: catId || undefined,
          date,
          status: paid ? 'paid' : 'pending',
          cardId: isCard ? cardId : undefined,
          notes,
        });
        toast('Lançamento atualizado', 'ok');
      } else {
        await addEntry({
          type,
          amount: parsedAmount!,
          description,
          categoryId: catId || undefined,
          date,
          paid,
          cardId: isCard ? cardId : undefined,
          installments: nInstallments,
          recurring: recurring && nInstallments === 1,
          notes,
        });
        toast(
          nInstallments > 1
            ? `${nInstallments} parcelas registradas`
            : recurring
              ? 'Lançamento recorrente criado'
              : type === 'income'
                ? 'Receita registrada'
                : 'Despesa registrada',
          'ok',
        );
      }
      onClose();
    } catch (err) {
      console.error(err);
      toast('Não foi possível salvar. Tente novamente.', 'danger');
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!tx) return;
    const ok = await confirm({
      title: 'Excluir este lançamento?',
      message: tx.recurrenceId
        ? 'Só este mês será excluído. A recorrência continua nos outros meses.'
        : 'Esta ação não pode ser desfeita.',
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (!ok) return;
    await deleteTransaction(tx.id);
    toast('Lançamento excluído');
    onClose();
  };

  const removeGroup = async () => {
    if (!tx?.installmentGroup) return;
    const ok = await confirm({
      title: `Excluir todas as ${tx.installmentTotal} parcelas?`,
      message: `Todas as parcelas de "${tx.description}" serão excluídas, inclusive as já pagas. Esta ação não pode ser desfeita.`,
      confirmLabel: 'Excluir todas',
      danger: true,
    });
    if (!ok) return;
    const n = await deleteInstallmentGroup(tx.installmentGroup);
    toast(`${n} parcelas excluídas`);
    onClose();
  };

  const title = editing ? 'Editar lançamento' : type === 'income' ? 'Nova receita' : 'Nova despesa';

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Finanças"
      title={title}
      footer={
        <>
          {editing && (
            <Button variant="quiet" icon="trash" onClick={remove} className={styles.footLeft}>
              Excluir
            </Button>
          )}
          <Button variant="quiet" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save} disabled={saving}>
            {saving ? 'Salvando…' : 'Salvar'}
          </Button>
        </>
      }
    >
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Segmented
          label="Tipo de lançamento"
          value={type}
          onChange={(v) => {
            setType(v);
            setCategoryId('');
            if (v === 'income') setCardId('');
          }}
          options={[
            { value: 'expense', label: 'Despesa' },
            { value: 'income', label: 'Receita' },
          ]}
        />

        {tx?.installmentGroup && (
          <p className={styles.formNote}>
            Parcela {tx.installmentNumber} de {tx.installmentTotal}. As alterações valem só para esta parcela.{' '}
            <button type="button" className={styles.linkBtn} onClick={removeGroup}>
              Excluir todas as parcelas
            </button>
          </p>
        )}
        {tx?.recurrenceId && (
          <p className={styles.formNote}>
            Lançamento recorrente. As alterações valem só para este mês — para mudar os próximos, use Contas ›
            Recorrências.
          </p>
        )}

        <FieldRow>
          <TextField
            label={nInstallments > 1 && !editing ? 'Valor total' : 'Valor (R$)'}
            inputMode="decimal"
            placeholder="0,00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            error={errors.amount}
            autoFocus={!editing}
          />
          <TextField label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} error={errors.date} />
        </FieldRow>

        <TextField
          label="Descrição"
          placeholder={type === 'income' ? 'Ex.: Salário' : 'Ex.: Mercado'}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          error={errors.description}
          maxLength={120}
        />

        <FieldRow>
          <SelectField label="Categoria" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} error={errors.category}>
            <option value="">Sem categoria</option>
            {catOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.archived ? ' (arquivada)' : ''}
              </option>
            ))}
            <option value={NEW_CAT}>+ Nova categoria…</option>
          </SelectField>
          {type === 'expense' && (
            <SelectField label="Pagamento" value={cardId} onChange={(e) => setCardId(e.target.value)}>
              <option value="">Sem cartão de crédito</option>
              {activeCards.map((c) => (
                <option key={c.id} value={c.id}>
                  Cartão {c.name}
                </option>
              ))}
            </SelectField>
          )}
        </FieldRow>

        {categoryId === NEW_CAT && (
          <TextField
            label="Nome da nova categoria"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            maxLength={40}
          />
        )}

        {!editing && (
          <FieldRow>
            <TextField
              label="Parcelas"
              type="number"
              inputMode="numeric"
              min={1}
              max={120}
              value={installments}
              onChange={(e) => setInstallments(e.target.value)}
              hint={
                nInstallments > 1 && parsedAmount
                  ? `${nInstallments}× de aprox. ${formatMoney(Math.floor(parsedAmount / nInstallments))}`
                  : 'Use 1 para à vista.'
              }
            />
            <div className={styles.checkCell}>
              <Checkbox
                label="Repetir todo mês"
                hint="Ex.: aluguel, salário, assinaturas."
                checked={recurring && nInstallments === 1}
                disabled={nInstallments > 1}
                onChange={(e) => setRecurring(e.target.checked)}
              />
            </div>
          </FieldRow>
        )}

        {isCard ? (
          <p className={styles.formNote}>
            Compras no cartão entram na fatura correspondente. O pagamento é registrado na fatura, em Cartões ou Contas.
          </p>
        ) : (
          <Checkbox
            label={type === 'income' ? 'Já recebido' : 'Já pago'}
            hint={!editing && nInstallments > 1 ? 'Vale só para a 1ª parcela.' : undefined}
            checked={paid}
            onChange={(e) => {
              setPaidTouched(true);
              setPaid(e.target.checked);
            }}
          />
        )}

        <TextArea label="Observações" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
