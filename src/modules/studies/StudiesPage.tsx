import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, Grid, PageHeader, ProgressBar, Stat, Tabs } from '../../components/ui';
import { sectionNumber } from '../../app/sections';
import { db } from '../../db/db';
import { addDays, dateBR, todayKey } from '../../lib/dates';
import { useSetting } from '../../services/settings';
import { classesOn, formatMinutes, totalMinutes, weekStart } from './calc';
import { WEEKLY_GOAL_KEY } from './repo';
import { dueTag, AssessmentsTab, ReviewsTab } from './Assessments';
import { CourseTab, SubjectsTab } from './Courses';
import { MaterialsTab, NotesTab } from './Notes';
import { SessionsTab, TimerCard } from './Sessions';
import { subjectName, useSubjects } from './shared';
import { COURSE_STATUS } from './types';
import styles from './studies.module.css';

const TABS = [
  { value: 'painel', label: 'Painel' },
  { value: 'disciplinas', label: 'Disciplinas' },
  { value: 'sessoes', label: 'Horas de estudo' },
  { value: 'avaliacoes', label: 'Provas & trabalhos' },
  { value: 'revisoes', label: 'Revisões' },
  { value: 'anotacoes', label: 'Anotações' },
  { value: 'materiais', label: 'Materiais' },
  { value: 'curso', label: 'Graduação' },
] as const;
type TabId = (typeof TABS)[number]['value'];

export function StudiesPage() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find((t) => t.value === params.get('aba'))?.value ?? 'painel') as TabId;
  const go = (t: TabId) => setParams(t === 'painel' ? {} : { aba: t }, { replace: true });

  return (
    <>
      <PageHeader eyebrow={`Área ${sectionNumber('studies')}`} title="Estudos" subtitle="A graduação e tudo o que você aprende." />
      <Tabs label="Seções de Estudos" value={tab} onChange={go} options={[...TABS]} />
      {tab === 'painel' && <Dashboard go={go} />}
      {tab === 'disciplinas' && <SubjectsTab />}
      {tab === 'sessoes' && <SessionsTab />}
      {tab === 'avaliacoes' && <AssessmentsTab />}
      {tab === 'revisoes' && <ReviewsTab />}
      {tab === 'anotacoes' && <NotesTab />}
      {tab === 'materiais' && <MaterialsTab />}
      {tab === 'curso' && <CourseTab />}
    </>
  );
}

function Dashboard({ go }: { go: (t: TabId) => void }) {
  const today = todayKey();
  const monday = weekStart(today);
  const course = useLiveQuery(async () => {
    const all = await db.courses.toArray();
    return all.find((c) => c.status === 'active') ?? all.find((c) => c.status === 'planned') ?? all[0] ?? null;
  }, []);
  const subjects = useSubjects();
  const week = useLiveQuery(() => db.studySessions.where('date').between(monday, addDays(monday, 6), true, true).toArray(), [monday]);
  const upcoming = useLiveQuery(
    async () => (await db.assessments.where('status').equals('pending').toArray()).filter((a) => a.date <= addDays(today, 21)).sort((a, b) => a.date.localeCompare(b.date)),
    [today],
  );
  const allReviews = useLiveQuery(() => db.reviews.filter((r) => !r.done && r.dueDate <= today).toArray(), [today]);
  const goal = useSetting<number>(WEEKLY_GOAL_KEY, 0);

  if (course === undefined || !subjects || !week || !upcoming || !allReviews || goal === undefined) return null;
  const total = totalMinutes(week);
  const todayClasses = classesOn(subjects, new Date().getDay());
  const active = subjects.filter((s) => s.status === 'active').length;
  const doneSubjects = subjects.filter((s) => s.status === 'done').length;

  return (
    <div className={styles.stack}>
      {course ? (
        <Card eyebrow={`${course.institution ?? 'Graduação'} · ${COURSE_STATUS[course.status]}`} title={course.name}>
          <div className={styles.stats}>
            <Stat label={course.startDate > today ? 'Começa em' : 'Início'} value={dateBR(course.startDate)} />
            <Stat label="Semestre" value={course.currentTerm ? `${course.currentTerm}º${course.totalTerms ? ` de ${course.totalTerms}` : ''}` : '—'} />
            <Stat label="Disciplinas" value={`${active} cursando`} sub={`${doneSubjects} concluídas`} />
          </div>
          {course.totalTerms && course.currentTerm ? (
            <ProgressBar value={course.currentTerm - 1} max={course.totalTerms} label="Progresso no curso" />
          ) : null}
        </Card>
      ) : (
        <Card tone="rose">
          <div className={styles.toolbar}>
            <p>Comece cadastrando sua graduação — o curso, a instituição e o início previsto.</p>
            <Button onClick={() => go('curso')}>Cadastrar graduação</Button>
          </div>
        </Card>
      )}

      <Grid min={320}>
        <TimerCard />
        <Card title="Esta semana" eyebrow="Horas estudadas" action={<Button size="sm" variant="quiet" onClick={() => go('sessoes')}>Detalhes</Button>}>
          <p className={styles.bigNumber}>{total ? formatMinutes(total) : '0 min'}</p>
          {goal ? (
            <>
              <ProgressBar value={total} max={goal} label="Meta semanal" />
              <p className={styles.muted}>Meta: {formatMinutes(goal)} · {total >= goal ? 'cumprida' : `faltam ${formatMinutes(goal - total)}`}</p>
            </>
          ) : (
            <p className={styles.muted}>Defina uma meta semanal em “Horas de estudo”.</p>
          )}
        </Card>
      </Grid>

      <Grid min={300}>
        <Card title="Aulas de hoje" action={<Button size="sm" variant="quiet" onClick={() => go('disciplinas')}>Cronograma</Button>}>
          {todayClasses.length ? (
            <ul className={styles.simpleList}>
              {todayClasses.map(({ subject, slot }, i) => (
                <li key={i}>
                  <span>{subject.name}</span>
                  <span className={styles.muted}>
                    {slot.start}–{slot.end}
                    {slot.room ? ` · ${slot.room}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.muted}>Sem aulas hoje.</p>
          )}
        </Card>
        <Card title="Provas e entregas" eyebrow="Próximas 3 semanas" action={<Button size="sm" variant="quiet" onClick={() => go('avaliacoes')}>Ver todas</Button>}>
          {upcoming.length ? (
            <ul className={styles.simpleList}>
              {upcoming.map((a) => (
                <li key={a.id}>
                  <span>
                    {a.title}
                    <span className={styles.noteLine}>{subjectName(subjects, a.subjectId)}</span>
                  </span>
                  <span className={styles.rightCol}>
                    {dueTag(a.date) ?? <span className={styles.muted}>{dateBR(a.date)}</span>}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.muted}>Nada nas próximas semanas.</p>
          )}
        </Card>
        <Card title="Revisões de hoje" action={<Button size="sm" variant="quiet" onClick={() => go('revisoes')}>Revisões</Button>}>
          {allReviews.length ? (
            <ul className={styles.simpleList}>
              {allReviews.slice(0, 6).map((r) => (
                <li key={r.id}>
                  <span>{r.topic}</span>
                  {dueTag(r.dueDate)}
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.muted}>Nenhuma revisão pendente.</p>
          )}
        </Card>
      </Grid>
    </div>
  );
}
