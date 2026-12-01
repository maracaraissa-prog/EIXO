import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatMoney, formatMoneyCompact } from '../../lib/money';
import { monthLabel, monthShort, type MonthKey } from '../../lib/dates';
import styles from './finance.module.css';

/*
 * Gráficos de Finanças — paleta validada para daltonismo (dataviz):
 * receitas = dourado (--chart-income), despesas = rosé queimado (--chart-expense).
 * Marcas finas, cantos de 4px, grade discreta, legenda e tabela sempre disponíveis.
 */

type TipProps = { active?: boolean; payload?: readonly { payload?: unknown }[] };

const AXIS = { fontSize: 11, fill: '#8b7d72', fontFamily: 'Inter, system-ui, sans-serif' };

function TooltipBox({ title, rows }: { title: string; rows: { label: string; value: number; color?: string }[] }) {
  return (
    <div className={styles.tooltip}>
      <p className={styles.tooltipTitle}>{title}</p>
      {rows.map((r) => (
        <p key={r.label} className={styles.tooltipRow}>
          {r.color && <span className={styles.swatch} style={{ background: r.color }} />}
          <span>{r.label}</span>
          <strong className="numeric">{formatMoney(r.value)}</strong>
        </p>
      ))}
    </div>
  );
}

/* ---------------- Receitas × despesas por mês ---------------- */

export interface FlowPoint {
  month: MonthKey;
  income: number;
  expense: number;
}

export function IncomeExpenseChart({ data }: { data: FlowPoint[] }) {
  const tip = ({ active, payload }: TipProps) => {
    if (!active || !payload?.length) return null;
    const p = payload[0].payload as FlowPoint;
    return (
      <TooltipBox
        title={monthLabel(p.month)}
        rows={[
          { label: 'Receitas', value: p.income, color: 'var(--chart-income)' },
          { label: 'Despesas', value: p.expense, color: 'var(--chart-expense)' },
          { label: 'Saldo', value: p.income - p.expense },
        ]}
      />
    );
  };

  return (
    <figure className={styles.figure}>
      <div className={styles.legend}>
        <span>
          <span className={styles.swatch} style={{ background: 'var(--chart-income)' }} /> Receitas
        </span>
        <span>
          <span className={styles.swatch} style={{ background: 'var(--chart-expense)' }} /> Despesas
        </span>
      </div>
      <div className={styles.chartBox} role="img" aria-label="Gráfico de receitas e despesas por mês">
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={data} barGap={2} barCategoryGap="28%" margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis dataKey="month" tickFormatter={monthShort} tick={AXIS} axisLine={false} tickLine={false} interval="preserveStartEnd" />
            <YAxis tickFormatter={formatMoneyCompact} tick={AXIS} axisLine={false} tickLine={false} width={72} />
            <Tooltip content={(p) => tip(p as unknown as TipProps)} cursor={{ fill: 'rgba(91,67,56,0.06)' }} />
            <Bar dataKey="income" name="Receitas" fill="var(--chart-income)" radius={[4, 4, 0, 0]} maxBarSize={18} />
            <Bar dataKey="expense" name="Despesas" fill="var(--chart-expense)" radius={[4, 4, 0, 0]} maxBarSize={18} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className={styles.dataTable}>
        <summary>Ver dados em tabela</summary>
        <table>
          <thead>
            <tr>
              <th>Mês</th>
              <th>Receitas</th>
              <th>Despesas</th>
              <th>Saldo</th>
            </tr>
          </thead>
          <tbody>
            {data.map((p) => (
              <tr key={p.month}>
                <td>{monthLabel(p.month)}</td>
                <td>{formatMoney(p.income)}</td>
                <td>{formatMoney(p.expense)}</td>
                <td>{formatMoney(p.income - p.expense)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/* ---------------- Despesas por categoria (barras horizontais) ---------------- */

export function CategoryBars({ data }: { data: { name: string; value: number }[] }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  const total = data.reduce((a, d) => a + d.value, 0);
  return (
    <ul className={styles.catBars} aria-label="Despesas por categoria">
      {data.map((d) => (
        <li key={d.name}>
          <span className={styles.catBarName}>{d.name}</span>
          <span className={styles.catBarTrack}>
            <span className={styles.catBarFill} style={{ width: `${(d.value / max) * 100}%` }} />
          </span>
          <span className={styles.catBarValue}>
            <span className="numeric">{formatMoney(d.value)}</span>
            <span className={styles.catBarPct}>{total ? Math.round((d.value / total) * 100) : 0}%</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/* ---------------- Evolução patrimonial ---------------- */

export function NetWorthChart({ data }: { data: { month: MonthKey; value: number }[] }) {
  const tip = ({ active, payload }: TipProps) => {
    if (!active || !payload?.length) return null;
    const p = payload[0].payload as { month: MonthKey; value: number };
    return <TooltipBox title={`Fim de ${monthLabel(p.month)}`} rows={[{ label: 'Patrimônio', value: p.value, color: 'var(--chart-line)' }]} />;
  };
  const last = data[data.length - 1];
  return (
    <figure className={styles.figure}>
      <div className={styles.chartBox} role="img" aria-label="Gráfico da evolução do patrimônio">
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart data={data} margin={{ top: 12, right: 12, bottom: 0, left: 4 }}>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis dataKey="month" tickFormatter={monthShort} tick={AXIS} axisLine={false} tickLine={false} interval="preserveStartEnd" />
            <YAxis tickFormatter={formatMoneyCompact} tick={AXIS} axisLine={false} tickLine={false} width={72} />
            <Tooltip content={(p) => tip(p as unknown as TipProps)} cursor={{ stroke: '#b3a79c', strokeWidth: 1 }} />
            <Area
              type="monotone"
              dataKey="value"
              stroke="var(--chart-line)"
              strokeWidth={2}
              fill="var(--chart-line)"
              fillOpacity={0.08}
              dot={false}
              activeDot={{ r: 5, stroke: '#fcfaf5', strokeWidth: 2, fill: 'var(--chart-line)' }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      {last && (
        <figcaption className={styles.muted}>
          Fim de {monthLabel(last.month)}: <strong className="numeric">{formatMoney(last.value)}</strong>
        </figcaption>
      )}
      <details className={styles.dataTable}>
        <summary>Ver dados em tabela</summary>
        <table>
          <thead>
            <tr>
              <th>Mês</th>
              <th>Patrimônio</th>
            </tr>
          </thead>
          <tbody>
            {data.map((p) => (
              <tr key={p.month}>
                <td>{monthLabel(p.month)}</td>
                <td>{formatMoney(p.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
