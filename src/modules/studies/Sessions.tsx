import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, Checkbox, EmptyState, FieldRow, IconButton, Modal, ProgressBar, Stat, TextArea, TextField, useConfirm, useToast } from '../../components/ui';
import { db } from '../../db/db';
import { addDays, dateBR, dayMonthShort, todayKey, type DateKey } from '../../lib/dates';
import { parseDecimal } from '../../lib/numbers';
import { setSetting, useSetting } from '../../services/settings';
import { elapsedMinutes, formatMinutes, minutesBySubject, totalMinutes, weekByDay, weekStart } from './calc';
import { cancelTimer, deleteSession, saveSession, startTimer, stopTimer, TIMER_KEY, WEEKLY_GOAL_KEY, type TimerState } from './repo';
import { subjectName, SubjectSelect, useSubjects } from './shared';
import type { StudySession } from './types';
import styles from './studies.module.css';

/* ------------------------------ Cronômetro ------------------------------ */

export function TimerCard() {
  const timer = useSetting<TimerState | null>(TIMER_KEY, null);
  const subjects = useSubjects();
  const [subjectId, setSubjectId] = useState('');
  const [now, setNow] = useState(Date.now());
  const [toSave, setToSave] = useState<{ minutes: number; subjectId?: string; date: DateKey } | null>(null);
  const confirm = useConfirm();

  useEffect(() => {
    if (!timer) return;
    const i = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(i);
  }, [timer]);

  if (timer === undefined) return null;
  const elapsed = timer ? elapsedMinutes(timer.startedAt, new Date(now)) : 0;

  return (
    <Card title="Cronômetro" eyebrow={timer ? 'Estudando agora' : 'Sessão de estudo'} tone={timer ? 'rose' : 'default'}>
      {timer ? (
        <div className={styles.timerRun}>
          <p className={styles.timerValue}>{formatMinutes(elapsed)}</p>
          <p className={styles.muted}>
            {subjectName(subjects, timer.subjectId) ?? 'Estudo geral'} · desde {new Date(timer.startedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
          </p>
          <p className={styles.muted}>Pode fechar o aplicativo: o cronômetro continua contando.</p>
          <div className={styles.btnRow}>
            <Button variant="primary" onClick={async () => setToSave(await stopTimer())}>
              Encerrar e salvar
            </Button>
            <Button
              variant="quiet"
              onClick={async () => {
                if (await confirm({ title: 'Descartar esta sessão?', message: 'O tempo contado não será registrado.', confirmLabel: 'Descartar', danger: true })) await cancelTimer();
              }}
            >
              Descartar
            </Button>
          </div>
        </div>
      ) : (
        <div className={styles.timerStart}>
          <SubjectSelect value={subjectId} onChange={setSubjectId} onlyActive />
          <Button variant="primary" onClick={() => startTimer(subjectId || undefined)}>
            Começar a estudar
          </Button>
        </div>
      )}
      <SessionForm
        state={toSave ? { open: true, s: null, preset: toSave } : { open: false, s: null }}
        onClose={() => setToSave(null)}
      />
    </Card>
  );
}

/* ------------------------------ Sessões ------------------------------ */

export function SessionsTab() {
  const [monday, setMonday] = useState(weekStart(todayKey()));
  const sunday = addDays(monday, 6);
  const sessions = useLiveQuery(() => db.studySessions.where('date').between(monday, sunday, true, true).toArray(), [monday, sunday]);
  const subjects = useSubjects();
  const goal = useSetting<number>(WEEKLY_GOAL_KEY, 0);
  const [form, setForm] = useState<{ open: boolean; s: StudySession | null }>({ open: false, s: null });
  const [goalOpen, setGoalOpen] = useState(false);

  const byDay = useMemo(() => weekByDay(sessions ?? [], monday), [sessions, monday]);
  const bySubject = useMemo(() => [...minutesBySubject(sessions ?? []).entries()].sort((a, b) => b[1] - a[1]), [sessions]);

  if (!sessions || !subjects || goal === undefined) return null;
  const total = totalMinutes(sessions);
  const max = Math.max(...byDay.map((d) => d.minutes), 60);
  const isCurrent = monday === weekStart(todayKey());
  const list = [...sessions].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

  return (
    <div className={styles.stack}>
      <TimerCard />

      <div className={styles.toolbar}>
        <div className={styles.weekNav}>
          <IconButton icon="chevronLeft" label="Semana anterior" onClick={() => setMonday(addDays(monday, -7))} />
          <span className={styles.weekLabel}>
            {isCurrent ? 'Esta semana' : `${dayMonthShort(monday)} – ${dayMonthShort(sunday)}`}
          </span>
          <IconButton icon="chevronRight" label="Próxima semana" onClick={() => setMonday(addDays(monday, 7))} />
        </div>
        <Button icon="plus" onClick={() => setForm({ open: true, s: null })}>
          Registrar sessão
        </Button>
      </div>

      <div className={styles.stats}>
        <Stat label="Estudado na semana" value={total ? formatMinutes(total) : '0 min'} sub={`${sessions.length} sessões`} />
        <Stat
          label="Meta semanal"
          value={goal ? formatMinutes(goal) : '—'}
          sub={
            <button type="button" className={styles.linkBtn} onClick={() => setGoalOpen(true)}>
              {goal ? 'alterar meta' : 'definir meta'}
            </button>
          }
        />
        <Stat label="Progresso" value={goal ? `${Math.round((total / goal) * 100)}%` : '—'} sub={goal && total < goal ? `Faltam ${formatMinutes(goal - total)}` : goal ? 'Meta cumprida' : undefined} />
      </div>
      {goal > 0 && <ProgressBar value={total} max={goal} label="Progresso da meta semanal" />}

      <Card title="Horas por dia">
        <ul className={styles.dayBars} aria-label="Minutos estudados por dia">
          {byDay.map((d) => (
            <li key={d.date} className={d.date === todayKey() ? styles.today : ''}>
              <span className={styles.dayBarVal}>{d.minutes ? formatMinutes(d.minutes) : ''}</span>
              <span className={styles.dayBarWrap}>
                <span className={styles.dayBar} style={{ height: `${(d.minutes / max) * 100}%` }} />
              </span>
              <span className={styles.dayBarLabel}>{['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'][byDay.indexOf(d)]}</span>
            </li>
          ))}
        </ul>
      </Card>

      {bySubject.length > 0 && (
        <Card title="Por disciplina" eyebrow="Nesta semana">
          <ul className={styles.simpleList}>
            {bySubject.map(([id, min]) => (
              <li key={id || 'geral'}>
                <span>{subjectName(subjects, id) ?? 'Estudo geral'}</span>
                <strong className="numeric">{formatMinutes(min)}</strong>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Sessões">
        {list.length === 0 ? (
          <EmptyState title="Nenhuma sessão nesta semana" text="Use o cronômetro ou registre uma sessão já feita." />
        ) : (
          <ul className={styles.simpleList}>
            {list.map((s) => (
              <li key={s.id}>
                <button type="button" className={styles.rowBtn} onClick={() => setForm({ open: true, s })}>
                  <span>
                    <strong className={styles.rowTitle}>{subjectName(subjects, s.subjectId) ?? 'Estudo geral'}</strong>
                    {s.topic && <span className={styles.muted}> · {s.topic}</span>}
                    <span className={styles.noteLine}>{dateBR(s.date)}</span>
                  </span>
                  <span className="numeric">{formatMinutes(s.minutes)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <SessionForm state={form} onClose={() => setForm({ open: false, s: null })} />
      <GoalForm open={goalOpen} current={goal} onClose={() => setGoalOpen(false)} />
    </div>
  );
}

function GoalForm({ open, current, onClose }: { open: boolean; current: number; onClose: () => void }) {
  const [hours, setHours] = useState('');
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setHours(current ? String(current / 60).replace('.', ',') : '');
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Estudos"
      title="Meta semanal"
      size="sm"
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            onClick={async () => {
              const h = parseDecimal(hours);
              await setSetting(WEEKLY_GOAL_KEY, h && h > 0 ? Math.round(h * 60) : 0);
              onClose();
            }}
          >
            Salvar
          </Button>
        </>
      }
    >
      <TextField label="Horas de estudo por semana" inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} hint="Deixe vazio para não usar meta." autoFocus />
    </Modal>
  );
}

export function SessionForm({
  state,
  onClose,
}: {
  state: { open: boolean; s: StudySession | null; preset?: { minutes: number; subjectId?: string; date: DateKey } };
  onClose: () => void;
}) {
  const toast = useToast();
  const confirm = useConfirm();
  const [key, setKey] = useState('');
  const [date, setDate] = useState(todayKey());
  const [minutes, setMinutes] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [topic, setTopic] = useState('');
  const [notes, setNotes] = useState('');
  const [reviews, setReviews] = useState(false);
  const [error, setError] = useState('');

  const k = state.open ? `${state.s?.id ?? 'nova'}:${state.preset?.minutes ?? ''}` : '';
  if (k !== key) {
    setKey(k);
    setDate(state.s?.date ?? state.preset?.date ?? todayKey());
    setMinutes(String(state.s?.minutes ?? state.preset?.minutes ?? ''));
    setSubjectId(state.s?.subjectId ?? state.preset?.subjectId ?? '');
    setTopic(state.s?.topic ?? '');
    setNotes(state.s?.notes ?? '');
    setReviews(false);
    setError('');
  }

  const save = async () => {
    const m = parseDecimal(minutes);
    if (!m || m <= 0) return setError('Informe quantos minutos você estudou.');
    if (reviews && !topic.trim()) return setError('Para agendar revisões, informe o assunto estudado.');
    await saveSession({ id: state.s?.id, date, minutes: m, subjectId, topic, notes }, reviews);
    toast(reviews ? 'Sessão salva e revisões agendadas' : 'Sessão salva', 'ok');
    onClose();
  };

  const remove = async () => {
    if (!state.s) return;
    if (!(await confirm({ title: 'Excluir esta sessão?', confirmLabel: 'Excluir', danger: true }))) return;
    await deleteSession(state.s.id);
    onClose();
  };

  return (
    <Modal
      open={state.open}
      onClose={onClose}
      eyebrow="Estudos"
      title={state.s ? 'Editar sessão' : 'Sessão de estudo'}
      footer={
        <>
          {state.s && (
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
        <TextField label="Minutos" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} autoFocus={!state.preset && !state.s} />
        <TextField label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </FieldRow>
      <SubjectSelect value={subjectId} onChange={setSubjectId} />
      <TextField label="Assunto estudado" value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={120} autoFocus={Boolean(state.preset)} />
      <TextArea label="Observações" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      {!state.s && <Checkbox label="Agendar revisões deste assunto" hint="Cria lembretes de revisão para daqui a 1, 7 e 30 dias." checked={reviews} onChange={(e) => setReviews(e.target.checked)} />}
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}
