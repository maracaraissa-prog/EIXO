import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, IconButton, Icon, ProgressRing, useToast } from '../../../components/ui';
import { db } from '../../../db/db';
import { dayLong, todayKey, type DateKey } from '../../../lib/dates';
import { formatNumber } from '../../../lib/numbers';
import { addDays, calorieBalance, dayTotals } from '../calc';
import { copyMeal, useGoalFor } from '../repo';
import { MEALS, type MealEntry, type MealSlot } from '../types';
import { EntryForm } from '../EntryForm';
import { GoalForm } from '../GoalForm';
import styles from '../health.module.css';

const kcal = (v: number) => `${formatNumber(v, 0)} kcal`;

/** Refeição mais provável pelo horário (para o atalho de registro rápido). */
function mealByHour(h: number): MealSlot {
  if (h < 10) return 'breakfast';
  if (h < 15) return 'lunch';
  if (h < 18) return 'snack';
  return 'dinner';
}

export function FoodDayTab({ day, onDay, autoOpen, onAutoOpened }: { day: DateKey; onDay: (d: DateKey) => void; autoOpen?: boolean; onAutoOpened?: () => void }) {
  const entries = useLiveQuery(() => db.healthMeals.where('date').equals(day).toArray(), [day]);
  const yesterday = addDays(day, -1);
  const prevMeals = useLiveQuery(async () => new Set((await db.healthMeals.where('date').equals(yesterday).toArray()).map((e) => e.meal)), [yesterday]);
  const goal = useGoalFor(day);
  const toast = useToast();
  const [form, setForm] = useState<{ open: boolean; meal: MealSlot; entry: MealEntry | null }>({ open: false, meal: 'breakfast', entry: null });
  const [goalOpen, setGoalOpen] = useState(false);

  const totals = useMemo(() => dayTotals(entries ?? []), [entries]);

  useEffect(() => {
    if (!autoOpen) return;
    setForm({ open: true, meal: mealByHour(new Date().getHours()), entry: null });
    onAutoOpened?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpen]);
  const isToday = day === todayKey();

  if (!entries || goal === undefined || !prevMeals) return null;

  const bal = goal !== null ? calorieBalance(goal, totals.total) : null;

  const repeat = async (meal: MealSlot) => {
    const n = await copyMeal(yesterday, day, meal);
    toast(`${n} ${n === 1 ? 'item copiado' : 'itens copiados'} do dia anterior`, 'ok');
  };

  return (
    <div className={styles.stack}>
      <div className={styles.dayNav}>
        <IconButton icon="chevronLeft" label="Dia anterior" onClick={() => onDay(addDays(day, -1))} />
        <div className={styles.dayNavLabel}>
          <span className={styles.dayNavTitle}>{isToday ? 'Hoje' : dayLong(day)}</span>
          {isToday && <span className={styles.muted}>{dayLong(day)}</span>}
        </div>
        <IconButton icon="chevronRight" label="Próximo dia" onClick={() => onDay(addDays(day, 1))} />
        <input
          type="date"
          className={styles.datePick}
          value={day}
          onChange={(e) => e.target.value && onDay(e.target.value)}
          aria-label="Escolher dia"
        />
        {!isToday && (
          <button type="button" className={styles.linkBtn} onClick={() => onDay(todayKey())}>
            Voltar para hoje
          </button>
        )}
      </div>

      <Card>
        <div className={styles.ringRow}>
          <ProgressRing
            value={totals.total}
            max={goal ?? 0}
            size={188}
            label={
              bal
                ? bal.over
                  ? `${totals.total} kcal consumidas, ${bal.excess} acima da meta de ${goal}`
                  : `${totals.total} kcal consumidas, ${bal.remaining} restantes da meta de ${goal}`
                : `${totals.total} kcal consumidas, sem meta definida`
            }
          >
            {bal ? (
              <>
                <span className={`${styles.ringNum} ${bal.over ? styles.over : ''}`}>{formatNumber(bal.over ? bal.excess : bal.remaining, 0)}</span>
                <span className={styles.ringLabel}>{bal.over ? 'kcal acima da meta' : 'kcal restantes'}</span>
              </>
            ) : (
              <>
                <span className={styles.ringNum}>{formatNumber(totals.total, 0)}</span>
                <span className={styles.ringLabel}>kcal consumidas</span>
              </>
            )}
          </ProgressRing>

          <div className={styles.ringFacts}>
            <div className={styles.fact}>
              <span className="eyebrow">Consumidas</span>
              <span className={styles.factValue}>{kcal(totals.total)}</span>
            </div>
            <div className={styles.fact}>
              <span className="eyebrow">Meta do dia</span>
              {goal !== null ? (
                <span className={styles.factValue}>
                  {kcal(goal)}{' '}
                  <button type="button" className={styles.linkBtn} onClick={() => setGoalOpen(true)}>
                    editar
                  </button>
                </span>
              ) : (
                <Button size="sm" onClick={() => setGoalOpen(true)}>
                  Definir meta diária
                </Button>
              )}
            </div>
            {bal && (
              <div className={styles.fact}>
                <span className="eyebrow">{bal.over ? 'Acima da meta' : 'Restantes'}</span>
                <span className={`${styles.factValue} ${bal.over ? styles.over : ''}`}>
                  {bal.over ? '+ ' : ''}
                  {kcal(bal.over ? bal.excess : bal.remaining)}
                </span>
              </div>
            )}
            <ul className={styles.mealMini}>
              {MEALS.map((m) => (
                <li key={m.id}>
                  <span>{m.label}</span>
                  <span className="numeric">{formatNumber(totals.byMeal[m.id], 0)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Card>

      <div className={styles.meals}>
        {MEALS.map((m) => {
          const list = entries.filter((e) => e.meal === m.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
          return (
            <Card
              key={m.id}
              title={m.label}
              action={<span className={styles.mealTotal}>{kcal(totals.byMeal[m.id])}</span>}
            >
              {list.length > 0 ? (
                <ul className={styles.entryList}>
                  {list.map((e) => (
                    <li key={e.id}>
                      <button type="button" className={styles.entry} onClick={() => setForm({ open: true, meal: m.id, entry: e })}>
                        <span className={styles.entryText}>
                          <span className={styles.entryName}>{e.name}</span>
                          <span className={styles.muted}>
                            {formatNumber(e.quantity, 2)} × {e.portion}
                          </span>
                        </span>
                        <span className={styles.entryKcal}>{formatNumber(e.kcal, 0)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.muted}>Nada registrado.</p>
              )}
              <div className={styles.mealActions}>
                <Button size="sm" icon="plus" onClick={() => setForm({ open: true, meal: m.id, entry: null })}>
                  Adicionar
                </Button>
                {prevMeals.has(m.id) && (
                  <Button size="sm" variant="quiet" onClick={() => repeat(m.id)}>
                    <Icon name="upload" size={14} /> Repetir do dia anterior
                  </Button>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      <EntryForm open={form.open} date={day} meal={form.meal} entry={form.entry} onClose={() => setForm((f) => ({ ...f, open: false }))} />
      <GoalForm open={goalOpen} date={day} current={goal} onClose={() => setGoalOpen(false)} />
    </div>
  );
}
