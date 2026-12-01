import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { humanDuration, isLetterSealed } from '../src/modules/mind/calc';

describe('duração das temporadas', () => {
  it('descreve o período em linguagem natural', () => {
    expect(humanDuration('2026-12-01', '2026-12-01')).toBe('0 dias');
    expect(humanDuration('2026-12-01', '2026-12-02')).toBe('1 dia');
    expect(humanDuration('2026-09-15', '2026-12-20')).toBe('3 meses e 5 dias');
    expect(humanDuration('2025-12-01', '2026-12-01')).toBe('1 ano');
    expect(humanDuration('2024-01-31', '2026-03-01')).toBe('2 anos, 1 mês e 1 dia');
    expect(humanDuration('2026-01-31', '2026-02-28')).toBe('1 mês');
    expect(humanDuration('2026-12-01', '2027-01-15')).toBe('1 mês e 14 dias');
  });

  it('carta lacrada até a data de abertura', () => {
    expect(isLetterSealed({ letterOpenOn: '2027-12-01' }, '2026-12-01')).toBe(true);
    expect(isLetterSealed({ letterOpenOn: '2026-12-01' }, '2026-12-01')).toBe(false);
    expect(isLetterSealed({}, '2026-12-01')).toBe(false);
  });
});

/* -------- Regras de temporada no banco (ativa única, encerramento preserva) -------- */
import { EixoDB } from '../src/db/db';
import * as repo from '../src/modules/mind/repo';

let database: EixoDB;
let n = 0;
beforeEach(async () => {
  database = new EixoDB(`mind-test-${++n}`);
  await database.open();
  repo.__setDb(database);
});
afterEach(async () => {
  await database.delete();
});

describe('temporadas', () => {
  it('começar uma nova temporada encerra a anterior e preserva tudo', async () => {
    const a = await repo.startSeason({ name: 'Recomeço', startDate: '2026-01-10', feeling: 'esperançosa', habits: ['ler'] });
    await repo.addAchievement({ title: 'Primeira meta', date: '2026-03-01' });
    await repo.closeSeason(a, '2026-11-30', 'Foi uma fase de raiz.');
    const b = await repo.startSeason({ name: 'Florescer', startDate: '2026-12-01' });

    const all = await database.seasons.toArray();
    const old = all.find((s) => s.id === a)!;
    expect(old.status).toBe('closed');
    expect(old.endDate).toBe('2026-11-30');
    expect(old.feeling).toBe('esperançosa');
    expect(old.habits).toEqual(['ler']);
    expect(old.closingReflection).toBe('Foi uma fase de raiz.');
    expect(all.filter((s) => s.status === 'active').map((s) => s.id)).toEqual([b]);

    const ach = await database.achievements.toArray();
    expect(ach[0].seasonId).toBe(a);
  });

  it('não permite duas temporadas ativas', async () => {
    await repo.startSeason({ name: 'A', startDate: '2026-01-01' });
    await repo.startSeason({ name: 'B', startDate: '2026-06-01' });
    const active = await database.seasons.where('status').equals('active').toArray();
    expect(active).toHaveLength(1);
    expect(active[0].name).toBe('B');
    const closed = await database.seasons.where('status').equals('closed').first();
    expect(closed?.endDate).toBe('2026-05-31');
  });
});
