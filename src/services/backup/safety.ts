import Dexie, { type EntityTable } from 'dexie';
import type { EixoDB } from '../../db/db';
import { BLOB_TABLES } from '../../db/db';
import { hasRoomFor } from '../storage';

/**
 * Cópia de segurança automática, feita imediatamente antes de cada
 * restauração. Permite "Desfazer a última restauração".
 * Fica num banco separado ("eixo-safety") para não ser apagada pela
 * própria restauração.
 */
export interface SafetySnapshot {
  id: 'last';
  createdAt: string;
  /** Tabelas guardadas na cópia. */
  tables: Record<string, unknown[]>;
  /** false quando não havia espaço para copiar também as fotos. */
  photosIncluded: boolean;
}

class SafetyDB extends Dexie {
  snapshots!: EntityTable<SafetySnapshot, 'id'>;
  constructor() {
    super('eixo-safety');
    this.version(1).stores({ snapshots: '&id' });
  }
}

export const safetyDb = new SafetyDB();

export async function saveSafetySnapshot(tableNames: string[], database: EixoDB): Promise<SafetySnapshot> {
  let names = tableNames;
  let photosIncluded = names.some((n) => BLOB_TABLES.has(n));

  // Copiar fotos dobra o espaço ocupado por elas: só copiamos se couber.
  if (photosIncluded) {
    let photoBytes = 0;
    for (const n of names.filter((x) => BLOB_TABLES.has(x))) {
      await database.table(n).each((row: { bytes?: number }) => {
        photoBytes += row.bytes ?? 0;
      });
    }
    if (!(await hasRoomFor(photoBytes * 1.2))) {
      names = names.filter((n) => !BLOB_TABLES.has(n));
      photosIncluded = false;
    }
  }

  const tables = names.map((n) => database.table(n));
  const data = await database.transaction('r', tables, async () => {
    const out: Record<string, unknown[]> = {};
    for (const t of tables) out[t.name] = await t.toArray();
    return out;
  });

  const snap: SafetySnapshot = {
    id: 'last',
    createdAt: new Date().toISOString(),
    tables: data,
    photosIncluded,
  };
  await safetyDb.snapshots.put(snap);
  return snap;
}

export async function getSafetySnapshotInfo(): Promise<Pick<SafetySnapshot, 'createdAt' | 'photosIncluded'> | null> {
  const s = await safetyDb.snapshots.get('last');
  return s ? { createdAt: s.createdAt, photosIncluded: s.photosIncluded } : null;
}

/** Volta os dados ao estado anterior à última restauração. */
export async function undoLastRestore(database: EixoDB): Promise<void> {
  const snap = await safetyDb.snapshots.get('last');
  if (!snap) throw new Error('Não há restauração para desfazer.');
  const existing = new Set(database.tables.map((t) => t.name));
  const tables = Object.keys(snap.tables)
    .filter((n) => existing.has(n))
    .map((n) => database.table(n));
  await database.transaction('rw', tables, async () => {
    for (const t of tables) {
      await t.clear();
      const rows = snap.tables[t.name];
      if (rows.length) await t.bulkAdd(rows);
    }
  });
  await safetyDb.snapshots.delete('last');
}
