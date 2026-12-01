/** Gera um identificador único para cada registro. */
export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Alternativa para navegadores antigos ou contextos sem HTTPS.
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

/** Data/hora atual em formato ISO (padrão de armazenamento do EIXO). */
export const nowIso = (): string => new Date().toISOString();
