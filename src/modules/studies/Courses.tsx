import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, EmptyState, FieldRow, IconButton, Modal, SelectField, Stat, Tag, TextArea, TextField, useConfirm, useToast } from '../../components/ui';
import { db } from '../../db/db';
import { dateBR } from '../../lib/dates';
import { formatNumber, numberToInput, parseDecimal } from '../../lib/numbers';
import { classesOn, formatMinutes, minutesBySubject, subjectAverage } from './calc';
import { deleteCourse, deleteSubject, saveCourse, saveSubject } from './repo';
import { useSubjects } from './shared';
import { COURSE_STATUS, WEEKDAYS, WEEKDAYS_SHORT, type ClassSlot, type Course, type Subject } from './types';
import styles from './studies.module.css';

/* ============================== Graduação ============================== */

export function CourseTab() {
  const courses = useLiveQuery(async () => (await db.courses.toArray()).sort((a, b) => b.startDate.localeCompare(a.startDate)), []);
  const subjects = useSubjects();
  const [form, setForm] = useState<{ open: boolean; c: Course | null }>({ open: false, c: null });

  if (!courses || !subjects) return null;

  return (
    <div className={styles.stack}>
      <div className={styles.toolbar}>
        <p className={styles.muted}>Cadastre a graduação e, se quiser, outros cursos. Tudo pode ser editado depois.</p>
        <Button variant="primary" icon="plus" onClick={() => setForm({ open: true, c: null })}>
          {courses.length ? 'Novo curso' : 'Cadastrar graduação'}
        </Button>
      </div>

      {courses.length === 0 ? (
        <Card tone="flat">
          <EmptyState
            title="Sua graduação"
            text="Registre o curso, a instituição e o início previsto (por exemplo, 2027). Depois, cadastre as disciplinas de cada semestre."
            action={
              <Button icon="plus" onClick={() => setForm({ open: true, c: null })}>
                Cadastrar graduação
              </Button>
            }
          />
        </Card>
      ) : (
        courses.map((c) => {
          const subs = subjects.filter((s) => s.courseId === c.id);
          const done = subs.filter((s) => s.status === 'done').length;
          return (
            <Card
              key={c.id}
              eyebrow={c.institution ?? 'Curso'}
              title={c.name}
              action={
                <Button size="sm" variant="quiet" icon="edit" onClick={() => setForm({ open: true, c })}>
                  Editar
                </Button>
              }
            >
              <div className={styles.tagRow}>
                <Tag tone={c.status === 'active' ? 'rose' : c.status === 'done' ? 'ok' : 'neutral'}>{COURSE_STATUS[c.status]}</Tag>
                {c.modality && <Tag>{c.modality}</Tag>}
              </div>
              <div className={styles.stats}>
                <Stat label="Início" value={dateBR(c.startDate)} sub={c.expectedEnd ? `Conclusão prevista: ${dateBR(c.expectedEnd)}` : undefined} />
                <Stat label="Período" value={c.currentTerm ? `${c.currentTerm}º${c.totalTerms ? ` de ${c.totalTerms}` : ''}` : '—'} />
                <Stat label="Disciplinas" value={subs.length ? `${done} de ${subs.length}` : '—'} sub="concluídas" />
              </div>
              {c.notes && <p className={styles.noteText}>{c.notes}</p>}
            </Card>
          );
        })
      )}
      <CourseForm state={form} onClose={() => setForm({ open: false, c: null })} />
    </div>
  );
}

function CourseForm({ state, onClose }: { state: { open: boolean; c: Course | null }; onClose: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [key, setKey] = useState('');
  const [f, setF] = useState({ name: '', institution: '', modality: '', startDate: '2027-02-01', expectedEnd: '', totalTerms: '', currentTerm: '', status: 'planned' as Course['status'], notes: '' });
  const [error, setError] = useState('');

  const k = state.open ? (state.c?.id ?? 'novo') : '';
  if (k !== key) {
    setKey(k);
    const c = state.c;
    setF({
      name: c?.name ?? '',
      institution: c?.institution ?? '',
      modality: c?.modality ?? '',
      startDate: c?.startDate ?? '2027-02-01',
      expectedEnd: c?.expectedEnd ?? '',
      totalTerms: c?.totalTerms ? String(c.totalTerms) : '',
      currentTerm: c?.currentTerm ? String(c.currentTerm) : '',
      status: c?.status ?? 'planned',
      notes: c?.notes ?? '',
    });
    setError('');
  }
  const set = (patch: Partial<typeof f>) => setF((prev) => ({ ...prev, ...patch }));

  const save = async () => {
    if (!f.name.trim()) return setError('Informe o nome do curso.');
    if (!f.startDate) return setError('Informe a data de início (pode ser aproximada).');
    await saveCourse({
      id: state.c?.id,
      name: f.name,
      institution: f.institution,
      modality: f.modality,
      startDate: f.startDate,
      expectedEnd: f.expectedEnd,
      totalTerms: Number(f.totalTerms) || undefined,
      currentTerm: Number(f.currentTerm) || undefined,
      status: f.status,
      notes: f.notes,
    });
    toast('Curso salvo', 'ok');
    onClose();
  };

  const remove = async () => {
    if (!state.c) return;
    if (!(await confirm({ title: `Excluir “${state.c.name}”?`, message: 'As disciplinas continuam existindo, apenas sem vínculo com o curso.', confirmLabel: 'Excluir', danger: true }))) return;
    await deleteCourse(state.c.id);
    onClose();
  };

  return (
    <Modal
      open={state.open}
      onClose={onClose}
      eyebrow="Estudos"
      title={state.c ? 'Editar curso' : 'Cadastrar curso'}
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
      <TextField label="Curso" placeholder="Ex.: Psicologia" value={f.name} onChange={(e) => set({ name: e.target.value })} maxLength={100} autoFocus={!state.c} />
      <FieldRow>
        <TextField label="Instituição" value={f.institution} onChange={(e) => set({ institution: e.target.value })} maxLength={100} />
        <TextField label="Modalidade" placeholder="Presencial, EAD, híbrido" value={f.modality} onChange={(e) => set({ modality: e.target.value })} maxLength={40} />
      </FieldRow>
      <FieldRow>
        <TextField label="Início" type="date" value={f.startDate} onChange={(e) => set({ startDate: e.target.value })} hint="Pode ser uma data prevista." />
        <TextField label="Conclusão prevista" type="date" value={f.expectedEnd} onChange={(e) => set({ expectedEnd: e.target.value })} />
      </FieldRow>
      <FieldRow>
        <TextField label="Total de semestres" type="number" min={1} value={f.totalTerms} onChange={(e) => set({ totalTerms: e.target.value })} />
        <TextField label="Semestre atual" type="number" min={1} value={f.currentTerm} onChange={(e) => set({ currentTerm: e.target.value })} />
        <SelectField label="Situação" value={f.status} onChange={(e) => set({ status: e.target.value as Course['status'] })}>
          {Object.entries(COURSE_STATUS).map(([k2, v]) => (
            <option key={k2} value={k2}>
              {v}
            </option>
          ))}
        </SelectField>
      </FieldRow>
      <TextArea label="Observações" rows={2} value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}

/* ============================== Disciplinas ============================== */

export function SubjectsTab() {
  const subjects = useSubjects();
  const sessions = useLiveQuery(() => db.studySessions.toArray(), []);
  const assessments = useLiveQuery(() => db.assessments.toArray(), []);
  const [form, setForm] = useState<{ open: boolean; s: Subject | null }>({ open: false, s: null });
  const [showDone, setShowDone] = useState(false);
  const minutes = useMemo(() => minutesBySubject(sessions ?? []), [sessions]);

  if (!subjects || !sessions || !assessments) return null;
  const visible = subjects.filter((s) => showDone || s.status !== 'done');
  const terms = [...new Set(visible.map((s) => s.term ?? 0))].sort((a, b) => a - b);
  const hasSchedule = subjects.some((s) => s.status === 'active' && s.schedule.length);

  return (
    <div className={styles.stack}>
      <div className={styles.toolbar}>
        <Button variant="quiet" size="sm" onClick={() => setShowDone((v) => !v)}>
          {showDone ? 'Ocultar concluídas' : 'Mostrar concluídas'}
        </Button>
        <Button variant="primary" icon="plus" onClick={() => setForm({ open: true, s: null })}>
          Nova disciplina
        </Button>
      </div>

      {hasSchedule && <Timetable subjects={subjects} />}

      {subjects.length === 0 ? (
        <Card tone="flat">
          <EmptyState title="Nenhuma disciplina" text="Cadastre as disciplinas com professor, carga horária e horários das aulas para montar o cronograma." />
        </Card>
      ) : (
        terms.map((term) => (
          <section key={term}>
            <h2 className={styles.termTitle}>{term ? `${term}º semestre` : 'Sem semestre definido'}</h2>
            <div className={styles.grid}>
              {visible
                .filter((s) => (s.term ?? 0) === term)
                .map((s) => {
                  const avg = s.finalGrade ?? subjectAverage(assessments.filter((a) => a.subjectId === s.id));
                  const min = minutes.get(s.id) ?? 0;
                  return (
                    <button key={s.id} type="button" className={styles.subjectCard} onClick={() => setForm({ open: true, s })}>
                      <span className={styles.subjectName}>{s.name}</span>
                      <span className={styles.muted}>{[s.professor, s.workloadHours ? `${s.workloadHours}h` : null].filter(Boolean).join(' · ') || ' '}</span>
                      <span className={styles.tagRow}>
                        {s.status === 'done' && <Tag tone="ok">Concluída</Tag>}
                        {s.status === 'planned' && <Tag>Planejada</Tag>}
                        {s.schedule.map((c, i) => (
                          <Tag key={i}>
                            {WEEKDAYS_SHORT[c.weekday]} {c.start}
                          </Tag>
                        ))}
                      </span>
                      <span className={styles.subjectStats}>
                        <span>Estudado: <strong>{min ? formatMinutes(min) : '—'}</strong></span>
                        <span>Média: <strong>{avg !== null && avg !== undefined ? formatNumber(avg, 2) : '—'}</strong></span>
                      </span>
                    </button>
                  );
                })}
            </div>
          </section>
        ))
      )}
      <SubjectForm state={form} onClose={() => setForm({ open: false, s: null })} />
    </div>
  );
}

function Timetable({ subjects }: { subjects: Subject[] }) {
  const days = [1, 2, 3, 4, 5, 6].filter((d) => d !== 6 || classesOn(subjects, 6).length);
  if (classesOn(subjects, 0).length) days.push(0);
  return (
    <Card title="Cronograma semanal" eyebrow="Aulas">
      <div className={styles.timetable} style={{ gridTemplateColumns: `repeat(${days.length}, minmax(120px, 1fr))` }}>
        {days.map((d) => (
          <div key={d} className={styles.ttDay}>
            <p className={styles.ttHead}>{WEEKDAYS[d]}</p>
            {classesOn(subjects, d).map(({ subject, slot }, i) => (
              <div key={i} className={styles.ttSlot}>
                <span className={styles.ttTime}>
                  {slot.start}–{slot.end}
                </span>
                <span className={styles.ttName}>{subject.name}</span>
                {slot.room && <span className={styles.muted}>{slot.room}</span>}
              </div>
            ))}
          </div>
        ))}
      </div>
    </Card>
  );
}

function SubjectForm({ state, onClose }: { state: { open: boolean; s: Subject | null }; onClose: () => void }) {
  const courses = useLiveQuery(() => db.courses.toArray(), []);
  const toast = useToast();
  const confirm = useConfirm();
  const [key, setKey] = useState('');
  const [f, setF] = useState({ name: '', professor: '', courseId: '', term: '', workload: '', status: 'active' as Subject['status'], finalGrade: '', notes: '' });
  const [slots, setSlots] = useState<ClassSlot[]>([]);
  const [error, setError] = useState('');

  const k = state.open ? (state.s?.id ?? 'nova') : '';
  if (k !== key && courses) {
    setKey(k);
    const s = state.s;
    setF({
      name: s?.name ?? '',
      professor: s?.professor ?? '',
      courseId: s?.courseId ?? (courses.length === 1 ? courses[0].id : ''),
      term: s?.term ? String(s.term) : (courses.length === 1 && courses[0].currentTerm ? String(courses[0].currentTerm) : ''),
      workload: s?.workloadHours ? String(s.workloadHours) : '',
      status: s?.status ?? 'active',
      finalGrade: numberToInput(s?.finalGrade),
      notes: s?.notes ?? '',
    });
    setSlots(s?.schedule ?? []);
    setError('');
  }
  const set = (patch: Partial<typeof f>) => setF((prev) => ({ ...prev, ...patch }));

  const save = async () => {
    if (!f.name.trim()) return setError('Informe o nome da disciplina.');
    if (slots.some((c) => c.start && c.end && c.end <= c.start)) return setError('Confira os horários: o fim precisa ser depois do início.');
    const grade = f.finalGrade.trim() ? parseDecimal(f.finalGrade) : undefined;
    if (grade === null) return setError('Nota final inválida.');
    await saveSubject({
      id: state.s?.id,
      name: f.name,
      professor: f.professor,
      courseId: f.courseId,
      term: Number(f.term) || undefined,
      workloadHours: Number(f.workload) || undefined,
      status: f.status,
      finalGrade: grade,
      notes: f.notes,
      schedule: slots,
    });
    toast('Disciplina salva', 'ok');
    onClose();
  };

  const remove = async () => {
    if (!state.s) return;
    if (!(await confirm({ title: `Excluir “${state.s.name}”?`, message: 'Sessões, provas, anotações e materiais desta disciplina são mantidos, apenas sem o vínculo.', confirmLabel: 'Excluir', danger: true }))) return;
    await deleteSubject(state.s.id);
    onClose();
  };

  return (
    <Modal
      open={state.open}
      onClose={onClose}
      eyebrow="Disciplinas"
      title={state.s ? 'Editar disciplina' : 'Nova disciplina'}
      size="lg"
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
        <TextField label="Disciplina" value={f.name} onChange={(e) => set({ name: e.target.value })} maxLength={100} autoFocus={!state.s} />
        <TextField label="Professor(a)" value={f.professor} onChange={(e) => set({ professor: e.target.value })} maxLength={80} />
      </FieldRow>
      <FieldRow>
        <SelectField label="Curso" value={f.courseId} onChange={(e) => set({ courseId: e.target.value })}>
          <option value="">—</option>
          {(courses ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
        <TextField label="Semestre" type="number" min={1} value={f.term} onChange={(e) => set({ term: e.target.value })} />
        <TextField label="Carga horária (h)" type="number" min={0} value={f.workload} onChange={(e) => set({ workload: e.target.value })} />
      </FieldRow>
      <FieldRow>
        <SelectField label="Situação" value={f.status} onChange={(e) => set({ status: e.target.value as Subject['status'] })}>
          <option value="planned">Planejada</option>
          <option value="active">Cursando</option>
          <option value="done">Concluída</option>
        </SelectField>
        <TextField label="Nota final (opcional)" inputMode="decimal" value={f.finalGrade} onChange={(e) => set({ finalGrade: e.target.value })} hint="Se vazia, usa a média das avaliações." />
      </FieldRow>

      <div>
        <p className="eyebrow">Horários das aulas</p>
        <ul className={styles.slotList}>
          {slots.map((c, i) => (
            <li key={i}>
              <select
                className={styles.slotInput}
                value={c.weekday}
                onChange={(e) => setSlots(slots.map((x, j) => (j === i ? { ...x, weekday: Number(e.target.value) } : x)))}
                aria-label="Dia da semana"
              >
                {WEEKDAYS.map((w, d) => (
                  <option key={d} value={d}>
                    {w}
                  </option>
                ))}
              </select>
              <input className={styles.slotInput} type="time" value={c.start} onChange={(e) => setSlots(slots.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))} aria-label="Início" />
              <input className={styles.slotInput} type="time" value={c.end} onChange={(e) => setSlots(slots.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} aria-label="Fim" />
              <input className={styles.slotInput} placeholder="Sala" value={c.room ?? ''} onChange={(e) => setSlots(slots.map((x, j) => (j === i ? { ...x, room: e.target.value } : x)))} aria-label="Sala" />
              <IconButton icon="close" label="Remover horário" onClick={() => setSlots(slots.filter((_, j) => j !== i))} />
            </li>
          ))}
        </ul>
        <Button size="sm" variant="quiet" icon="plus" onClick={() => setSlots([...slots, { weekday: 1, start: '19:00', end: '20:40' }])}>
          Adicionar horário
        </Button>
      </div>
      <TextArea label="Observações" rows={2} value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}
