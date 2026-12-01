import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { Icon } from './Icon';
import { addMonths, currentMonth, monthLabel, type MonthKey } from '../../lib/dates';
import styles from './Extras.module.css';

/* ---------- Caixa de seleção ---------- */

export function Checkbox({
  label,
  hint,
  ...rest
}: { label: ReactNode; hint?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const id = useId();
  return (
    <label className={styles.check} htmlFor={rest.id ?? id}>
      <input type="checkbox" id={rest.id ?? id} {...rest} />
      <span className={styles.box} aria-hidden="true">
        <Icon name="check" size={13} strokeWidth={2.2} />
      </span>
      <span className={styles.checkText}>
        <span>{label}</span>
        {hint && <span className={styles.checkHint}>{hint}</span>}
      </span>
    </label>
  );
}

/* ---------- Navegação entre meses ---------- */

export function MonthNav({ value, onChange }: { value: MonthKey; onChange: (m: MonthKey) => void }) {
  const isCurrent = value === currentMonth();
  return (
    <div className={styles.monthNav}>
      <button type="button" className={styles.navBtn} onClick={() => onChange(addMonths(value, -1))} aria-label="Mês anterior">
        <Icon name="chevronLeft" size={18} />
      </button>
      <span className={styles.monthLabel} aria-live="polite">
        {monthLabel(value)}
      </span>
      <button type="button" className={styles.navBtn} onClick={() => onChange(addMonths(value, 1))} aria-label="Próximo mês">
        <Icon name="chevronRight" size={18} />
      </button>
      {!isCurrent && (
        <button type="button" className={styles.todayBtn} onClick={() => onChange(currentMonth())}>
          Mês atual
        </button>
      )}
    </div>
  );
}

/* ---------- Barra de progresso ---------- */

export function ProgressBar({ value, max, label }: { value: number; max: number; label: string }) {
  const ratio = max > 0 ? value / max : 0;
  const over = ratio > 1;
  return (
    <div
      className={styles.bar}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(Math.min(ratio, 1) * 100)}
    >
      <span className={over ? styles.barOver : styles.barFill} style={{ width: `${Math.min(ratio, 1) * 100}%` }} />
    </div>
  );
}

/* ---------- Indicador numérico ---------- */

export function Stat({
  label,
  value,
  sub,
  tone = 'default',
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: 'default' | 'positive' | 'negative';
}) {
  return (
    <div className={styles.stat}>
      <p className="eyebrow">{label}</p>
      <p className={`${styles.statValue} ${styles[`stat_${tone}`]}`}>{value}</p>
      {sub && <p className={styles.statSub}>{sub}</p>}
    </div>
  );
}
