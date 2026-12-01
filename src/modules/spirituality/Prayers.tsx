import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, Checkbox, EmptyState, FieldRow, Modal, Segmented, Tag, TextArea, TextField, useConfirm, useToast } from '../../components/ui';
import { db } from '../../db/db';
import { dateBR, todayKey } from '../../lib/dates';
import { matchesQuery } from '../../lib/text';
import { addGratitude, deleteGratitude, deleteIntention, deletePrayer, saveIntention, savePrayer, setIntentionStatus, toggleFavorite, updateGratitude } from './repo';
import type { Gratitude, Intention, Prayer } from './types';
import styles from './spirit.module.css';

/* ============================== Orações ============================== */

export function PrayersTab() {
  const prayers = useLiveQuery(async () => (await db.prayers.toArray()).sort((a, b) => a.title.localeCompare(b.title, 'pt-BR')), []);
  const [filter, setFilter] = useState<'all' | 'fav' | 'personal'>('all');
  const [query, setQuery] = useState('');
  const [reading, setReading] = useState<Prayer | null>(null);
  const [form, setForm] = useState<{ open: boolean; p: Prayer | null }>({ open: false, p: null });

  const list = useMemo(
    () =>
      (prayers ?? []).filter(
        (p) => (filter === 'all' || (filter === 'fav' ? p.favorite : p.personal)) && (!query.trim() || matchesQuery(`${p.title} ${p.text} ${p.category ?? ''}`, query)),
      ),
    [prayers, filter, query],
  );

  if (!prayers) return null;

  return (
    <div className={styles.stack}>
      <div className={styles.toolbar}>
        <Segmented
          label="Filtro"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'Todas' },
            { value: 'fav', label: 'Favoritas' },
            { value: 'personal', label: 'Minhas orações' },
          ]}
        />
        <Button variant="primary" icon="plus" onClick={() => setForm({ open: true, p: null })}>
          Nova oração
        </Button>
      </div>
      {prayers.length > 0 && <TextField label="Pesquisar" value={query} onChange={(e) => setQuery(e.target.value)} />}

      {prayers.length === 0 ? (
        <Card tone="flat">
          <EmptyState
            title="Seu livro de orações"
            text="Guarde aqui as orações que você reza — as tradicionais, copiadas do seu livro ou missal, e as que você mesma escreve. Marque as favoritas com ★."
          />
        </Card>
      ) : list.length === 0 ? (
        <p className={styles.muted}>Nenhuma oração encontrada.</p>
      ) : (
        <div className={styles.grid}>
          {list.map((p) => (
            <article key={p.id} className={styles.prayerCard}>
              <div className={styles.prayerCardHead}>
                <button type="button" className={styles.prayerCardTitle} onClick={() => setReading(p)}>
                  {p.title}
                </button>
                <button
                  type="button"
                  className={`${styles.star} ${p.favorite ? styles.starOn : ''}`}
                  onClick={() => toggleFavorite(p)}
                  aria-label={p.favorite ? `Remover ${p.title} das favoritas` : `Marcar ${p.title} como favorita`}
                  aria-pressed={p.favorite}
                >
                  {p.favorite ? '★' : '☆'}
                </button>
              </div>
              <p className={styles.prayerExcerpt}>{p.text}</p>
              <div className={styles.tags}>
                {p.category && <Tag>{p.category}</Tag>}
                {p.personal && <Tag tone="rose">Minha oração</Tag>}
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={reading !== null}
        onClose={() => setReading(null)}
        eyebrow={reading?.category ?? 'Oração'}
        title={reading?.title ?? ''}
        size="lg"
        footer={
          <>
            <Button
              icon="edit"
              onClick={() => {
                setForm({ open: true, p: reading });
                setReading(null);
              }}
            >
              Editar
            </Button>
            <Button variant="primary" onClick={() => setReading(null)}>
              Amém
            </Button>
          </>
        }
      >
        {reading && <p className={styles.readingLarge}>{reading.text}</p>}
      </Modal>
      <PrayerForm state={form} onClose={() => setForm({ open: false, p: null })} />
    </div>
  );
}

function PrayerForm({ state, onClose }: { state: { open: boolean; p: Prayer | null }; onClose: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [key, setKey] = useState('');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [category, setCategory] = useState('');
  const [favorite, setFavorite] = useState(false);
  const [personal, setPersonal] = useState(false);
  const [error, setError] = useState('');

  const k = state.open ? (state.p?.id ?? 'nova') : '';
  if (k !== key) {
    setKey(k);
    setTitle(state.p?.title ?? '');
    setText(state.p?.text ?? '');
    setCategory(state.p?.category ?? '');
    setFavorite(state.p?.favorite ?? false);
    setPersonal(state.p?.personal ?? false);
    setError('');
  }

  const save = async () => {
    if (!title.trim() || !text.trim()) return setError('Preencha o título e o texto da oração.');
    await savePrayer({ id: state.p?.id, title, text, category, favorite, personal });
    toast('Oração salva', 'ok');
    onClose();
  };

  const remove = async () => {
    if (!state.p) return;
    const ok = await confirm({ title: `Excluir “${state.p.title}”?`, confirmLabel: 'Excluir', danger: true });
    if (!ok) return;
    await deletePrayer(state.p.id);
    onClose();
  };

  return (
    <Modal
      open={state.open}
      onClose={onClose}
      eyebrow="Orações"
      title={state.p ? 'Editar oração' : 'Nova oração'}
      size="lg"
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
        <TextField label="Título" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} autoFocus={!state.p} />
        <TextField label="Categoria (opcional)" placeholder="Ex.: Marianas, Santos, Manhã" value={category} onChange={(e) => setCategory(e.target.value)} maxLength={30} />
      </FieldRow>
      <TextArea label="Texto da oração" rows={12} value={text} onChange={(e) => setText(e.target.value)} />
      <FieldRow>
        <Checkbox label="Favorita" checked={favorite} onChange={(e) => setFavorite(e.target.checked)} />
        <Checkbox label="Oração escrita por mim" checked={personal} onChange={(e) => setPersonal(e.target.checked)} />
      </FieldRow>
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}

/* ============================== Intenções ============================== */

export function IntentionsTab() {
  const items = useLiveQuery(async () => (await db.intentions.toArray()).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), []);
  const counts = useLiveQuery(async () => {
    const map = new Map<string, number>();
    await db.practices.each((p) => p.intentionId && map.set(p.intentionId, (map.get(p.intentionId) ?? 0) + 1));
    return map;
  }, []);
  const [form, setForm] = useState<{ open: boolean; i: Intention | null }>({ open: false, i: null });
  const [answering, setAnswering] = useState<Intention | null>(null);
  const [note, setNote] = useState('');
  const confirm = useConfirm();
  const toast = useToast();

  if (!items || !counts) return null;
  const open = items.filter((i) => i.status === 'open');
  const answered = items.filter((i) => i.status === 'answered');
  const archived = items.filter((i) => i.status === 'archived');

  const row = (i: Intention) => (
    <li key={i.id} className={styles.intention}>
      <button type="button" className={styles.rowBtn} onClick={() => setForm({ open: true, i })}>
        <span>
          <strong className={styles.rowTitle}>{i.forWhom}</strong> <Tag>{i.kind === 'pessoa' ? 'Pessoa' : 'Situação'}</Tag>
          {i.text && <span className={styles.noteLine}>{i.text}</span>}
          {i.status === 'answered' && (
            <span className={styles.noteLine}>
              Graça alcançada em {i.answeredAt ? dateBR(i.answeredAt) : ''}
              {i.answerNote ? ` — ${i.answerNote}` : ''}
            </span>
          )}
        </span>
        {(counts.get(i.id) ?? 0) > 0 && <span className={styles.muted}>{counts.get(i.id)} orações</span>}
      </button>
      {i.status === 'open' && (
        <Button
          size="sm"
          onClick={() => {
            setNote('');
            setAnswering(i);
          }}
        >
          Graça alcançada
        </Button>
      )}
    </li>
  );

  return (
    <div className={styles.stack}>
      <div className={styles.toolbar}>
        <p className={styles.muted}>Pessoas e situações que você leva à oração. Ao registrar terços e práticas, você pode ligá-los a uma intenção.</p>
        <Button variant="primary" icon="plus" onClick={() => setForm({ open: true, i: null })}>
          Nova intenção
        </Button>
      </div>

      {items.length === 0 ? (
        <Card tone="flat">
          <EmptyState title="Nenhuma intenção" text="Anote por quem e pelo que você está rezando." />
        </Card>
      ) : (
        <>
          <Card title="Rezando por" eyebrow={`${open.length} intenções`}>
            {open.length ? <ul className={styles.simpleList}>{open.map(row)}</ul> : <p className={styles.muted}>Nenhuma intenção aberta.</p>}
          </Card>
          {answered.length > 0 && (
            <Card title="Graças alcançadas" eyebrow="Agradecimento" tone="rose">
              <ul className={styles.simpleList}>{answered.map(row)}</ul>
            </Card>
          )}
          {archived.length > 0 && (
            <details className={styles.details}>
              <summary>Arquivadas ({archived.length})</summary>
              <ul className={styles.simpleList}>{archived.map(row)}</ul>
            </details>
          )}
        </>
      )}

      <IntentionForm
        state={form}
        onClose={() => setForm({ open: false, i: null })}
        onDelete={async (i) => {
          const ok = await confirm({ title: `Excluir a intenção por “${i.forWhom}”?`, confirmLabel: 'Excluir', danger: true });
          if (!ok) return false;
          await deleteIntention(i.id);
          return true;
        }}
      />
      <Modal
        open={answering !== null}
        onClose={() => setAnswering(null)}
        eyebrow="Intenção"
        title="Graça alcançada"
        size="sm"
        footer={
          <>
            <Button variant="quiet" onClick={() => setAnswering(null)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              onClick={async () => {
                await setIntentionStatus(answering!.id, 'answered', note);
                toast('Graças a Deus!', 'ok');
                setAnswering(null);
              }}
            >
              Registrar
            </Button>
          </>
        }
      >
        <p className={styles.reading}>{answering?.forWhom}</p>
        <TextArea label="Como a graça aconteceu (opcional)" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      </Modal>
    </div>
  );
}

function IntentionForm({ state, onClose, onDelete }: { state: { open: boolean; i: Intention | null }; onClose: () => void; onDelete: (i: Intention) => Promise<boolean> }) {
  const toast = useToast();
  const [key, setKey] = useState('');
  const [forWhom, setForWhom] = useState('');
  const [kind, setKind] = useState<Intention['kind']>('pessoa');
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  const k = state.open ? (state.i?.id ?? 'nova') : '';
  if (k !== key) {
    setKey(k);
    setForWhom(state.i?.forWhom ?? '');
    setKind(state.i?.kind ?? 'pessoa');
    setText(state.i?.text ?? '');
    setError('');
  }
  const i = state.i;

  const save = async () => {
    if (!forWhom.trim()) return setError('Escreva por quem ou pelo quê.');
    await saveIntention({ id: i?.id, forWhom, kind, text });
    toast('Intenção salva', 'ok');
    onClose();
  };

  return (
    <Modal
      open={state.open}
      onClose={onClose}
      eyebrow="Intenções"
      title={i ? 'Editar intenção' : 'Nova intenção'}
      footer={
        <>
          {i && (
            <Button variant="quiet" icon="trash" onClick={async () => (await onDelete(i)) && onClose()} className={styles.footLeft}>
              Excluir
            </Button>
          )}
          {i && i.status !== 'open' && (
            <Button variant="quiet" onClick={() => setIntentionStatus(i.id, 'open').then(onClose)}>
              Reabrir
            </Button>
          )}
          {i && i.status === 'open' && (
            <Button variant="quiet" onClick={() => setIntentionStatus(i.id, 'archived').then(onClose)}>
              Arquivar
            </Button>
          )}
          <Button variant="primary" onClick={save}>
            Salvar
          </Button>
        </>
      }
    >
      <FieldRow>
        <TextField label="Por quem / pelo quê" value={forWhom} onChange={(e) => setForWhom(e.target.value)} maxLength={100} autoFocus={!i} />
        <Segmented
          label="Tipo"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'pessoa', label: 'Pessoa' },
            { value: 'situacao', label: 'Situação' },
          ]}
        />
      </FieldRow>
      <TextArea label="Detalhes (opcional)" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}

/* ============================== Agradecimentos ============================== */

export function GratitudeInput({ compact }: { compact?: boolean }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const add = async () => {
    if (!text.trim()) return;
    await addGratitude(text);
    setText('');
    toast('Agradecimento registrado', 'ok');
  };
  return (
    <form
      className={styles.inlineForm}
      onSubmit={(e) => {
        e.preventDefault();
        add();
      }}
    >
      <TextField label={compact ? 'Agradeço por…' : 'Hoje eu agradeço por…'} value={text} onChange={(e) => setText(e.target.value)} maxLength={300} />
      <Button type="submit" disabled={!text.trim()}>
        Agradecer
      </Button>
    </form>
  );
}

export function GratitudeTab() {
  const items = useLiveQuery(async () => (await db.gratitude.toArray()).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)), []);
  const [edit, setEdit] = useState<Gratitude | null>(null);
  const [text, setText] = useState('');
  const [date, setDate] = useState(todayKey());
  const confirm = useConfirm();

  if (!items) return null;
  const groups: { date: string; items: Gratitude[] }[] = [];
  for (const g of items) {
    const last = groups[groups.length - 1];
    if (last && last.date === g.date) last.items.push(g);
    else groups.push({ date: g.date, items: [g] });
  }

  return (
    <div className={styles.stack}>
      <Card>
        <GratitudeInput />
      </Card>
      {items.length === 0 ? (
        <Card tone="flat">
          <EmptyState title="Nenhum agradecimento ainda" text="Pequenas graças do dia também contam." />
        </Card>
      ) : (
        <div className={styles.gratitudeList}>
          {groups.map((g) => (
            <section key={g.date}>
              <h3 className={styles.dayTitle}>{dateBR(g.date)}</h3>
              <ul className={styles.gratitudeItems}>
                {g.items.map((it) => (
                  <li key={it.id}>
                    <button
                      type="button"
                      className={styles.gratitudeItem}
                      onClick={() => {
                        setEdit(it);
                        setText(it.text);
                        setDate(it.date);
                      }}
                    >
                      {it.text}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      <Modal
        open={edit !== null}
        onClose={() => setEdit(null)}
        eyebrow="Agradecimentos"
        title="Editar agradecimento"
        size="sm"
        footer={
          <>
            <Button
              variant="quiet"
              icon="trash"
              className={styles.footLeft}
              onClick={async () => {
                if (await confirm({ title: 'Excluir este agradecimento?', confirmLabel: 'Excluir', danger: true })) {
                  await deleteGratitude(edit!.id);
                  setEdit(null);
                }
              }}
            >
              Excluir
            </Button>
            <Button
              variant="primary"
              onClick={async () => {
                if (text.trim()) await updateGratitude(edit!.id, text, date);
                setEdit(null);
              }}
            >
              Salvar
            </Button>
          </>
        }
      >
        <TextArea label="Agradecimento" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
        <TextField label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Modal>
    </div>
  );
}
