/**
 * Dinheiro no EIXO: sempre inteiro em centavos (R$ 12,34 → 1234).
 * Evita os erros de arredondamento de números decimais.
 */

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const plain = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 123456 → "R$ 1.234,56" */
export function formatMoney(cents: number): string {
  return brl.format(cents / 100).replace(/ /g, ' ');
}

/** 123456 → "1.234,56" (sem símbolo, para campos de edição) */
export function formatMoneyPlain(cents: number): string {
  return plain.format(cents / 100);
}

/** Compacto para eixos de gráficos: 1234500 → "R$ 12,3 mil" */
export function formatMoneyCompact(cents: number): string {
  const v = cents / 100;
  const abs = Math.abs(v);
  if (abs >= 1_000_000) return `R$ ${(v / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;
  if (abs >= 1_000) return `R$ ${(v / 1_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`;
  return `R$ ${v.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`;
}

/**
 * Lê um valor digitado no padrão brasileiro e devolve centavos.
 * Aceita "1.234,56", "1234,5", "1234.56", "R$ 12", "-50,00".
 * Retorna null se não for um número válido.
 */
export function parseMoney(input: string): number | null {
  let s = input.trim().replace(/r\$\s*/i, '').replace(/\s/g, '');
  if (!s) return null;
  let negative = false;
  if (s.startsWith('-')) {
    negative = true;
    s = s.slice(1);
  }
  if (!/^[\d.,]+$/.test(s)) return null;

  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  let normalized: string;
  if (lastComma >= 0) {
    // Vírgula é o separador decimal; pontos são de milhar.
    normalized = s.replace(/\./g, '').replace(',', '.');
    if ((normalized.match(/\./g) ?? []).length > 1) return null;
  } else if (lastDot >= 0) {
    const decimals = s.length - lastDot - 1;
    const dots = (s.match(/\./g) ?? []).length;
    // "1.234" (3 casas, ou vários pontos) = milhar; "12.5" / "12.50" = decimal.
    normalized = dots > 1 || decimals === 3 ? s.replace(/\./g, '') : s;
  } else {
    normalized = s;
  }

  const value = Number(normalized);
  if (!Number.isFinite(value)) return null;
  const cents = Math.round(value * 100);
  return negative ? -cents : cents;
}

/** Divide um total em N parcelas exatas; a 1ª absorve os centavos que sobram. */
export function splitInstallments(totalCents: number, n: number): number[] {
  const count = Math.max(1, Math.floor(n));
  const base = Math.floor(totalCents / count);
  const rest = totalCents - base * count;
  return Array.from({ length: count }, (_, i) => (i === 0 ? base + rest : base));
}
