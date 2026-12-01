/**
 * Calendário litúrgico calculado no próprio aparelho (sem internet).
 * Datas móveis a partir da Páscoa (cálculo gregoriano) e solenidades fixas.
 * Observação: algumas celebrações podem ser transferidas para o domingo
 * conforme a CNBB ou a diocese.
 */
import { addDays, dayDiff, type DateKey } from '../../lib/dates';
import type { Mysteries } from './types';

const key = (y: number, m: number, d: number): DateKey => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
export function easter(year: number): DateKey {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return key(year, month, day);
}

const weekday = (d: DateKey) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))).getUTCDay();

/** 1º Domingo do Advento: o domingo entre 27/11 e 03/12. */
export function adventStart(year: number): DateKey {
  for (let d = key(year, 11, 27); ; d = addDays(d, 1)) if (weekday(d) === 0) return d;
}

/** Epifania no Brasil: domingo entre 2 e 8 de janeiro. */
export function epiphany(year: number): DateKey {
  for (let d = key(year, 1, 2); ; d = addDays(d, 1)) if (weekday(d) === 0) return d;
}

/** Batismo do Senhor: domingo após a Epifania; se a Epifania cair em 7 ou 8/1, na segunda seguinte. */
export function baptismOfTheLord(year: number): DateKey {
  const ep = epiphany(year);
  return Number(ep.slice(8)) >= 7 ? addDays(ep, 1) : addDays(ep, 7);
}

export interface Celebration {
  date: DateKey;
  title: string;
  /** solenidade, festa, tempo… (descrição curta) */
  kind: 'solenidade' | 'festa' | 'memoria' | 'tempo';
}

/** Principais celebrações do ano. */
export function celebrations(year: number): Celebration[] {
  const e = easter(year);
  const adv = adventStart(year);
  const list: Celebration[] = [
    { date: key(year, 1, 1), title: 'Santa Maria, Mãe de Deus', kind: 'solenidade' },
    { date: epiphany(year), title: 'Epifania do Senhor', kind: 'solenidade' },
    { date: baptismOfTheLord(year), title: 'Batismo do Senhor', kind: 'festa' },
    { date: key(year, 2, 2), title: 'Apresentação do Senhor', kind: 'festa' },
    { date: addDays(e, -46), title: 'Quarta-feira de Cinzas', kind: 'tempo' },
    { date: key(year, 3, 19), title: 'São José, esposo da Virgem Maria', kind: 'solenidade' },
    { date: key(year, 3, 25), title: 'Anunciação do Senhor', kind: 'solenidade' },
    { date: addDays(e, -7), title: 'Domingo de Ramos', kind: 'tempo' },
    { date: addDays(e, -3), title: 'Quinta-feira Santa', kind: 'tempo' },
    { date: addDays(e, -2), title: 'Sexta-feira da Paixão', kind: 'tempo' },
    { date: addDays(e, -1), title: 'Sábado Santo — Vigília Pascal', kind: 'tempo' },
    { date: e, title: 'Domingo de Páscoa', kind: 'solenidade' },
    { date: addDays(e, 7), title: 'Domingo da Divina Misericórdia', kind: 'festa' },
    { date: addDays(e, 42), title: 'Ascensão do Senhor', kind: 'solenidade' },
    { date: addDays(e, 49), title: 'Pentecostes', kind: 'solenidade' },
    { date: addDays(e, 56), title: 'Santíssima Trindade', kind: 'solenidade' },
    { date: addDays(e, 60), title: 'Corpus Christi', kind: 'solenidade' },
    { date: addDays(e, 68), title: 'Sagrado Coração de Jesus', kind: 'solenidade' },
    { date: addDays(e, 69), title: 'Imaculado Coração de Maria', kind: 'memoria' },
    { date: key(year, 6, 24), title: 'Natividade de São João Batista', kind: 'solenidade' },
    { date: key(year, 6, 29), title: 'São Pedro e São Paulo', kind: 'solenidade' },
    { date: key(year, 8, 6), title: 'Transfiguração do Senhor', kind: 'festa' },
    { date: key(year, 8, 15), title: 'Assunção de Nossa Senhora', kind: 'solenidade' },
    { date: key(year, 9, 14), title: 'Exaltação da Santa Cruz', kind: 'festa' },
    { date: key(year, 10, 4), title: 'São Francisco de Assis', kind: 'memoria' },
    { date: key(year, 10, 12), title: 'Nossa Senhora Aparecida, Padroeira do Brasil', kind: 'solenidade' },
    { date: key(year, 11, 1), title: 'Todos os Santos', kind: 'solenidade' },
    { date: key(year, 11, 2), title: 'Fiéis Defuntos (Finados)', kind: 'memoria' },
    { date: addDays(adv, -7), title: 'Nosso Senhor Jesus Cristo, Rei do Universo', kind: 'solenidade' },
    { date: adv, title: '1º Domingo do Advento', kind: 'tempo' },
    { date: key(year, 12, 8), title: 'Imaculada Conceição de Nossa Senhora', kind: 'solenidade' },
    { date: key(year, 12, 25), title: 'Natal do Senhor', kind: 'solenidade' },
  ];
  return list.sort((a, b) => a.date.localeCompare(b.date));
}

export interface LiturgicalSeason {
  name: string;
  /** Cor litúrgica (descrita em palavras). */
  color: 'roxo' | 'branco' | 'verde' | 'vermelho';
}

/** Tempo litúrgico de uma data. */
export function seasonOf(date: DateKey): LiturgicalSeason {
  const y = Number(date.slice(0, 4));
  const e = easter(y);
  const ash = addDays(e, -46);
  const holyThu = addDays(e, -3);
  const pentecost = addDays(e, 49);
  const adv = adventStart(y);

  if (date >= adv && date < `${y}-12-25`) return { name: 'Advento', color: 'roxo' };
  if (date >= `${y}-12-25` || date <= baptismOfTheLord(y)) return { name: 'Tempo do Natal', color: 'branco' };
  if (date >= ash && date < holyThu) return { name: 'Quaresma', color: 'roxo' };
  if (date >= holyThu && date < e) return { name: 'Tríduo Pascal', color: date === addDays(e, -2) ? 'vermelho' : 'branco' };
  if (date >= e && date <= pentecost) return { name: 'Tempo Pascal', color: date === pentecost ? 'vermelho' : 'branco' };
  return { name: 'Tempo Comum', color: 'verde' };
}

/** Mistérios do Rosário tradicionalmente rezados em cada dia da semana. */
export function mysteriesOf(date: DateKey): Mysteries {
  switch (weekday(date)) {
    case 1:
    case 6:
      return 'gozosos';
    case 2:
    case 5:
      return 'dolorosos';
    case 4:
      return 'luminosos';
    default:
      return 'gloriosos'; // quarta e domingo
  }
}

/* ------------------------------ Novenas ------------------------------ */

export interface NovenaProgress {
  doneCount: number;
  /** Próximo dia a rezar (null se concluída). */
  nextDay: number | null;
  /** Dia que "deveria" ser rezado hoje pelo calendário (1…total). */
  expectedDay: number;
  /** Já rezou hoje? */
  prayedToday: boolean;
  /** Dias atrasados em relação ao calendário. */
  behind: number;
  complete: boolean;
}

export function novenaProgress(n: { totalDays: number; startDate: DateKey; done: { day: number; date: DateKey }[] }, today: DateKey): NovenaProgress {
  const doneDays = new Set(n.done.map((d) => d.day));
  const doneCount = doneDays.size;
  let nextDay: number | null = null;
  for (let i = 1; i <= n.totalDays; i++) {
    if (!doneDays.has(i)) {
      nextDay = i;
      break;
    }
  }
  const expectedDay = Math.min(Math.max(dayDiff(today, n.startDate) + 1, 0), n.totalDays);
  const prayedToday = n.done.some((d) => d.date === today);
  const behind = Math.max(expectedDay - doneCount - (prayedToday ? 0 : 1), 0);
  return { doneCount, nextDay, expectedDay, prayedToday, behind, complete: doneCount >= n.totalDays };
}
