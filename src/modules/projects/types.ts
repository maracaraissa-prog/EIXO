import type { DateKey } from '../../lib/dates';

export type ProjectStatus = 'ideia' | 'andamento' | 'pausado' | 'concluido' | 'cancelado';

export const PROJECT_STATUS: { id: ProjectStatus; label: string }[] = [
  { id: 'ideia', label: 'Ideia' },
  { id: 'andamento', label: 'Em andamento' },
  { id: 'pausado', label: 'Pausado' },
  { id: 'concluido', label: 'Concluído' },
  { id: 'cancelado', label: 'Cancelado' },
];

export const statusLabel = (s: ProjectStatus) => PROJECT_STATUS.find((x) => x.id === s)?.label ?? s;

export interface Project {
  id: string;
  name: string;
  description?: string;
  objective?: string;
  area: 'pessoal' | 'profissional';
  deadline?: DateKey;
  status: ProjectStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectStage {
  id: string;
  projectId: string;
  title: string;
  order: number;
}

export interface ProjectTask {
  id: string;
  projectId: string;
  stageId?: string;
  title: string;
  dueDate?: DateKey;
  done: boolean;
  doneAt?: DateKey;
  order: number;
  createdAt: string;
}

/** Histórico de progresso: notas suas e marcos registrados automaticamente. */
export interface ProjectLog {
  id: string;
  projectId: string;
  date: DateKey;
  text: string;
  auto: boolean;
  createdAt: string;
}
