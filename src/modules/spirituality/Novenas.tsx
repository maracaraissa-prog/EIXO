import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, EmptyState, FieldRow, Modal, SelectField, Tag, TextArea, TextField, useConfirm, useToast } from '../../components/ui';
import { db } from '../../db/db';
import { addDays, dateBR, todayKey } from '../../lib/dates';
import { novenaProgress } from './liturgy';
import { deleteNovena, markNovenaDay, saveNovena, setNovenaStatus, undoNovenaDay } from './repo';
import type { Novena } from './types';
import styles from './spirit.module.css';

/** Cartão de novena com os dias em círculos e o botão do dia. */
export function NovenaCard({ novena, onOpen }: { novena: Novena; onOpen: () => void }) {
  const toast = useToast();
  const today = todayKey();
  const p = novenaProgress(novena, today);

  const mark = async () => {
    const r = await markNovenaDay(novena.id);
    if (r) toast(r.completed ? `Novena concluída. Graças a Deus!` : `Dia ${r.day} registrado`, 'ok');
  };

  return (
    <Card className={styles.novena}>
      <button type="button" className={styles.novenaHead} onClick={onOpen}>
        <span className="eyebrow">
          Novena · início {dateBR(novena.startDate)}
          {novena.status === 'completed' && novena.completedAt ? ` · concluída em ${dateBR(novena.completedAt)}` : ''}
        </span>
        <span className={styles.novenaTitle}>{novena.title}</span>
        {novena.intention && <span className={styles.novenaIntention}>Intenção: {novena.intention}</span>}
      </button>
      <ol className={styles.dots} aria-label={`${p.doneCount} de ${novena.totalDays} dias rezados`}>
        {Array.from({ length: novena.totalDays }, (_, i) => {
          const done = novena.done.find((d) => d.day === i + 1);
          return (
            <li key={i} className={`${styles.dot} ${done ? styles.dotDone : ''} ${p.nextDay === i + 1 && novena.status === 'active' ? styles.dotNext : ''}`} title={done ? `Dia ${i + 1} — ${dateBR(done.date)}` : `Dia ${i + 1}`}>
              {i + 1}
            </li>
          );
        })}
      </ol>
      {novena.status === 'active' && (
        <div className={styles.novenaFoot}>
          <span className={styles.muted}>
            {p.prayedToday
              ? `Dia de hoje rezado. ${p.nextDay ? `Amanhã: dia ${p.nextDay}.` : ''}`
              : p.behind > 0
                ? `${p.behind} ${p.behind === 1 ? 'dia' : 'dias'} atrasada — sem problema, continue de onde parou.`
                : `${p.doneCount} de ${novena.totalDays} dias.`}
          </span>
          {p.nextDay && !p.prayedToday && (
            <Button variant="primary" size="sm" onClick={mark}>
              Rezei o dia {p.nextDay}
            </Button>
          )}
          {p.nextDay && p.prayedToday && (
            <Button size="sm" variant="quiet" onClick={mark}>
              Rezar também o dia {p.nextDay}
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}

export function NovenasTab() {
  const novenas = useLiveQuery(async () => (await db.novenas.toArray()).sort((a, b) => b.startDate.localeCompare(a.startDate)), []);
  const [form, setForm] = useState<{ open: boolean; n: Novena | null }>({ open: false, n: null });
  const [detail, setDetail] = useState<string | null>(null);

  if (!novenas) return null;
  const active = novenas.filter((n) => n.status === 'active');
  const past = novenas.filter((n) => n.status !== 'active');

  return (
    <div className={styles.stack}>
      <div className={styles.toolbar}>
        <p className={styles.muted}>Cada dia marcado é salvo na hora — você pode fechar o aplicativo sem perder o progresso.</p>
        <Button variant="primary" icon="plus" onClick={() => setForm({ open: true, n: null })}>
          Nova novena
        </Button>
      </div>

      {novenas.length === 0 ? (
        <Card tone="flat">
          <EmptyState title="Nenhuma novena" text="Cadastre uma novena com a intenção, o número de dias e, se quiser, a oração que vai rezar." />
        </Card>
      ) : (
        <>
          {active.length > 0 && (
            <div className={styles.grid}>
              {active.map((n) => (
                <NovenaCard key={n.id} novena={n} onOpen={() => setDetail(n.id)} />
              ))}
            </div>
          )}
          {past.length > 0 && (
            <section>
              <h2 className={styles.h2}>Concluídas e interrompidas</h2>
              <ul className={styles.simpleList}>
                {past.map((n) => (
                  <li key={n.id}>
                    <button type="button" className={styles.rowBtn} onClick={() => setDetail(n.id)}>
                      <span>{n.title}</span>
                      <span>
                        {n.status === 'completed' ? <Tag tone="ok">Concluída {n.completedAt ? dateBR(n.completedAt) : ''}</Tag> : <Tag>Interrompida · {n.done.length}/{n.totalDays}</Tag>}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      <NovenaForm state={form} onClose={() => setForm({ open: false, n: null })} />
      <NovenaDetail id={detail} onClose={() => setDetail(null)} onEdit={(n) => setForm({ open: true, n })} />
    </div>
  );
}

export function NovenaDetail({ id, onClose, onEdit }: { id: string | null; onClose: () => void; onEdit: (n: Novena) => void }) {
  const novena = useLiveQuery(async () => (id ? ((await db.novenas.get(id)) ?? null) : null), [id]);
  const prayer = useLiveQuery(async () => (novena?.prayerId ? ((await db.prayers.get(novena.prayerId)) ?? null) : null), [novena?.prayerId]);
  const confirm = useConfirm();
  const toast = useToast();
  if (!novena) return null;

  const remove = async () => {
    const ok = await confirm({ title: `Excluir a novena “${novena.title}”?`, message: 'O registro e o histórico de dias serão apagados.', confirmLabel: 'Excluir', danger: true });
    if (!ok) return;
    await deleteNovena(novena.id);
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      eyebrow="Novena"
      title={novena.title}
      size="lg"
      footer={
        <>
          <Button variant="quiet" icon="trash" onClick={remove} className={styles.footLeft}>
            Excluir
          </Button>
          {novena.done.length > 0 && (
            <Button variant="quiet" onClick={() => undoNovenaDay(novena.id).then(() => toast('Último dia desmarcado'))}>
              Desmarcar último dia
            </Button>
          )}
          {novena.status === 'active' ? (
            <Button variant="quiet" onClick={() => setNovenaStatus(novena.id, 'stopped')}>
              Interromper
            </Button>
          ) : (
            <Button variant="quiet" onClick={() => setNovenaStatus(novena.id, 'active')}>
              Retomar
            </Button>
          )}
          <Button
            icon="edit"
            onClick={() => {
              onClose();
              onEdit(novena);
            }}
          >
            Editar
          </Button>
        </>
      }
    >
      {novena.intention && <p className={styles.reading}>Intenção: {novena.intention}</p>}
      <ul className={styles.simpleList}>
        {Array.from({ length: novena.totalDays }, (_, i) => {
          const d = novena.done.find((x) => x.day === i + 1);
          return (
            <li key={i}>
              <span>Dia {i + 1}</span>
              <span className={styles.muted}>
                {d ? `rezado em ${dateBR(d.date)}` : `previsto para ${dateBR(addDays(novena.startDate, i))}`}
              </span>
            </li>
          );
        })}
      </ul>
      {novena.notes && <p className={styles.muted}>{novena.notes}</p>}
      {prayer && (
        <section className={styles.prayerBox}>
          <p className="eyebrow">Oração da novena</p>
          <h3 className={styles.prayerTitle}>{prayer.title}</h3>
          <p className={styles.reading}>{prayer.text}</p>
        </section>
      )}
    </Modal>
  );
}

function NovenaForm({ state, onClose }: { state: { open: boolean; n: Novena | null }; onClose: () => void }) {
  const prayers = useLiveQuery(async () => (await db.prayers.toArray()).sort((a, b) => a.title.localeCompare(b.title, 'pt-BR')), []);
  const toast = useToast();
  const [key, setKey] = useState('');
  const [title, setTitle] = useState('');
  const [intention, setIntention] = useState('');
  const [days, setDays] = useState('9');
  const [start, setStart] = useState(todayKey());
  const [prayerId, setPrayerId] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const k = state.open ? (state.n?.id ?? 'nova') : '';
  if (k !== key) {
    setKey(k);
    setTitle(state.n?.title ?? '');
    setIntention(state.n?.intention ?? '');
    setDays(String(state.n?.totalDays ?? 9));
    setStart(state.n?.startDate ?? todayKey());
    setPrayerId(state.n?.prayerId ?? '');
    setNotes(state.n?.notes ?? '');
    setError('');
  }

  const save = async () => {
    const d = Number(days);
    if (!title.trim()) return setError('Dê um nome à novena (ex.: Novena a Nossa Senhora Desatadora dos Nós).');
    if (!(d >= 1 && d <= 60)) return setError('O número de dias deve estar entre 1 e 60.');
    if (state.n && d < state.n.done.length) return setError(`Já há ${state.n.done.length} dias rezados.`);
    await saveNovena({ id: state.n?.id, title, intention, totalDays: d, startDate: start, prayerId, notes });
    toast(state.n ? 'Novena atualizada' : 'Novena iniciada', 'ok');
    onClose();
  };

  return (
    <Modal
      open={state.open}
      onClose={onClose}
      eyebrow="Novenas"
      title={state.n ? 'Editar novena' : 'Nova novena'}
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save}>
            Salvar
          </Button>
        </>
      }
    >
      <TextField label="Novena" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} autoFocus={!state.n} />
      <TextField label="Intenção (opcional)" value={intention} onChange={(e) => setIntention(e.target.value)} maxLength={200} />
      <FieldRow>
        <TextField label="Número de dias" type="number" min={1} max={60} value={days} onChange={(e) => setDays(e.target.value)} />
        <TextField label="Início" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
      </FieldRow>
      <SelectField label="Oração a rezar (opcional)" value={prayerId} onChange={(e) => setPrayerId(e.target.value)} hint="Cadastre a oração em “Orações” para lê-la aqui.">
        <option value="">Nenhuma</option>
        {(prayers ?? []).map((p) => (
          <option key={p.id} value={p.id}>
            {p.title}
          </option>
        ))}
      </SelectField>
      <TextArea label="Observações" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}
