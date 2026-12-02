import type { DateKey } from '../../lib/dates';

/** Evento criado diretamente na Agenda. */
export interface AgendaEvent {
  id: string;
  title: string;
  date: DateKey;
  /** Último dia, para eventos de vários dias. */
  endDate?: DateKey;
  startTime?: string;
  endTime?: string;
  kind: 'compromisso' | 'evento' | 'importante';
  /** Datas importantes podem se repetir todo ano (aniversários…). */
  yearly: boolean;
  location?: string;
  notes?: string;
  createdAt: string;
}

export const EVENT_KINDS: { id: AgendaEvent['kind']; label: string }[] = [
  { id: 'compromisso', label: 'Compromisso' },
  { id: 'evento', label: 'Evento' },
  { id: 'importante', label: 'Data importante' },
];

export type AgendaSource =
  | 'agenda'
  | 'pessoal'
  | 'financas'
  | 'estudos'
  | 'aulas'
  | 'treinos'
  | 'novenas'
  | 'liturgia'
  | 'projetos';

export const SOURCES: { id: AgendaSource; label: string }[] = [
  { id: 'agenda', label: 'Agenda' },
  { id: 'pessoal', label: 'Compromissos pessoais' },
  { id: 'financas', label: 'Contas e vencimentos' },
  { id: 'estudos', label: 'Provas e estudos' },
  { id: 'aulas', label: 'Aulas' },
  { id: 'treinos', label: 'Treinos' },
  { id: 'novenas', label: 'Novenas' },
  { id: 'liturgia', label: 'Datas religiosas' },
  { id: 'projetos', label: 'Projetos' },
];

/** Item exibido na agenda — vem de qualquer módulo, sem duplicar registros. */
export interface AgendaItem {
  key: string;
  date: DateKey;
  time?: string;
  endTime?: string;
  title: string;
  detail?: string;
  source: AgendaSource;
  /** Endereço do registro original no app. */
  link?: string;
  done?: boolean;
  /** Evento próprio da agenda (editável aqui). */
  event?: AgendaEvent;
}
