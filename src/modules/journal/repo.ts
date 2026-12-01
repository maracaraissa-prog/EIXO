import { db } from '../../db/db';
import { newId } from '../../lib/ids';
import { todayKey, type DateKey } from '../../lib/dates';
import { extractHashtags } from '../../lib/text';
import { deletePhotos, deletePhotosOf, savePhotos } from '../../services/photos';
import { JOURNAL_PHOTO_OWNER, type JournalPost } from './types';

export interface PostInput {
  text: string;
  title?: string;
  category?: string;
  tags: string[];
}

const clean = (p: PostInput) => {
  const tags = [...p.tags];
  for (const h of extractHashtags(p.text)) if (!tags.includes(h)) tags.push(h);
  return {
    text: p.text.trim(),
    title: p.title?.trim() || undefined,
    category: p.category?.trim() || undefined,
    tags,
  };
};

/** Publica com data e horário automáticos. Retorna avisos de fotos que não puderam ser guardadas. */
export async function createPost(p: PostInput, files: File[]): Promise<string[]> {
  const now = new Date();
  const id = newId();
  const post: JournalPost = { ...clean(p), id, date: todayKey(now), createdAt: now.toISOString(), updatedAt: now.toISOString() };
  await db.journalPosts.add(post);
  if (!files.length) return [];
  const { failed } = await savePhotos(files, { ownerType: JOURNAL_PHOTO_OWNER, ownerId: id, takenAt: post.date });
  return failed;
}

/** Edita texto e, se informado, ajusta data e hora (para registros retroativos). */
export async function updatePost(
  id: string,
  p: PostInput,
  when: { date: DateKey; time: string } | null,
  newFiles: File[],
  removePhotoIds: string[],
): Promise<string[]> {
  const patch: Partial<JournalPost> = { ...clean(p), updatedAt: new Date().toISOString() };
  if (when) {
    const [y, m, d] = when.date.split('-').map(Number);
    const [hh, mm] = (when.time || '12:00').split(':').map(Number);
    patch.date = when.date;
    patch.createdAt = new Date(y, m - 1, d, hh, mm).toISOString();
  }
  await db.journalPosts.update(id, patch);
  if (removePhotoIds.length) await deletePhotos(removePhotoIds);
  if (!newFiles.length) return [];
  const { failed } = await savePhotos(newFiles, { ownerType: JOURNAL_PHOTO_OWNER, ownerId: id, takenAt: when?.date });
  return failed;
}

export async function deletePost(id: string) {
  await deletePhotosOf(JOURNAL_PHOTO_OWNER, id);
  await db.journalPosts.delete(id);
}
