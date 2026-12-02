/**
 * Testes de integridade dos dados:
 *  1. Atualizar o aplicativo (nova versão do banco) não apaga nada.
 *  2. O backup leva e devolve TODAS as tabelas, de todas as áreas.
 */
import { afterEach, describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { EixoDB, SCHEMA_VERSION, BLOB_TABLES } from '../src/db/db';
import { createBackup, loadBackupFile, restoreBackup } from '../src/services/backup/backup';
import { safetyDb } from '../src/services/backup/safety';

let n = 0;
const opened: Dexie[] = [];
afterEach(async () => {
  for (const d of opened.splice(0)) {
    d.close();
    await Dexie.delete(d.name);
  }
  await safetyDb.snapshots.clear();
});

describe('atualização do banco (migrações)', () => {
  it('dados da versão 1 continuam intactos ao abrir a versão atual', async () => {
    const name = `mig-${++n}`;
    const old = new Dexie(name);
    old.version(1).stores({ settings: '&key', photos: 'id, [ownerType+ownerId], ownerType, createdAt' });
    await old.open();
    await old.table('settings').put({ key: 'app.firstUseAt', value: '2026-01-01T00:00:00.000Z' });
    await old.table('photos').put({ id: 'p1', ownerType: 'memories', ownerId: 'a', createdAt: 'x', bytes: 3, blob: new Blob([new Uint8Array([1, 2, 3])]) });
    old.close();

    const db = new EixoDB(name);
    opened.push(db);
    await db.open();
    expect(db.verno).toBe(SCHEMA_VERSION);
    expect((await db.settings.get('app.firstUseAt'))?.value).toBe('2026-01-01T00:00:00.000Z');
    expect(await db.photos.count()).toBe(1);
    // Tabelas novas existem e estão vazias, prontas para uso.
    expect(await db.finTransactions.count()).toBe(0);
    expect(await db.habitChecks.count()).toBe(0);
  });

  it('dados de uma versão intermediária (4, Mente & Vida) sobrevivem a todas as atualizações', async () => {
    const name = `mig-${++n}`;
    const old = new Dexie(name);
    old.version(1).stores({ settings: '&key', photos: 'id, [ownerType+ownerId], ownerType, createdAt' });
    old.version(2).stores({ finTransactions: 'id, month, date, status, type, categoryId, cardId, [cardId+month], recurrenceId, [recurrenceId+recurrenceMonth], installmentGroup' });
    old.version(4).stores({ seasons: 'id, status, startDate' });
    await old.open();
    await old.table('seasons').put({ id: 's1', name: 'Raízes', status: 'active', startDate: '2026-01-01', habits: ['ler'], letter: 'carta' });
    await old.table('finTransactions').put({ id: 't1', month: '2026-12', date: '2026-12-01', amount: 100, type: 'expense', status: 'paid' });
    old.close();

    const db = new EixoDB(name);
    opened.push(db);
    await db.open();
    const s = await db.seasons.get('s1');
    expect(s?.letter).toBe('carta');
    expect(s?.habits).toEqual(['ler']);
    expect((await db.finTransactions.get('t1'))?.amount).toBe(100);
  });
});

describe('backup completo de todas as áreas', () => {
  it('exporta, apaga e restaura todas as tabelas sem perder nenhum registro', async () => {
    const db = new EixoDB(`bk-${++n}`);
    opened.push(db);
    await db.open();

    // Um registro em cada uma das tabelas do aplicativo.
    for (const t of db.tables) {
      const pk = t.schema.primKey.keyPath as string;
      const row: Record<string, unknown> = {
        [pk]: `${t.name}-1`,
        date: '2026-12-01',
        month: '2026-12',
        createdAt: '2026-12-01T10:00:00.000Z',
        title: `Teste ${t.name}`,
        tags: ['a'],
      };
      if (BLOB_TABLES.has(t.name)) {
        Object.assign(row, { ownerType: 'memories', ownerId: 'x', bytes: 4, blob: new Blob([new Uint8Array([9, 9, 9, 9])], { type: 'image/jpeg' }), thumb: new Blob([new Uint8Array([1])], { type: 'image/jpeg' }) });
      }
      await t.put(row);
    }
    const before = Object.fromEntries(await Promise.all(db.tables.map(async (t) => [t.name, await t.count()] as const)));
    expect(Object.values(before).every((c) => c === 1)).toBe(true);
    expect(db.tables.length).toBeGreaterThan(40);

    const res = await createBackup({ includePhotos: true }, db);
    for (const t of db.tables) await t.clear();

    const loaded = await loadBackupFile(res.blob, res.filename, db);
    expect(loaded.unknownTables).toEqual([]);
    await restoreBackup(loaded, db);

    for (const t of db.tables) {
      const pk = t.schema.primKey.keyPath as string;
      const row = await t.get(`${t.name}-1`);
      expect(row, `tabela ${t.name}`).toBeDefined();
      expect((row as Record<string, unknown>)[pk]).toBe(`${t.name}-1`);
    }
    const photo = await db.photos.get('photos-1');
    expect(Array.from(new Uint8Array(await photo!.blob.arrayBuffer()))).toEqual([9, 9, 9, 9]);
  });
});
