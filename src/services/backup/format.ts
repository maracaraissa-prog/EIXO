/**
 * Formato do arquivo de backup do EIXO e validação.
 *
 * Arquivo .json  → apenas registros (sem fotos)
 * Arquivo .zip   → backup.json + pasta files/ com as fotos
 */

export const BACKUP_APP_ID = 'eixo';
/** Versão do formato do arquivo (muda só se o envelope mudar). */
export const BACKUP_FORMAT = 1;
export const ZIP_JSON_NAME = 'backup.json';

export interface BackupFile {
  app: typeof BACKUP_APP_ID;
  format: number;
  /** Versão do banco no momento da exportação. */
  schemaVersion: number;
  exportedAt: string;
  /** true quando o backup leva as fotografias (arquivo .zip). */
  includesPhotos: boolean;
  tables: Record<string, unknown[]>;
}

/** Erro com mensagem pronta para mostrar à usuária. */
export class BackupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackupError';
  }
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Confere se um objeto lido de arquivo é um backup válido do EIXO.
 * Lança BackupError com explicação clara quando não é.
 */
export function validateBackup(raw: unknown, currentSchemaVersion: number): BackupFile {
  if (!isObject(raw) || raw.app !== BACKUP_APP_ID) {
    throw new BackupError('Este arquivo não é um backup do EIXO.');
  }
  if (typeof raw.format !== 'number' || raw.format > BACKUP_FORMAT) {
    throw new BackupError(
      'Este backup foi criado por uma versão mais nova do EIXO. Atualize o aplicativo (recarregue a página) e tente novamente.',
    );
  }
  if (typeof raw.schemaVersion !== 'number' || raw.schemaVersion < 1) {
    throw new BackupError('O backup está incompleto: falta a versão dos dados.');
  }
  if (raw.schemaVersion > currentSchemaVersion) {
    throw new BackupError(
      'Este backup foi criado por uma versão mais nova do EIXO. Atualize o aplicativo (recarregue a página) e tente novamente.',
    );
  }
  if (typeof raw.exportedAt !== 'string' || Number.isNaN(Date.parse(raw.exportedAt))) {
    throw new BackupError('O backup está incompleto: falta a data de exportação.');
  }
  if (!isObject(raw.tables)) {
    throw new BackupError('O backup está incompleto: não há registros.');
  }
  for (const [name, rows] of Object.entries(raw.tables)) {
    if (!Array.isArray(rows)) {
      throw new BackupError(`O backup está corrompido (seção "${name}" inválida).`);
    }
    if (rows.some((r) => !isObject(r))) {
      throw new BackupError(`O backup está corrompido (registro inválido em "${name}").`);
    }
  }
  return {
    app: BACKUP_APP_ID,
    format: raw.format,
    schemaVersion: raw.schemaVersion,
    exportedAt: raw.exportedAt,
    includesPhotos: raw.includesPhotos === true,
    tables: raw.tables as Record<string, unknown[]>,
  };
}

/**
 * Converte backups de versões antigas do banco para a versão atual.
 * Cada passo leva os dados da versão N para N+1. Quando a estrutura de
 * alguma tabela mudar, acrescente aqui o passo correspondente — assim
 * backups antigos continuam restauráveis para sempre.
 */
type MigrationStep = (tables: Record<string, unknown[]>) => Record<string, unknown[]>;

const BACKUP_MIGRATIONS: Record<number, MigrationStep> = {
  // Exemplo futuro:
  // 1: (t) => ({ ...t, transactions: t.transactions?.map(...) }),
};

export function migrateBackup(data: BackupFile, currentSchemaVersion: number): BackupFile {
  let tables = data.tables;
  for (let v = data.schemaVersion; v < currentSchemaVersion; v++) {
    const step = BACKUP_MIGRATIONS[v];
    if (step) tables = step(tables);
  }
  return { ...data, tables, schemaVersion: currentSchemaVersion };
}
