import { useLiveQuery } from 'dexie-react-hooks';
import { db, SYSTEM_TABLES } from '../db/db';
import { DEFAULT_REMINDER_DAYS, SETTING_KEYS } from '../services/settings';
import { daysSince } from '../lib/format';

export interface BackupStatus {
  lastBackupAt: string | null;
  lastBackupKind: 'dados' | 'completo' | null;
  reminderDays: number;
  /** Há registros pessoais (algo que valha a pena proteger)? */
  hasUserData: boolean;
  /** Mostrar o lembrete agora? */
  due: boolean;
  daysSinceBackup: number | null;
}

/** Estado do backup, atualizado sozinho quando algo muda no banco. */
export function useBackupStatus(): BackupStatus | undefined {
  return useLiveQuery(async () => {
    const keys = [
      SETTING_KEYS.lastBackupAt,
      SETTING_KEYS.lastBackupKind,
      SETTING_KEYS.reminderDays,
      SETTING_KEYS.reminderSnoozeUntil,
      SETTING_KEYS.firstUseAt,
    ];
    const rows = await db.settings.bulkGet(keys);
    const [last, kind, days, snooze, firstUse] = rows.map((r) => r?.value ?? null) as [
      string | null,
      'dados' | 'completo' | null,
      number | null,
      string | null,
      string | null,
    ];

    let hasUserData = false;
    for (const t of db.tables) {
      if (SYSTEM_TABLES.has(t.name)) continue;
      if ((await t.limit(1).count()) > 0) {
        hasUserData = true;
        break;
      }
    }

    const reminderDays = days ?? DEFAULT_REMINDER_DAYS;
    const now = new Date();
    const snoozed = snooze ? new Date(snooze) > now : false;
    const daysSinceBackup = last ? daysSince(last, now) : null;

    let due = false;
    if (hasUserData && !snoozed) {
      if (daysSinceBackup === null) {
        // Nunca fez backup: lembra a partir do dia seguinte ao primeiro uso.
        due = firstUse ? daysSince(firstUse, now) >= 1 : true;
      } else {
        due = daysSinceBackup >= reminderDays;
      }
    }

    return { lastBackupAt: last, lastBackupKind: kind, reminderDays, hasUserData, due, daysSinceBackup };
  });
}
