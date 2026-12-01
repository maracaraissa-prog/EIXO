import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { EixoDB, SCHEMA_VERSION } from '../src/db/db';
import type { PhotoRow } from '../src/db/types';
import { createBackup, loadBackupFile, markBackupDone, restoreBackup } from '../src/services/backup/backup';
import { BackupError } from '../src/services/backup/format';
import { safetyDb, undoLastRestore } from '../src/services/backup/safety';

let n = 0;
let database: EixoDB;

beforeEach(async () => {
  database = new EixoDB(`eixo-test-${++n}`);
  await database.open();
});

afterEach(async () => {
  await database.delete();
  await safetyDb.snapshots.clear();
});

const bytes = (...v: number[]) => new Uint8Array(v);

function photo(id: string, content: Uint8Array): PhotoRow {
  return {
    id,
    ownerType: 'memories',
    ownerId: 'album-1',
    blob: new Blob([content as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }),
    thumb: new Blob([content.slice(0, 2) as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }),
    width: 10,
    height: 10,
    bytes: content.length + 2,
    createdAt: '2026-12-01T10:00:00.000Z',
  };
}

async function blobBytes(b: Blob) {
  return Array.from(new Uint8Array(await b.arrayBuffer()));
}

describe('estrutura do banco', () => {
  it('SCHEMA_VERSION acompanha a última versão declarada', () => {
    expect(database.verno).toBe(SCHEMA_VERSION);
  });
});

describe('backup só de dados (.json)', () => {
  it('exporta e restaura os registros, preservando as fotos do dispositivo', async () => {
    await database.settings.put({ key: 'teste.a', value: { nested: [1, 2, 3], when: '2026-12-01' } });
    await database.photos.add(photo('p1', bytes(1, 2, 3, 4)));

    const res = await createBackup({ includePhotos: false }, database);
    expect(res.filename).toMatch(/^eixo-backup-dados-.*\.json$/);
    expect(res.photoFiles).toBe(0);

    // Muda o estado depois do backup.
    await database.settings.put({ key: 'teste.a', value: 'alterado' });
    await database.settings.put({ key: 'teste.b', value: 'novo' });

    const loaded = await loadBackupFile(res.blob, res.filename, database);
    expect(loaded.data.includesPhotos).toBe(false);
    await restoreBackup(loaded, database);

    expect((await database.settings.get('teste.a'))?.value).toEqual({ nested: [1, 2, 3], when: '2026-12-01' });
    expect(await database.settings.get('teste.b')).toBeUndefined();
    // Fotos não estavam no backup .json → continuam no dispositivo.
    expect(await database.photos.count()).toBe(1);
  });
});

describe('backup completo (.zip)', () => {
  it('exporta e restaura registros e fotografias byte a byte', async () => {
    await database.settings.put({ key: 'teste.a', value: 1 });
    await database.photos.bulkAdd([photo('p1', bytes(9, 8, 7, 6, 5)), photo('p2', bytes(42, 43))]);

    const res = await createBackup({ includePhotos: true }, database);
    expect(res.filename).toMatch(/\.zip$/);
    expect(res.photoFiles).toBe(4); // 2 imagens + 2 miniaturas

    await database.photos.clear();
    await database.settings.clear();

    const loaded = await loadBackupFile(res.blob, res.filename, database);
    await restoreBackup(loaded, database);

    const p1 = await database.photos.get('p1');
    expect(p1).toBeDefined();
    expect(await blobBytes(p1!.blob)).toEqual([9, 8, 7, 6, 5]);
    expect(await blobBytes(p1!.thumb)).toEqual([9, 8]);
    expect(p1!.blob.type).toBe('image/jpeg');
    expect(await database.photos.count()).toBe(2);
    expect((await database.settings.get('teste.a'))?.value).toBe(1);
  });
});

describe('segurança da restauração', () => {
  it('permite desfazer a última restauração', async () => {
    await database.settings.put({ key: 'teste.a', value: 'original' });
    const res = await createBackup({ includePhotos: false }, database);

    await database.settings.put({ key: 'teste.a', value: 'antes-de-restaurar' });
    await restoreBackup(await loadBackupFile(res.blob, 'x.json', database), database);
    expect((await database.settings.get('teste.a'))?.value).toBe('original');

    await undoLastRestore(database);
    expect((await database.settings.get('teste.a'))?.value).toBe('antes-de-restaurar');
    expect(await safetyDb.snapshots.count()).toBe(0);
  });

  it('não altera nada se a restauração falhar no meio', async () => {
    await database.settings.put({ key: 'teste.a', value: 'intacto' });
    const res = await createBackup({ includePhotos: false }, database);
    const loaded = await loadBackupFile(res.blob, 'x.json', database);
    // Força uma falha: dois registros com a mesma chave.
    loaded.decoded.settings = [
      { key: 'dup', value: 1 },
      { key: 'dup', value: 2 },
    ];
    await expect(restoreBackup(loaded, database)).rejects.toBeInstanceOf(BackupError);
    expect((await database.settings.get('teste.a'))?.value).toBe('intacto');
  });

  it('registra a data do último backup', async () => {
    await markBackupDone('dados', database);
    const row = await database.settings.get('backup.lastAt');
    expect(typeof row?.value).toBe('string');
  });
});

describe('validação de arquivos', () => {
  const load = (content: BlobPart) => loadBackupFile(new Blob([content]), 'f', database);

  it('recusa arquivo vazio', async () => {
    await expect(load('')).rejects.toThrow('vazio');
  });

  it('recusa arquivo que não é JSON', async () => {
    await expect(load('isto não é json')).rejects.toBeInstanceOf(BackupError);
  });

  it('recusa JSON de outro aplicativo', async () => {
    await expect(load(JSON.stringify({ hello: 'world' }))).rejects.toThrow('não é um backup do EIXO');
  });

  it('recusa backup de versão mais nova', async () => {
    const doc = { app: 'eixo', format: 1, schemaVersion: SCHEMA_VERSION + 1, exportedAt: new Date().toISOString(), tables: {} };
    await expect(load(JSON.stringify(doc))).rejects.toThrow('versão mais nova');
  });

  it('recusa .zip sem fotos que deveriam estar dentro', async () => {
    const doc = {
      app: 'eixo',
      format: 1,
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      includesPhotos: true,
      tables: { photos: [{ id: 'p', blob: { __eixoBlob: 'files/1.jpg', type: 'image/jpeg' } }] },
    };
    const zip = zipSync({ 'backup.json': strToU8(JSON.stringify(doc)) });
    await expect(load(zip as Uint8Array<ArrayBuffer>)).rejects.toThrow('faltam fotografias');
  });

  it('ignora seções desconhecidas sem falhar', async () => {
    const doc = {
      app: 'eixo',
      format: 1,
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      tables: { settings: [], tabelaDoFuturo: [{ a: 1 }] },
    };
    const loaded = await load(JSON.stringify(doc));
    expect(loaded.unknownTables).toEqual(['tabelaDoFuturo']);
  });
});
