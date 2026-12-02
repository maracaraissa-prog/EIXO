import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, Icon, ProgressBar, ProgressRing, Tag, type IconName } from '../../components/ui';
import { db } from '../../db/db';
import { addDays, currentMonth, dayDiff, dayMonthShort, monthLabel, todayKey } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { formatNumber } from '../../lib/numbers';
import { useBackupStatus } from '../../app/useBackupStatus';
import { collectAgenda } from '../agenda/sources';
import { SOURCES } from '../agenda/types';
import { monthTotals } from '../finance/calc';
import { calorieBalance, currentStreak, dayTotals, goalFor, weekStart } from '../health/calc';
import { formatMinutes, totalMinutes } from '../studies/calc';
import { mysteriesOf, novenaProgress, seasonOf } from '../spirituality/liturgy';
import { markNovenaDay, savePractice } from '../spirituality/repo';
import { MYSTERIES } from '../spirituality/types';
import { collectReminders } from './reminders';
import styles from './OverviewPage.module.css';

const More = ({ to, children = 'Abrir' }: { to: string; children?: string }) => (
  <Link to={to} className={styles.more}>
    {children} →
  </Link>
);

const Empty = ({ text, to, cta }: { text: string; to: string; cta: string }) => (
  <p className={styles.emptyLine}>
    {text}{' '}
    <Link to={to} className={styles.inlineLink}>
      {cta}
    </Link>
  </p>
);

/* ------------------------------ Lembretes ------------------------------ */

export function RemindersWidget() {
  const today = todayKey();
  const items = useLiveQuery(() => collectReminders(today), [today]);
  const backup = useBackupStatus();
  if (!items || !backup) return null;
  const all = [...items];
  if (backup.due) {
    all.push({
      key: 'backup',
      tone: 'warn',
      text: backup.daysSinceBackup === null ? 'Você ainda não fez backup dos seus registros' : `Último backup há ${backup.daysSinceBackup} dias`,
      link: '/configuracoes',
    });
  }
  return (
    <Card title="Lembretes" eyebrow="Importante">
      {all.length === 0 ? (
        <p className={styles.calm}>Tudo em ordem por aqui.</p>
      ) : (
        <ul className={styles.reminders}>
          {all.slice(0, 7).map((r) => (
            <li key={r.key}>
              <Link to={r.link} className={styles.reminder}>
                <span className={`${styles.rDot} ${styles[`r_${r.tone}`]}`} aria-hidden="true" />
                <span>{r.text}</span>
              </Link>
            </li>
          ))}
          {all.length > 7 && <li className={styles.mutedSmall}>e mais {all.length - 7}…</li>}
        </ul>
      )}
    </Card>
  );
}

/* ------------------------------ Agenda ------------------------------ */

export function AgendaWidget() {
  const today = todayKey();
  const items = useLiveQuery(() => collectAgenda(today, addDays(today, 6), today), [today]);
  if (!items) return null;
  const upcoming = items.filter((i) => !i.done).slice(0, 7);
  return (
    <Card title="Próximos dias" eyebrow="Agenda" action={<More to="/agenda">Agenda</More>}>
      {upcoming.length === 0 ? (
        <Empty text="Nada marcado para os próximos dias." to="/agenda" cta="Adicionar evento" />
      ) : (
        <ul className={styles.agenda}>
          {upcoming.map((i) => {
            const d = dayDiff(i.date, today);
            return (
              <li key={i.key}>
                <Link to={i.event ? '/agenda' : (i.link ?? '/agenda')} className={styles.agendaItem}>
                  <span className={styles.agendaWhen}>
                    {d === 0 ? 'Hoje' : d === 1 ? 'Amanhã' : dayMonthShort(i.date)}
                    {i.time && <span>{i.time}</span>}
                  </span>
                  <span className={styles.agendaBody}>
                    <span>{i.title}</span>
                    <span className={styles.mutedSmall}>{SOURCES.find((s) => s.id === i.source)?.label}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/* ------------------------------ Prioridades ------------------------------ */

export function PrioritiesWidget() {
  const month = currentMonth();
  const plan = useLiveQuery(async () => (await db.monthPlans.get(month)) ?? null, [month]);
  const goals = useLiveQuery(() => db.lifeGoals.where('status').equals('active').filter((g) => g.horizon === 'curto').toArray(), []);
  if (plan === undefined || !goals) return null;
  const prios = plan?.priorities ?? [];
  return (
    <Card title="Prioridades do mês" eyebrow={monthLabel(month)} action={<More to="/mente?aba=mes">Planejar</More>}>
      {plan?.focus && <p className={styles.focus}>“{plan.focus}”</p>}
      {prios.length > 0 && (
        <ul className={styles.checkList}>
          {prios.slice(0, 5).map((p) => (
            <li key={p.id} className={p.done ? styles.checkDone : ''}>
              <span className={styles.miniCheck}>{p.done ? '✓' : ''}</span>
              {p.text}
            </li>
          ))}
        </ul>
      )}
      {goals.length > 0 && (
        <>
          <p className={styles.subhead}>Objetivos de curto prazo</p>
          <ul className={styles.plainList}>
            {goals.slice(0, 4).map((g) => (
              <li key={g.id}>{g.title}</li>
            ))}
          </ul>
        </>
      )}
      {!plan?.focus && prios.length === 0 && goals.length === 0 && <Empty text="Defina a intenção e as prioridades deste mês." to="/mente?aba=mes" cta="Planejar o mês" />}
    </Card>
  );
}

/* ------------------------------ Hábitos ------------------------------ */

export function HabitsWidget() {
  const today = todayKey();
  const from = addDays(today, -6);
  const season = useLiveQuery(async () => (await db.seasons.where('status').equals('active').first()) ?? null, []);
  const checks = useLiveQuery(() => db.habitChecks.where('date').between(from, today, true, true).toArray(), [from, today]);
  if (season === undefined || !checks) return null;
  const habits = season?.habits ?? [];
  const has = (d: string, h: string) => checks.some((c) => c.date === d && c.habit === h);
  const toggle = async (h: string) => {
    const id = `${today}:${h}`;
    if (has(today, h)) await db.habitChecks.delete(id);
    else await db.habitChecks.put({ id, date: today, habit: h });
  };
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));

  return (
    <Card title="Hábitos do dia" eyebrow={season ? `Temporada ${season.name}` : 'Hábitos'} action={season ? <More to="/mente">Temporada</More> : undefined}>
      {habits.length === 0 ? (
        <Empty text={season ? 'Sua temporada ainda não tem hábitos.' : 'Os hábitos vêm da sua temporada atual.'} to="/mente" cta={season ? 'Adicionar hábitos' : 'Começar temporada'} />
      ) : (
        <ul className={styles.habits}>
          {habits.map((h) => {
            const done = has(today, h);
            return (
              <li key={h}>
                <button type="button" className={`${styles.habitBtn} ${done ? styles.habitDone : ''}`} onClick={() => toggle(h)} aria-pressed={done}>
                  <span className={styles.miniCheck}>{done ? '✓' : ''}</span>
                  <span className={styles.habitName}>{h}</span>
                </button>
                <span className={styles.week} aria-label={`${days.filter((d) => has(d, h)).length} dos últimos 7 dias`}>
                  {days.map((d) => (
                    <span key={d} className={`${styles.weekDot} ${has(d, h) ? styles.weekOn : ''}`} title={dayMonthShort(d)} />
                  ))}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/* ------------------------------ Finanças ------------------------------ */

export function FinanceWidget() {
  const month = currentMonth();
  const txs = useLiveQuery(() => db.finTransactions.where('month').equals(month).toArray(), [month]);
  const paid = useLiveQuery(async () => new Set((await db.finInvoices.toArray()).map((i) => i.id)), []);
  if (!txs || !paid) return null;
  const t = monthTotals(txs, paid);
  return (
    <Card title="Finanças" eyebrow={monthLabel(month)} action={<More to="/financas" />}>
      {txs.length === 0 ? (
        <Empty text="Nenhum lançamento neste mês." to="/financas?novo=despesa" cta="Registrar despesa" />
      ) : (
        <div className={styles.figures}>
          <div>
            <span className={styles.figLabel}>Receitas</span>
            <span className={styles.figValue}>{formatMoney(t.income)}</span>
          </div>
          <div>
            <span className={styles.figLabel}>Despesas</span>
            <span className={styles.figValue}>{formatMoney(t.expense)}</span>
          </div>
          <div>
            <span className={styles.figLabel}>Saldo</span>
            <span className={`${styles.figValue} ${t.balance < 0 ? styles.neg : ''}`}>{formatMoney(t.balance)}</span>
          </div>
          {t.expense - t.expenseSettled > 0 && <p className={styles.mutedSmall}>{formatMoney(t.expense - t.expenseSettled)} ainda a pagar neste mês</p>}
        </div>
      )}
    </Card>
  );
}

/* ------------------------------ Alimentação ------------------------------ */

export function FoodWidget() {
  const today = todayKey();
  const entries = useLiveQuery(() => db.healthMeals.where('date').equals(today).toArray(), [today]);
  const goals = useLiveQuery(() => db.healthGoals.toArray(), []);
  if (!entries || !goals) return null;
  const total = dayTotals(entries).total;
  const goal = goalFor(goals, today);
  const bal = goal !== null ? calorieBalance(goal, total) : null;
  return (
    <Card title="Alimentação" eyebrow="Hoje" action={<More to="/saude">Registrar</More>}>
      <div className={styles.ringRow}>
        <ProgressRing value={total} max={goal ?? 0} size={112} stroke={8} label={bal ? (bal.over ? `${bal.excess} kcal acima da meta` : `${bal.remaining} kcal restantes`) : `${total} kcal`}>
          <span className={`${styles.ringNum} ${bal?.over ? styles.neg : ''}`}>{formatNumber(bal ? (bal.over ? bal.excess : bal.remaining) : total, 0)}</span>
          <span className={styles.ringLbl}>{bal ? (bal.over ? 'acima' : 'restantes') : 'kcal'}</span>
        </ProgressRing>
        <div className={styles.ringSide}>
          <span className={styles.figLabel}>Consumidas</span>
          <span className={styles.figValue}>{formatNumber(total, 0)} kcal</span>
          <span className={styles.mutedSmall}>{goal ? `Meta: ${formatNumber(goal, 0)} kcal` : 'Sem meta definida'}</span>
          <span className={styles.mutedSmall}>{entries.length} {entries.length === 1 ? 'item registrado' : 'itens registrados'}</span>
        </div>
      </div>
    </Card>
  );
}

/* ------------------------------ Treinos ------------------------------ */

export function WorkoutWidget() {
  const today = todayKey();
  const monday = weekStart(today);
  const all = useLiveQuery(() => db.healthWorkouts.where('date').aboveOrEqual(addDays(today, -60)).toArray(), [today]);
  if (!all) return null;
  const week = all.filter((w) => w.date >= monday);
  const streak = currentStreak(all.map((w) => w.date), today);
  const trainedToday = all.some((w) => w.date === today);
  return (
    <Card title="Treinos" eyebrow="Esta semana" action={<More to="/saude?aba=treinos" />}>
      <div className={styles.figures}>
        <div>
          <span className={styles.figLabel}>Treinos</span>
          <span className={styles.figValue}>{week.length}</span>
        </div>
        <div>
          <span className={styles.figLabel}>Sequência</span>
          <span className={styles.figValue}>{streak} {streak === 1 ? 'dia' : 'dias'}</span>
        </div>
      </div>
      {trainedToday ? (
        <p className={styles.calm}>Treino de hoje registrado ✓</p>
      ) : (
        <Link to="/saude?aba=treinos&novo=treino" className={styles.inlineLink}>
          Fazer check-in de hoje
        </Link>
      )}
    </Card>
  );
}

/* ------------------------------ Estudos ------------------------------ */

export function StudyWidget() {
  const today = todayKey();
  const monday = weekStart(today);
  const sessions = useLiveQuery(() => db.studySessions.where('date').between(monday, addDays(monday, 6), true, true).toArray(), [monday]);
  const goal = useLiveQuery(async () => ((await db.settings.get('studies.weeklyGoalMin'))?.value as number | undefined) ?? 0, []);
  const next = useLiveQuery(async () => (await db.assessments.where('status').equals('pending').filter((a) => a.date >= today).sortBy('date'))[0] ?? null, [today]);
  const course = useLiveQuery(async () => (await db.courses.toArray())[0] ?? null, []);
  if (!sessions || goal === undefined || next === undefined || course === undefined) return null;
  const total = totalMinutes(sessions);
  return (
    <Card title="Estudos" eyebrow="Esta semana" action={<More to="/estudos" />}>
      {!course && sessions.length === 0 ? (
        <Empty text="Cadastre sua graduação e acompanhe as horas de estudo." to="/estudos?aba=curso" cta="Começar" />
      ) : (
        <>
          <p className={styles.bigFig}>{total ? formatMinutes(total) : '0 min'}</p>
          {goal > 0 && (
            <>
              <ProgressBar value={total} max={goal} label="Meta semanal de estudo" />
              <p className={styles.mutedSmall}>Meta de {formatMinutes(goal)}</p>
            </>
          )}
          {next && (
            <p className={styles.nextLine}>
              Próxima: <strong>{next.title}</strong> · {dayDiff(next.date, today) === 0 ? 'hoje' : dayMonthShort(next.date)}
            </p>
          )}
        </>
      )}
    </Card>
  );
}

/* ------------------------------ Espiritualidade ------------------------------ */

export function PrayerWidget() {
  const today = todayKey();
  const novenas = useLiveQuery(() => db.novenas.where('status').equals('active').toArray(), []);
  const rosary = useLiveQuery(() => db.practices.where('date').equals(today).filter((p) => p.kind === 'terco').count(), [today]);
  if (!novenas || rosary === undefined) return null;
  const season = seasonOf(today);
  const mysteries = MYSTERIES.find((m) => m.id === mysteriesOf(today))?.label;
  return (
    <Card title="Vida de oração" eyebrow={season.name} action={<More to="/espiritualidade" />}>
      <div className={styles.prayerRow}>
        <span>
          <span className={styles.figLabel}>Terço</span>
          <span className={styles.mutedSmall}>{mysteries}</span>
        </span>
        {rosary ? (
          <Tag tone="ok">Rezado hoje</Tag>
        ) : (
          <Button size="sm" onClick={() => savePractice({ kind: 'terco', date: today, time: new Date().toTimeString().slice(0, 5), mysteries: mysteriesOf(today) })}>
            Rezei o terço
          </Button>
        )}
      </div>
      {novenas.map((n) => {
        const p = novenaProgress(n, today);
        return (
          <div key={n.id} className={styles.prayerRow}>
            <span>
              <span className={styles.figLabel}>{n.title}</span>
              <span className={styles.mutedSmall}>
                {p.doneCount} de {n.totalDays} dias
              </span>
            </span>
            {p.prayedToday ? (
              <Tag tone="ok">Dia rezado</Tag>
            ) : p.nextDay ? (
              <Button size="sm" variant="primary" onClick={() => markNovenaDay(n.id)}>
                Rezei o dia {p.nextDay}
              </Button>
            ) : null}
          </div>
        );
      })}
    </Card>
  );
}

/* ------------------------------ Acesso rápido ------------------------------ */

const QUICK: { label: string; icon: IconName; to: string }[] = [
  { label: 'Despesa', icon: 'plus', to: '/financas?novo=despesa' },
  { label: 'Receita', icon: 'plus', to: '/financas?novo=receita' },
  { label: 'Refeição', icon: 'plus', to: '/saude?novo=refeicao' },
  { label: 'Treino', icon: 'check', to: '/saude?aba=treinos&novo=treino' },
  { label: 'Escrever no diário', icon: 'edit', to: '/diario' },
  { label: 'Estudar', icon: 'chevronRight', to: '/estudos?aba=sessoes' },
  { label: 'Evento', icon: 'plus', to: '/agenda?novo=evento' },
  { label: 'Agradecer', icon: 'edit', to: '/espiritualidade?aba=gratidao' },
];

export function QuickWidget() {
  const navigate = useNavigate();
  return (
    <Card title="Acesso rápido" eyebrow="Registrar">
      <div className={styles.quick}>
        {QUICK.map((q) => (
          <button key={q.to} type="button" className={styles.quickBtn} onClick={() => navigate(q.to)}>
            <Icon name={q.icon} size={16} />
            {q.label}
          </button>
        ))}
      </div>
    </Card>
  );
}

export const WIDGET_COMPONENTS = {
  lembretes: RemindersWidget,
  agenda: AgendaWidget,
  prioridades: PrioritiesWidget,
  habitos: HabitsWidget,
  financas: FinanceWidget,
  alimentacao: FoodWidget,
  treinos: WorkoutWidget,
  estudos: StudyWidget,
  espiritualidade: PrayerWidget,
  acesso: QuickWidget,
} as const;

export function useSeasonName() {
  return useLiveQuery(async () => (await db.seasons.where('status').equals('active').first())?.name ?? null, []);
}
