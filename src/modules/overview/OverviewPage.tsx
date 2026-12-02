import { useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Button, IconButton, Modal } from '../../components/ui';
import { SECTIONS, sectionNumber } from '../../app/sections';
import { setSetting, useSetting } from '../../services/settings';
import { todayKey } from '../../lib/dates';
import { seasonOf } from '../spirituality/liturgy';
import { DEFAULT_WIDGETS, mergeWidgetPrefs, OVERVIEW_KEY, WIDGETS, type WidgetPref } from './types';
import { useSeasonName, WIDGET_COMPONENTS } from './widgets';
import styles from './OverviewPage.module.css';

function greeting(hour: number): string {
  if (hour < 5) return 'Boa noite';
  if (hour < 12) return 'Bom dia';
  if (hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function OverviewPage() {
  const now = new Date();
  const saved = useSetting<WidgetPref[] | null>(OVERVIEW_KEY, null);
  const seasonName = useSeasonName();
  const [customizing, setCustomizing] = useState(false);

  if (saved === undefined) return null;
  const prefs = mergeWidgetPrefs(saved);
  const visible = prefs.filter((p) => p.visible);
  const liturgical = seasonOf(todayKey());

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div>
          <p className="eyebrow">{format(now, 'EEEE', { locale: ptBR })}</p>
          <h1 className={styles.greeting}>{greeting(now.getHours())}.</h1>
          <p className={styles.date}>{format(now, "d 'de' MMMM 'de' yyyy", { locale: ptBR })}</p>
          <p className={styles.context}>
            {seasonName ? (
              <>
                Temporada <Link to="/mente">{seasonName}</Link> ·{' '}
              </>
            ) : null}
            {liturgical.name}
          </p>
        </div>
        <Button size="sm" variant="quiet" icon="settings" onClick={() => setCustomizing(true)}>
          Personalizar
        </Button>
      </header>

      {visible.length === 0 ? (
        <p className={styles.mutedSmall}>Todos os painéis estão ocultos. Use “Personalizar” para escolher o que ver aqui.</p>
      ) : (
        <div className={styles.widgets}>
          {visible.map((p) => {
            const W = WIDGET_COMPONENTS[p.id];
            return (
              <div key={p.id} className={`${styles.widget} ${styles[`w_${p.id}`] ?? ''}`}>
                <W />
              </div>
            );
          })}
        </div>
      )}

      <nav aria-labelledby="areas-title" className={styles.areasNav}>
        <h2 id="areas-title" className={styles.sectionTitle}>
          Áreas
        </h2>
        <ol className={styles.areas}>
          {SECTIONS.filter((s) => s.id !== 'overview').map((s) => (
            <li key={s.id}>
              <Link to={s.path} className={styles.area}>
                <span className={styles.areaNum}>{sectionNumber(s.id)}</span>
                <span className={styles.areaLabel}>{s.label}</span>
              </Link>
            </li>
          ))}
        </ol>
      </nav>

      <Customize open={customizing} prefs={prefs} onClose={() => setCustomizing(false)} />
    </div>
  );
}

function Customize({ open, prefs, onClose }: { open: boolean; prefs: WidgetPref[]; onClose: () => void }) {
  const save = (next: WidgetPref[]) => setSetting(OVERVIEW_KEY, next);
  const move = (i: number, dir: -1 | 1) => {
    const next = [...prefs];
    const j = i + dir;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    save(next);
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Visão geral"
      title="Personalizar o painel"
      footer={
        <>
          <Button variant="quiet" onClick={() => save(DEFAULT_WIDGETS)}>
            Restaurar padrão
          </Button>
          <Button variant="primary" onClick={onClose}>
            Pronto
          </Button>
        </>
      }
    >
      <p className={styles.mutedSmall}>Escolha o que aparece na sua página inicial e em que ordem. As mudanças são salvas na hora.</p>
      <ul className={styles.customList}>
        {prefs.map((p, i) => {
          const w = WIDGETS.find((x) => x.id === p.id)!;
          return (
            <li key={p.id} className={p.visible ? '' : styles.hiddenRow}>
              <label className={styles.customLabel}>
                <input type="checkbox" checked={p.visible} onChange={() => save(prefs.map((x) => (x.id === p.id ? { ...x, visible: !x.visible } : x)))} />
                <span>
                  <span className={styles.customName}>{w.label}</span>
                  <span className={styles.mutedSmall}>{w.hint}</span>
                </span>
              </label>
              <span className={styles.customMove}>
                <IconButton icon="chevronLeft" label={`Mover ${w.label} para cima`} onClick={() => move(i, -1)} disabled={i === 0} className={styles.up} />
                <IconButton icon="chevronRight" label={`Mover ${w.label} para baixo`} onClick={() => move(i, 1)} disabled={i === prefs.length - 1} className={styles.down} />
              </span>
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}
