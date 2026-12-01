import type { DateKey } from '../../lib/dates';

/** Publicação do diário (microblog privado). Fotos ficam na tabela de fotos (ownerType "journal"). */
export interface JournalPost {
  id: string;
  /** Dia da publicação (para agrupar e filtrar). */
  date: DateKey;
  /** Data e hora completas (ISO), preenchidas automaticamente. */
  createdAt: string;
  updatedAt: string;
  title?: string;
  text: string;
  category?: string;
  tags: string[];
}

export const JOURNAL_PHOTO_OWNER = 'journal';
