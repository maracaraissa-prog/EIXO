import type { DateKey } from '../../lib/dates';

/** Álbum de memórias (photodump). Fotos ficam na tabela de fotos (ownerType "memories"). */
export interface Album {
  id: string;
  title: string;
  description?: string;
  /** Data do acontecimento (início). */
  date: DateKey;
  /** Fim, para viagens e períodos (opcional). */
  endDate?: DateKey;
  location?: string;
  coverPhotoId?: string;
  createdAt: string;
  updatedAt: string;
}

export const MEMORY_PHOTO_OWNER = 'memories';
