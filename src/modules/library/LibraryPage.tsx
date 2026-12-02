import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, EmptyState, FieldRow, Modal, PageHeader, SelectField, Tag, TextArea, TextField, useConfirm, useToast } from '../../components/ui';
import { sectionNumber } from '../../app/sections';
import { db } from '../../db/db';
import { dateBR, todayKey } from '../../lib/dates';
import { newId, nowIso } from '../../lib/ids';
import { matchesQuery, parseTags } from '../../lib/text';
import { normalizeUrl } from '../studies/repo';
import { kindInfo, LIBRARY_KINDS, LIBRARY_STATUS, type LibraryItem, type LibraryKind, type LibraryStatus } from './types';
import styles from './library.module.css';

const TEXT_KINDS: LibraryKind[] = ['frase', 'ideia'];

export function LibraryPage() {
  const [params, setParams] = useSearchParams();
  const kind = (LIBRARY_KINDS.some((k) => k.id === params.get('tipo')) ? params.get('tipo') : 'all') as LibraryKind | 'all';
  const items = useLiveQuery(async () => (await db.libraryItems.toArray()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), []);
  const [status, setStatus] = useState<'' | LibraryStatus>('');
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('');
  const [form, setForm] = useState<{ open: boolean; item: LibraryItem | null; kind: LibraryKind }>({ open: false, item: null, kind: 'livro' });

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of items ?? []) m.set(i.kind, (m.get(i.kind) ?? 0) + 1);
    return m;
  }, [items]);

  const list = useMemo(
    () =>
      (items ?? []).filter(
        (i) =>
          (kind === 'all' || i.kind === kind) &&
          (!status || i.status === status) &&
          (!tag || i.tags.includes(tag)) &&
          (!query.trim() || matchesQuery(`${i.title} ${i.creator ?? ''} ${i.notes ?? ''} ${i.recommendedBy ?? ''} ${i.tags.join(' ')}`, query)),
      ),
    [items, kind, status, tag, query],
  );

  if (!items) return null;
  const tracked = kind === 'all' || kindInfo(kind).tracked;

  return (
    <>
      <PageHeader
        eyebrow={`Área ${sectionNumber('library')}`}
        title="Biblioteca"
        subtitle="Livros, filmes, frases e referências."
        actions={
          <Button variant="primary" icon="plus" onClick={() => setForm({ open: true, item: null, kind: kind === 'all' ? 'livro' : kind })}>
            Adicionar
          </Button>
        }
      />

      <nav className={styles.shelves} aria-label="Coleções">
        <button type="button" className={`${styles.shelf} ${kind === 'all' ? styles.shelfOn : ''}`} onClick={() => setParams({})}>
          Tudo <span>{items.length}</span>
        </button>
        {LIBRARY_KINDS.map((k) => (
          <button key={k.id} type="button" className={`${styles.shelf} ${kind === k.id ? styles.shelfOn : ''}`} onClick={() => setParams({ tipo: k.id })}>
            {k.plural} <span>{counts.get(k.id) ?? 0}</span>
          </button>
        ))}
      </nav>

      {items.length > 0 && (
        <div className={styles.filters}>
          <TextField label="Pesquisar" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Título, autor, nota, tag" />
          {tracked && (
            <SelectField label="Situação" value={status} onChange={(e) => setStatus(e.target.value as LibraryStatus | '')}>
              <option value="">Todas</option>
              {LIBRARY_STATUS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </SelectField>
          )}
        </div>
      )}
      {tag && (
        <p className={styles.muted}>
          Tag <Tag tone="rose">#{tag}</Tag>{' '}
          <button type="button" className={styles.linkBtn} onClick={() => setTag('')}>
            limpar
          </button>
        </p>
      )}

      {items.length === 0 ? (
        <Card tone="flat">
          <EmptyState title="Sua biblioteca está vazia" text="Guarde o que você lê, assiste, quer estudar, as frases que marcaram e as recomendações que recebe." />
        </Card>
      ) : list.length === 0 ? (
        <p className={styles.muted}>Nada encontrado.</p>
      ) : (
        <div className={styles.grid}>
          {list.map((i) =>
            TEXT_KINDS.includes(i.kind) ? (
              <button key={i.id} type="button" className={`${styles.item} ${styles.quote}`} onClick={() => setForm({ open: true, item: i, kind: i.kind })}>
                <span className={styles.quoteText}>{i.kind === 'frase' ? `“${i.title}”` : i.title}</span>
                {i.creator && <span className={styles.quoteBy}>— {i.creator}</span>}
                <ItemTags item={i} onTag={setTag} />
              </button>
            ) : (
              <button key={i.id} type="button" className={styles.item} onClick={() => setForm({ open: true, item: i, kind: i.kind })}>
                <span className={styles.itemTop}>
                  <span className="eyebrow">{kindInfo(i.kind).label}</span>
                  {i.status && <Tag tone={i.status === 'concluido' ? 'ok' : i.status === 'andamento' ? 'rose' : 'neutral'}>{LIBRARY_STATUS.find((s) => s.id === i.status)?.label}</Tag>}
                </span>
                <span className={styles.itemTitle}>{i.title}</span>
                {i.creator && <span className={styles.muted}>{i.creator}</span>}
                {i.rating ? <span className={styles.stars} aria-label={`${i.rating} de 5`}>{'★'.repeat(i.rating)}{'☆'.repeat(5 - i.rating)}</span> : null}
                {i.recommendedBy && <span className={styles.muted}>Recomendado por {i.recommendedBy}</span>}
                {i.notes && <span className={styles.notes}>{i.notes}</span>}
                <ItemTags item={i} onTag={setTag} />
                {i.url && (
                  <a className={styles.linkBtn} href={i.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                    abrir link ↗
                  </a>
                )}
              </button>
            ),
          )}
        </div>
      )}

      <ItemForm state={form} onClose={() => setForm((f) => ({ ...f, open: false }))} />
    </>
  );
}

function ItemTags({ item, onTag }: { item: LibraryItem; onTag: (t: string) => void }) {
  if (!item.tags.length) return null;
  return (
    <span className={styles.tags}>
      {item.tags.map((t) => (
        <span
          key={t}
          role="button"
          tabIndex={0}
          className={styles.tag}
          onClick={(e) => {
            e.stopPropagation();
            onTag(t);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.stopPropagation();
              onTag(t);
            }
          }}
        >
          #{t}
        </span>
      ))}
    </span>
  );
}

function ItemForm({ state, onClose }: { state: { open: boolean; item: LibraryItem | null; kind: LibraryKind }; onClose: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [key, setKey] = useState('');
  const [f, setF] = useState({ kind: 'livro' as LibraryKind, title: '', creator: '', url: '', status: 'quero' as LibraryStatus, rating: 0, recommendedBy: '', notes: '', tags: '', finishedAt: '' });
  const [error, setError] = useState('');

  const k = state.open ? `${state.item?.id ?? 'novo'}:${state.kind}` : '';
  if (k !== key) {
    setKey(k);
    const i = state.item;
    setF({
      kind: i?.kind ?? state.kind,
      title: i?.title ?? '',
      creator: i?.creator ?? '',
      url: i?.url ?? '',
      status: i?.status ?? 'quero',
      rating: i?.rating ?? 0,
      recommendedBy: i?.recommendedBy ?? '',
      notes: i?.notes ?? '',
      tags: (i?.tags ?? []).join(', '),
      finishedAt: i?.finishedAt ?? '',
    });
    setError('');
  }
  const set = (p: Partial<typeof f>) => setF((prev) => ({ ...prev, ...p }));
  const info = kindInfo(f.kind);
  const isText = TEXT_KINDS.includes(f.kind);

  const save = async () => {
    if (!f.title.trim()) return setError(isText ? 'Escreva o texto.' : 'Informe o título.');
    const now = nowIso();
    const finished = info.tracked && f.status === 'concluido' ? f.finishedAt || state.item?.finishedAt || todayKey() : undefined;
    await db.libraryItems.put({
      id: state.item?.id ?? newId(),
      kind: f.kind,
      title: f.title.trim(),
      creator: f.creator.trim() || undefined,
      url: normalizeUrl(f.url),
      status: info.tracked ? f.status : undefined,
      rating: f.rating || undefined,
      recommendedBy: f.recommendedBy.trim() || undefined,
      notes: f.notes.trim() || undefined,
      tags: parseTags(f.tags),
      finishedAt: finished,
      createdAt: state.item?.createdAt ?? now,
      updatedAt: now,
    });
    toast('Salvo na biblioteca', 'ok');
    onClose();
  };

  const remove = async () => {
    if (!state.item) return;
    if (!(await confirm({ title: `Excluir “${state.item.title.slice(0, 60)}”?`, confirmLabel: 'Excluir', danger: true }))) return;
    await db.libraryItems.delete(state.item.id);
    onClose();
  };

  const creatorLabel = { livro: 'Autor(a)', filme: 'Direção', serie: 'Criação / plataforma', frase: 'Autor(a) ou fonte', ideia: 'Origem (opcional)', link: 'Site / fonte', referencia: 'Autor(a) / fonte', estudar: 'Fonte / professor(a)', recomendacao: 'Autor(a) / criador(a)' }[f.kind];

  return (
    <Modal
      open={state.open}
      onClose={onClose}
      eyebrow="Biblioteca"
      title={state.item ? 'Editar' : `Adicionar ${info.label.toLowerCase()}`}
      footer={
        <>
          {state.item && (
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
      <SelectField label="Tipo" value={f.kind} onChange={(e) => set({ kind: e.target.value as LibraryKind })}>
        {LIBRARY_KINDS.map((k2) => (
          <option key={k2.id} value={k2.id}>
            {k2.label}
          </option>
        ))}
      </SelectField>
      {isText ? (
        <TextArea label={f.kind === 'frase' ? 'Frase' : 'Ideia'} rows={4} value={f.title} onChange={(e) => set({ title: e.target.value })} autoFocus={!state.item} />
      ) : (
        <TextField label="Título" value={f.title} onChange={(e) => set({ title: e.target.value })} maxLength={160} autoFocus={!state.item} />
      )}
      <FieldRow>
        <TextField label={creatorLabel} value={f.creator} onChange={(e) => set({ creator: e.target.value })} maxLength={120} />
        {!isText && <TextField label="Link (opcional)" inputMode="url" value={f.url} onChange={(e) => set({ url: e.target.value })} />}
      </FieldRow>
      {info.tracked && (
        <FieldRow>
          <SelectField label="Situação" value={f.status} onChange={(e) => set({ status: e.target.value as LibraryStatus })}>
            {LIBRARY_STATUS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </SelectField>
          {f.status === 'concluido' && <TextField label="Concluído em" type="date" value={f.finishedAt} onChange={(e) => set({ finishedAt: e.target.value })} />}
        </FieldRow>
      )}
      {!isText && (
        <div>
          <p className="eyebrow">Avaliação</p>
          <div className={styles.rate} role="radiogroup" aria-label="Avaliação de 1 a 5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={f.rating === n} className={`${styles.rateStar} ${n <= f.rating ? styles.rateOn : ''}`} onClick={() => set({ rating: f.rating === n ? 0 : n })} aria-label={`${n} estrela${n > 1 ? 's' : ''}`}>
                ★
              </button>
            ))}
          </div>
        </div>
      )}
      {(f.kind === 'recomendacao' || f.recommendedBy) && <TextField label="Recomendado por" value={f.recommendedBy} onChange={(e) => set({ recommendedBy: e.target.value })} maxLength={80} />}
      <TextArea label={isText ? 'Contexto (opcional)' : 'Notas e impressões'} rows={3} value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
      <TextField label="Tags" placeholder="separadas por vírgula" value={f.tags} onChange={(e) => set({ tags: e.target.value })} />
      {state.item?.finishedAt && f.status !== 'concluido' && <p className={styles.muted}>Concluído anteriormente em {dateBR(state.item.finishedAt)}.</p>}
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}
