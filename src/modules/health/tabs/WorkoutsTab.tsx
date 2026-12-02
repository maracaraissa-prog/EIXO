import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Button,
  Card,
  EmptyState,
  FieldRow,
  Grid,
  IconButton,
  MiniCalendar,
  Modal,
  MonthNav,
  Stat,
  TextArea,
  TextField,
  useConfirm,
  useToast,
} from '../../../components/ui';
import { db } from '../../../db/db';
import { currentMonth, dateBR, dayLong, todayKey, type DateKey, type MonthKey } from '../../../lib/dates';
import { formatNumber, parseDecimal } from '../../../lib/numbers';
import { currentStreak, weeklyFrequency, workoutStats } from '../calc';
import { deleteWorkout, saveWorkout } from '../repo';
import type { Workout, WorkoutExercise } from '../types';
import styles from '../health.module.css';

export function WorkoutsTab({ autoOpen, onAutoOpened }: { autoOpen?: boolean; onAutoOpened?: () => void }) {
  const [month, setMonth] = useState<MonthKey>(currentMonth());
  const [selected, setSelected] = useState<DateKey | null>(null);
  const [form, setForm] = useState<{ open: boolean; workout: Workout | null; date: DateKey }>({ open: false, workout: null, date: todayKey() });
  const all = useLiveQuery(() => db.healthWorkouts.orderBy('date').toArray(), []);
  const today = todayKey();

  useEffect(() => {
    if (!autoOpen) return;
    setForm({ open: true, workout: null, date: todayKey() });
    onAutoOpened?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpen]);

  const monthList = useMemo(() => (all ?? []).filter((w) => w.date.startsWith(month)), [all, month]);
  const marks = useMemo(() => new Set(monthList.map((w) => w.date)), [monthList]);
  const allDates = useMemo(() => (all ?? []).map((w) => w.date), [all]);
  const types = useMemo(() => [...new Set((all ?? []).map((w) => w.type))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [all]);

  if (!all) return null;
  const stats = workoutStats(monthList);
  const streak = currentStreak(allDates, today);
  const freq = weeklyFrequency(allDates, today, 8);
  const maxFreq = Math.max(...freq.map((f) => f.days), 1);
  const trainedToday = allDates.includes(today);
  const shown = (selected ? monthList.filter((w) => w.date === selected) : monthList).slice().sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

  const open = (date: DateKey, workout: Workout | null = null) => setForm({ open: true, workout, date });

  return (
    <div className={styles.stack}>
      <Card tone={trainedToday ? 'flat' : 'rose'}>
        <div className={styles.checkin}>
          <div>
            <p className={styles.checkinTitle}>{trainedToday ? 'Treino de hoje registrado.' : 'Treinou hoje?'}</p>
            <p className={styles.muted}>
              {streak > 0 ? `Sequência atual: ${streak} ${streak === 1 ? 'dia' : 'dias'} seguidos.` : 'Faça o check-in em poucos segundos.'}
            </p>
          </div>
          <Button variant="primary" icon={trainedToday ? 'plus' : 'check'} onClick={() => open(today)}>
            {trainedToday ? 'Registrar outro treino' : 'Fazer check-in'}
          </Button>
        </div>
      </Card>

      <div className={styles.stats}>
        <Stat label="Treinos no mês" value={String(stats.count)} sub={`${stats.days} ${stats.days === 1 ? 'dia' : 'dias'} com treino`} />
        <Stat label="Tempo total" value={stats.minutes ? `${formatNumber(stats.minutes / 60, 1)} h` : '—'} sub={stats.minutes ? `${stats.minutes} minutos` : 'Informe a duração ao registrar'} />
        <Stat label="Sequência" value={`${streak} ${streak === 1 ? 'dia' : 'dias'}`} />
      </div>

      <Grid min={320}>
        <Card title="Calendário">
          <div className={styles.calNav}>
            <MonthNav value={month} onChange={(m) => { setMonth(m); setSelected(null); }} />
          </div>
          <MiniCalendar month={month} marks={marks} selected={selected} onSelect={(d) => setSelected(selected === d ? null : d)} markLabel="com treino" />
          <p className={styles.muted} style={{ marginTop: 12 }}>
            Dias preenchidos tiveram treino. Toque num dia para filtrar.
          </p>
        </Card>
        <Card title="Frequência semanal" eyebrow="Últimas 8 semanas">
          <ul className={styles.freq} aria-label="Dias com treino por semana">
            {freq.map((f) => (
              <li key={f.week}>
                <span className={styles.freqBarWrap}>
                  <span className={styles.freqBar} style={{ height: `${(f.days / maxFreq) * 100}%` }} />
                </span>
                <span className={styles.freqVal}>{f.days}</span>
                <span className={styles.freqLabel}>{dateBR(f.week).slice(0, 5)}</span>
              </li>
            ))}
          </ul>
          <p className={styles.muted}>Dias com treino em cada semana (de segunda a domingo).</p>
        </Card>
      </Grid>

      <Card
        title={selected ? dayLong(selected) : 'Treinos do mês'}
        action={
          selected ? (
            <Button size="sm" icon="plus" onClick={() => open(selected)}>
              Registrar neste dia
            </Button>
          ) : undefined
        }
      >
        {shown.length === 0 ? (
          all.length === 0 ? (
            <EmptyState title="Nenhum treino registrado" text="Use o check-in acima. Você pode registrar tipo de atividade, exercícios, duração e observações." />
          ) : (
            <p className={styles.muted}>Nenhum treino neste período.</p>
          )
        ) : (
          <ul className={styles.entryList}>
            {shown.map((w) => (
              <li key={w.id}>
                <button type="button" className={styles.entry} onClick={() => open(w.date, w)}>
                  <span className={styles.entryText}>
                    <span className={styles.entryName}>{w.type}</span>
                    <span className={styles.muted}>
                      {[dateBR(w.date), w.durationMin ? `${w.durationMin} min` : null, w.exercises.length ? `${w.exercises.length} exercícios` : null]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                    {w.exercises.length > 0 && <span className={styles.exList}>{w.exercises.map((x) => (x.detail ? `${x.name} (${x.detail})` : x.name)).join(' · ')}</span>}
                    {w.notes && <span className={styles.noteText}>{w.notes}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <WorkoutForm state={form} types={types} onClose={() => setForm((f) => ({ ...f, open: false }))} />
    </div>
  );
}

function WorkoutForm({
  state,
  types,
  onClose,
}: {
  state: { open: boolean; workout: Workout | null; date: DateKey };
  types: string[];
  onClose: () => void;
}) {
  const toast = useToast();
  const confirm = useConfirm();
  const [key, setKey] = useState('');
  const [date, setDate] = useState(todayKey());
  const [type, setType] = useState('');
  const [duration, setDuration] = useState('');
  const [exercises, setExercises] = useState<WorkoutExercise[]>([]);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const k = state.open ? `${state.workout?.id ?? 'novo'}:${state.date}` : '';
  if (k !== key) {
    setKey(k);
    const w = state.workout;
    setDate(w?.date ?? state.date);
    setType(w?.type ?? '');
    setDuration(w?.durationMin ? String(w.durationMin) : '');
    setExercises(w?.exercises.length ? w.exercises : [{ name: '', detail: '' }]);
    setNotes(w?.notes ?? '');
    setError('');
  }

  const save = async () => {
    if (!type.trim()) return setError('Informe o tipo de atividade.');
    const d = duration.trim() ? parseDecimal(duration) : null;
    if (duration.trim() && (d === null || d < 0)) return setError('Duração inválida.');
    await saveWorkout({ id: state.workout?.id, date, type, durationMin: d ?? undefined, exercises, notes });
    toast(state.workout ? 'Treino atualizado' : 'Treino registrado', 'ok');
    onClose();
  };

  const remove = async () => {
    if (!state.workout) return;
    const ok = await confirm({ title: 'Excluir este treino?', message: 'Esta ação não pode ser desfeita.', confirmLabel: 'Excluir', danger: true });
    if (!ok) return;
    await deleteWorkout(state.workout.id);
    toast('Treino excluído');
    onClose();
  };

  const setEx = (i: number, patch: Partial<WorkoutExercise>) => setExercises((list) => list.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    <Modal
      open={state.open}
      onClose={onClose}
      eyebrow="Treinos"
      title={state.workout ? 'Editar treino' : 'Check-in de treino'}
      footer={
        <>
          {state.workout && (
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
      <FieldRow>
        <TextField label="Atividade" placeholder="Ex.: Musculação" value={type} onChange={(e) => setType(e.target.value)} list="eixo-workout-types" maxLength={40} autoFocus={!state.workout} />
        <datalist id="eixo-workout-types">
          {types.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
        <TextField label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </FieldRow>
      <TextField label="Duração (minutos)" inputMode="numeric" value={duration} onChange={(e) => setDuration(e.target.value)} />

      <div>
        <p className="eyebrow">Exercícios (opcional)</p>
        <ul className={styles.exForm}>
          {exercises.map((x, i) => (
            <li key={i}>
              <input className={styles.exInput} placeholder="Exercício" value={x.name} onChange={(e) => setEx(i, { name: e.target.value })} aria-label={`Exercício ${i + 1}`} />
              <input className={styles.exInput} placeholder="Séries, carga, distância…" value={x.detail ?? ''} onChange={(e) => setEx(i, { detail: e.target.value })} aria-label={`Detalhes do exercício ${i + 1}`} />
              <IconButton icon="close" label={`Remover exercício ${i + 1}`} onClick={() => setExercises((l) => l.filter((_, j) => j !== i))} />
            </li>
          ))}
        </ul>
        <Button size="sm" variant="quiet" icon="plus" onClick={() => setExercises((l) => [...l, { name: '', detail: '' }])}>
          Adicionar exercício
        </Button>
      </div>

      <TextArea label="Observações" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Como se sentiu, dores, conquistas…" />
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}
