import type { DateKey, MonthKey } from '../../lib/dates';

/** Uma fase da vida. Só uma fica ativa por vez; as encerradas são preservadas integralmente. */
export interface Season {
  id: string;
  name: string;
  startDate: DateKey;
  endDate?: DateKey;
  status: 'active' | 'closed';
  /** Como estou me sentindo. */
  feeling: string;
  /** O que está acontecendo atualmente. */
  happening: string;
  /** Minhas prioridades. */
  priorities: string;
  /** Objetivos desta fase. */
  objectives: string;
  /** O que desejo conquistar. */
  toConquer: string;
  /** O que preciso mudar. */
  toChange: string;
  /** O que quero deixar para trás. */
  toLeaveBehind: string;
  /** Hábitos que quero desenvolver. */
  habits: string[];
  /** Carta para minha versão futura. */
  letter: string;
  /** Se definida, a carta fica "lacrada" até esta data. */
  letterOpenOn?: DateKey;
  /** Reflexão escrita ao encerrar a temporada. */
  closingReflection?: string;
  createdAt: string;
  updatedAt: string;
}

export const SEASON_FIELDS: { key: keyof Season; label: string; prompt: string }[] = [
  { key: 'feeling', label: 'Como estou me sentindo', prompt: 'Descreva seu estado de espírito nesta fase.' },
  { key: 'happening', label: 'O que está acontecendo', prompt: 'Os acontecimentos que marcam este momento.' },
  { key: 'priorities', label: 'Minhas prioridades', prompt: 'O que vem primeiro agora.' },
  { key: 'objectives', label: 'Objetivos desta fase', prompt: 'Aonde você quer chegar nesta temporada.' },
  { key: 'toConquer', label: 'O que desejo conquistar', prompt: 'Sonhos e marcos que você quer alcançar.' },
  { key: 'toChange', label: 'O que preciso mudar', prompt: 'Comportamentos, rotinas, escolhas.' },
  { key: 'toLeaveBehind', label: 'O que quero deixar para trás', prompt: 'O que não faz mais parte de quem você está se tornando.' },
];

export type Horizon = 'curto' | 'medio' | 'longo';

export const HORIZONS: { id: Horizon; label: string; hint: string }[] = [
  { id: 'curto', label: 'Curto prazo', hint: 'até alguns meses' },
  { id: 'medio', label: 'Médio prazo', hint: 'cerca de 1 a 2 anos' },
  { id: 'longo', label: 'Longo prazo', hint: 'anos à frente' },
];

export interface LifeGoal {
  id: string;
  title: string;
  description?: string;
  horizon: Horizon;
  /** Área da vida (texto livre): carreira, saúde, família… */
  area?: string;
  dueDate?: DateKey;
  status: 'active' | 'done' | 'dropped';
  doneAt?: DateKey;
  /** Temporada em que o objetivo foi criado. */
  seasonId?: string;
  createdAt: string;
}

export interface MonthPriority {
  id: string;
  text: string;
  done: boolean;
}

/** Planejamento de um mês (id = "2026-12"). */
export interface MonthPlan {
  id: MonthKey;
  focus: string;
  priorities: MonthPriority[];
  notes: string;
  review: string;
  updatedAt: string;
}

/** Compromisso pessoal (aparece também na Agenda). */
export interface Commitment {
  id: string;
  title: string;
  date: DateKey;
  time?: string;
  notes?: string;
  done: boolean;
  createdAt: string;
}

export interface Achievement {
  id: string;
  title: string;
  date: DateKey;
  description?: string;
  seasonId?: string;
  createdAt: string;
}

export type ReflectionKind = 'reflexao' | 'aprendizado';

export interface Reflection {
  id: string;
  date: DateKey;
  kind: ReflectionKind;
  title?: string;
  text: string;
  seasonId?: string;
  createdAt: string;
  updatedAt: string;
}
