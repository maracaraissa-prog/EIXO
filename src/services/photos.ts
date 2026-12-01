import { useEffect, useState } from 'react';
import { db } from '../db/db';
import type { PhotoRow } from '../db/types';
import { newId, nowIso } from '../lib/ids';
import { hasRoomFor, isQuotaError } from './storage';

/**
 * Armazenamento de fotografias no próprio dispositivo (IndexedDB).
 *
 * Cada foto é otimizada antes de ser guardada:
 *  - imagem principal: lado maior até 1600px, JPEG de boa qualidade;
 *  - miniatura: lado maior até 420px, para mosaicos e listas.
 * Uma foto de celular de 4–8 MB costuma ficar com 250–600 KB.
 */

export const PHOTO_MAX_SIDE = 1600;
export const THUMB_MAX_SIDE = 420;
const PHOTO_QUALITY = 0.84;
const THUMB_QUALITY = 0.78;
/** Arquivos acima disso são recusados antes mesmo de processar. */
export const MAX_INPUT_BYTES = 40 * 1024 * 1024;

export class PhotoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PhotoError';
  }
}

async function loadImage(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      // 'from-image' respeita a orientação EXIF (fotos de celular "deitadas").
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      /* tenta o método alternativo abaixo */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function resize(source: ImageBitmap | HTMLImageElement, maxSide: number, quality: number): Promise<{ blob: Blob; width: number; height: number }> {
  const sw = 'naturalWidth' in source ? source.naturalWidth : source.width;
  const sh = 'naturalHeight' in source ? source.naturalHeight : source.height;
  const scale = Math.min(1, maxSide / Math.max(sw, sh));
  const width = Math.max(1, Math.round(sw * scale));
  const height = Math.max(1, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new PhotoError('Não foi possível processar a imagem neste navegador.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, width, height);

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve({ blob, width, height }) : reject(new PhotoError('Falha ao comprimir a imagem.'))),
      'image/jpeg',
      quality,
    ),
  );
}

export interface SavePhotoInput {
  file: File;
  ownerType: string;
  ownerId: string;
  caption?: string;
  takenAt?: string;
}

/** Otimiza e guarda uma foto. Retorna o registro salvo. */
export async function savePhoto({ file, ownerType, ownerId, caption, takenAt }: SavePhotoInput): Promise<PhotoRow> {
  if (!file.type.startsWith('image/')) {
    throw new PhotoError(`"${file.name}" não é uma imagem.`);
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new PhotoError(`"${file.name}" é grande demais (máximo 40 MB).`);
  }

  let source: ImageBitmap | HTMLImageElement;
  try {
    source = await loadImage(file);
  } catch {
    throw new PhotoError(
      `Não foi possível abrir "${file.name}". Formatos como HEIC podem não ser aceitos por este navegador — tente JPEG ou PNG.`,
    );
  }

  const main = await resize(source, PHOTO_MAX_SIDE, PHOTO_QUALITY);
  const thumb = await resize(source, THUMB_MAX_SIDE, THUMB_QUALITY);
  if ('close' in source) source.close();

  const bytes = main.blob.size + thumb.blob.size;
  if (!(await hasRoomFor(bytes))) {
    throw new PhotoError('Não há espaço suficiente neste dispositivo para guardar esta foto. Veja "Dados & configurações".');
  }

  const row: PhotoRow = {
    id: newId(),
    ownerType,
    ownerId,
    blob: main.blob,
    thumb: thumb.blob,
    width: main.width,
    height: main.height,
    bytes,
    originalName: file.name,
    caption,
    takenAt,
    createdAt: nowIso(),
  };

  try {
    await db.photos.add(row);
  } catch (err) {
    if (isQuotaError(err)) throw new PhotoError('O espaço de armazenamento acabou. A foto não foi salva.');
    throw err;
  }
  return row;
}

/**
 * Guarda várias fotos em sequência (uma de cada vez, para não pesar no
 * celular), informando o progresso. Fotos com problema não impedem as outras.
 */
export async function savePhotos(
  files: File[],
  owner: { ownerType: string; ownerId: string; takenAt?: string },
  onProgress?: (done: number, total: number) => void,
): Promise<{ saved: PhotoRow[]; failed: string[] }> {
  const saved: PhotoRow[] = [];
  const failed: string[] = [];
  for (let i = 0; i < files.length; i++) {
    onProgress?.(i, files.length);
    try {
      saved.push(await savePhoto({ file: files[i], ...owner }));
    } catch (err) {
      failed.push(err instanceof PhotoError ? err.message : `Falha ao guardar "${files[i].name}".`);
      // Sem espaço: não adianta tentar as próximas.
      if (err instanceof PhotoError && /espaço/i.test(err.message)) {
        for (let j = i + 1; j < files.length; j++) failed.push(`"${files[j].name}" não foi guardada (sem espaço).`);
        break;
      }
    }
  }
  onProgress?.(files.length, files.length);
  return { saved, failed };
}

export async function updatePhoto(id: string, patch: Partial<Pick<PhotoRow, 'caption' | 'takenAt'>>) {
  await db.photos.update(id, patch);
}

export async function deletePhotos(ids: string[]): Promise<void> {
  await db.photos.bulkDelete(ids);
}

export async function deletePhotosOf(ownerType: string, ownerId: string): Promise<void> {
  await db.photos.where('[ownerType+ownerId]').equals([ownerType, ownerId]).delete();
}

/** Resumo do espaço usado pelas fotos. */
export async function photoStats(): Promise<{ count: number; bytes: number; byOwner: Record<string, { count: number; bytes: number }> }> {
  let count = 0;
  let bytes = 0;
  const byOwner: Record<string, { count: number; bytes: number }> = {};
  await db.photos.each((p) => {
    count++;
    bytes += p.bytes;
    const o = (byOwner[p.ownerType] ??= { count: 0, bytes: 0 });
    o.count++;
    o.bytes += p.bytes;
  });
  return { count, bytes, byOwner };
}

/**
 * Gera um endereço temporário para exibir uma foto (ou miniatura) e o
 * libera automaticamente quando o componente sai da tela.
 */
export function usePhotoUrl(photo: PhotoRow | undefined, variant: 'thumb' | 'full' = 'thumb'): string | undefined {
  const [url, setUrl] = useState<string>();
  const blob = photo ? (variant === 'thumb' ? photo.thumb : photo.blob) : undefined;
  useEffect(() => {
    if (!blob) {
      setUrl(undefined);
      return;
    }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}
