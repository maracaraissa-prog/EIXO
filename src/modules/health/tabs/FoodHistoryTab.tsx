import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, EmptyState, IconButton, Segmented, Stat } from '../../../components/ui';
import { db } from '../../../db/db';
import { dayLong, dayMonthShort, monthLabel, todayKey, type DateKey } from '../../../lib/dates';
import { formatNumber } from '../../../lib/numbers';
import { addDays, dailySeries, monthRange, seriesStats, weekStart, type DayPoint } from '../calc';
import { useGoals } from '../repo';
import styles from '../health.module.css';

type Period = 'semana' | 'mes';
type TipProps = { active?: boolean; payload?: readonly { payload?: unknown }[] };

export function FoodHistoryTab({ onOpenDay }: { onOpenDay: (d: DateKey) => void }) {
  const [period, setPeriod] = useState<Period>('semana');
  const [anchor, setAnchor] = useState(todayKey());
  const goals = useGoals();

  const [from, to] = useMemo<[DateKey, DateKey]>(() => {
    if (period === 'semana') {
      const s = weekStart(anchor);
      return [s, addDays(s, 6)];
    }
    return monthRange(anchor);
  }, [period, anchor]);

  const entries = useLiveQuery(() => db.healthMeals.where('date').between(from, to, true, true).toArray(), [from, to]);
  const anyEntry = useLiveQuery(() => db.healthMeals.limit(1).count(), []);

  const points = useMemo(() => (entries && goals ? dailySeries(entries, goals, from, to) : []), [entries, goals, from, to]);
  const stats = seriesStats(points);

  const shift = (dir: number) => {
    if (period === 'semana') setAnchor(addDays(anchor, 7 * dir));
    else {
      const [y, m] = anchor.split('-').map(Number);
      const d = new Date(y, m - 1 + dir, 1);
      setAnchor(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`);
    }
  };

  if (!entries || !goals || anyEntry === undefined) return null;
  if (anyEntry === 0) {
    return (
      <Card tone="flat">
        <EmptyState title="Ainda não há refeições registradas" text="Registre suas refeições em Alimentação. O histórico diário, semanal e mensal aparece aqui." />
      </Card>
    );
  }

  const label = period === 'semana' ? `${dayMonthShort(from)} – ${dayMonthShort(to)}` : monthLabel(from.slice(0, 7));
  const hasGoal = points.some((p) => p.goal !== null);

  const tip = ({ active, payload }: TipProps) => {
    if (!active || !payload?.length) return null;
    const p = payload[0].payload as DayPoint;
    return (
      <div className={styles.tooltip}>
        <p className={styles.tooltipTitle}>{dayLong(p.date)}</p>
        <p>
          Consumido: <strong className="numeric">{p.logged ? `${formatNumber(p.kcal, 0)} kcal` : 'sem registro'}</strong>
        </p>
        {p.goal !== null && (
          <p>
            Meta: <strong className="numeric">{formatNumber(p.goal, 0)} kcal</strong>
          </p>
        )}
        {p.goal !== null && p.logged && (
          <p>{p.kcal > p.goal ? `${formatNumber(p.kcal - p.goal, 0)} acima da meta` : `${formatNumber(p.goal - p.kcal, 0)} abaixo da meta`}</p>
        )}
      </div>
    );
  };

  return (
    <div className={styles.stack}>
      <div className={styles.periodBar}>
        <Segmented
          label="Período"
          value={period}
          onChange={(v) => setPeriod(v)}
          options={[
            { value: 'semana', label: 'Semana' },
            { value: 'mes', label: 'Mês' },
          ]}
        />
        <div className={styles.periodNav}>
          <IconButton icon="chevronLeft" label="Período anterior" onClick={() => shift(-1)} />
          <span className={styles.periodLabel}>{label}</span>
          <IconButton icon="chevronRight" label="Próximo período" onClick={() => shift(1)} />
        </div>
      </div>

      <div className={styles.stats}>
        <Stat label="Média diária" value={stats.average !== null ? `${formatNumber(stats.average, 0)} kcal` : '—'} sub="Nos dias com registro" />
        <Stat label="Dias registrados" value={`${stats.daysLogged} de ${points.length}`} />
        <Stat label="Dentro da meta" value={hasGoal ? String(stats.withinGoal) : '—'} sub={hasGoal ? `${stats.overGoal} acima da meta` : 'Defina uma meta diária'} />
      </div>

      <Card title="Consumo diário" eyebrow={label}>
        <div className={styles.legend}>
          <span>
            <span className={styles.swatch} style={{ background: 'var(--chart-line)' }} /> Calorias consumidas
          </span>
          {hasGoal && (
            <span>
              <span className={styles.swatchLine} /> Meta
            </span>
          )}
        </div>
        <div role="img" aria-label="Gráfico do consumo diário de calorias">
          <ResponsiveContainer width="100%" height={240}>
            <ComposedChart data={points} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
              <XAxis
                dataKey="date"
                tickFormatter={(d: string) => (period === 'semana' ? dayMonthShort(d) : String(Number(d.slice(8))))}
                tick={{ fontSize: 11, fill: '#8b7d72' }}
                axisLine={false}
                tickLine={false}
                interval="preserveStartEnd"
              />
              <YAxis tick={{ fontSize: 11, fill: '#8b7d72' }} axisLine={false} tickLine={false} width={44} tickFormatter={(v: number) => formatNumber(v, 0)} />
              <Tooltip content={(p) => tip(p as unknown as TipProps)} cursor={{ fill: 'rgba(91,67,56,0.06)' }} />
              <Bar dataKey="kcal" fill="var(--chart-line)" radius={[4, 4, 0, 0]} maxBarSize={22} />
              {hasGoal && <Line type="stepAfter" dataKey="goal" stroke="var(--rose-deep)" strokeWidth={2} dot={false} connectNulls={false} />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card title="Dias" eyebrow="Toque para ver as refeições">
        <ul className={styles.dayList}>
          {[...points]
            .reverse()
            .filter((p) => p.logged || p.date <= todayKey())
            .map((p) => (
              <li key={p.date}>
                <button type="button" className={styles.dayRow} onClick={() => onOpenDay(p.date)}>
                  <span className={styles.dayRowDate}>{dayLong(p.date)}</span>
                  <span className={styles.dayRowValue}>
                    {p.logged ? `${formatNumber(p.kcal, 0)} kcal` : <span className={styles.muted}>sem registro</span>}
                    {p.logged && p.goal !== null && (
                      <span className={p.kcal > p.goal ? styles.over : styles.muted}>
                        {p.kcal > p.goal ? ` +${formatNumber(p.kcal - p.goal, 0)}` : ` −${formatNumber(p.goal - p.kcal, 0)}`}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
        </ul>
      </Card>
    </div>
  );
}
