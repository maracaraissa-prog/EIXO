import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, EmptyState, FieldRow, MiniCalendar, Modal, MonthNav, SelectField, Stat, TextArea, TextField, useConfirm, useToast } from '../../components/ui';
import { db } from '../../db/db';
import { currentMonth, dayLong, todayKey, type DateKey, type MonthKey } from '../../lib/dates';
import { mysteriesOf } from './liturgy';
import { deletePractice, savePractice } from './repo';
import { MYSTERIES, PRACTICES, practiceLabel, type Mysteries, type Practice, type PracticeKind } from './types';
import styles from './spirit.module.css';

export function PracticesTab() {
  const [month, setMonth] = useState<MonthKey>(currentMonth());
  const [kind, setKind] = useState<'' | PracticeKind>('');
  const [form, setForm] = useState<{ open: boolean; p: Practice | null; kind: PracticeKind }>({ open: false, p: null, kind: 'terco' });
  const list = useLiveQuery(() => db.practices.where('date').between(`${month}-01`, `${month}-31`, true, true).toArray(), [month]);
  const prayers = useLiveQuery(() => db.prayers.toArray(), []);
  const intentions = useLiveQuery(() => db.intentions.toArray(), []);

  const filtered = useMemo(() => (list ?? []).filter((p) => !kind || p.kind === kind).sort((a, b) => b.date.localeCompare(a.date) || (b.time ?? '').localeCompare(a.time ?? '')), [list, kind]);
  const marks = useMemo(() => new Set((list ?? []).map((p) => p.date)), [list]);

  if (!list || !prayers || !intentions) return null;
  const rosaries = list.filter((p) => p.kind === 'terco').length;
  const groups: { date: DateKey; items: Practice[] }[] = [];
  for (const p of filtered) {
    const last = groups[groups.length - 1];
    if (last && last.date === p.date) last.items.push(p);
    else groups.push({ date: p.date, items: [p] });
  }

  return (
    <div className={styles.stack}>
      <div className={styles.toolbar}>
        <MonthNav value={month} onChange={setMonth} />
        <span className={styles.btnRow}>
          <Button icon="plus" onClick={() => setForm({ open: true, p: null, kind: 'oracao' })}>
            Prática
          </Button>
          <Button variant="primary" icon="plus" onClick={() => setForm({ open: true, p: null, kind: 'terco' })}>
            Terço
          </Button>
        </span>
      </div>

      <div className={styles.stats}>
        <Stat label="Terços no mês" value={String(rosaries)} />
        <Stat label="Práticas registradas" value={String(list.length)} />
        <Stat label="Dias com oração" value={String(marks.size)} />
      </div>

      <div className={styles.split}>
        <Card title="Calendário">
          <MiniCalendar month={month} marks={marks} markLabel="com oração registrada" />
        </Card>
        <Card
          title="Histórico"
          action={
            <SelectField label="Tipo" value={kind} onChange={(e) => setKind(e.target.value as PracticeKind | '')}>
              <option value="">Todos</option>
              {PRACTICES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </SelectField>
          }
        >
          {groups.length === 0 ? (
            <EmptyState title="Nada registrado neste mês" text="Registre terços, missas, adorações, leituras e orações." />
          ) : (
            groups.map((g) => (
              <section key={g.date} className={styles.dayGroup}>
                <h3 className={styles.dayTitle}>{dayLong(g.date)}</h3>
                <ul className={styles.simpleList}>
                  {g.items.map((p) => (
                    <li key={p.id}>
                      <button type="button" className={styles.rowBtn} onClick={() => setForm({ open: true, p, kind: p.kind })}>
                        <span>
                          <strong className={styles.rowTitle}>{practiceLabel(p.kind)}</strong>
                          {p.mysteries && <span className={styles.muted}> · {MYSTERIES.find((m) => m.id === p.mysteries)?.label}</span>}
                          {p.prayerId && <span className={styles.muted}> · {prayers.find((x) => x.id === p.prayerId)?.title}</span>}
                          {p.intentionId && <span className={styles.muted}> · por {intentions.find((x) => x.id === p.intentionId)?.forWhom}</span>}
                          {p.notes && <span className={styles.noteLine}>{p.notes}</span>}
                        </span>
                        {p.time && <span className={styles.muted}>{p.time}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </Card>
      </div>

      <PracticeForm state={form} onClose={() => setForm((f) => ({ ...f, open: false }))} />
    </div>
  );
}

export function PracticeForm({ state, onClose }: { state: { open: boolean; p: Practice | null; kind: PracticeKind }; onClose: () => void }) {
  const prayers = useLiveQuery(async () => (await db.prayers.toArray()).sort((a, b) => a.title.localeCompare(b.title, 'pt-BR')), []);
  const intentions = useLiveQuery(() => db.intentions.where('status').equals('open').toArray(), []);
  const toast = useToast();
  const confirm = useConfirm();
  const [key, setKey] = useState('');
  const [kind, setKind] = useState<PracticeKind>('terco');
  const [date, setDate] = useState(todayKey());
  const [time, setTime] = useState('');
  const [mysteries, setMysteries] = useState<Mysteries>(mysteriesOf(todayKey()));
  const [prayerId, setPrayerId] = useState('');
  const [intentionId, setIntentionId] = useState('');
  const [notes, setNotes] = useState('');

  const k = state.open ? `${state.p?.id ?? 'nova'}:${state.kind}` : '';
  if (k !== key) {
    setKey(k);
    const p = state.p;
    const now = new Date();
    setKind(p?.kind ?? state.kind);
    setDate(p?.date ?? todayKey());
    setTime(p ? (p.time ?? '') : `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
    setMysteries(p?.mysteries ?? mysteriesOf(p?.date ?? todayKey()));
    setPrayerId(p?.prayerId ?? '');
    setIntentionId(p?.intentionId ?? '');
    setNotes(p?.notes ?? '');
  }

  const save = async () => {
    await savePractice({ id: state.p?.id, kind, date, time, mysteries, prayerId, intentionId, notes });
    toast(state.p ? 'Registro atualizado' : `${practiceLabel(kind)} registrado`, 'ok');
    onClose();
  };

  const remove = async () => {
    if (!state.p) return;
    const ok = await confirm({ title: 'Excluir este registro?', confirmLabel: 'Excluir', danger: true });
    if (!ok) return;
    await deletePractice(state.p.id);
    onClose();
  };

  return (
    <Modal
      open={state.open}
      onClose={onClose}
      eyebrow="Vida de oração"
      title={state.p ? 'Editar registro' : kind === 'terco' ? 'Terço rezado' : 'Registrar prática'}
      footer={
        <>
          {state.p && (
            <Button variant="quiet" icon="trash" onClick={remove} className={styles.footLeft}>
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
      <FieldRow>
        <SelectField label="Prática" value={kind} onChange={(e) => setKind(e.target.value as PracticeKind)}>
          {PRACTICES.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </SelectField>
        {kind === 'terco' && (
          <SelectField label="Mistérios" value={mysteries} onChange={(e) => setMysteries(e.target.value as Mysteries)}>
            {MYSTERIES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </SelectField>
        )}
      </FieldRow>
      <FieldRow>
        <TextField label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <TextField label="Horário" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
      </FieldRow>
      <FieldRow>
        <SelectField label="Oração (opcional)" value={prayerId} onChange={(e) => setPrayerId(e.target.value)}>
          <option value="">—</option>
          {(prayers ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </SelectField>
        <SelectField label="Intenção (opcional)" value={intentionId} onChange={(e) => setIntentionId(e.target.value)}>
          <option value="">—</option>
          {(intentions ?? []).map((i) => (
            <option key={i.id} value={i.id}>
              {i.forWhom}
            </option>
          ))}
        </SelectField>
      </FieldRow>
      <TextArea label="Observações" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
    </Modal>
  );
}
