import { strFromU8, strToU8, unzipSync, Zip, ZipDeflate, ZipPassThrough } from 'fflate';
import { format } from 'date-fns';
import { BLOB_TABLES, SCHEMA_VERSION, SYSTEM_TABLES, db as defaultDb, tableLabel, type EixoDB } from '../../db/db';
import { SETTING_KEYS } from '../settings';
import { isQuotaError } from '../storage';
import { createCollector, decodeValue, encodeValue, MissingFileError } from './encode';
import {
  BACKUP_APP_ID,
  BACKUP_FORMAT,
  BackupError,
  migrateBackup,
  validateBackup,
  ZIP_JSON_NAME,
  type BackupFile,
} from './format';
import { saveSafetySnapshot } from './safety';

export interface TableCount {
  table: string;
  label: string;
  count: number;
}

/* =====================================================================
 * EXPORTAÇÃO
 * =================================================================== */

export interface ExportResult {
  blob: Blob;
  filename: string;
  counts: TableCount[];
  photoFiles: number;
}

/** Lê todas as tabelas de uma vez, numa única transação (retrato consistente). */
async function readAllTables(database: EixoDB, includePhotos: boolean): Promise<Record<string, unknown[]>> {
  const tables = database.tables.filter((t) => includePhotos || !BLOB_TABLES.has(t.name));
  return database.transaction('r', tables, async () => {
    const out: Record<string, unknown[]> = {};
    for (const t of tables) out[t.name] = await t.toArray();
    return out;
  });
}

function countRows(tables: Record<string, unknown[]>): TableCount[] {
  return Object.entries(tables)
    .map(([table, rows]) => ({ table, label: tableLabel(table), count: rows.length }))
    .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
}

/** Monta o .zip em partes (streaming), sem comprimir as fotos (já são comprimidas). */
async function buildZip(json: string, files: Map<string, Blob>): Promise<Blob> {
  const chunks: Uint8Array[] = [];
  let failure: unknown = null;
  let done = false;
  const zip = new Zip((err, chunk, final) => {
    if (err) {
      failure = err;
      return;
    }
    chunks.push(chunk);
    if (final) done = true;
  });

  const jsonEntry = new ZipDeflate(ZIP_JSON_NAME, { level: 6 });
  zip.add(jsonEntry);
  jsonEntry.push(strToU8(json), true);

  for (const [path, blob] of files) {
    const entry = new ZipPassThrough(path);
    zip.add(entry);
    entry.push(new Uint8Array(await blob.arrayBuffer()), true);
    if (failure) break;
  }
  zip.end();

  if (failure || !done) throw new Error('Falha ao montar o arquivo .zip do backup.');
  return new Blob(chunks as Uint8Array<ArrayBuffer>[], { type: 'application/zip' });
}

/**
 * Cria um backup.
 *  includePhotos = false → arquivo .json leve, só registros.
 *  includePhotos = true  → arquivo .zip com registros e fotografias.
 */
export async function createBackup(
  opts: { includePhotos: boolean },
  database: EixoDB = defaultDb,
): Promise<ExportResult> {
  const raw = await readAllTables(database, opts.includePhotos);
  const collector = createCollector();
  const tables: Record<string, unknown[]> = {};
  for (const [name, rows] of Object.entries(raw)) {
    tables[name] = rows.map((r) => encodeValue(r, collector));
  }

  if (!opts.includePhotos && collector.files.size > 0) {
    // Regra do EIXO: arquivos só existem nas tabelas de fotos.
    throw new Error('Há arquivos fora da área de fotos; use o backup completo.');
  }

  const doc: BackupFile = {
    app: BACKUP_APP_ID,
    format: BACKUP_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    includesPhotos: opts.includePhotos,
    tables,
  };
  const json = JSON.stringify(doc);
  const stamp = format(new Date(), 'yyyy-MM-dd-HHmm');

  const blob = opts.includePhotos
    ? await buildZip(json, collector.files)
    : new Blob([json], { type: 'application/json' });

  return {
    blob,
    filename: `eixo-backup-${opts.includePhotos ? 'completo' : 'dados'}-${stamp}.${opts.includePhotos ? 'zip' : 'json'}`,
    counts: countRows(raw),
    photoFiles: collector.files.size,
  };
}

/** Registra que um backup foi feito (alimenta o lembrete). */
export async function markBackupDone(kind: 'dados' | 'completo', database: EixoDB = defaultDb) {
  await database.settings.put({ key: SETTING_KEYS.lastBackupAt, value: new Date().toISOString() });
  await database.settings.put({ key: SETTING_KEYS.lastBackupKind, value: kind });
  await database.settings.put({ key: SETTING_KEYS.reminderSnoozeUntil, value: null });
}

/* =====================================================================
 * LEITURA DO ARQUIVO + PRÉ-VISUALIZAÇÃO
 * =================================================================== */

export interface LoadedBackup {
  fileName: string;
  data: BackupFile;
  /** Registros já convertidos (fotos reconstruídas), prontos para gravar. */
  decoded: Record<string, unknown[]>;
  counts: TableCount[];
  /** Seções do arquivo que esta versão do app não reconhece (serão ignoradas). */
  unknownTables: string[];
}

const BOM = '﻿';

/** Abre e confere um arquivo de backup (.json ou .zip), sem gravar nada. */
export async function loadBackupFile(file: Blob, fileName = 'backup', database: EixoDB = defaultDb): Promise<LoadedBackup> {
  const buf = new Uint8Array(await file.arrayBuffer());
  if (buf.length === 0) throw new BackupError('O arquivo está vazio.');

  let text: string;
  let files: Record<string, Uint8Array> | null = null;
  const isZip = buf[0] === 0x50 && buf[1] === 0x4b; // "PK"

  if (isZip) {
    try {
      files = unzipSync(buf);
    } catch {
      throw new BackupError('Não foi possível abrir o arquivo .zip — ele pode estar corrompido.');
    }
    const jsonBytes = files[ZIP_JSON_NAME];
    if (!jsonBytes) throw new BackupError('Este .zip não contém um backup do EIXO.');
    text = strFromU8(jsonBytes);
  } else {
    text = strFromU8(buf);
  }
  if (text.startsWith(BOM)) text = text.slice(1);

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('O arquivo não pôde ser lido. Escolha um backup do EIXO (.json ou .zip).');
  }

  let data = validateBackup(raw, SCHEMA_VERSION);
  if (data.includesPhotos && !files) {
    throw new BackupError('Este backup inclui fotografias: escolha o arquivo .zip original.');
  }
  data = migrateBackup(data, SCHEMA_VERSION);

  const known = new Set(database.tables.map((t) => t.name));
  const decoded: Record<string, unknown[]> = {};
  const unknownTables: string[] = [];
  try {
    for (const [name, rows] of Object.entries(data.tables)) {
      if (!known.has(name)) {
        unknownTables.push(name);
        continue;
      }
      if (!data.includesPhotos && BLOB_TABLES.has(name)) continue;
      decoded[name] = rows.map((r) => decodeValue(r, (p) => files?.[p]));
    }
  } catch (err) {
    if (err instanceof MissingFileError) {
      throw new BackupError('O backup está incompleto: faltam fotografias dentro do arquivo .zip.');
    }
    throw err;
  }

  return { fileName, data, decoded, counts: countRows(decoded), unknownTables };
}

/** true se o backup não tem nenhum registro além de preferências. */
export function isEmptyBackup(loaded: LoadedBackup): boolean {
  return loaded.counts.every((c) => SYSTEM_TABLES.has(c.table) || c.count === 0);
}

/* =====================================================================
 * RESTAURAÇÃO
 * =================================================================== */

/**
 * Substitui os dados deste dispositivo pelos do backup.
 * 1. Guarda uma cópia de segurança do estado atual (para desfazer).
 * 2. Apaga e regrava tudo numa ÚNICA transação: se qualquer passo falhar,
 *    o navegador desfaz a operação inteira e nada muda.
 * Backups só de dados (.json) mantêm as fotos atuais do dispositivo.
 */
export async function restoreBackup(loaded: LoadedBackup, database: EixoDB = defaultDb): Promise<void> {
  const keepPhotos = !loaded.data.includesPhotos;
  const targets = database.tables.filter((t) => !(keepPhotos && BLOB_TABLES.has(t.name)));

  try {
    await saveSafetySnapshot(
      targets.map((t) => t.name),
      database,
    );
  } catch (err) {
    throw new BackupError(
      isQuotaError(err)
        ? 'Não há espaço suficiente para guardar a cópia de segurança antes de restaurar. Libere espaço e tente novamente. Nada foi alterado.'
        : 'Não foi possível preparar a cópia de segurança. Nada foi alterado.',
    );
  }

  try {
    await database.transaction('rw', targets, async () => {
      for (const t of targets) {
        await t.clear();
        const rows = loaded.decoded[t.name];
        if (rows?.length) await t.bulkAdd(rows);
      }
    });
  } catch (err) {
    throw new BackupError(
      isQuotaError(err)
        ? 'Não há espaço suficiente neste dispositivo para restaurar o backup. Seus dados atuais não foram alterados.'
        : 'A restauração falhou e foi cancelada. Seus dados atuais não foram alterados.',
    );
  }
}
