import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, Checkbox, FieldRow, IconButton, Modal, PageHeader, Segmented, SelectField, TextArea, TextField, useConfirm, useToast } from '../../components/ui';
import { sectionNumber } from '../../app/sections';
import { db } from '../../db/db';
import { addDays, addMonths, dateBR, dayLong, dayMonthShort, monthLabel, monthOf, todayKey, type DateKey } from '../../lib/dates';
import { newId, nowIso } from '../../lib/ids';
import { weekStart } from '../health/calc';
import { monthGrid } from './expand';
import { collectAgenda } from './sources';
import { EVENT_KINDS, SOURCES, type AgendaEvent, type AgendaItem, type AgendaSource } from './types';
import styles from './agenda.module.css';

type View = 'mes' | 'semana' | 'dia';
const FILTER_KEY = 'eixo.agenda.hidden';

function loadHidden(): Set<AgendaSource> {
  try {
    return new Set(JSON.parse(localStorage.getItem(FILTER_KEY) ?? '[]'));
  } catch {
    return new Set();
  }
}

export function AgendaPage() {
  const today = todayKey();
  const [view, setView] = useState<View>('mes');
  const [anchor, setAnchor] = useState<DateKey>(today);
  const [hidden, setHidden] = useState<Set<AgendaSource>>(loadHidden);
  const [showFilters, setShowFilters] = useState(false);
  const [form, setForm] = useState<{ open: boolean; e: AgendaEvent | null; date: DateKey }>({ open: false, e: null, date: today });

  // Atalho da Visão geral: /agenda?novo=evento
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    if (params.get('novo') !== 'evento') return;
    setForm({ open: true, e: null, date: today });
    setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const [from, to] = useMemo<[DateKey, DateKey]>(() => {
    if (view === 'dia') return [anchor, anchor];
    if (view === 'semana') {
      const s = weekStart(anchor);
      return [s, addDays(s, 6)];
    }
    const g = monthGrid(monthOf(anchor));
    return [g[0][0], g[g.length - 1][6]];
  }, [view, anchor]);

  const items = useLiveQuery(() => collectAgenda(from, to, today), [from, to, today]);
  const visible = useMemo(() => (items ?? []).filter((i) => !hidden.has(i.source)), [items, hidden]);
  const byDate = useMemo(() => {
    const m = new Map<DateKey, AgendaItem[]>();
    for (const i of visible) m.set(i.date, [...(m.get(i.date) ?? []), i]);
    return m;
  }, [visible]);

  const toggleSource = (s: AgendaSource) => {
    const next = new Set(hidden);
    if (next.has(s)) next.delete(s);
    else next.add(s);
    setHidden(next);
    try {
      localStorage.setItem(FILTER_KEY, JSON.stringify([...next]));
    } catch {
      /* preferência opcional */
    }
  };

  const shift = (dir: number) => {
    if (view === 'dia') setAnchor(addDays(anchor, dir));
    else if (view === 'semana') setAnchor(addDays(anchor, 7 * dir));
    else setAnchor(`${addMonths(monthOf(anchor), dir)}-01`);
  };

  const title =
    view === 'mes' ? monthLabel(monthOf(anchor)) : view === 'semana' ? `${dayMonthShort(from)} – ${dayMonthShort(to)}` : anchor === today ? `Hoje · ${dayLong(anchor)}` : dayLong(anchor);

  const openItem = (i: AgendaItem) => (i.event ? setForm({ open: true, e: i.event, date: i.date }) : undefined);

  return (
    <>
      <PageHeader
        eyebrow={`Área ${sectionNumber('agenda')}`}
        title="Agenda"
        subtitle="Todos os seus dias, reunidos."
        actions={
          <Button variant="primary" icon="plus" onClick={() => setForm({ open: true, e: null, date: view === 'mes' ? today : anchor })}>
            Novo evento
          </Button>
        }
      />

      <div className={styles.bar}>
        <div className={styles.nav}>
          <IconButton icon="chevronLeft" label="Anterior" onClick={() => shift(-1)} />
          <span className={styles.title}>{title}</span>
          <IconButton icon="chevronRight" label="Próximo" onClick={() => shift(1)} />
          {anchor !== today && (
            <button type="button" className={styles.linkBtn} onClick={() => setAnchor(today)}>
              Hoje
            </button>
          )}
        </div>
        <div className={styles.barRight}>
          <Segmented
            label="Visualização"
            value={view}
            onChange={setView}
            options={[
              { value: 'mes', label: 'Mês' },
              { value: 'semana', label: 'Semana' },
              { value: 'dia', label: 'Dia' },
            ]}
          />
          <Button size="sm" variant="quiet" onClick={() => setShowFilters((v) => !v)}>
            Filtros{hidden.size ? ` (${SOURCES.length - hidden.size}/${SOURCES.length})` : ''}
          </Button>
        </div>
      </div>

      {showFilters && (
        <div className={styles.filters}>
          {SOURCES.map((s) => (
            <Checkbox key={s.id} label={<span className={styles.srcLabel}><span className={`${styles.srcDot} ${styles[`s_${s.id}`]}`} />{s.label}</span>} checked={!hidden.has(s.id)} onChange={() => toggleSource(s.id)} />
          ))}
        </div>
      )}

      {!items ? null : view === 'mes' ? (
        <MonthView month={monthOf(anchor)} byDate={byDate} today={today} onDay={(d) => { setAnchor(d); setView('dia'); }} />
      ) : view === 'semana' ? (
        <div className={styles.week}>
          {Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => (
            <section key={d} className={`${styles.weekDay} ${d === today ? styles.isToday : ''}`}>
              <button type="button" className={styles.weekHead} onClick={() => { setAnchor(d); setView('dia'); }}>
                {dayLong(d).split(',')[0]} <span>{dayMonthShort(d)}</span>
              </button>
              <ItemList items={byDate.get(d) ?? []} onOpen={openItem} compact />
            </section>
          ))}
        </div>
      ) : (
        <Card>
          {(byDate.get(anchor) ?? []).length ? (
            <ItemList items={byDate.get(anchor)!} onOpen={openItem} />
          ) : (
            <p className={styles.muted}>Nada marcado para este dia.</p>
          )}
          <div className={styles.dayFoot}>
            <Button size="sm" icon="plus" onClick={() => setForm({ open: true, e: null, date: anchor })}>
              Adicionar neste dia
            </Button>
          </div>
        </Card>
      )}

      <p className={styles.note}>
        A agenda mostra, sem duplicar, o que já existe nos outros módulos: contas, provas, aulas, treinos, novenas, datas religiosas, compromissos e prazos de projetos. Toque num item para abri-lo no lugar de origem.
      </p>

      <EventForm state={form} onClose={() => setForm((f) => ({ ...f, open: false }))} />
    </>
  );
}

function MonthView({ month, byDate, today, onDay }: { month: string; byDate: Map<DateKey, AgendaItem[]>; today: DateKey; onDay: (d: DateKey) => void }) {
  const weeks = monthGrid(month);
  return (
    <div className={styles.month} role="grid" aria-label={`Calendário de ${monthLabel(month)}`}>
      {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d) => (
        <span key={d} className={styles.monthHead} role="columnheader">
          {d}
        </span>
      ))}
      {weeks.flat().map((d) => {
        const list = byDate.get(d) ?? [];
        return (
          <button
            key={d}
            type="button"
            role="gridcell"
            className={`${styles.cell} ${d.slice(0, 7) !== month ? styles.outside : ''} ${d === today ? styles.isToday : ''}`}
            onClick={() => onDay(d)}
            aria-label={`${dateBR(d)}: ${list.length} ${list.length === 1 ? 'item' : 'itens'}`}
          >
            <span className={styles.cellNum}>{Number(d.slice(8))}</span>
            <span className={styles.cellItems}>
              {list.slice(0, 3).map((i) => (
                <span key={i.key} className={`${styles.chip} ${i.done ? styles.chipDone : ''}`}>
                  <span className={`${styles.srcDot} ${styles[`s_${i.source}`]}`} />
                  <span className={styles.chipText}>{i.title}</span>
                </span>
              ))}
              {list.length > 3 && <span className={styles.more}>+{list.length - 3}</span>}
            </span>
            {list.length > 0 && (
              <span className={styles.dots} aria-hidden="true">
                {list.slice(0, 4).map((i) => (
                  <span key={i.key} className={`${styles.srcDot} ${styles[`s_${i.source}`]}`} />
                ))}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function ItemList({ items, onOpen, compact }: { items: AgendaItem[]; onOpen: (i: AgendaItem) => void; compact?: boolean }) {
  const navigate = useNavigate();
  if (!items.length) return compact ? <p className={styles.emptyDay}>—</p> : null;
  return (
    <ul className={styles.items}>
      {items.map((i) => (
        <li key={i.key}>
          <button type="button" className={`${styles.item} ${i.done ? styles.itemDone : ''}`} onClick={() => (i.event ? onOpen(i) : i.link && navigate(i.link))}>
            <span className={`${styles.srcBar} ${styles[`s_${i.source}`]}`} aria-hidden="true" />
            <span className={styles.itemTime}>{i.time ? `${i.time}${i.endTime && !compact ? `–${i.endTime}` : ''}` : compact ? '' : 'dia todo'}</span>
            <span className={styles.itemBody}>
              <span className={styles.itemTitle}>{i.title}</span>
              {!compact && (
                <span className={styles.itemDetail}>
                  {[SOURCES.find((s) => s.id === i.source)?.label, i.detail].filter(Boolean).join(' · ')}
                  {i.done ? ' · feito' : ''}
                </span>
              )}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function EventForm({ state, onClose }: { state: { open: boolean; e: AgendaEvent | null; date: DateKey }; onClose: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [key, setKey] = useState('');
  const [f, setF] = useState({ title: '', date: todayKey(), endDate: '', startTime: '', endTime: '', kind: 'compromisso' as AgendaEvent['kind'], yearly: false, location: '', notes: '' });
  const [error, setError] = useState('');

  const k = state.open ? `${state.e?.id ?? 'novo'}:${state.date}` : '';
  if (k !== key) {
    setKey(k);
    const e = state.e;
    setF({
      title: e?.title ?? '',
      date: e?.date ?? state.date,
      endDate: e?.endDate ?? '',
      startTime: e?.startTime ?? '',
      endTime: e?.endTime ?? '',
      kind: e?.kind ?? 'compromisso',
      yearly: e?.yearly ?? false,
      location: e?.location ?? '',
      notes: e?.notes ?? '',
    });
    setError('');
  }
  const set = (p: Partial<typeof f>) => setF((prev) => ({ ...prev, ...p }));

  const save = async () => {
    if (!f.title.trim()) return setError('Dê um título ao evento.');
    if (f.endDate && f.endDate < f.date) return setError('A data final deve ser depois do início.');
    if (f.startTime && f.endTime && f.endTime <= f.startTime) return setError('O horário final deve ser depois do inicial.');
    const row: AgendaEvent = {
      id: state.e?.id ?? newId(),
      title: f.title.trim(),
      date: f.date,
      endDate: f.endDate && f.endDate > f.date ? f.endDate : undefined,
      startTime: f.startTime || undefined,
      endTime: f.endTime || undefined,
      kind: f.kind,
      yearly: f.yearly,
      location: f.location.trim() || undefined,
      notes: f.notes.trim() || undefined,
      createdAt: state.e?.createdAt ?? nowIso(),
    };
    await db.events.put(row);
    toast('Evento salvo', 'ok');
    onClose();
  };

  const remove = async () => {
    if (!state.e) return;
    if (!(await confirm({ title: `Excluir “${state.e.title}”?`, message: state.e.yearly ? 'O evento se repete todo ano: todas as ocorrências serão removidas.' : undefined, confirmLabel: 'Excluir', danger: true }))) return;
    await db.events.delete(state.e.id);
    onClose();
  };

  return (
    <Modal
      open={state.open}
      onClose={onClose}
      eyebrow="Agenda"
      title={state.e ? 'Editar evento' : 'Novo evento'}
      footer={
        <>
          {state.e && (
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
        <TextField label="Título" value={f.title} onChange={(e) => set({ title: e.target.value })} maxLength={120} autoFocus={!state.e} />
        <SelectField label="Tipo" value={f.kind} onChange={(e) => set({ kind: e.target.value as AgendaEvent['kind'], yearly: e.target.value === 'importante' ? true : f.yearly })}>
          {EVENT_KINDS.map((k2) => (
            <option key={k2.id} value={k2.id}>
              {k2.label}
            </option>
          ))}
        </SelectField>
      </FieldRow>
      <FieldRow>
        <TextField label="Data" type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} />
        <TextField label="Até (opcional)" type="date" value={f.endDate} onChange={(e) => set({ endDate: e.target.value })} />
      </FieldRow>
      <FieldRow>
        <TextField label="Início" type="time" value={f.startTime} onChange={(e) => set({ startTime: e.target.value })} hint="Vazio = dia todo." />
        <TextField label="Fim" type="time" value={f.endTime} onChange={(e) => set({ endTime: e.target.value })} />
      </FieldRow>
      <TextField label="Local (opcional)" value={f.location} onChange={(e) => set({ location: e.target.value })} maxLength={120} />
      <Checkbox label="Repetir todo ano" hint="Para aniversários e datas comemorativas." checked={f.yearly} onChange={(e) => set({ yearly: e.target.checked })} />
      <TextArea label="Observações" rows={2} value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}
