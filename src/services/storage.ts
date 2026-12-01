/**
 * Espaço de armazenamento do navegador.
 *
 * - estimate(): quanto o EIXO usa e quanto o navegador permite usar.
 * - persist(): pede ao navegador para NÃO apagar os dados automaticamente
 *   quando o dispositivo estiver com pouco espaço.
 */

export interface StorageInfo {
  supported: boolean;
  usage: number;
  quota: number;
  /** Espaço ainda disponível para o EIXO, em bytes. */
  free: number;
  persisted: boolean | null;
}

export async function getStorageInfo(): Promise<StorageInfo> {
  const sm = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  if (!sm?.estimate) {
    return { supported: false, usage: 0, quota: 0, free: Number.POSITIVE_INFINITY, persisted: null };
  }
  const [est, persisted] = await Promise.all([
    sm.estimate().catch(() => ({ usage: 0, quota: 0 })),
    sm.persisted ? sm.persisted().catch(() => null) : Promise.resolve(null),
  ]);
  const usage = est.usage ?? 0;
  const quota = est.quota ?? 0;
  return {
    supported: quota > 0,
    usage,
    quota,
    free: quota > 0 ? Math.max(quota - usage, 0) : Number.POSITIVE_INFINITY,
    persisted,
  };
}

/** Pede armazenamento persistente. Retorna se foi concedido. */
export async function requestPersistence(): Promise<boolean> {
  const sm = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  if (!sm?.persist) return false;
  try {
    if (sm.persisted && (await sm.persisted())) return true;
    return await sm.persist();
  } catch {
    return false;
  }
}

/** Margem de segurança mantida livre ao salvar fotos e cópias. */
export const SAFETY_MARGIN_BYTES = 25 * 1024 * 1024;

/** Há espaço para gravar `bytes` mantendo a margem de segurança? */
export async function hasRoomFor(bytes: number): Promise<boolean> {
  const info = await getStorageInfo();
  if (!info.supported) return true; // navegador não informa; tentamos e tratamos o erro.
  return info.free - bytes > SAFETY_MARGIN_BYTES;
}

/** Reconhece o erro de "espaço cheio" do navegador. */
export function isQuotaError(err: unknown): boolean {
  const e = err as { name?: string; inner?: { name?: string } } | null;
  const name = e?.name ?? '';
  const inner = e?.inner?.name ?? '';
  return name === 'QuotaExceededError' || inner === 'QuotaExceededError' || /quota/i.test(name + inner);
}
