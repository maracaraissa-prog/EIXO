import Dexie, { type EntityTable } from 'dexie';
import type { PhotoRow, SettingRow } from './types';

/**
 * Banco de dados local do EIXO (IndexedDB, via Dexie).
 *
 * REGRA DE OURO PARA ATUALIZAÇÕES SEM PERDA DE DADOS:
 * nunca altere uma versão já publicada. Para mudar a estrutura, acrescente
 * uma nova chamada `this.version(N + 1)` com as tabelas alteradas e, se
 * preciso, um `.upgrade()` que converte os registros existentes.
 * O Dexie aplica as versões em ordem, dentro de uma transação: se algo
 * falhar, nada é alterado e os dados antigos permanecem intactos.
 *
 * Toda tabela nova entra automaticamente no backup (que percorre todas
 * as tabelas). Basta registrar um nome amigável em TABLE_LABELS.
 */
export class EixoDB extends Dexie {
  settings!: EntityTable<SettingRow, 'key'>;
  photos!: EntityTable<PhotoRow, 'id'>;

  constructor(name = 'eixo') {
    super(name);

    this.version(1).stores({
      settings: '&key',
      photos: 'id, [ownerType+ownerId], ownerType, createdAt',
    });
  }
}

/** Versão atual da estrutura do banco. Sempre igual à última `this.version(N)` acima. */
export const SCHEMA_VERSION = 1;

/**
 * Tabelas que guardam arquivos (Blob). Todo arquivo do EIXO vive aqui —
 * os demais registros apenas apontam para o id da foto. Isso permite o
 * backup leve (.json, sem fotos) e o completo (.zip, com fotos).
 */
export const BLOB_TABLES = new Set(['photos']);

export const db = new EixoDB();

/** Nomes amigáveis das tabelas, usados no resumo de backup. */
export const TABLE_LABELS: Record<string, string> = {
  settings: 'Preferências',
  photos: 'Fotografias',
};

export const tableLabel = (name: string): string => TABLE_LABELS[name] ?? name;

/** Tabelas que não contam como "seus registros" (para lembretes de backup). */
export const SYSTEM_TABLES = new Set(['settings']);
