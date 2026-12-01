import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';

/**
 * Preferências do app, guardadas no IndexedDB (não no localStorage),
 * para que entrem no backup.
 */
export const SETTING_KEYS = {
  firstUseAt: 'app.firstUseAt',
  lastBackupAt: 'backup.lastAt',
  lastBackupKind: 'backup.lastKind',
  reminderDays: 'backup.reminderDays',
  reminderSnoozeUntil: 'backup.snoozeUntil',
  persistAsked: 'storage.persistAsked',
} as const;

export const DEFAULT_REMINDER_DAYS = 7;

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await db.settings.get(key);
  return row === undefined ? fallback : (row.value as T);
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await db.settings.put({ key, value });
}

/**
 * Lê uma preferência e se atualiza sozinho quando ela muda.
 * Retorna `undefined` enquanto carrega.
 */
export function useSetting<T>(key: string, fallback: T): T | undefined {
  return useLiveQuery(async () => {
    const row = await db.settings.get(key);
    return row === undefined ? fallback : (row.value as T);
  }, [key]);
}
