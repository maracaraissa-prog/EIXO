import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, EmptyState, FieldRow, Icon, IconButton, Modal, PageHeader, ProgressBar, Segmented, SelectField, Tag, TextArea, TextField, useConfirm, useToast } from '../../components/ui';
import { sectionNumber } from '../../app/sections';
import { db } from '../../db/db';
import { dateBR, dayDiff, todayKey } from '../../lib/dates';
import { projectProgress } from './calc';
import { addLog, addStage, addTask, deleteLog, deleteProject, deleteStage, deleteTask, renameStage, saveProject, toggleTask, updateTask } from './repo';
import { PROJECT_STATUS, statusLabel, type Project, type ProjectStatus, type ProjectTask } from './types';
import styles from './projects.module.css';

const statusTone = (s: ProjectStatus) => (s === 'andamento' ? 'rose' : s === 'concluido' ? 'ok' : s === 'pausado' ? 'warn' : 'neutral') as 'rose' | 'ok' | 'warn' | 'neutral';

export function ProjectsPage() {
  const [params, setParams] = useSearchParams();
  const projectId = params.get('projeto');
  const [form, setForm] = useState<{ open: boolean; p: Project | null }>({ open: false, p: null });
  const project = useLiveQuery(async () => (projectId ? ((await db.projects.get(projectId)) ?? null) : null), [projectId]);

  return (
    <>
      <PageHeader
        eyebrow={`Área ${sectionNumber('projects')}`}
        title="Projetos"
        subtitle="Ideias que viram realidade, etapa por etapa."
        actions={
          <Button variant="primary" icon="plus" onClick={() => setForm({ open: true, p: null })}>
            Novo projeto
          </Button>
        }
      />
      {projectId && project ? (
        <ProjectDetail project={project} onBack={() => setParams({})} onEdit={() => setForm({ open: true, p: project })} />
      ) : projectId && project === null ? (
        <p className="muted">Projeto não encontrado.</p>
      ) : (
        <ProjectList onOpen={(id) => setParams({ projeto: id })} />
      )}
      <ProjectForm
        state={form}
        onClose={(id) => {
          setForm({ open: false, p: null });
          if (id) setParams({ projeto: id });
        }}
        onDeleted={() => setParams({})}
      />
    </>
  );
}

/* ------------------------------ Lista ------------------------------ */

function ProjectList({ onOpen }: { onOpen: (id: string) => void }) {
  const projects = useLiveQuery(() => db.projects.toArray(), []);
  const tasks = useLiveQuery(() => db.projectTasks.toArray(), []);
  const [area, setArea] = useState<'all' | Project['area']>('all');
  const [showClosed, setShowClosed] = useState(false);
  const today = todayKey();

  const list = useMemo(() => {
    const order: ProjectStatus[] = ['andamento', 'ideia', 'pausado', 'concluido', 'cancelado'];
    return (projects ?? [])
      .filter((p) => (area === 'all' || p.area === area) && (showClosed || (p.status !== 'concluido' && p.status !== 'cancelado')))
      .sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999'));
  }, [projects, area, showClosed]);

  if (!projects || !tasks) return null;
  const closed = projects.filter((p) => p.status === 'concluido' || p.status === 'cancelado').length;

  return (
    <div className={styles.stack}>
      {projects.length > 0 && (
        <div className={styles.toolbar}>
          <Segmented
            label="Área"
            value={area}
            onChange={setArea}
            options={[
              { value: 'all', label: 'Todos' },
              { value: 'pessoal', label: 'Pessoais' },
              { value: 'profissional', label: 'Profissionais' },
            ]}
          />
          {closed > 0 && (
            <Button size="sm" variant="quiet" onClick={() => setShowClosed((v) => !v)}>
              {showClosed ? 'Ocultar encerrados' : `Mostrar concluídos e cancelados (${closed})`}
            </Button>
          )}
        </div>
      )}
      {projects.length === 0 ? (
        <Card tone="flat">
          <EmptyState title="Nenhum projeto ainda" text="Um projeto pode ser uma reforma, uma viagem, um negócio, um curso. Defina o objetivo, divida em etapas e acompanhe o progresso." />
        </Card>
      ) : list.length === 0 ? (
        <p className={styles.muted}>Nenhum projeto neste filtro.</p>
      ) : (
        <div className={styles.grid}>
          {list.map((p) => {
            const ts = tasks.filter((t) => t.projectId === p.id);
            const pct = projectProgress(ts);
            const late = p.deadline && p.deadline < today && p.status !== 'concluido';
            return (
              <button key={p.id} type="button" className={styles.card} onClick={() => onOpen(p.id)}>
                <span className={styles.cardTop}>
                  <Tag tone={statusTone(p.status)}>{statusLabel(p.status)}</Tag>
                  <span className={styles.muted}>{p.area === 'pessoal' ? 'Pessoal' : 'Profissional'}</span>
                </span>
                <span className={styles.cardName}>{p.name}</span>
                {p.objective && <span className={styles.cardObj}>{p.objective}</span>}
                <span className={styles.progressRow}>
                  <ProgressBar value={pct} max={100} label={`Progresso de ${p.name}`} />
                  <span className={styles.pct}>{pct}%</span>
                </span>
                <span className={styles.muted}>
                  {ts.filter((t) => t.done).length} de {ts.length} tarefas
                  {p.deadline && (
                    <span className={late ? styles.late : ''}>
                      {' '}
                      · prazo {dateBR(p.deadline)}
                      {late ? ' (vencido)' : p.status !== 'concluido' && dayDiff(p.deadline, today) <= 14 ? ` (em ${dayDiff(p.deadline, today)} dias)` : ''}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ------------------------------ Detalhe ------------------------------ */

function ProjectDetail({ project, onBack, onEdit }: { project: Project; onBack: () => void; onEdit: () => void }) {
  const stages = useLiveQuery(async () => (await db.projectStages.where('projectId').equals(project.id).toArray()).sort((a, b) => a.order - b.order), [project.id]);
  const tasks = useLiveQuery(async () => (await db.projectTasks.where('projectId').equals(project.id).toArray()).sort((a, b) => a.order - b.order), [project.id]);
  const logs = useLiveQuery(async () => (await db.projectLogs.where('projectId').equals(project.id).toArray()).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)), [project.id]);
  const confirm = useConfirm();
  const [newStage, setNewStage] = useState('');
  const [logText, setLogText] = useState('');
  const [editTask, setEditTask] = useState<ProjectTask | null>(null);

  if (!stages || !tasks || !logs) return null;
  const pct = projectProgress(tasks);
  const groups = [...stages.map((s) => ({ stage: s, tasks: tasks.filter((t) => t.stageId === s.id) })), { stage: null, tasks: tasks.filter((t) => !t.stageId || !stages.some((s) => s.id === t.stageId)) }];

  return (
    <div className={styles.stack}>
      <button type="button" className={styles.back} onClick={onBack}>
        <Icon name="chevronLeft" size={16} /> Todos os projetos
      </button>

      <header className={styles.head}>
        <div>
          <p className="eyebrow">
            {project.area === 'pessoal' ? 'Projeto pessoal' : 'Projeto profissional'}
            {project.deadline ? ` · prazo ${dateBR(project.deadline)}` : ''}
          </p>
          <h2 className={styles.name}>{project.name}</h2>
          <div className={styles.headTags}>
            <Tag tone={statusTone(project.status)}>{statusLabel(project.status)}</Tag>
          </div>
        </div>
        <Button icon="edit" onClick={onEdit}>
          Editar
        </Button>
      </header>

      <div className={styles.overview}>
        {project.objective && (
          <Card title="Objetivo">
            <p className={styles.prose}>{project.objective}</p>
          </Card>
        )}
        {project.description && (
          <Card title="Descrição">
            <p className={styles.prose}>{project.description}</p>
          </Card>
        )}
        <Card title="Progresso">
          <p className={styles.bigPct}>{pct}%</p>
          <ProgressBar value={pct} max={100} label="Progresso do projeto" />
          <p className={styles.muted}>
            {tasks.filter((t) => t.done).length} de {tasks.length} tarefas concluídas · {stages.length} etapas
          </p>
        </Card>
      </div>

      <section className={styles.stack}>
        <h3 className={styles.h3}>Etapas e tarefas</h3>
        <div className={styles.stages}>
          {groups.map(({ stage, tasks: ts }) =>
            stage === null && ts.length === 0 && stages.length > 0 ? null : (
              <StageColumn
                key={stage?.id ?? 'none'}
                projectId={project.id}
                stageId={stage?.id}
                title={stage?.title ?? (stages.length ? 'Sem etapa' : 'Tarefas')}
                tasks={ts}
                onEditTask={setEditTask}
                onRename={stage ? (t) => renameStage(stage.id, t) : undefined}
                onDelete={
                  stage
                    ? async () => {
                        if (await confirm({ title: `Remover a etapa “${stage.title}”?`, message: 'As tarefas dela não são apagadas: passam para “Sem etapa”.', confirmLabel: 'Remover', danger: true }))
                          await deleteStage(stage.id);
                      }
                    : undefined
                }
              />
            ),
          )}
        </div>
        <form
          className={styles.inline}
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newStage.trim()) return;
            await addStage(project.id, newStage);
            setNewStage('');
          }}
        >
          <TextField label="Nova etapa" placeholder="Ex.: Planejamento, Execução, Entrega" value={newStage} onChange={(e) => setNewStage(e.target.value)} maxLength={60} />
          <Button type="submit" icon="plus" disabled={!newStage.trim()}>
            Adicionar etapa
          </Button>
        </form>
      </section>

      <Card title="Histórico de progresso" eyebrow="Linha do tempo">
        <form
          className={styles.inline}
          onSubmit={async (e) => {
            e.preventDefault();
            if (!logText.trim()) return;
            await addLog(project.id, logText, todayKey());
            setLogText('');
          }}
        >
          <TextField label="Registrar uma atualização" placeholder="O que avançou, o que mudou, próximos passos" value={logText} onChange={(e) => setLogText(e.target.value)} maxLength={300} />
          <Button type="submit" disabled={!logText.trim()}>
            Registrar
          </Button>
        </form>
        <ol className={styles.timeline}>
          {logs.map((l) => (
            <li key={l.id} className={l.auto ? styles.logAuto : ''}>
              <span className={styles.logDate}>{dateBR(l.date)}</span>
              <span className={styles.logText}>{l.text}</span>
              {!l.auto && <IconButton icon="close" label="Remover registro" onClick={() => deleteLog(l.id)} />}
            </li>
          ))}
        </ol>
      </Card>

      <TaskForm task={editTask} stages={stages} onClose={() => setEditTask(null)} />
    </div>
  );
}

function StageColumn({
  projectId,
  stageId,
  title,
  tasks,
  onEditTask,
  onRename,
  onDelete,
}: {
  projectId: string;
  stageId?: string;
  title: string;
  tasks: ProjectTask[];
  onEditTask: (t: ProjectTask) => void;
  onRename?: (t: string) => void;
  onDelete?: () => void;
}) {
  const [text, setText] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(title);
  const done = tasks.filter((t) => t.done).length;
  const today = todayKey();

  return (
    <section className={`${styles.stage} ${tasks.length > 0 && done === tasks.length ? styles.stageDone : ''}`}>
      <header className={styles.stageHead}>
        {renaming && onRename ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) onRename(name);
              setRenaming(false);
            }}
          >
            <input className={styles.stageInput} value={name} onChange={(e) => setName(e.target.value)} onBlur={() => { if (name.trim()) onRename(name); setRenaming(false); }} autoFocus aria-label="Nome da etapa" />
          </form>
        ) : (
          <button type="button" className={styles.stageTitle} onClick={() => onRename && setRenaming(true)} disabled={!onRename}>
            {title}
          </button>
        )}
        <span className={styles.muted}>
          {done}/{tasks.length}
        </span>
        {onDelete && <IconButton icon="trash" label={`Remover etapa ${title}`} onClick={onDelete} />}
      </header>
      <ul className={styles.tasks}>
        {tasks.map((t) => (
          <li key={t.id} className={t.done ? styles.taskDone : ''}>
            <button type="button" className={`${styles.check} ${t.done ? styles.checked : ''}`} onClick={() => toggleTask(t.id, !t.done)} aria-label={t.done ? `Reabrir ${t.title}` : `Concluir ${t.title}`}>
              {t.done ? '✓' : ''}
            </button>
            <button type="button" className={styles.taskBody} onClick={() => onEditTask(t)}>
              <span className={styles.taskTitle}>{t.title}</span>
              {t.dueDate && <span className={`${styles.taskDue} ${!t.done && t.dueDate < today ? styles.late : ''}`}>{dateBR(t.dueDate)}</span>}
            </button>
          </li>
        ))}
      </ul>
      <form
        className={styles.addTask}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!text.trim()) return;
          await addTask(projectId, text, stageId);
          setText('');
        }}
      >
        <input className={styles.addInput} placeholder="+ Nova tarefa" value={text} onChange={(e) => setText(e.target.value)} aria-label={`Nova tarefa em ${title}`} maxLength={140} />
      </form>
    </section>
  );
}

function TaskForm({ task, stages, onClose }: { task: ProjectTask | null; stages: { id: string; title: string }[]; onClose: () => void }) {
  const confirm = useConfirm();
  const [key, setKey] = useState('');
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');
  const [stageId, setStageId] = useState('');
  if ((task?.id ?? '') !== key) {
    setKey(task?.id ?? '');
    setTitle(task?.title ?? '');
    setDue(task?.dueDate ?? '');
    setStageId(task?.stageId ?? '');
  }
  if (!task) return null;
  return (
    <Modal
      open
      onClose={onClose}
      eyebrow="Tarefa"
      title="Editar tarefa"
      size="sm"
      footer={
        <>
          <Button
            variant="quiet"
            icon="trash"
            className={styles.footLeft}
            onClick={async () => {
              if (await confirm({ title: `Excluir “${task.title}”?`, confirmLabel: 'Excluir', danger: true })) {
                await deleteTask(task.id);
                onClose();
              }
            }}
          >
            Excluir
          </Button>
          <Button
            variant="primary"
            onClick={async () => {
              if (title.trim()) await updateTask(task.id, { title, dueDate: due, stageId });
              onClose();
            }}
          >
            Salvar
          </Button>
        </>
      }
    >
      <TextField label="Tarefa" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} />
      <FieldRow>
        <TextField label="Prazo (aparece na Agenda)" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        <SelectField label="Etapa" value={stageId} onChange={(e) => setStageId(e.target.value)}>
          <option value="">Sem etapa</option>
          {stages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </SelectField>
      </FieldRow>
    </Modal>
  );
}

/* ------------------------------ Formulário ------------------------------ */

function ProjectForm({ state, onClose, onDeleted }: { state: { open: boolean; p: Project | null }; onClose: (createdId?: string) => void; onDeleted: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [key, setKey] = useState('');
  const [f, setF] = useState({ name: '', objective: '', description: '', area: 'pessoal' as Project['area'], deadline: '', status: 'andamento' as ProjectStatus });
  const [error, setError] = useState('');

  const k = state.open ? (state.p?.id ?? 'novo') : '';
  if (k !== key) {
    setKey(k);
    const p = state.p;
    setF({ name: p?.name ?? '', objective: p?.objective ?? '', description: p?.description ?? '', area: p?.area ?? 'pessoal', deadline: p?.deadline ?? '', status: p?.status ?? 'andamento' });
    setError('');
  }
  const set = (p: Partial<typeof f>) => setF((prev) => ({ ...prev, ...p }));

  const save = async () => {
    if (!f.name.trim()) return setError('Dê um nome ao projeto.');
    const id = await saveProject({ id: state.p?.id, ...f });
    toast(state.p ? 'Projeto atualizado' : 'Projeto criado', 'ok');
    onClose(state.p ? undefined : id);
  };

  const remove = async () => {
    if (!state.p) return;
    if (!(await confirm({ title: `Excluir o projeto “${state.p.name}”?`, message: 'Etapas, tarefas e histórico serão apagados. Para guardar o registro, prefira marcar como concluído ou cancelado.', confirmLabel: 'Excluir', danger: true })))
      return;
    await deleteProject(state.p.id);
    onClose();
    onDeleted();
  };

  return (
    <Modal
      open={state.open}
      onClose={() => onClose()}
      eyebrow="Projetos"
      title={state.p ? 'Editar projeto' : 'Novo projeto'}
      footer={
        <>
          {state.p && (
            <Button variant="quiet" icon="trash" onClick={remove} className={styles.footLeft}>
              Excluir
            </Button>
          )}
          <Button variant="quiet" onClick={() => onClose()}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save}>
            Salvar
          </Button>
        </>
      }
    >
      <TextField label="Nome" value={f.name} onChange={(e) => set({ name: e.target.value })} maxLength={100} autoFocus={!state.p} />
      <TextArea label="Objetivo" rows={2} value={f.objective} onChange={(e) => set({ objective: e.target.value })} placeholder="O que significa este projeto estar concluído?" />
      <TextArea label="Descrição" rows={3} value={f.description} onChange={(e) => set({ description: e.target.value })} />
      <FieldRow>
        <SelectField label="Área" value={f.area} onChange={(e) => set({ area: e.target.value as Project['area'] })}>
          <option value="pessoal">Pessoal</option>
          <option value="profissional">Profissional</option>
        </SelectField>
        <SelectField label="Situação" value={f.status} onChange={(e) => set({ status: e.target.value as ProjectStatus })}>
          {PROJECT_STATUS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </SelectField>
        <TextField label="Prazo" type="date" value={f.deadline} onChange={(e) => set({ deadline: e.target.value })} />
      </FieldRow>
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}
