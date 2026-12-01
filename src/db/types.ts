/**
 * Tipos dos registros guardados no banco local.
 * Convenções do EIXO:
 *  - id: string (UUID)
 *  - datas e horários: texto ISO (ex.: "2026-12-01T09:30:00.000Z"); dias: "2026-12-01"
 *  - dinheiro: inteiro em centavos (R$ 10,50 → 1050), para cálculos exatos
 */

export interface SettingRow {
  key: string;
  value: unknown;
}

/** Fotografia armazenada localmente (Memórias, Diário, Evolução corporal…). */
export interface PhotoRow {
  id: string;
  /** Área dona da foto: 'memories' | 'journal' | 'body' | ... */
  ownerType: string;
  /** Registro dono da foto (álbum, publicação, medição…). */
  ownerId: string;
  /** Imagem otimizada (até ~1600px). */
  blob: Blob;
  /** Miniatura para mosaicos (~420px). */
  thumb: Blob;
  width: number;
  height: number;
  /** Tamanho total ocupado (imagem + miniatura), em bytes. */
  bytes: number;
  originalName?: string;
  caption?: string;
  takenAt?: string;
  createdAt: string;
}
