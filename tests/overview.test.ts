import { describe, expect, it } from 'vitest';
import { DEFAULT_WIDGETS, mergeWidgetPrefs, WIDGETS } from '../src/modules/overview/types';

describe('personalização da Visão geral', () => {
  it('sem preferência salva, mostra todos os painéis na ordem padrão', () => {
    expect(mergeWidgetPrefs(null)).toEqual(DEFAULT_WIDGETS);
  });

  it('mantém ordem e visibilidade escolhidas e acrescenta painéis novos no fim', () => {
    const saved = [
      { id: 'financas' as const, visible: false },
      { id: 'agenda' as const, visible: true },
      { id: 'inexistente' as never, visible: true },
    ];
    const merged = mergeWidgetPrefs(saved);
    expect(merged.slice(0, 2)).toEqual([
      { id: 'financas', visible: false },
      { id: 'agenda', visible: true },
    ]);
    expect(merged).toHaveLength(WIDGETS.length);
    expect(merged.some((p) => (p.id as string) === 'inexistente')).toBe(false);
  });
});
