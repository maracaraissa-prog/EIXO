import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { balanceAt } from './calc';
import type { FinAsset, FinSnapshot } from './types';
import { todayKey } from '../../lib/dates';

export interface AssetsData {
  assets: FinAsset[];
  snaps: Map<string, FinSnapshot[]>;
  /** Soma dos saldos atuais das reservas de emergência. */
  reserveNow: number;
}

export function useAssetsData(): AssetsData | undefined {
  return useLiveQuery(async () => {
    const [assets, all] = await Promise.all([db.finAssets.toArray(), db.finSnapshots.toArray()]);
    const snaps = new Map<string, FinSnapshot[]>();
    for (const s of all) {
      const list = snaps.get(s.assetId) ?? [];
      list.push(s);
      snaps.set(s.assetId, list);
    }
    const today = todayKey();
    const reserveNow = assets
      .filter((a) => a.isReserve && a.kind !== 'divida')
      .reduce((acc, a) => acc + (balanceAt(snaps.get(a.id) ?? [], today) ?? 0), 0);
    assets.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    return { assets, snaps, reserveNow };
  }, []);
}

/** Despesas totais por mês (para a média da reserva). */
export function useExpenseByMonth() {
  return useLiveQuery(async () => {
    const map = new Map<string, number>();
    await db.finTransactions
      .where('type')
      .equals('expense')
      .each((t) => map.set(t.month, (map.get(t.month) ?? 0) + t.amount));
    return map;
  }, []);
}
