import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, EmptyState, FieldRow, IconButton, Modal, SelectField, Tag, TextArea, TextField, useConfirm, useToast } from '../../components/ui';
import { PageHeader } from '../../components/ui';
import { PhotoPicker } from '../../components/photos/PhotoPicker';
import { PhotoThumb, useOwnerPhotos } from '../../components/photos/Photos';
import { Lightbox } from '../../components/photos/Lightbox';
import { sectionNumber } from '../../app/sections';
import { db } from '../../db/db';
import type { PhotoRow } from '../../db/types';
import { dayLong, todayKey } from '../../lib/dates';
import { matchesQuery, parseTags } from '../../lib/text';
import { createPost, deletePost, updatePost } from './repo';
import { JOURNAL_PHOTO_OWNER, type JournalPost } from './types';
import styles from './journal.module.css';

const PAGE = 30;
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

export function JournalPage() {
  const posts = useLiveQuery(() => db.journalPosts.orderBy('createdAt').reverse().toArray(), []);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [tag, setTag] = useState('');
  const [order, setOrder] = useState<'desc' | 'asc'>('desc');
  const [editing, setEditing] = useState<JournalPost | null>(null);

  const categories = useMemo(() => [...new Set((posts ?? []).map((p) => p.category).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, 'pt-BR')), [posts]);
  const allTags = useMemo(() => [...new Set((posts ?? []).flatMap((p) => p.tags))].sort(), [posts]);

  const filtered = useMemo(() => {
    let list = (posts ?? []).filter(
      (p) =>
        (!category || p.category === category) &&
        (!tag || p.tags.includes(tag)) &&
        (!query.trim() || matchesQuery(`${p.title ?? ''} ${p.text} ${p.category ?? ''} ${p.tags.join(' ')}`, query)),
    );
    if (order === 'asc') list = [...list].reverse();
    return list;
  }, [posts, category, tag, query, order]);

  // Mostra 30 publicações por vez (o feed continua rápido mesmo com anos de registros).
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => setLimit(PAGE), [query, category, tag, order]);
  const shown = filtered.slice(0, limit);

  const groups = useMemo(() => {
    const out: { date: string; items: JournalPost[] }[] = [];
    for (const p of shown) {
      const last = out[out.length - 1];
      if (last && last.date === p.date) last.items.push(p);
      else out.push({ date: p.date, items: [p] });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered, limit]);

  const filtering = Boolean(query || category || tag);

  return (
    <>
      <PageHeader eyebrow={`Área ${sectionNumber('journal')}`} title="Diário" subtitle="Um feed só seu, sem plateia." />
      <div className={styles.layout}>
        <div className={styles.feedCol}>
          <Composer categories={categories} />

          {posts && posts.length > 0 && (
            <div className={styles.filters}>
              <TextField label="Pesquisar" placeholder="Palavras, categoria ou tag" value={query} onChange={(e) => setQuery(e.target.value)} />
              <SelectField label="Categoria" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">Todas</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </SelectField>
              <SelectField label="Ordem" value={order} onChange={(e) => setOrder(e.target.value as 'asc' | 'desc')}>
                <option value="desc">Mais recentes</option>
                <option value="asc">Mais antigas</option>
              </SelectField>
            </div>
          )}
          {tag && (
            <p className={styles.activeTag}>
              Filtrando por <Tag tone="rose">#{tag}</Tag>{' '}
              <button type="button" className={styles.linkBtn} onClick={() => setTag('')}>
                limpar
              </button>
            </p>
          )}

          {!posts ? null : posts.length === 0 ? (
            <Card tone="flat">
              <EmptyState title="Seu diário começa aqui" text="Escreva algo sobre o seu dia — uma frase basta. A data e o horário entram sozinhos." />
            </Card>
          ) : filtered.length === 0 ? (
            <p className={styles.muted}>Nada encontrado{filtering ? ' com esses filtros' : ''}.</p>
          ) : (
            groups.map((g) => (
              <section key={g.date} className={styles.day}>
                <h2 className={styles.dayTitle}>{g.date === todayKey() ? 'Hoje' : dayLong(g.date)}</h2>
                {g.items.map((p) => (
                  <PostCard key={p.id} post={p} onEdit={() => setEditing(p)} onTag={setTag} />
                ))}
              </section>
            ))
          )}
          {filtered.length > shown.length && (
            <Button variant="quiet" onClick={() => setLimit((l) => l + PAGE)}>
              Mostrar publicações anteriores ({filtered.length - shown.length} restantes)
            </Button>
          )}
        </div>

        {allTags.length > 0 && (
          <aside className={styles.side}>
            <p className="eyebrow">Tags</p>
            <div className={styles.tagCloud}>
              {allTags.map((t) => (
                <button key={t} type="button" className={`${styles.tagBtn} ${t === tag ? styles.tagActive : ''}`} onClick={() => setTag(t === tag ? '' : t)}>
                  #{t}
                </button>
              ))}
            </div>
            <p className={styles.muted}>{posts?.length} publicações no total.</p>
          </aside>
        )}
      </div>

      <EditPost post={editing} categories={categories} onClose={() => setEditing(null)} />
    </>
  );
}

/* ------------------------------ Escrever ------------------------------ */

function Composer({ categories }: { categories: string[] }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [tags, setTags] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);

  const publish = async () => {
    if (!text.trim() && !files.length) return;
    setBusy(true);
    try {
      const failed = await createPost({ text, title, category, tags: parseTags(tags) }, files);
      setText('');
      setTitle('');
      setTags('');
      setFiles([]);
      setMore(false);
      if (failed.length) toast(`Publicado, mas ${failed.length} foto(s) não foram guardadas: ${failed[0]}`, 'danger');
      else toast('Publicado', 'ok');
    } catch (err) {
      console.error(err);
      toast('Não foi possível publicar. Seu texto continua aqui.', 'danger');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className={styles.composer}>
      <TextArea
        label="Escrever"
        placeholder="O que está passando por aqui hoje?"
        rows={text.length > 200 ? 8 : 3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) publish();
        }}
        hint="Use #palavras para criar tags. Ctrl + Enter publica."
      />
      {more && (
        <>
          <TextField label="Título (opcional)" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
          <FieldRow>
            <TextField label="Categoria" placeholder="Ex.: Gratidão, Trabalho" value={category} onChange={(e) => setCategory(e.target.value)} list="eixo-journal-cats" maxLength={30} />
            <TextField label="Tags" placeholder="separadas por vírgula" value={tags} onChange={(e) => setTags(e.target.value)} />
          </FieldRow>
          <datalist id="eixo-journal-cats">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <PhotoPicker files={files} onChange={setFiles} />
        </>
      )}
      <div className={styles.composerFoot}>
        <button type="button" className={styles.linkBtn} onClick={() => setMore((v) => !v)}>
          {more ? 'Menos opções' : 'Título, categoria, tags e fotos'}
        </button>
        <Button variant="primary" onClick={publish} disabled={busy || (!text.trim() && !files.length)}>
          {busy ? 'Publicando…' : 'Publicar'}
        </Button>
      </div>
    </Card>
  );
}

/* ------------------------------ Publicação ------------------------------ */

function PostCard({ post, onEdit, onTag }: { post: JournalPost; onEdit: () => void; onTag: (t: string) => void }) {
  const photos = useOwnerPhotos(JOURNAL_PHOTO_OWNER, post.id);
  const [expanded, setExpanded] = useState(false);
  const [viewer, setViewer] = useState<number | null>(null);
  const long = post.text.length > 600;

  return (
    <article className={styles.post}>
      <header className={styles.postHead}>
        <span className={styles.postTime}>{timeOf(post.createdAt)}</span>
        {post.category && <Tag>{post.category}</Tag>}
        <IconButton icon="edit" label="Editar publicação" onClick={onEdit} className={styles.postEdit} />
      </header>
      {post.title && <h3 className={styles.postTitle}>{post.title}</h3>}
      {post.text && (
        <p className={`${styles.postText} ${long && !expanded ? styles.clamped : ''}`}>{post.text}</p>
      )}
      {long && (
        <button type="button" className={styles.linkBtn} onClick={() => setExpanded((v) => !v)}>
          {expanded ? 'Mostrar menos' : 'Ler tudo'}
        </button>
      )}
      {photos && photos.length > 0 && (
        <div className={`${styles.postPhotos} ${styles[`n${Math.min(photos.length, 4)}`]}`}>
          {photos.slice(0, 4).map((p, i) => (
            <div key={p.id} className={styles.postPhoto}>
              <PhotoThumb photo={p} onClick={() => setViewer(i)} />
              {i === 3 && photos.length > 4 && <span className={styles.more}>+{photos.length - 4}</span>}
            </div>
          ))}
        </div>
      )}
      {post.tags.length > 0 && (
        <div className={styles.postTags}>
          {post.tags.map((t) => (
            <button key={t} type="button" className={styles.tagBtn} onClick={() => onTag(t)}>
              #{t}
            </button>
          ))}
        </div>
      )}
      {photos && <Lightbox photos={photos} index={viewer} onIndex={setViewer} />}
    </article>
  );
}

/* ------------------------------ Editar ------------------------------ */

function EditPost({ post, categories, onClose }: { post: JournalPost | null; categories: string[]; onClose: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const photos = useOwnerPhotos(JOURNAL_PHOTO_OWNER, post?.id);
  const [key, setKey] = useState('');
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [tags, setTags] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [removeIds, setRemoveIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  if ((post?.id ?? '') !== key) {
    setKey(post?.id ?? '');
    if (post) {
      const d = new Date(post.createdAt);
      setText(post.text);
      setTitle(post.title ?? '');
      setCategory(post.category ?? '');
      setTags(post.tags.join(', '));
      setDate(post.date);
      setTime(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
      setFiles([]);
      setRemoveIds([]);
      setBusy(false);
    }
  }

  if (!post) return null;
  const origTime = timeOf(post.createdAt);

  const save = async () => {
    if (!text.trim() && !files.length && !(photos ?? []).some((p) => !removeIds.includes(p.id))) return;
    setBusy(true);
    const when = date !== post.date || time !== origTime ? { date, time } : null;
    const failed = await updatePost(post.id, { text, title, category, tags: parseTags(tags) }, when, files, removeIds);
    toast(failed.length ? `Salvo, mas ${failed.length} foto(s) não foram guardadas.` : 'Publicação atualizada', failed.length ? 'danger' : 'ok');
    onClose();
  };

  const remove = async () => {
    const ok = await confirm({
      title: 'Excluir esta publicação?',
      message: 'O texto e as fotos desta publicação serão apagados. Esta ação não pode ser desfeita.',
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (!ok) return;
    await deletePost(post.id);
    toast('Publicação excluída');
    onClose();
  };

  const kept = (photos ?? []).filter((p: PhotoRow) => !removeIds.includes(p.id));

  return (
    <Modal
      open
      onClose={onClose}
      eyebrow="Diário"
      title="Editar publicação"
      size="lg"
      footer={
        <>
          <Button variant="quiet" icon="trash" onClick={remove} className={styles.footLeft}>
            Excluir
          </Button>
          <Button variant="quiet" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save} disabled={busy}>
            {busy ? 'Salvando…' : 'Salvar'}
          </Button>
        </>
      }
    >
      <TextField label="Título (opcional)" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
      <TextArea label="Texto" rows={8} value={text} onChange={(e) => setText(e.target.value)} />
      <FieldRow>
        <TextField label="Categoria" value={category} onChange={(e) => setCategory(e.target.value)} list="eixo-journal-cats-edit" maxLength={30} />
        <TextField label="Tags" value={tags} onChange={(e) => setTags(e.target.value)} hint="Separadas por vírgula." />
      </FieldRow>
      <datalist id="eixo-journal-cats-edit">
        {categories.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <FieldRow>
        <TextField label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <TextField label="Horário" type="time" value={time} onChange={(e) => setTime(e.target.value)} hint="Preenchidos automaticamente; ajuste só se precisar." />
      </FieldRow>
      {kept.length > 0 && (
        <div className={styles.editPhotos}>
          {kept.map((p) => (
            <div key={p.id} className={styles.editPhoto}>
              <PhotoThumb photo={p} />
              <IconButton icon="close" label="Remover foto" onClick={() => setRemoveIds((ids) => [...ids, p.id])} className={styles.editRemove} />
            </div>
          ))}
        </div>
      )}
      <PhotoPicker files={files} onChange={setFiles} />
    </Modal>
  );
}
