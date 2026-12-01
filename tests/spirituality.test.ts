import { describe, expect, it } from 'vitest';
import { adventStart, baptismOfTheLord, celebrations, easter, epiphany, mysteriesOf, novenaProgress, seasonOf } from '../src/modules/spirituality/liturgy';

describe('calendário litúrgico', () => {
  it('calcula a Páscoa', () => {
    expect(easter(2024)).toBe('2024-03-31');
    expect(easter(2025)).toBe('2025-04-20');
    expect(easter(2026)).toBe('2026-04-05');
    expect(easter(2027)).toBe('2027-03-28');
    expect(easter(2030)).toBe('2030-04-21');
  });

  it('datas móveis de 2026', () => {
    const c = new Map(celebrations(2026).map((x) => [x.title, x.date]));
    expect(c.get('Quarta-feira de Cinzas')).toBe('2026-02-18');
    expect(c.get('Pentecostes')).toBe('2026-05-24');
    expect(c.get('Corpus Christi')).toBe('2026-06-04');
    expect(adventStart(2026)).toBe('2026-11-29');
    expect(c.get('Nosso Senhor Jesus Cristo, Rei do Universo')).toBe('2026-11-22');
  });

  it('Epifania e Batismo do Senhor no Brasil', () => {
    expect(epiphany(2026)).toBe('2026-01-04');
    expect(baptismOfTheLord(2026)).toBe('2026-01-11');
    expect(epiphany(2024)).toBe('2024-01-07');
    expect(baptismOfTheLord(2024)).toBe('2024-01-08');
  });

  it('tempo litúrgico', () => {
    expect(seasonOf('2026-12-01').name).toBe('Advento');
    expect(seasonOf('2026-12-25').name).toBe('Tempo do Natal');
    expect(seasonOf('2026-01-05').name).toBe('Tempo do Natal');
    expect(seasonOf('2026-03-01')).toEqual({ name: 'Quaresma', color: 'roxo' });
    expect(seasonOf('2026-04-03')).toEqual({ name: 'Tríduo Pascal', color: 'vermelho' });
    expect(seasonOf('2026-04-20').name).toBe('Tempo Pascal');
    expect(seasonOf('2026-07-15')).toEqual({ name: 'Tempo Comum', color: 'verde' });
  });

  it('mistérios do dia', () => {
    expect(mysteriesOf('2026-11-30')).toBe('gozosos'); // segunda
    expect(mysteriesOf('2026-12-01')).toBe('dolorosos'); // terça
    expect(mysteriesOf('2026-12-02')).toBe('gloriosos'); // quarta
    expect(mysteriesOf('2026-12-03')).toBe('luminosos'); // quinta
  });
});

describe('novenas', () => {
  const base = { totalDays: 9, startDate: '2026-12-01' };

  it('primeiro dia', () => {
    const p = novenaProgress({ ...base, done: [] }, '2026-12-01');
    expect(p).toMatchObject({ doneCount: 0, nextDay: 1, expectedDay: 1, prayedToday: false, behind: 0, complete: false });
  });

  it('em dia', () => {
    const p = novenaProgress({ ...base, done: [{ day: 1, date: '2026-12-01' }, { day: 2, date: '2026-12-02' }] }, '2026-12-02');
    expect(p).toMatchObject({ doneCount: 2, nextDay: 3, prayedToday: true, behind: 0 });
  });

  it('atrasada', () => {
    const p = novenaProgress({ ...base, done: [{ day: 1, date: '2026-12-01' }] }, '2026-12-04');
    expect(p.expectedDay).toBe(4);
    expect(p.behind).toBe(2);
  });

  it('concluída', () => {
    const done = Array.from({ length: 9 }, (_, i) => ({ day: i + 1, date: `2026-12-0${i + 1}` }));
    expect(novenaProgress({ ...base, done }, '2026-12-09')).toMatchObject({ complete: true, nextDay: null });
  });
});
