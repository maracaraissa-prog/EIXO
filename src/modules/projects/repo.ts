import { db } from '../../db/db';
import { newId, nowIso } from '../../lib/ids';
import { todayKey, type DateKey } from '../../lib/dates';
import { statusLabel, type Project, type ProjectStatus } from './types';

async function log(projectId: string, text: string, auto = true) {
  await db.projectLogs.add({ id: newId(), projectId, date: todayKey(), text, auto, createdAt: nowIso() });
}

export async function saveProject(p: Omit<Project, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<string> {
  const now = nowIso();
  const clean = {
    name: p.name.trim(),
    description: p.description?.trim() || undefined,
    objective: p.objective?.trim() || undefined,
    area: p.area,
    deadline: p.deadline || undefined,
    status: p.status,
    updatedAt: now,
  };
  if (p.id) {
    const before = await db.projects.get(p.id);
    await db.projects.update(p.id, clean);
    if (before && before.status !== p.status) await log(p.id, `Situação alterada para “${statusLabel(p.status)}”.`);
    if (before && before.deadline !== clean.deadline && clean.deadline) await log(p.id, `Prazo definido para ${clean.deadline.split('-').reverse().join('/')}.`);
    return p.id;
  }
  const id = newId();
  await db.projects.add({ ...clean, id, createdAt: now });
  await log(id, 'Projeto criado.');
  return id;
}

export async function setProjectStatus(id: string, status: ProjectStatus) {
  await db.projects.update(id, { status, updatedAt: nowIso() });
  await log(id, `Situação alterada para “${statusLabel(status)}”.`);
}

export async function deleteProject(id: string) {
  await db.transaction('rw', [db.projects, db.projectStages, db.projectTasks, db.projectLogs], async () => {
    await db.projects.delete(id);
    await db.projectStages.where('projectId').equals(id).delete();
    await db.projectTasks.where('projectId').equals(id).delete();
    await db.projectLogs.where('projectId').equals(id).delete();
  });
}

/* ------------------------------ Etapas ------------------------------ */

export async function addStage(projectId: string, title: string) {
  const count = await db.projectStages.where('projectId').equals(projectId).count();
  await db.projectStages.add({ id: newId(), projectId, title: title.trim(), order: count });
}

export async function renameStage(id: string, title: string) {
  await db.projectStages.update(id, { title: title.trim() });
}

/** Remove a etapa; as tarefas dela passam para "sem etapa". */
export async function deleteStage(id: string) {
  await db.transaction('rw', db.projectStages, db.projectTasks, async () => {
    await db.projectStages.delete(id);
    await db.projectTasks.where('stageId').equals(id).modify({ stageId: undefined });
  });
}

/* ------------------------------ Tarefas ------------------------------ */

export async function addTask(projectId: string, title: string, stageId?: string, dueDate?: DateKey) {
  const count = await db.projectTasks.where('projectId').equals(projectId).count();
  await db.projectTasks.add({ id: newId(), projectId, stageId: stageId || undefined, title: title.trim(), dueDate: dueDate || undefined, done: false, order: count, createdAt: nowIso() });
  await db.projects.update(projectId, { updatedAt: nowIso() });
}

export async function updateTask(id: string, patch: { title?: string; dueDate?: DateKey | ''; stageId?: string }) {
  await db.projectTasks.update(id, {
    ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
    ...(patch.dueDate !== undefined ? { dueDate: patch.dueDate || undefined } : {}),
    ...(patch.stageId !== undefined ? { stageId: patch.stageId || undefined } : {}),
  });
}

/** Conclui/reabre uma tarefa e registra no histórico. Conclui a etapa quando todas as tarefas dela terminam. */
export async function toggleTask(id: string, done: boolean) {
  const t = await db.projectTasks.get(id);
  if (!t) return;
  await db.projectTasks.update(id, { done, doneAt: done ? todayKey() : undefined });
  await db.projects.update(t.projectId, { updatedAt: nowIso() });
  if (done) {
    await log(t.projectId, `Tarefa concluída: ${t.title}`);
    if (t.stageId) {
      const stageTasks = await db.projectTasks.where('stageId').equals(t.stageId).toArray();
      if (stageTasks.every((x) => x.id === id || x.done)) {
        const stage = await db.projectStages.get(t.stageId);
        if (stage) await log(t.projectId, `Etapa concluída: ${stage.title}`);
      }
    }
  }
}

export async function deleteTask(id: string) {
  await db.projectTasks.delete(id);
}

/* ------------------------------ Histórico ------------------------------ */

export async function addLog(projectId: string, text: string, date: DateKey) {
  await db.projectLogs.add({ id: newId(), projectId, date, text: text.trim(), auto: false, createdAt: nowIso() });
}

export async function deleteLog(id: string) {
  await db.projectLogs.delete(id);
}
