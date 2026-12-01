import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Tag } from '../../components/ui';
import { db } from '../../db/db';
import { dateBR, todayKey } from '../../lib/dates';
import { isLetterSealed, seasonDuration } from './calc';
import { HORIZONS, SEASON_FIELDS, type Season } from './types';
import styles from './mind.module.css';

/** Exibição completa de uma temporada (atual ou encerrada). */
export function SeasonView({ season, onEdit }: { season: Season; onEdit?: () => void }) {
  const today = todayKey();
  const [opened, setOpened] = useState(false);
  const sealed = isLetterSealed(season, today) && !opened;
  const linked = useLiveQuery(async () => {
    const [goals, achievements, reflections] = await Promise.all([
      db.lifeGoals.where('seasonId').equals(season.id).toArray(),
      db.achievements.where('seasonId').equals(season.id).toArray(),
      db.reflections.where('seasonId').equals(season.id).toArray(),
    ]);
    return { goals, achievements: achievements.sort((a, b) => a.date.localeCompare(b.date)), reflections };
  }, [season.id]);

  return (
    <div className={styles.seasonView}>
      <div className={styles.fieldGrid}>
        {SEASON_FIELDS.map((f) => {
          const text = (season[f.key] as string) ?? '';
          return (
            <section key={f.key} className={styles.fieldCard}>
              <h3 className={styles.fieldTitle}>{f.label}</h3>
              {text.trim() ? (
                <p className={styles.fieldText}>{text}</p>
              ) : onEdit ? (
                <button type="button" className={styles.fieldEmpty} onClick={onEdit}>
                  {f.prompt}
                </button>
              ) : (
                <p className={styles.fieldEmptyText}>Não escrito.</p>
              )}
            </section>
          );
        })}
        <section className={styles.fieldCard}>
          <h3 className={styles.fieldTitle}>Hábitos que quero desenvolver</h3>
          {season.habits.length ? (
            <ul className={styles.habits}>
              {season.habits.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          ) : onEdit ? (
            <button type="button" className={styles.fieldEmpty} onClick={onEdit}>
              Pequenas práticas que sustentam esta fase.
            </button>
          ) : (
            <p className={styles.fieldEmptyText}>Nenhum.</p>
          )}
        </section>
      </div>

      <section className={styles.letter}>
        <p className="eyebrow">Carta para minha versão futura</p>
        {!season.letter.trim() ? (
          onEdit ? (
            <button type="button" className={styles.fieldEmpty} onClick={onEdit}>
              Escreva para quem você será ao final desta temporada.
            </button>
          ) : (
            <p className={styles.fieldEmptyText}>Nenhuma carta foi escrita.</p>
          )
        ) : sealed ? (
          <div className={styles.sealed}>
            <span className={styles.seal} aria-hidden="true">
              ✉
            </span>
            <p>
              Carta lacrada até <strong>{dateBR(season.letterOpenOn!)}</strong>.
            </p>
            <Button size="sm" variant="quiet" onClick={() => setOpened(true)}>
              Abrir mesmo assim
            </Button>
          </div>
        ) : (
          <p className={styles.letterText}>{season.letter}</p>
        )}
      </section>

      {season.closingReflection && (
        <section className={styles.fieldCard}>
          <h3 className={styles.fieldTitle}>Como esta temporada terminou</h3>
          <p className={styles.fieldText}>{season.closingReflection}</p>
        </section>
      )}

      {linked && (linked.goals.length > 0 || linked.achievements.length > 0 || linked.reflections.length > 0) && (
        <div className={styles.linked}>
          {linked.achievements.length > 0 && (
            <section>
              <p className="eyebrow">Conquistas desta fase ({linked.achievements.length})</p>
              <ul className={styles.simpleList}>
                {linked.achievements.map((a) => (
                  <li key={a.id}>
                    <span>{a.title}</span>
                    <span className={styles.muted}>{dateBR(a.date)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {linked.goals.length > 0 && (
            <section>
              <p className="eyebrow">Objetivos criados nesta fase ({linked.goals.length})</p>
              <ul className={styles.simpleList}>
                {linked.goals.map((g) => (
                  <li key={g.id}>
                    <span>{g.title}</span>
                    <span>
                      <Tag tone={g.status === 'done' ? 'ok' : g.status === 'dropped' ? 'neutral' : 'rose'}>
                        {g.status === 'done' ? 'Concluído' : g.status === 'dropped' ? 'Deixado de lado' : HORIZONS.find((h) => h.id === g.horizon)?.label}
                      </Tag>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {linked.reflections.length > 0 && (
            <p className={styles.muted}>
              {linked.reflections.length} {linked.reflections.length === 1 ? 'reflexão escrita' : 'reflexões escritas'} durante esta temporada.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function SeasonHeading({ season }: { season: Season }) {
  const today = todayKey();
  return (
    <div className={styles.seasonHead}>
      <p className="eyebrow">
        {season.status === 'active' ? 'Temporada atual' : 'Temporada encerrada'} · {dateBR(season.startDate)}
        {season.endDate ? ` – ${dateBR(season.endDate)}` : ''} · {seasonDuration(season, today)}
      </p>
      <h2 className={styles.seasonName}>{season.name}</h2>
    </div>
  );
}
