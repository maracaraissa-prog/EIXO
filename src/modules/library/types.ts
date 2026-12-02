import type { DateKey } from '../../lib/dates';

export type LibraryKind = 'livro' | 'filme' | 'serie' | 'frase' | 'ideia' | 'link' | 'referencia' | 'estudar' | 'recomendacao';

export const LIBRARY_KINDS: { id: LibraryKind; label: string; plural: string; tracked: boolean }[] = [
  { id: 'livro', label: 'Livro', plural: 'Livros', tracked: true },
  { id: 'filme', label: 'Filme', plural: 'Filmes', tracked: true },
  { id: 'serie', label: 'Série', plural: 'Séries', tracked: true },
  { id: 'frase', label: 'Frase', plural: 'Frases', tracked: false },
  { id: 'ideia', label: 'Ideia', plural: 'Ideias', tracked: false },
  { id: 'link', label: 'Link', plural: 'Links', tracked: false },
  { id: 'referencia', label: 'Referência', plural: 'Referências', tracked: false },
  { id: 'estudar', label: 'Para estudar', plural: 'Para estudar', tracked: true },
  { id: 'recomendacao', label: 'Recomendação', plural: 'Recomendações', tracked: true },
];

export const kindInfo = (k: LibraryKind) => LIBRARY_KINDS.find((x) => x.id === k)!;

export type LibraryStatus = 'quero' | 'andamento' | 'concluido' | 'abandonado';

export const LIBRARY_STATUS: { id: LibraryStatus; label: string }[] = [
  { id: 'quero', label: 'Quero ver / ler' },
  { id: 'andamento', label: 'Em andamento' },
  { id: 'concluido', label: 'Concluído' },
  { id: 'abandonado', label: 'Abandonado' },
];

export interface LibraryItem {
  id: string;
  kind: LibraryKind;
  /** Título (ou o texto da frase/ideia). */
  title: string;
  /** Autor, diretor, criador, fonte. */
  creator?: string;
  url?: string;
  status?: LibraryStatus;
  /** 1 a 5 */
  rating?: number;
  /** Quem recomendou. */
  recommendedBy?: string;
  notes?: string;
  tags: string[];
  finishedAt?: DateKey;
  createdAt: string;
  updatedAt: string;
}
