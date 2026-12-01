import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, EmptyState, Modal, TextArea, TextField, useConfirm, useToast } from '../../../components/ui';
import { db } from '../../../db/db';
import { dateBR, dayMonthShort, todayKey } from '../../../lib/dates';
import { addAchievement, deleteAchievement } from '../repo';
import type { Achievement } from '../types';
import styles from '../mind.module.css';

export function AchievementsTab() {
  const items = useLiveQuery(async () => (await db.achievements.toArray()).sort((a, b) => b.date.localeCompare(a.date)), []);
  const seasons = useLiveQuery(() => db.seasons.toArray(), []);
  const [form, setForm] = useState<{ open: boolean; a: Achievement | null }>({ open: false, a: null });

  const byYear = useMemo(() => {
    const map = new Map<string, Achievement[]>();
    for (const a of items ?? []) {
      const y = a.date.slice(0, 4);
      map.set(y, [...(map.get(y) ?? []), a]);
    }
    return [...map.entries()];
  }, [items]);

  if (!items || !seasons) return null;
  const seasonName = (id?: string) => seasons.find((s) => s.id === id)?.name;

  return (
    <div className={styles.stack}>
      <div className={styles.toolbar}>
        <p className={styles.muted}>Grandes ou pequenas — registre o que você conquistou. Cada conquista fica ligada à temporada da data.</p>
        <Button variant="primary" icon="plus" onClick={() => setForm({ open: true, a: null })}>
          Nova conquista
        </Button>
      </div>

      {items.length === 0 ? (
        <Card tone="flat">
          <EmptyState title="Nenhuma conquista registrada" text="A primeira pode ser simples: algo que você fez hoje e que merece ser lembrado." />
        </Card>
      ) : (
        byYear.map(([year, list]) => (
          <section key={year}>
            <h2 className={styles.yearTitle}>{year}</h2>
            <ul className={styles.achList}>
              {list.map((a) => (
                <li key={a.id}>
                  <button type="button" className={styles.ach} onClick={() => setForm({ open: true, a })}>
                    <span className={styles.achDate}>{dayMonthShort(a.date)}</span>
                    <span className={styles.achBody}>
                      <span className={styles.achTitle}>{a.title}</span>
                      {a.description && <span className={styles.achDesc}>{a.description}</span>}
                      {seasonName(a.seasonId) && <span className={styles.muted}>Temporada {seasonName(a.seasonId)}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      <AchievementForm state={form} onClose={() => setForm({ open: false, a: null })} />
    </div>
  );
}

function AchievementForm({ state, onClose }: { state: { open: boolean; a: Achievement | null }; onClose: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [key, setKey] = useState('');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayKey());
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  const k = state.open ? (state.a?.id ?? 'nova') : '';
  if (k !== key) {
    setKey(k);
    setTitle(state.a?.title ?? '');
    setDate(state.a?.date ?? todayKey());
    setDescription(state.a?.description ?? '');
    setError('');
  }

  const save = async () => {
    if (!title.trim()) return setError('Descreva a conquista.');
    await addAchievement({ id: state.a?.id, title, date, description });
    toast(state.a ? 'Conquista atualizada' : 'Conquista registrada', 'ok');
    onClose();
  };

  const remove = async () => {
    if (!state.a) return;
    const ok = await confirm({ title: `Excluir “${state.a.title}”?`, message: `Conquista de ${dateBR(state.a.date)}.`, confirmLabel: 'Excluir', danger: true });
    if (!ok) return;
    await deleteAchievement(state.a.id);
    onClose();
  };

  return (
    <Modal
      open={state.open}
      onClose={onClose}
      eyebrow="Conquistas"
      title={state.a ? 'Editar conquista' : 'Nova conquista'}
      footer={
        <>
          {state.a && (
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
      <TextField label="O que você conquistou" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} autoFocus={!state.a} />
      <TextField label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      <TextArea label="Detalhes (opcional)" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}
