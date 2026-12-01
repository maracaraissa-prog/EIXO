/** Remove acentos e caixa, para pesquisas: "Café" → "cafe". */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

/** "viagem, #praia família" → ["viagem", "praia", "família"] (sem repetições). */
export function parseTags(input: string): string[] {
  const out: string[] = [];
  for (const raw of input.split(/[,\s]+/)) {
    const t = raw.replace(/^#+/, '').trim().toLowerCase();
    if (t && !out.includes(t)) out.push(t);
  }
  return out;
}

/** Hashtags escritas no meio do texto: "dia lindo #praia" → ["praia"]. */
export function extractHashtags(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/(^|\s)#([\p{L}\p{N}_-]{2,40})/gu)) {
    const t = m[2].toLowerCase();
    if (!out.includes(t)) out.push(t);
  }
  return out;
}

/** Busca simples: todas as palavras da consulta precisam aparecer. */
export function matchesQuery(haystack: string, query: string): boolean {
  const h = normalize(haystack);
  return normalize(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => h.includes(w));
}
