import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AutoTextArea, Button, Card, FieldRow, Grid, IconButton, Modal, MonthNav, TextArea, TextField, useConfirm, useToast } from '../../../components/ui';
import { db } from '../../../db/db';
import { currentMonth, dateBR, dayLong, monthLabel, todayKey, type MonthKey } from '../../../lib/dates';
import { addPriority, deleteCommitment, emptyPlan, saveCommitment, toggleCommitment, updateMonthPlan, updatePriorities } from '../repo';
import type { Commitment } from '../types';
import styles from '../mind.module.css';

export function MonthTab() {
  const [month, setMonth] = useState<MonthKey>(currentMonth());
  const plan = useLiveQuery(async () => (await db.monthPlans.get(month)) ?? emptyPlan(month), [month]);
  const commitments = useLiveQuery(
    () => db.commitments.where('date').between(`${month}-01`, `${month}-31`, true, true).sortBy('date'),
    [month],
  );
  const [newPriority, setNewPriority] = useState('');
  const [form, setForm] = useState<{ open: boolean; c: Commitment | null }>({ open: false, c: null });
  const today = todayKey();

  if (!plan || !commitments) return null;
  const done = plan.priorities.filter((p) => p.done).length;

  const add = async () => {
    if (!newPriority.trim()) return;
    await addPriority(month, newPriority);
    setNewPriority('');
  };

  return (
    <div className={styles.stack}>
      <MonthNav value={month} onChange={setMonth} />

      <Card title="Intenção do mês" eyebrow={monthLabel(month)}>
        <AutoTextArea
          key={`focus-${month}`}
          label="Qual é o foco deste mês?"
          rows={3}
          value={plan.focus}
          placeholder="Uma frase que oriente suas escolhas neste mês."
          onSave={(v) => updateMonthPlan(month, { focus: v })}
        />
      </Card>

      <Grid min={320}>
        <Card title="Prioridades" eyebrow={plan.priorities.length ? `${done} de ${plan.priorities.length} concluídas` : 'Do mês'}>
          {plan.priorities.length > 0 && (
            <ul className={styles.checklist}>
              {plan.priorities.map((p) => (
                <li key={p.id} className={p.done ? styles.checkDone : ''}>
                  <button
                    type="button"
                    className={`${styles.goalCheck} ${p.done ? styles.goalChecked : ''}`}
                    onClick={() => updatePriorities(month, (l) => l.map((x) => (x.id === p.id ? { ...x, done: !x.done } : x)))}
                    aria-label={p.done ? `Desmarcar ${p.text}` : `Concluir ${p.text}`}
                  >
                    {p.done ? '✓' : ''}
                  </button>
                  <span className={styles.checkText}>{p.text}</span>
                  <IconButton icon="close" label={`Remover ${p.text}`} onClick={() => updatePriorities(month, (l) => l.filter((x) => x.id !== p.id))} />
                </li>
              ))}
            </ul>
          )}
          <form
            className={styles.inlineForm}
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <TextField label="Nova prioridade" value={newPriority} onChange={(e) => setNewPriority(e.target.value)} maxLength={120} />
            <Button type="submit" icon="plus" disabled={!newPriority.trim()}>
              Adicionar
            </Button>
          </form>
        </Card>

        <Card
          title="Compromissos pessoais"
          eyebrow="Também aparecem na Agenda"
          action={
            <Button size="sm" icon="plus" onClick={() => setForm({ open: true, c: null })}>
              Novo
            </Button>
          }
        >
          {commitments.length === 0 ? (
            <p className={styles.muted}>Nenhum compromisso em {monthLabel(month)}.</p>
          ) : (
            <ul className={styles.checklist}>
              {commitments.map((c) => (
                <li key={c.id} className={c.done ? styles.checkDone : ''}>
                  <button
                    type="button"
                    className={`${styles.goalCheck} ${c.done ? styles.goalChecked : ''}`}
                    onClick={() => toggleCommitment(c.id, !c.done)}
                    aria-label={c.done ? `Desmarcar ${c.title}` : `Concluir ${c.title}`}
                  >
                    {c.done ? '✓' : ''}
                  </button>
                  <button type="button" className={styles.commitMain} onClick={() => setForm({ open: true, c })}>
                    <span className={styles.checkText}>{c.title}</span>
                    <span className={`${styles.muted} ${!c.done && c.date < today ? styles.late : ''}`}>
                      {dayLong(c.date)}
                      {c.time ? ` · ${c.time}` : ''}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </Grid>

      <Grid min={320}>
        <Card title="Anotações">
          <AutoTextArea key={`notes-${month}`} label="Ideias, lembretes, planos" rows={5} value={plan.notes} onSave={(v) => updateMonthPlan(month, { notes: v })} />
        </Card>
        <Card title="Revisão do mês">
          <AutoTextArea
            key={`review-${month}`}
            label="Ao final do mês: como foi?"
            rows={5}
            value={plan.review}
            placeholder="O que funcionou, o que não funcionou, o que levar para o próximo mês."
            onSave={(v) => updateMonthPlan(month, { review: v })}
          />
        </Card>
      </Grid>

      <CommitmentForm state={form} defaultDate={month === currentMonth() ? today : `${month}-01`} onClose={() => setForm({ open: false, c: null })} />
    </div>
  );
}

export function CommitmentForm({ state, defaultDate, onClose }: { state: { open: boolean; c: Commitment | null }; defaultDate: string; onClose: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [key, setKey] = useState('');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const k = state.open ? (state.c?.id ?? `novo:${defaultDate}`) : '';
  if (k !== key) {
    setKey(k);
    setTitle(state.c?.title ?? '');
    setDate(state.c?.date ?? defaultDate);
    setTime(state.c?.time ?? '');
    setNotes(state.c?.notes ?? '');
    setError('');
  }

  const save = async () => {
    if (!title.trim()) return setError('Descreva o compromisso.');
    if (!date) return setError('Informe a data.');
    await saveCommitment({ id: state.c?.id, title, date, time, notes, done: state.c?.done });
    toast(state.c ? 'Compromisso atualizado' : 'Compromisso adicionado', 'ok');
    onClose();
  };

  const remove = async () => {
    if (!state.c) return;
    const ok = await confirm({ title: `Excluir “${state.c.title}”?`, message: `Compromisso de ${dateBR(state.c.date)}.`, confirmLabel: 'Excluir', danger: true });
    if (!ok) return;
    await deleteCommitment(state.c.id);
    toast('Compromisso excluído');
    onClose();
  };

  return (
    <Modal
      open={state.open}
      onClose={onClose}
      eyebrow="Compromisso pessoal"
      title={state.c ? 'Editar compromisso' : 'Novo compromisso'}
      size="sm"
      footer={
        <>
          {state.c && (
            <Button variant="quiet" icon="trash" onClick={remove} className={styles.footLeft}>
              Excluir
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
      <TextField label="Compromisso" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} autoFocus={!state.c} />
      <FieldRow>
        <TextField label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <TextField label="Horário (opcional)" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
      </FieldRow>
      <TextArea label="Observações" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}
