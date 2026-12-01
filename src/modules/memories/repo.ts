import { db } from '../../db/db';
import { newId, nowIso } from '../../lib/ids';
import type { DateKey } from '../../lib/dates';
import { deletePhotos, deletePhotosOf, savePhotos } from '../../services/photos';
import { MEMORY_PHOTO_OWNER, type Album } from './types';

export interface AlbumInput {
  id?: string;
  title: string;
  description?: string;
  date: DateKey;
  endDate?: DateKey;
  location?: string;
}

export async function saveAlbum(a: AlbumInput): Promise<string> {
  const now = nowIso();
  const clean = {
    title: a.title.trim(),
    description: a.description?.trim() || undefined,
    date: a.date,
    endDate: a.endDate && a.endDate > a.date ? a.endDate : undefined,
    location: a.location?.trim() || undefined,
    updatedAt: now,
  };
  if (a.id) {
    await db.albums.update(a.id, clean);
    return a.id;
  }
  const id = newId();
  await db.albums.add({ ...clean, id, createdAt: now } satisfies Album);
  return id;
}

/** Adiciona fotos ao álbum. A primeira foto vira capa se o álbum ainda não tiver uma. */
export async function addAlbumPhotos(album: Album, files: File[], onProgress?: (done: number, total: number) => void) {
  const res = await savePhotos(files, { ownerType: MEMORY_PHOTO_OWNER, ownerId: album.id, takenAt: album.date }, onProgress);
  if (!album.coverPhotoId && res.saved[0]) await db.albums.update(album.id, { coverPhotoId: res.saved[0].id });
  return res;
}

export async function setCover(albumId: string, photoId: string) {
  await db.albums.update(albumId, { coverPhotoId: photoId });
}

export async function deleteAlbumPhoto(album: Album, photoId: string) {
  await deletePhotos([photoId]);
  if (album.coverPhotoId === photoId) {
    const next = await db.photos.where('[ownerType+ownerId]').equals([MEMORY_PHOTO_OWNER, album.id]).first();
    await db.albums.update(album.id, { coverPhotoId: next?.id });
  }
}

export async function deleteAlbum(id: string) {
  await deletePhotosOf(MEMORY_PHOTO_OWNER, id);
  await db.albums.delete(id);
}
