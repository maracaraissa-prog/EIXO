import { daysInMonth, todayKey, type DateKey, type MonthKey } from '../../lib/dates';
import styles from './MiniCalendar.module.css';

const WEEKDAYS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
const WEEKDAY_NAMES = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];

interface MiniCalendarProps {
  month: MonthKey;
  /** Dias marcados (com registro). */
  marks: Set<DateKey>;
  selected?: DateKey | null;
  onSelect?: (d: DateKey) => void;
  /** Rótulo acessível dos dias marcados, ex.: "com treino". */
  markLabel: string;
}

/** Calendário mensal compacto (semana começa na segunda). */
export function MiniCalendar({ month, marks, selected, onSelect, markLabel }: MiniCalendarProps) {
  const [y, m] = month.split('-').map(Number);
  const firstDow = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const total = daysInMonth(month);
  const today = todayKey();
  const cells: (DateKey | null)[] = [...Array(firstDow).fill(null)];
  for (let d = 1; d <= total; d++) cells.push(`${month}-${String(d).padStart(2, '0')}`);

  return (
    <div className={styles.cal}>
      {WEEKDAYS.map((w, i) => (
        <span key={i} className={styles.wd} title={WEEKDAY_NAMES[i]}>
          {w}
        </span>
      ))}
      {cells.map((d, i) =>
        d ? (
          <button
            key={d}
            type="button"
            className={[styles.day, marks.has(d) ? styles.marked : '', d === today ? styles.today : '', d === selected ? styles.selected : ''].join(' ')}
            onClick={() => onSelect?.(d)}
            aria-label={`Dia ${Number(d.slice(8))}${marks.has(d) ? `, ${markLabel}` : ''}`}
            aria-pressed={d === selected}
          >
            {Number(d.slice(8))}
          </button>
        ) : (
          <span key={`e${i}`} />
        ),
      )}
    </div>
  );
}
