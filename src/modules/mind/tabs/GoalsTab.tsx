import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, Checkbox, FieldRow, Modal, SelectField, Tag, TextArea, TextField, useConfirm, useToast } from '../../../components/ui';
import { db } from '../../../db/db';
import { dateBR, todayKey } from '../../../lib/dates';
import { deleteLifeGoal, saveLifeGoal, setGoalStatus } from '../repo';
import { HORIZONS, type Horizon, type LifeGoal } from '../types';
import styles from '../mind.module.css';

export function GoalsTab() {
  const goals = useLiveQuery(() => db.lifeGoals.toArray(), []);
  const [showDone, setShowDone] = useState(false);
  const [form, setForm] = useState<{ open: boolean; goal: LifeGoal | null; horizon: Horizon }>({ open: false, goal: null, horizon: 'curto' });
  const today = todayKey();

  if (!goals) return null;
  const doneCount = goals.filter((g) => g.status !== 'active').length;

  return (
    <div className={styles.stack}>
      <div className={styles.toolbar}>
        <p className={styles.muted}>Marque o círculo quando um objetivo for alcançado. Ele vai para o histórico — e para a temporada em que nasceu.</p>
        {doneCount > 0 && <Checkbox label={`Mostrar concluídos e deixados de lado (${doneCount})`} checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />}
      </div>

      <div className={styles.horizons}>
        {HORIZONS.map((h) => {
          const list = goals
            .filter((g) => g.horizon === h.id && (showDone || g.status === 'active'))
            .sort((a, b) => (a.status === b.status ? (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') : a.status === 'active' ? -1 : 1));
          return (
            <Card key={h.id} title={h.label} eyebrow={h.hint}>
              {list.length === 0 ? (
                <p className={styles.muted}>Nenhum objetivo aqui ainda.</p>
              ) : (
                <ul className={styles.goalList}>
                  {list.map((g) => (
                    <li key={g.id} className={g.status !== 'active' ? styles.goalDone : ''}>
                      <button
                        type="button"
                        className={`${styles.goalCheck} ${g.status === 'done' ? styles.goalChecked : ''}`}
                        onClick={() => setGoalStatus(g.id, g.status === 'done' ? 'active' : 'done')}
                        aria-label={g.status === 'done' ? `Reabrir “${g.title}”` : `Marcar “${g.title}” como alcançado`}
                      >
                        {g.status === 'done' ? '✓' : ''}
                      </button>
                      <button type="button" className={styles.goalMain} onClick={() => setForm({ open: true, goal: g, horizon: g.horizon })}>
                        <span className={styles.goalTitle}>{g.title}</span>
                        <span className={styles.goalMeta}>
                          {g.area && <Tag>{g.area}</Tag>}
                          {g.status === 'done' && g.doneAt && <span>alcançado em {dateBR(g.doneAt)}</span>}
                          {g.status === 'dropped' && <span>deixado de lado</span>}
                          {g.status === 'active' && g.dueDate && (
                            <span className={g.dueDate < today ? styles.late : ''}>até {dateBR(g.dueDate)}</span>
                          )}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className={styles.cardFoot}>
                <Button size="sm" icon="plus" onClick={() => setForm({ open: true, goal: null, horizon: h.id })}>
                  Adicionar
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      <GoalForm state={form} onClose={() => setForm((f) => ({ ...f, open: false }))} />
    </div>
  );
}

function GoalForm({ state, onClose }: { state: { open: boolean; goal: LifeGoal | null; horizon: Horizon }; onClose: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [key, setKey] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [horizon, setHorizon] = useState<Horizon>('curto');
  const [area, setArea] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [error, setError] = useState('');
  const areas = useLiveQuery(async () => [...new Set((await db.lifeGoals.toArray()).map((g) => g.area).filter(Boolean) as string[])].sort(), []);

  const k = state.open ? `${state.goal?.id ?? 'novo'}:${state.horizon}` : '';
  if (k !== key) {
    setKey(k);
    setTitle(state.goal?.title ?? '');
    setDescription(state.goal?.description ?? '');
    setHorizon(state.goal?.horizon ?? state.horizon);
    setArea(state.goal?.area ?? '');
    setDueDate(state.goal?.dueDate ?? '');
    setError('');
  }

  const g = state.goal;
  const save = async () => {
    if (!title.trim()) return setError('Escreva o objetivo.');
    await saveLifeGoal({ id: g?.id, title, description, horizon, area, dueDate });
    toast(g ? 'Objetivo atualizado' : 'Objetivo adicionado', 'ok');
    onClose();
  };

  const remove = async () => {
    if (!g) return;
    const ok = await confirm({ title: `Excluir “${g.title}”?`, message: 'Se quiser manter o registro no histórico, use “Deixar de lado”.', confirmLabel: 'Excluir', danger: true });
    if (!ok) return;
    await deleteLifeGoal(g.id);
    toast('Objetivo excluído');
    onClose();
  };

  return (
    <Modal
      open={state.open}
      onClose={onClose}
      eyebrow="Objetivos"
      title={g ? 'Editar objetivo' : 'Novo objetivo'}
      footer={
        <>
          {g && (
            <Button variant="quiet" icon="trash" onClick={remove} className={styles.footLeft}>
              Excluir
            </Button>
          )}
          {g && g.status !== 'dropped' && (
            <Button
              variant="quiet"
              onClick={async () => {
                await setGoalStatus(g.id, 'dropped');
                toast('Objetivo deixado de lado (continua no histórico)');
                onClose();
              }}
            >
              Deixar de lado
            </Button>
          )}
          {g && g.status === 'dropped' && (
            <Button
              variant="quiet"
              onClick={async () => {
                await setGoalStatus(g.id, 'active');
                onClose();
              }}
            >
              Retomar
            </Button>
          )}
          <Button variant="primary" onClick={save}>
            Salvar
          </Button>
        </>
      }
    >
      <TextField label="Objetivo" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} autoFocus={!g} />
      <FieldRow>
        <SelectField label="Prazo" value={horizon} onChange={(e) => setHorizon(e.target.value as Horizon)}>
          {HORIZONS.map((h) => (
            <option key={h.id} value={h.id}>
              {h.label} ({h.hint})
            </option>
          ))}
        </SelectField>
        <TextField label="Data-alvo (opcional)" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
      </FieldRow>
      <TextField label="Área da vida (opcional)" placeholder="Ex.: carreira, saúde, família" value={area} onChange={(e) => setArea(e.target.value)} list="eixo-goal-areas" maxLength={30} />
      <datalist id="eixo-goal-areas">
        {(areas ?? []).map((a) => (
          <option key={a} value={a} />
        ))}
      </datalist>
      <TextArea label="Por que isso importa / como chegar lá" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}
