import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, Checkbox, EmptyState, IconButton, Modal, Tag, TextArea, TextField, useConfirm, useToast } from '../../components/ui';
import { db } from '../../db/db';
import { dateBR, dayLong, dayMonthShort, monthLabel, todayKey } from '../../lib/dates';
import { celebrations, seasonOf, type Celebration } from './liturgy';
import { deleteReligiousDate, deleteSpiritualEntry, occurrenceIn, saveReligiousDate, saveSpiritualEntry } from './repo';
import type { ReligiousDate, SpiritualEntry } from './types';
import styles from './spirit.module.css';

/* ============================== Calendário ============================== */

export interface CalItem {
  date: string;
  title: string;
  kind: Celebration['kind'] | 'pessoal';
  personal?: ReligiousDate;
}

/** Celebrações + datas pessoais de um ano. */
export function useReligiousYear(year: number): CalItem[] | undefined {
  const personal = useLiveQuery(() => db.religiousDates.toArray(), []);
  return useMemo(() => {
    if (!personal) return undefined;
    const items: CalItem[] = celebrations(year).map((c) => ({ ...c }));
    for (const p of personal) {
      const d = occurrenceIn(p, year);
      if (d) items.push({ date: d, title: p.title, kind: 'pessoal', personal: p });
    }
    return items.sort((a, b) => a.date.localeCompare(b.date));
  }, [personal, year]);
}

const KIND_LABEL: Record<CalItem['kind'], string> = { solenidade: 'Solenidade', festa: 'Festa', memoria: 'Memória', tempo: 'Tempo litúrgico', pessoal: 'Pessoal' };

export function CalendarTab() {
  const [year, setYear] = useState(Number(todayKey().slice(0, 4)));
  const items = useReligiousYear(year);
  const [form, setForm] = useState<{ open: boolean; r: ReligiousDate | null }>({ open: false, r: null });
  const today = todayKey();
  const season = seasonOf(today);

  if (!items) return null;
  const byMonth = new Map<string, CalItem[]>();
  for (const it of items) byMonth.set(it.date.slice(0, 7), [...(byMonth.get(it.date.slice(0, 7)) ?? []), it]);

  return (
    <div className={styles.stack}>
      <Card tone="rose">
        <p className="eyebrow">Hoje</p>
        <p className={styles.seasonLine}>
          <span className={`${styles.colorDot} ${styles[`c_${season.color}`]}`} aria-hidden="true" />
          {season.name} · cor litúrgica {season.color}
        </p>
      </Card>

      <div className={styles.toolbar}>
        <div className={styles.yearNav}>
          <IconButton icon="chevronLeft" label="Ano anterior" onClick={() => setYear(year - 1)} />
          <span className={styles.yearLabel}>{year}</span>
          <IconButton icon="chevronRight" label="Próximo ano" onClick={() => setYear(year + 1)} />
        </div>
        <Button variant="primary" icon="plus" onClick={() => setForm({ open: true, r: null })}>
          Data pessoal
        </Button>
      </div>
      <p className={styles.muted}>
        Datas calculadas no próprio aparelho, segundo o calendário romano. Algumas celebrações podem ser transferidas para o domingo conforme a CNBB ou a sua
        diocese. Acrescente datas pessoais, como aniversário de batismo ou o dia do seu santo de devoção.
      </p>

      {[...byMonth.entries()].map(([m, list]) => (
        <section key={m}>
          <h2 className={styles.monthTitle}>{monthLabel(m)}</h2>
          <ul className={styles.calList}>
            {list.map((it, i) => (
              <li key={`${it.date}-${i}`} className={`${it.date === today ? styles.calToday : ''} ${it.date < today ? styles.calPast : ''}`}>
                <span className={styles.calDate}>{dayMonthShort(it.date)}</span>
                {it.personal ? (
                  <button type="button" className={styles.calTitleBtn} onClick={() => setForm({ open: true, r: it.personal! })}>
                    {it.title}
                  </button>
                ) : (
                  <span className={styles.calTitle}>{it.title}</span>
                )}
                <Tag tone={it.kind === 'pessoal' ? 'rose' : it.kind === 'solenidade' ? 'neutral' : 'neutral'}>{KIND_LABEL[it.kind]}</Tag>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <DateForm state={form} onClose={() => setForm({ open: false, r: null })} />
    </div>
  );
}

function DateForm({ state, onClose }: { state: { open: boolean; r: ReligiousDate | null }; onClose: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [key, setKey] = useState('');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayKey());
  const [yearly, setYearly] = useState(true);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const k = state.open ? (state.r?.id ?? 'nova') : '';
  if (k !== key) {
    setKey(k);
    setTitle(state.r?.title ?? '');
    setDate(state.r?.date ?? todayKey());
    setYearly(state.r?.yearly ?? true);
    setNotes(state.r?.notes ?? '');
    setError('');
  }

  const save = async () => {
    if (!title.trim()) return setError('Dê um nome à data.');
    await saveReligiousDate({ id: state.r?.id, title, date, yearly, notes });
    toast('Data salva', 'ok');
    onClose();
  };

  return (
    <Modal
      open={state.open}
      onClose={onClose}
      eyebrow="Calendário"
      title={state.r ? 'Editar data' : 'Nova data religiosa'}
      size="sm"
      footer={
        <>
          {state.r && (
            <Button
              variant="quiet"
              icon="trash"
              className={styles.footLeft}
              onClick={async () => {
                if (await confirm({ title: `Excluir “${state.r!.title}”?`, confirmLabel: 'Excluir', danger: true })) {
                  await deleteReligiousDate(state.r!.id);
                  onClose();
                }
              }}
            >
              Excluir
            </Button>
          )}
          <Button variant="primary" onClick={save}>
            Salvar
          </Button>
        </>
      }
    >
      <TextField label="Nome" placeholder="Ex.: Aniversário de batismo" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} autoFocus={!state.r} />
      <TextField label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      <Checkbox label="Repetir todo ano" checked={yearly} onChange={(e) => setYearly(e.target.checked)} />
      <TextArea label="Observações" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}

/* ============================== Diário espiritual ============================== */

export function SpiritualJournalTab() {
  const items = useLiveQuery(async () => (await db.spiritualJournal.toArray()).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)), []);
  const [form, setForm] = useState<{ open: boolean; e: SpiritualEntry | null }>({ open: false, e: null });

  if (!items) return null;
  return (
    <div className={styles.stack}>
      <div className={styles.toolbar}>
        <p className={styles.muted}>Moções, leituras que tocaram o coração, o que Deus tem falado.</p>
        <Button variant="primary" icon="plus" onClick={() => setForm({ open: true, e: null })}>
          Escrever
        </Button>
      </div>
      {items.length === 0 ? (
        <Card tone="flat">
          <EmptyState title="Diário espiritual" text="Um espaço reservado para a sua caminhada de fé." />
        </Card>
      ) : (
        <ul className={styles.entries}>
          {items.map((e) => (
            <li key={e.id}>
              <button type="button" className={styles.entry} onClick={() => setForm({ open: true, e })}>
                <span className={styles.entryDate}>{dayLong(e.date)}</span>
                {e.title && <span className={styles.entryTitle}>{e.title}</span>}
                <span className={styles.entryText}>{e.text}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <EntryForm state={form} onClose={() => setForm({ open: false, e: null })} />
    </div>
  );
}

function EntryForm({ state, onClose }: { state: { open: boolean; e: SpiritualEntry | null }; onClose: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [key, setKey] = useState('');
  const [date, setDate] = useState(todayKey());
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  const k = state.open ? (state.e?.id ?? 'nova') : '';
  if (k !== key) {
    setKey(k);
    setDate(state.e?.date ?? todayKey());
    setTitle(state.e?.title ?? '');
    setText(state.e?.text ?? '');
    setError('');
  }

  const save = async () => {
    if (!text.trim()) return setError('Escreva o texto.');
    await saveSpiritualEntry({ id: state.e?.id, date, title, text });
    toast('Salvo', 'ok');
    onClose();
  };

  return (
    <Modal
      open={state.open}
      onClose={onClose}
      eyebrow="Diário espiritual"
      title={state.e ? dateBR(state.e.date) : 'Nova anotação'}
      size="lg"
      footer={
        <>
          {state.e && (
            <Button
              variant="quiet"
              icon="trash"
              className={styles.footLeft}
              onClick={async () => {
                if (await confirm({ title: 'Excluir esta anotação?', message: 'Esta ação não pode ser desfeita.', confirmLabel: 'Excluir', danger: true })) {
                  await deleteSpiritualEntry(state.e!.id);
                  onClose();
                }
              }}
            >
              Excluir
            </Button>
          )}
          <Button variant="quiet" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save}>
            Salvar
          </Button>
        </>
      }
    >
      <TextField label="Data" type="date" value={date} onChange={(ev) => setDate(ev.target.value)} />
      <TextField label="Título (opcional)" value={title} onChange={(ev) => setTitle(ev.target.value)} maxLength={120} />
      <TextArea label="Texto" rows={12} value={text} onChange={(ev) => setText(ev.target.value)} autoFocus={!state.e} />
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}
