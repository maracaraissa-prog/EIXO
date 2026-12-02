import type { DateKey } from '../../lib/dates';

export interface Course {
  id: string;
  name: string;
  institution?: string;
  modality?: string;
  startDate: DateKey;
  expectedEnd?: DateKey;
  totalTerms?: number;
  currentTerm?: number;
  status: 'planned' | 'active' | 'done' | 'paused';
  notes?: string;
  createdAt: string;
}

export const COURSE_STATUS: Record<Course['status'], string> = {
  planned: 'Planejada',
  active: 'Em andamento',
  paused: 'Pausada',
  done: 'Concluída',
};

/** Aula semanal: 0 = domingo … 6 = sábado. */
export interface ClassSlot {
  weekday: number;
  start: string;
  end: string;
  room?: string;
}

export const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const WEEKDAYS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export interface Subject {
  id: string;
  courseId?: string;
  name: string;
  professor?: string;
  /** Semestre/período (1, 2, 3…). */
  term?: number;
  workloadHours?: number;
  schedule: ClassSlot[];
  status: 'planned' | 'active' | 'done';
  finalGrade?: number;
  notes?: string;
  createdAt: string;
}

export interface StudySession {
  id: string;
  date: DateKey;
  minutes: number;
  subjectId?: string;
  topic?: string;
  notes?: string;
  createdAt: string;
}

export type AssessmentKind = 'prova' | 'trabalho' | 'seminario' | 'atividade' | 'outro';

export const ASSESSMENT_KINDS: { id: AssessmentKind; label: string }[] = [
  { id: 'prova', label: 'Prova' },
  { id: 'trabalho', label: 'Trabalho' },
  { id: 'seminario', label: 'Seminário' },
  { id: 'atividade', label: 'Atividade' },
  { id: 'outro', label: 'Outro' },
];

export interface Assessment {
  id: string;
  subjectId?: string;
  title: string;
  kind: AssessmentKind;
  date: DateKey;
  time?: string;
  /** Peso na média (opcional). */
  weight?: number;
  grade?: number;
  maxGrade?: number;
  status: 'pending' | 'done';
  notes?: string;
  createdAt: string;
}

export interface Review {
  id: string;
  subjectId?: string;
  topic: string;
  dueDate: DateKey;
  done: boolean;
  doneAt?: DateKey;
  /** Sessão que originou a revisão (revisão espaçada). */
  sessionId?: string;
  createdAt: string;
}

export interface StudyNote {
  id: string;
  subjectId?: string;
  title: string;
  text: string;
  createdAt: string;
  updatedAt: string;
}

export type MaterialKind = 'link' | 'livro' | 'pdf' | 'video' | 'outro';

export const MATERIAL_KINDS: { id: MaterialKind; label: string }[] = [
  { id: 'link', label: 'Link' },
  { id: 'livro', label: 'Livro' },
  { id: 'pdf', label: 'PDF / apostila' },
  { id: 'video', label: 'Vídeo / aula' },
  { id: 'outro', label: 'Outro' },
];

export interface Material {
  id: string;
  subjectId?: string;
  title: string;
  kind: MaterialKind;
  url?: string;
  notes?: string;
  done: boolean;
  createdAt: string;
}
