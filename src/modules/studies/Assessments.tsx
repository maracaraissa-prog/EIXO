import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, Checkbox, EmptyState, FieldRow, Modal, SelectField, Tag, TextArea, TextField, useConfirm, useToast } from '../../components/ui';
import { db } from '../../db/db';
import { dateBR, dayDiff, todayKey } from '../../lib/dates';
import { formatNumber, numberToInput, parseDecimal } from '../../lib/numbers';
import { addReview, deleteAssessment, deleteReview, saveAssessment, toggleReview } from './repo';
import { subjectName, SubjectSelect, useSubjects } from './shared';
import { ASSESSMENT_KINDS, type Assessment, type AssessmentKind, type Review } from './types';
import styles from './studies.module.css';

const kindLabel = (k: AssessmentKind) => ASSESSMENT_KINDS.find((x) => x.id === k)?.label ?? k;

export function dueTag(date: string, today = todayKey()) {
  const d = dayDiff(date, today);
  if (d < 0) return <Tag tone="danger">há {-d} {d === -1 ? 'dia' : 'dias'}</Tag>;
  if (d === 0) return <Tag tone="warn">hoje</Tag>;
  if (d === 1) return <Tag tone="rose">amanhã</Tag>;
  if (d <= 7) return <Tag tone="rose">em {d} dias</Tag>;
  return null;
}

/* ============================== Provas e trabalhos ============================== */

export function AssessmentsTab() {
  const items = useLiveQuery(async () => (await db.assessments.toArray()).sort((a, b) => a.date.localeCompare(b.date)), []);
  const subjects = useSubjects();
  const [subjectFilter, setSubjectFilter] = useState('');
  const [form, setForm] = useState<{ open: boolean; a: Assessment | null }>({ open: false, a: null });

  if (!items || !subjects) return null;
  const list = items.filter((a) => !subjectFilter || a.subjectId === subjectFilter);
  const upcoming = list.filter((a) => a.status === 'pending');
  const done = list.filter((a) => a.status === 'done').reverse();

  const row = (a: Assessment) => (
    <li key={a.id}>
      <button type="button" className={styles.rowBtn} onClick={() => setForm({ open: true, a })}>
        <span>
          <strong className={styles.rowTitle}>{a.title}</strong> <Tag>{kindLabel(a.kind)}</Tag> {a.status === 'pending' && dueTag(a.date)}
          <span className={styles.noteLine}>
            {[subjectName(subjects, a.subjectId), dateBR(a.date) + (a.time ? ` · ${a.time}` : ''), a.weight ? `peso ${formatNumber(a.weight, 2)}` : null].filter(Boolean).join(' · ')}
          </span>
        </span>
        {a.grade !== undefined && (
          <span className={styles.grade}>
            {formatNumber(a.grade, 2)}
            {a.maxGrade && a.maxGrade !== 10 ? `/${formatNumber(a.maxGrade, 2)}` : ''}
          </span>
        )}
      </button>
    </li>
  );

  return (
    <div className={styles.stack}>
      <div className={styles.toolbar}>
        <div className={styles.filterBox}>
          <SubjectSelect label="Filtrar por disciplina" value={subjectFilter} onChange={setSubjectFilter} includeAll />
        </div>
        <Button variant="primary" icon="plus" onClick={() => setForm({ open: true, a: null })}>
          Nova prova ou trabalho
        </Button>
      </div>
      {items.length === 0 ? (
        <Card tone="flat">
          <EmptyState title="Nenhuma avaliação" text="Registre provas, trabalhos e seminários com data e peso. Depois, lance as notas para acompanhar a média de cada disciplina." />
        </Card>
      ) : (
        <>
          <Card title="Próximas" eyebrow={`${upcoming.length} pendentes`}>
            {upcoming.length ? <ul className={styles.simpleList}>{upcoming.map(row)}</ul> : <p className={styles.muted}>Nada pendente.</p>}
          </Card>
          {done.length > 0 && (
            <Card title="Realizadas">
              <ul className={styles.simpleList}>{done.map(row)}</ul>
            </Card>
          )}
        </>
      )}
      <AssessmentForm state={form} onClose={() => setForm({ open: false, a: null })} />
    </div>
  );
}

function AssessmentForm({ state, onClose }: { state: { open: boolean; a: Assessment | null }; onClose: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [key, setKey] = useState('');
  const [f, setF] = useState({ title: '', kind: 'prova' as AssessmentKind, subjectId: '', date: todayKey(), time: '', weight: '', grade: '', maxGrade: '', done: false, notes: '' });
  const [error, setError] = useState('');

  const k = state.open ? (state.a?.id ?? 'nova') : '';
  if (k !== key) {
    setKey(k);
    const a = state.a;
    setF({
      title: a?.title ?? '',
      kind: a?.kind ?? 'prova',
      subjectId: a?.subjectId ?? '',
      date: a?.date ?? todayKey(),
      time: a?.time ?? '',
      weight: numberToInput(a?.weight),
      grade: numberToInput(a?.grade),
      maxGrade: numberToInput(a?.maxGrade),
      done: a?.status === 'done',
      notes: a?.notes ?? '',
    });
    setError('');
  }
  const set = (patch: Partial<typeof f>) => setF((prev) => ({ ...prev, ...patch }));

  const save = async () => {
    if (!f.title.trim()) return setError('Dê um nome (ex.: Prova 1, Trabalho final).');
    const num = (v: string) => (v.trim() ? parseDecimal(v) : undefined);
    const weight = num(f.weight);
    const grade = num(f.grade);
    const maxGrade = num(f.maxGrade);
    if (weight === null || grade === null || maxGrade === null) return setError('Confira os números (peso e notas).');
    await saveAssessment({
      id: state.a?.id,
      title: f.title,
      kind: f.kind,
      subjectId: f.subjectId,
      date: f.date,
      time: f.time,
      weight,
      grade,
      maxGrade,
      status: f.done || grade !== undefined ? 'done' : 'pending',
      notes: f.notes,
    });
    toast('Salvo', 'ok');
    onClose();
  };

  const remove = async () => {
    if (!state.a) return;
    if (!(await confirm({ title: `Excluir “${state.a.title}”?`, confirmLabel: 'Excluir', danger: true }))) return;
    await deleteAssessment(state.a.id);
    onClose();
  };

  return (
    <Modal
      open={state.open}
      onClose={onClose}
      eyebrow="Provas & trabalhos"
      title={state.a ? 'Editar avaliação' : 'Nova avaliação'}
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
      <FieldRow>
        <TextField label="Nome" value={f.title} onChange={(e) => set({ title: e.target.value })} maxLength={100} autoFocus={!state.a} />
        <SelectField label="Tipo" value={f.kind} onChange={(e) => set({ kind: e.target.value as AssessmentKind })}>
          {ASSESSMENT_KINDS.map((k2) => (
            <option key={k2.id} value={k2.id}>
              {k2.label}
            </option>
          ))}
        </SelectField>
      </FieldRow>
      <SubjectSelect value={f.subjectId} onChange={(v) => set({ subjectId: v })} />
      <FieldRow>
        <TextField label="Data / entrega" type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} />
        <TextField label="Horário" type="time" value={f.time} onChange={(e) => set({ time: e.target.value })} />
        <TextField label="Peso (opcional)" inputMode="decimal" value={f.weight} onChange={(e) => set({ weight: e.target.value })} />
      </FieldRow>
      <FieldRow>
        <TextField label="Nota obtida" inputMode="decimal" value={f.grade} onChange={(e) => set({ grade: e.target.value })} />
        <TextField label="Nota máxima" inputMode="decimal" placeholder="10" value={f.maxGrade} onChange={(e) => set({ maxGrade: e.target.value })} hint="Se diferente de 10." />
      </FieldRow>
      <Checkbox label="Já realizada / entregue" checked={f.done} onChange={(e) => set({ done: e.target.checked })} />
      <TextArea label="Conteúdo / observações" rows={3} value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}

/* ============================== Revisões ============================== */

export function ReviewsTab() {
  const reviews = useLiveQuery(async () => (await db.reviews.toArray()).sort((a, b) => a.dueDate.localeCompare(b.dueDate)), []);
  const subjects = useSubjects();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [due, setDue] = useState(todayKey());
  const today = todayKey();

  if (!reviews || !subjects) return null;
  const pending = reviews.filter((r) => !r.done);
  const now = pending.filter((r) => r.dueDate <= today);
  const later = pending.filter((r) => r.dueDate > today);
  const done = reviews.filter((r) => r.done).reverse().slice(0, 30);

  const row = (r: Review) => (
    <li key={r.id} className={r.done ? styles.doneRow : ''}>
      <button type="button" className={`${styles.check} ${r.done ? styles.checked : ''}`} onClick={() => toggleReview(r.id, !r.done)} aria-label={r.done ? `Desmarcar ${r.topic}` : `Concluir revisão de ${r.topic}`}>
        {r.done ? '✓' : ''}
      </button>
      <span className={styles.rowGrow}>
        <strong className={styles.rowTitle}>{r.topic}</strong> {!r.done && dueTag(r.dueDate)}
        <span className={styles.noteLine}>{[subjectName(subjects, r.subjectId), dateBR(r.dueDate)].filter(Boolean).join(' · ')}</span>
      </span>
      <button
        type="button"
        className={styles.linkBtn}
        onClick={async () => {
          if (await confirm({ title: 'Excluir esta revisão?', confirmLabel: 'Excluir', danger: true })) await deleteReview(r.id);
        }}
      >
        excluir
      </button>
    </li>
  );

  return (
    <div className={styles.stack}>
      <div className={styles.toolbar}>
        <p className={styles.muted}>Ao registrar uma sessão com assunto, você pode agendar revisões em 1, 7 e 30 dias. Ou adicione uma revisão manualmente.</p>
        <Button
          icon="plus"
          onClick={() => {
            setTopic('');
            setSubjectId('');
            setDue(today);
            setOpen(true);
          }}
        >
          Nova revisão
        </Button>
      </div>
      {reviews.length === 0 ? (
        <Card tone="flat">
          <EmptyState title="Nenhuma revisão agendada" text="Revisar no tempo certo é o que fixa o conteúdo." />
        </Card>
      ) : (
        <>
          <Card title="Para revisar agora" eyebrow="Hoje e atrasadas">
            {now.length ? <ul className={styles.checkList}>{now.map(row)}</ul> : <p className={styles.muted}>Tudo em dia.</p>}
          </Card>
          {later.length > 0 && (
            <Card title="Próximas revisões">
              <ul className={styles.checkList}>{later.map(row)}</ul>
            </Card>
          )}
          {done.length > 0 && (
            <details className={styles.details}>
              <summary>Concluídas recentemente</summary>
              <ul className={styles.checkList}>{done.map(row)}</ul>
            </details>
          )}
        </>
      )}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        eyebrow="Revisões"
        title="Nova revisão"
        size="sm"
        footer={
          <>
            <Button variant="quiet" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              disabled={!topic.trim()}
              onClick={async () => {
                await addReview({ topic, subjectId, dueDate: due });
                setOpen(false);
              }}
            >
              Salvar
            </Button>
          </>
        }
      >
        <TextField label="Assunto" value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={120} autoFocus />
        <SubjectSelect value={subjectId} onChange={setSubjectId} />
        <TextField label="Revisar em" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
      </Modal>
    </div>
  );
}
