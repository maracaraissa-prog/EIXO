import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, EmptyState, FieldRow, Modal, Segmented, SelectField, Tag, TextArea, TextField, useConfirm, useToast } from '../../../components/ui';
import { db } from '../../../db/db';
import { dateBR, dayLong, todayKey } from '../../../lib/dates';
import { deleteReflection, saveReflection } from '../repo';
import type { Reflection, ReflectionKind } from '../types';
import styles from '../mind.module.css';

const KIND_LABEL: Record<ReflectionKind, string> = { reflexao: 'Reflexão', aprendizado: 'Aprendizado' };
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

export function ReflectionsTab() {
  const items = useLiveQuery(async () => (await db.reflections.toArray()).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)), []);
  const [kind, setKind] = useState<'all' | ReflectionKind>('all');
  const [query, setQuery] = useState('');
  const [form, setForm] = useState<{ open: boolean; r: Reflection | null; kind: ReflectionKind }>({ open: false, r: null, kind: 'reflexao' });

  const list = useMemo(() => {
    const q = normalize(query.trim());
    return (items ?? []).filter((r) => (kind === 'all' || r.kind === kind) && (!q || normalize(`${r.title ?? ''} ${r.text}`).includes(q)));
  }, [items, kind, query]);

  if (!items) return null;

  return (
    <div className={styles.stack}>
      <div className={styles.toolbar}>
        <Segmented
          label="Tipo"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'all', label: 'Todos' },
            { value: 'reflexao', label: 'Reflexões' },
            { value: 'aprendizado', label: 'Aprendizados' },
          ]}
        />
        <span className={styles.btnRow}>
          <Button icon="plus" onClick={() => setForm({ open: true, r: null, kind: 'aprendizado' })}>
            Aprendizado
          </Button>
          <Button variant="primary" icon="plus" onClick={() => setForm({ open: true, r: null, kind: 'reflexao' })}>
            Reflexão
          </Button>
        </span>
      </div>
      {items.length > 0 && <TextField label="Pesquisar" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Palavras do texto ou do título" />}

      {items.length === 0 ? (
        <Card tone="flat">
          <EmptyState title="Nenhuma reflexão ainda" text="Escreva o que você tem pensado e o que a vida tem ensinado. Cada texto fica ligado à temporada em que foi escrito." />
        </Card>
      ) : list.length === 0 ? (
        <p className={styles.muted}>Nada encontrado.</p>
      ) : (
        <ul className={styles.reflList}>
          {list.map((r) => (
            <li key={r.id}>
              <button type="button" className={styles.refl} onClick={() => setForm({ open: true, r, kind: r.kind })}>
                <span className={styles.reflHead}>
                  <span className={styles.reflDate}>{dayLong(r.date)}</span>
                  <Tag tone={r.kind === 'aprendizado' ? 'rose' : 'neutral'}>{KIND_LABEL[r.kind]}</Tag>
                </span>
                {r.title && <span className={styles.reflTitle}>{r.title}</span>}
                <span className={styles.reflText}>{r.text}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <ReflectionForm state={form} onClose={() => setForm((f) => ({ ...f, open: false }))} />
    </div>
  );
}

function ReflectionForm({ state, onClose }: { state: { open: boolean; r: Reflection | null; kind: ReflectionKind }; onClose: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [key, setKey] = useState('');
  const [kind, setKind] = useState<ReflectionKind>('reflexao');
  const [date, setDate] = useState(todayKey());
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  const k = state.open ? `${state.r?.id ?? 'nova'}:${state.kind}` : '';
  if (k !== key) {
    setKey(k);
    setKind(state.r?.kind ?? state.kind);
    setDate(state.r?.date ?? todayKey());
    setTitle(state.r?.title ?? '');
    setText(state.r?.text ?? '');
    setError('');
  }

  const save = async () => {
    if (!text.trim()) return setError('Escreva o texto.');
    await saveReflection({ id: state.r?.id, kind, date, title, text });
    toast('Salvo', 'ok');
    onClose();
  };

  const remove = async () => {
    if (!state.r) return;
    const ok = await confirm({ title: 'Excluir este texto?', message: `Escrito em ${dateBR(state.r.date)}. Esta ação não pode ser desfeita.`, confirmLabel: 'Excluir', danger: true });
    if (!ok) return;
    await deleteReflection(state.r.id);
    onClose();
  };

  return (
    <Modal
      open={state.open}
      onClose={onClose}
      eyebrow="Reflexões & aprendizados"
      title={state.r ? 'Editar' : kind === 'aprendizado' ? 'Novo aprendizado' : 'Nova reflexão'}
      size="lg"
      footer={
        <>
          {state.r && (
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
        <SelectField label="Tipo" value={kind} onChange={(e) => setKind(e.target.value as ReflectionKind)}>
          <option value="reflexao">Reflexão</option>
          <option value="aprendizado">Aprendizado</option>
        </SelectField>
        <TextField label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </FieldRow>
      <TextField label="Título (opcional)" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
      <TextArea label="Texto" rows={10} value={text} onChange={(e) => setText(e.target.value)} autoFocus={!state.r} />
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}
