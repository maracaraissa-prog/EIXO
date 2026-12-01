import { describe, expect, it } from 'vitest';
import { extractHashtags, matchesQuery, normalize, parseTags } from '../src/lib/text';
import { groupByMonth } from '../src/modules/memories/calc';

describe('texto e tags', () => {
  it('normaliza acentos', () => {
    expect(normalize('Café com Pão')).toBe('cafe com pao');
  });

  it('lê tags separadas por vírgula, espaço ou #', () => {
    expect(parseTags('viagem, #praia  Família, praia')).toEqual(['viagem', 'praia', 'família']);
    expect(parseTags('  ')).toEqual([]);
  });

  it('encontra hashtags no texto', () => {
    expect(extractHashtags('Dia lindo #praia com a #Família. #a')).toEqual(['praia', 'família']);
  });

  it('pesquisa por todas as palavras, sem acento', () => {
    expect(matchesQuery('Fui à praia com minha irmã', 'praia irma')).toBe(true);
    expect(matchesQuery('Fui à praia', 'praia montanha')).toBe(false);
  });
});

describe('memórias', () => {
  it('agrupa por ano e mês, do mais recente ao mais antigo', () => {
    const groups = groupByMonth([{ date: '2026-03-10' }, { date: '2026-12-01' }, { date: '2026-03-02' }, { date: '2025-12-31' }]);
    expect(groups.map((g) => [g.month, g.items.length])).toEqual([
      ['2026-12', 1],
      ['2026-03', 2],
      ['2025-12', 1],
    ]);
    expect(groups[1].items.map((i) => i.date)).toEqual(['2026-03-10', '2026-03-02']);
  });
});
