import type { DateKey } from '../../lib/dates';

/** Oração guardada (favorita, tradicional copiada por você, ou pessoal). */
export interface Prayer {
  id: string;
  title: string;
  text: string;
  category?: string;
  favorite: boolean;
  /** Oração escrita por você. */
  personal: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NovenaDay {
  /** 1 a totalDays */
  day: number;
  /** Data em que o dia foi rezado. */
  date: DateKey;
}

export interface Novena {
  id: string;
  title: string;
  intention?: string;
  totalDays: number;
  startDate: DateKey;
  /** Oração a ser rezada (do seu catálogo). */
  prayerId?: string;
  notes?: string;
  done: NovenaDay[];
  status: 'active' | 'completed' | 'stopped';
  completedAt?: DateKey;
  createdAt: string;
}

export type PracticeKind = 'terco' | 'oracao' | 'missa' | 'adoracao' | 'confissao' | 'leitura' | 'outra';

export const PRACTICES: { id: PracticeKind; label: string }[] = [
  { id: 'terco', label: 'Terço' },
  { id: 'oracao', label: 'Oração' },
  { id: 'missa', label: 'Missa' },
  { id: 'adoracao', label: 'Adoração' },
  { id: 'confissao', label: 'Confissão' },
  { id: 'leitura', label: 'Leitura bíblica' },
  { id: 'outra', label: 'Outra prática' },
];

export const practiceLabel = (k: PracticeKind) => PRACTICES.find((p) => p.id === k)?.label ?? k;

export type Mysteries = 'gozosos' | 'dolorosos' | 'gloriosos' | 'luminosos';

export const MYSTERIES: { id: Mysteries; label: string }[] = [
  { id: 'gozosos', label: 'Mistérios gozosos' },
  { id: 'dolorosos', label: 'Mistérios dolorosos' },
  { id: 'gloriosos', label: 'Mistérios gloriosos' },
  { id: 'luminosos', label: 'Mistérios luminosos' },
];

/** Registro de prática espiritual (terços, orações, missas…) — o histórico de orações. */
export interface Practice {
  id: string;
  date: DateKey;
  time?: string;
  kind: PracticeKind;
  mysteries?: Mysteries;
  prayerId?: string;
  intentionId?: string;
  notes?: string;
  createdAt: string;
}

export interface Intention {
  id: string;
  /** Por quem ou pelo quê. */
  forWhom: string;
  kind: 'pessoa' | 'situacao';
  text?: string;
  status: 'open' | 'answered' | 'archived';
  answeredAt?: DateKey;
  answerNote?: string;
  createdAt: string;
}

export interface Gratitude {
  id: string;
  date: DateKey;
  text: string;
  createdAt: string;
}

export interface SpiritualEntry {
  id: string;
  date: DateKey;
  title?: string;
  text: string;
  createdAt: string;
  updatedAt: string;
}

/** Data religiosa cadastrada por você (aniversário de batismo, santo de devoção…). */
export interface ReligiousDate {
  id: string;
  title: string;
  date: DateKey;
  /** Repete todo ano no mesmo dia e mês. */
  yearly: boolean;
  notes?: string;
  createdAt: string;
}
