/**
 * Converte registros em JSON e de volta, cuidando de valores que o JSON
 * não representa sozinho: arquivos (Blob, ex.: fotos) e datas (Date).
 *
 * Blob  → { "__eixoBlob": "files/3.jpg", "type": "image/jpeg", "size": 12345 }
 * Date  → { "__eixoDate": "2026-12-01T09:30:00.000Z" }
 */

const BLOB_KEY = '__eixoBlob';
const DATE_KEY = '__eixoDate';

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'application/pdf': 'pdf',
};

export interface BlobCollector {
  files: Map<string, Blob>;
}

export function createCollector(): BlobCollector {
  return { files: new Map() };
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && Object.getPrototypeOf(v) === Object.prototype;

/** Prepara um valor para JSON. Blobs vão para o coletor (arquivos do ZIP). */
export function encodeValue(value: unknown, collector: BlobCollector): unknown {
  if (value instanceof Blob) {
    const n = collector.files.size + 1;
    const path = `files/${n}.${EXT[value.type] ?? 'bin'}`;
    collector.files.set(path, value);
    return { [BLOB_KEY]: path, type: value.type, size: value.size };
  }
  if (value instanceof Date) {
    return { [DATE_KEY]: value.toISOString() };
  }
  if (Array.isArray(value)) {
    return value.map((v) => encodeValue(v, collector));
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = encodeValue(v, collector);
    return out;
  }
  return value;
}

/**
 * Reconstrói um valor lido do JSON. `getFile` devolve os bytes de um
 * arquivo do ZIP; se faltar, a função lança erro (backup incompleto).
 */
export function decodeValue(value: unknown, getFile: (path: string) => Uint8Array | undefined): unknown {
  if (Array.isArray(value)) return value.map((v) => decodeValue(v, getFile));
  if (isPlainObject(value)) {
    if (typeof value[BLOB_KEY] === 'string') {
      const path = value[BLOB_KEY] as string;
      const bytes = getFile(path);
      if (!bytes) throw new MissingFileError(path);
      return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: String(value.type ?? '') });
    }
    if (typeof value[DATE_KEY] === 'string') {
      return new Date(value[DATE_KEY] as string);
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = decodeValue(v, getFile);
    return out;
  }
  return value;
}

export class MissingFileError extends Error {
  constructor(public path: string) {
    super(`Arquivo ausente no backup: ${path}`);
  }
}
