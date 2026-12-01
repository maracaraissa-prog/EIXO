import { addMonthsToDate, dayDiff, type DateKey } from '../../lib/dates';
import type { Season } from './types';

/** Duração entre duas datas, em linguagem natural: "3 meses e 5 dias". */
export function humanDuration(from: DateKey, to: DateKey): string {
  if (dayDiff(to, from) < 0) return '0 dias';
  const [y1, m1] = from.split('-').map(Number);
  const [y2, m2] = to.split('-').map(Number);

  // Meses completos a partir do início (ajustando dias 29–31 em meses curtos).
  let total = (y2 - y1) * 12 + (m2 - m1);
  let anchor = addMonthsToDate(from, total);
  if (anchor > to) {
    total -= 1;
    anchor = addMonthsToDate(from, total);
  }
  const years = Math.floor(total / 12);
  const months = total % 12;
  const days = dayDiff(to, anchor);

  const parts: string[] = [];
  if (years) parts.push(`${years} ${years === 1 ? 'ano' : 'anos'}`);
  if (months) parts.push(`${months} ${months === 1 ? 'mês' : 'meses'}`);
  if (days || parts.length === 0) parts.push(`${days} ${days === 1 ? 'dia' : 'dias'}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}` : parts[0];
}

export function seasonDuration(s: Pick<Season, 'startDate' | 'endDate'>, today: DateKey): string {
  return humanDuration(s.startDate, s.endDate ?? today);
}

/** A carta está lacrada? (tem data de abertura no futuro) */
export function isLetterSealed(s: Pick<Season, 'letterOpenOn'>, today: DateKey): boolean {
  return Boolean(s.letterOpenOn && s.letterOpenOn > today);
}

/** Campos preenchidos de uma temporada (para medir o quanto foi escrito). */
export function filledCount(s: Season): number {
  const texts = [s.feeling, s.happening, s.priorities, s.objectives, s.toConquer, s.toChange, s.toLeaveBehind, s.letter];
  return texts.filter((t) => t.trim()).length + (s.habits.length ? 1 : 0);
}
