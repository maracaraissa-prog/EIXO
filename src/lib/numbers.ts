/** Lê números no padrão brasileiro: "72,4", "1.250", "0.5". Retorna null se inválido. */
export function parseDecimal(input: string): number | null {
  let s = input.trim().replace(/\s/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  if (!/^-?\d*\.?\d+$/.test(s)) return null;
  const v = Number(s);
  return Number.isFinite(v) ? v : null;
}

/** 72.4 → "72,4"; 1250 → "1.250" */
export function formatNumber(v: number, maxDecimals = 1): string {
  return v.toLocaleString('pt-BR', { maximumFractionDigits: maxDecimals });
}

/** Número para campo de edição (sem separador de milhar). */
export function numberToInput(v: number | undefined | null): string {
  if (v === undefined || v === null) return '';
  return String(v).replace('.', ',');
}
