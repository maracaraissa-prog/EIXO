import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, EmptyState, FieldRow, Modal, SelectField, Tag, TextArea, TextField, useConfirm, useToast } from '../../components/ui';
import { db } from '../../db/db';
import { dateBR } from '../../lib/dates';
import { matchesQuery } from '../../lib/text';
import { deleteMaterial, deleteNote, saveMaterial, saveNote } from './repo';
import { subjectName, SubjectSelect, useSubjects } from './shared';
import { MATERIAL_KINDS, type Material, type MaterialKind, type StudyNote } from './types';
import styles from './studies.module.css';

/* ============================== Anotações ============================== */

export function NotesTab() {
  const notes = useLiveQuery(async () => (await db.studyNotes.toArray()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), []);
  const subjects = useSubjects();
  const [subjectFilter, setSubjectFilter] = useState('');
  const [query, setQuery] = useState('');
  const [form, setForm] = useState<{ open: boolean; n: StudyNote | null }>({ open: false, n: null });

  const list = useMemo(
    () => (notes ?? []).filter((n) => (!subjectFilter || n.subjectId === subjectFilter) && (!query.trim() || matchesQuery(`${n.title} ${n.text}`, query))),
    [notes, subjectFilter, query],
  );

  if (!notes || !subjects) return null;
  return (
    <div className={styles.stack}>
      <div className={styles.toolbar}>
        <div className={styles.filters}>
          <TextField label="Pesquisar" value={query} onChange={(e) => setQuery(e.target.value)} />
          <SubjectSelect label="Disciplina" value={subjectFilter} onChange={setSubjectFilter} includeAll />
        </div>
        <Button variant="primary" icon="plus" onClick={() => setForm({ open: true, n: null })}>
          Nova anotação
        </Button>
      </div>
      {notes.length === 0 ? (
        <Card tone="flat">
          <EmptyState title="Nenhuma anotação" text="Resumos, conceitos, dúvidas para levar à aula." />
        </Card>
      ) : list.length === 0 ? (
        <p className={styles.muted}>Nada encontrado.</p>
      ) : (
        <div className={styles.grid}>
          {list.map((n) => (
            <button key={n.id} type="button" className={styles.noteCard} onClick={() => setForm({ open: true, n })}>
              <span className={styles.noteTitle}>{n.title}</span>
              <span className={styles.muted}>
                {[subjectName(subjects, n.subjectId), `atualizada em ${dateBR(n.updatedAt.slice(0, 10))}`].filter(Boolean).join(' · ')}
              </span>
              <span className={styles.noteExcerpt}>{n.text}</span>
            </button>
          ))}
        </div>
      )}
      <NoteForm state={form} onClose={() => setForm({ open: false, n: null })} defaultSubject={subjectFilter} />
    </div>
  );
}

function NoteForm({ state, onClose, defaultSubject }: { state: { open: boolean; n: StudyNote | null }; onClose: () => void; defaultSubject: string }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [key, setKey] = useState('');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [error, setError] = useState('');

  const k = state.open ? (state.n?.id ?? 'nova') : '';
  if (k !== key) {
    setKey(k);
    setTitle(state.n?.title ?? '');
    setText(state.n?.text ?? '');
    setSubjectId(state.n?.subjectId ?? defaultSubject);
    setError('');
  }

  const save = async () => {
    if (!title.trim()) return setError('Dê um título à anotação.');
    await saveNote({ id: state.n?.id, title, text, subjectId });
    toast('Anotação salva', 'ok');
    onClose();
  };

  return (
    <Modal
      open={state.open}
      onClose={onClose}
      eyebrow="Anotações"
      title={state.n ? 'Editar anotação' : 'Nova anotação'}
      size="lg"
      footer={
        <>
          {state.n && (
            <Button
              variant="quiet"
              icon="trash"
              className={styles.footLeft}
              onClick={async () => {
                if (await confirm({ title: `Excluir “${state.n!.title}”?`, message: 'Esta ação não pode ser desfeita.', confirmLabel: 'Excluir', danger: true })) {
                  await deleteNote(state.n!.id);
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
      <FieldRow>
        <TextField label="Título" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} autoFocus={!state.n} />
        <SubjectSelect value={subjectId} onChange={setSubjectId} />
      </FieldRow>
      <TextArea label="Anotação" rows={14} value={text} onChange={(e) => setText(e.target.value)} />
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}

/* ============================== Materiais ============================== */

export function MaterialsTab() {
  const items = useLiveQuery(async () => (await db.materials.toArray()).sort((a, b) => Number(a.done) - Number(b.done) || b.createdAt.localeCompare(a.createdAt)), []);
  const subjects = useSubjects();
  const [subjectFilter, setSubjectFilter] = useState('');
  const [form, setForm] = useState<{ open: boolean; m: Material | null }>({ open: false, m: null });

  if (!items || !subjects) return null;
  const list = items.filter((m) => !subjectFilter || m.subjectId === subjectFilter);

  return (
    <div className={styles.stack}>
      <div className={styles.toolbar}>
        <div className={styles.filterBox}>
          <SubjectSelect label="Disciplina" value={subjectFilter} onChange={setSubjectFilter} includeAll />
        </div>
        <Button variant="primary" icon="plus" onClick={() => setForm({ open: true, m: null })}>
          Novo material
        </Button>
      </div>
      {items.length === 0 ? (
        <Card tone="flat">
          <EmptyState title="Nenhum material" text="Guarde links, livros, apostilas e videoaulas de cada disciplina." />
        </Card>
      ) : (
        <Card>
          <ul className={styles.checkList}>
            {list.map((m) => (
              <li key={m.id} className={m.done ? styles.doneRow : ''}>
                <button
                  type="button"
                  className={`${styles.check} ${m.done ? styles.checked : ''}`}
                  onClick={() => saveMaterial({ ...m, done: !m.done })}
                  aria-label={m.done ? `Marcar ${m.title} como não estudado` : `Marcar ${m.title} como estudado`}
                >
                  {m.done ? '✓' : ''}
                </button>
                <button type="button" className={styles.rowGrowBtn} onClick={() => setForm({ open: true, m })}>
                  <strong className={styles.rowTitle}>{m.title}</strong> <Tag>{MATERIAL_KINDS.find((k) => k.id === m.kind)?.label}</Tag>
                  <span className={styles.noteLine}>{[subjectName(subjects, m.subjectId), m.notes].filter(Boolean).join(' · ')}</span>
                </button>
                {m.url && (
                  <a className={styles.linkBtn} href={m.url} target="_blank" rel="noopener noreferrer">
                    abrir ↗
                  </a>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <MaterialForm state={form} onClose={() => setForm({ open: false, m: null })} defaultSubject={subjectFilter} />
    </div>
  );
}

function MaterialForm({ state, onClose, defaultSubject }: { state: { open: boolean; m: Material | null }; onClose: () => void; defaultSubject: string }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [key, setKey] = useState('');
  const [f, setF] = useState({ title: '', kind: 'link' as MaterialKind, url: '', subjectId: '', notes: '' });
  const [error, setError] = useState('');

  const k = state.open ? (state.m?.id ?? 'novo') : '';
  if (k !== key) {
    setKey(k);
    setF({ title: state.m?.title ?? '', kind: state.m?.kind ?? 'link', url: state.m?.url ?? '', subjectId: state.m?.subjectId ?? defaultSubject, notes: state.m?.notes ?? '' });
    setError('');
  }
  const set = (p: Partial<typeof f>) => setF((prev) => ({ ...prev, ...p }));

  const save = async () => {
    if (!f.title.trim()) return setError('Informe o título.');
    await saveMaterial({ id: state.m?.id, ...f, done: state.m?.done ?? false });
    toast('Material salvo', 'ok');
    onClose();
  };

  return (
    <Modal
      open={state.open}
      onClose={onClose}
      eyebrow="Materiais"
      title={state.m ? 'Editar material' : 'Novo material'}
      footer={
        <>
          {state.m && (
            <Button
              variant="quiet"
              icon="trash"
              className={styles.footLeft}
              onClick={async () => {
                if (await confirm({ title: `Excluir “${state.m!.title}”?`, confirmLabel: 'Excluir', danger: true })) {
                  await deleteMaterial(state.m!.id);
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
      <FieldRow>
        <TextField label="Título" value={f.title} onChange={(e) => set({ title: e.target.value })} maxLength={140} autoFocus={!state.m} />
        <SelectField label="Tipo" value={f.kind} onChange={(e) => set({ kind: e.target.value as MaterialKind })}>
          {MATERIAL_KINDS.map((k2) => (
            <option key={k2.id} value={k2.id}>
              {k2.label}
            </option>
          ))}
        </SelectField>
      </FieldRow>
      <TextField label="Link (opcional)" type="url" inputMode="url" placeholder="https://" value={f.url} onChange={(e) => set({ url: e.target.value })} />
      <SubjectSelect value={f.subjectId} onChange={(v) => set({ subjectId: v })} />
      <TextArea label="Observações" rows={2} value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}
