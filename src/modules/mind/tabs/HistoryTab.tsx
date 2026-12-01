import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, EmptyState, Modal, useConfirm, useToast } from '../../../components/ui';
import { db } from '../../../db/db';
import { dateBR, todayKey } from '../../../lib/dates';
import { seasonDuration } from '../calc';
import { deleteSeason, reopenSeason } from '../repo';
import { SeasonHeading, SeasonView } from '../SeasonView';
import type { Season } from '../types';
import styles from '../mind.module.css';

/** Linha do tempo das temporadas — para olhar para trás e entender cada fase. */
export function HistoryTab() {
  const seasons = useLiveQuery(async () => (await db.seasons.toArray()).sort((a, b) => b.startDate.localeCompare(a.startDate)), []);
  const [open, setOpen] = useState<Season | null>(null);
  const confirm = useConfirm();
  const toast = useToast();
  const today = todayKey();

  if (!seasons) return null;
  if (seasons.length === 0) {
    return (
      <Card tone="flat">
        <EmptyState title="Nenhuma temporada ainda" text="Quando você encerrar uma temporada, ela fica guardada aqui, inteira, para você reler quando quiser." />
      </Card>
    );
  }

  const reopen = async (s: Season) => {
    const ok = await reopenSeason(s.id);
    toast(ok ? 'Temporada reaberta' : 'Encerre a temporada atual antes de reabrir outra.', ok ? 'ok' : 'default');
    if (ok) setOpen(null);
  };

  const remove = async (s: Season) => {
    const ok = await confirm({
      title: `Excluir a temporada “${s.name}”?`,
      message: 'Todo o texto desta temporada e a carta serão apagados para sempre. Objetivos, conquistas e reflexões continuam existindo, apenas sem o vínculo. Esta ação não pode ser desfeita.',
      confirmLabel: 'Excluir definitivamente',
      danger: true,
    });
    if (!ok) return;
    await deleteSeason(s.id);
    setOpen(null);
    toast('Temporada excluída');
  };

  return (
    <>
      <ol className={styles.timeline}>
        {seasons.map((s) => (
          <li key={s.id} className={styles.timelineItem}>
            <span className={styles.timelineDot} aria-hidden="true" />
            <button type="button" className={styles.timelineCard} onClick={() => setOpen(s)}>
              <span className="eyebrow">
                {dateBR(s.startDate)} – {s.endDate ? dateBR(s.endDate) : 'hoje'} · {seasonDuration(s, today)}
                {s.status === 'active' && ' · atual'}
              </span>
              <span className={styles.timelineName}>{s.name}</span>
              {(s.closingReflection || s.feeling) && <span className={styles.timelineExcerpt}>{(s.closingReflection || s.feeling).slice(0, 180)}</span>}
            </button>
          </li>
        ))}
      </ol>

      <Modal
        open={open !== null}
        onClose={() => setOpen(null)}
        title={open?.name ?? ''}
        eyebrow="Temporada"
        size="lg"
        footer={
          open && (
            <>
              {open.status === 'closed' && (
                <>
                  <Button variant="quiet" icon="trash" onClick={() => remove(open)}>
                    Excluir
                  </Button>
                  <Button variant="quiet" onClick={() => reopen(open)}>
                    Reabrir
                  </Button>
                </>
              )}
              <Button onClick={() => setOpen(null)}>Fechar</Button>
            </>
          )
        }
      >
        {open && (
          <>
            <SeasonHeading season={open} />
            <SeasonView season={open} />
          </>
        )}
      </Modal>
    </>
  );
}
