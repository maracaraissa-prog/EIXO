import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, EmptyState, Modal, TextArea, TextField, useToast } from '../../../components/ui';
import { db } from '../../../db/db';
import { dateBR, todayKey } from '../../../lib/dates';
import { closeSeason } from '../repo';
import { SeasonForm } from '../SeasonForm';
import { SeasonHeading, SeasonView } from '../SeasonView';
import type { Season } from '../types';
import styles from '../mind.module.css';

export function SeasonTab({ onHistory }: { onHistory: () => void }) {
  const active = useLiveQuery(async () => (await db.seasons.where('status').equals('active').first()) ?? null, []);
  const closedCount = useLiveQuery(() => db.seasons.where('status').equals('closed').count(), []);
  const [form, setForm] = useState<{ open: boolean; season: Season | null }>({ open: false, season: null });
  const [closing, setClosing] = useState(false);

  if (active === undefined || closedCount === undefined) return null;

  // Formulários ficam sempre na mesma posição, para não se recriarem ao encerrar uma temporada.
  return (
    <>
      {active ? (
        <ActiveSeason
          active={active}
          closedCount={closedCount}
          onHistory={onHistory}
          onEdit={() => setForm({ open: true, season: active })}
          onClose={() => setClosing(true)}
        />
      ) : (
        <NoSeason closedCount={closedCount} onHistory={onHistory} onStart={() => setForm({ open: true, season: null })} />
      )}
      <SeasonForm open={form.open} season={form.season} activeSeason={active} onClose={() => setForm({ open: false, season: null })} />
      <CloseSeason season={closing ? active : null} onClose={() => setClosing(false)} onStartNew={() => setForm({ open: true, season: null })} />
    </>
  );
}

function NoSeason({ closedCount, onHistory, onStart }: { closedCount: number; onHistory: () => void; onStart: () => void }) {
  {
    return (
      <>
        <Card tone="flat">
          <EmptyState
            title={closedCount ? 'Que temporada começa agora?' : 'Minha Temporada'}
            text={
              closedCount
                ? 'Sua última temporada foi encerrada e está guardada no histórico. Dê nome à fase que começa.'
                : 'Uma temporada é a fase que você está vivendo. Dê um nome a ela, registre como se sente, o que deseja e o que quer deixar para trás — e escreva uma carta para quem você será.'
            }
            action={
              <Button variant="primary" onClick={onStart}>
                {closedCount ? 'Começar nova temporada' : 'Começar minha primeira temporada'}
              </Button>
            }
          />
          {closedCount > 0 && (
            <p className={styles.center}>
              <button type="button" className={styles.linkBtn} onClick={onHistory}>
                Ver temporadas anteriores ({closedCount})
              </button>
            </p>
          )}
        </Card>
      </>
    );
  }
}

function ActiveSeason({
  active,
  closedCount,
  onHistory,
  onEdit,
  onClose,
}: {
  active: Season;
  closedCount: number;
  onHistory: () => void;
  onEdit: () => void;
  onClose: () => void;
}) {
  return (
    <div className={styles.stack}>
      <div className={styles.seasonTop}>
        <SeasonHeading season={active} />
        <div className={styles.seasonActions}>
          <Button icon="edit" onClick={onEdit}>
            Editar
          </Button>
          <Button variant="quiet" onClick={onClose}>
            Encerrar temporada
          </Button>
        </div>
      </div>

      <SeasonView season={active} onEdit={onEdit} />

      {closedCount > 0 && (
        <button type="button" className={styles.linkBtn} onClick={onHistory}>
          Ver temporadas anteriores ({closedCount})
        </button>
      )}
    </div>
  );
}

function CloseSeason({ season, onClose, onStartNew }: { season: Season | null; onClose: () => void; onStartNew: () => void }) {
  const toast = useToast();
  const [endDate, setEndDate] = useState(todayKey());
  const [reflection, setReflection] = useState('');
  const [error, setError] = useState('');
  const [forId, setForId] = useState('');
  if ((season?.id ?? '') !== forId) {
    setForId(season?.id ?? '');
    setEndDate(todayKey());
    setReflection('');
    setError('');
  }
  if (!season) return null;

  const confirm = async (thenStart: boolean) => {
    if (!endDate || endDate < season.startDate) return setError(`A data final deve ser a partir de ${dateBR(season.startDate)}.`);
    await closeSeason(season.id, endDate, reflection);
    toast(`Temporada “${season.name}” encerrada e guardada no histórico`, 'ok');
    onClose();
    if (thenStart) onStartNew();
  };

  return (
    <Modal
      open
      onClose={onClose}
      eyebrow={season.name}
      title="Encerrar temporada"
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={() => confirm(false)}>Só encerrar</Button>
          <Button variant="primary" onClick={() => confirm(true)}>
            Encerrar e começar outra
          </Button>
        </>
      }
    >
      <p className={styles.formNote}>
        Nada será apagado: a temporada, a carta, os objetivos e as conquistas ligadas a ela ficam guardados em “Temporadas anteriores”.
      </p>
      <TextField label="Último dia desta temporada" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
      <TextArea
        label="Como esta temporada terminou (opcional)"
        rows={5}
        placeholder="O que você aprendeu, o que levou consigo, quem você se tornou…"
        value={reflection}
        onChange={(e) => setReflection(e.target.value)}
      />
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}
