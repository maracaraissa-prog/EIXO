import { useState } from 'react';
import { Button, EmptyState, IconButton, Modal, Segmented, Tag, TextField, useConfirm, useToast } from '../../components/ui';
import { useCategories } from './data';
import { createCategory, createSuggestedCategories, deleteOrArchiveCategory, updateCategory } from './repo';
import type { FinCategory, FlowType } from './types';
import styles from './finance.module.css';

/** Criar, renomear, arquivar e excluir categorias. */
export function CategoryManager({ open, onClose }: { open: boolean; onClose: () => void }) {
  const categories = useCategories();
  const toast = useToast();
  const confirm = useConfirm();
  const [kind, setKind] = useState<FlowType>('expense');
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const list = (categories ?? []).filter((c) => c.kind === kind && (showArchived || !c.archived));
  const archivedCount = (categories ?? []).filter((c) => c.kind === kind && c.archived).length;

  const add = async () => {
    const n = name.trim();
    if (!n) return;
    if ((categories ?? []).some((c) => c.kind === kind && c.name.toLowerCase() === n.toLowerCase())) {
      toast('Já existe uma categoria com esse nome.');
      return;
    }
    await createCategory(n, kind);
    setName('');
  };

  const rename = async () => {
    if (!editing || !editing.name.trim()) return;
    await updateCategory(editing.id, { name: editing.name });
    setEditing(null);
  };

  const remove = async (c: FinCategory) => {
    const ok = await confirm({
      title: `Remover "${c.name}"?`,
      message:
        'Se a categoria já tiver lançamentos, ela será arquivada (deixa de aparecer nas opções, mas o histórico é preservado). Caso contrário, será excluída.',
      confirmLabel: 'Remover',
      danger: true,
    });
    if (!ok) return;
    const res = await deleteOrArchiveCategory(c.id);
    toast(res === 'archived' ? 'Categoria arquivada (possui lançamentos)' : 'Categoria excluída');
  };

  const suggest = async () => {
    const n = await createSuggestedCategories();
    toast(n ? `${n} categorias criadas` : 'As sugestões já existem');
  };

  return (
    <Modal open={open} onClose={onClose} eyebrow="Finanças" title="Categorias" footer={<Button onClick={onClose}>Fechar</Button>}>
      <Segmented
        label="Tipo de categoria"
        value={kind}
        onChange={setKind}
        options={[
          { value: 'expense', label: 'Despesas' },
          { value: 'income', label: 'Receitas' },
        ]}
      />

      <form
        className={styles.inlineForm}
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <TextField label="Nova categoria" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        <Button type="submit" icon="plus" disabled={!name.trim()}>
          Adicionar
        </Button>
      </form>

      {categories && categories.length === 0 && (
        <EmptyState
          title="Nenhuma categoria ainda"
          text="Crie as suas, uma a uma, ou comece com um conjunto de sugestões que você pode editar depois."
          action={<Button onClick={suggest}>Criar categorias sugeridas</Button>}
        />
      )}

      <ul className={styles.catList}>
        {list.map((c) => (
          <li key={c.id}>
            {editing?.id === c.id ? (
              <form
                className={styles.inlineForm}
                onSubmit={(e) => {
                  e.preventDefault();
                  rename();
                }}
              >
                <TextField
                  label="Nome"
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  autoFocus
                  maxLength={40}
                />
                <Button type="submit" size="sm" variant="primary">
                  Salvar
                </Button>
              </form>
            ) : (
              <>
                <span className={styles.catName}>
                  {c.name} {c.archived && <Tag>Arquivada</Tag>}
                </span>
                <span>
                  {c.archived ? (
                    <Button size="sm" variant="quiet" onClick={() => updateCategory(c.id, { archived: false })}>
                      Reativar
                    </Button>
                  ) : (
                    <>
                      <IconButton icon="edit" label={`Renomear ${c.name}`} onClick={() => setEditing({ id: c.id, name: c.name })} />
                      <IconButton icon="trash" label={`Remover ${c.name}`} onClick={() => remove(c)} />
                    </>
                  )}
                </span>
              </>
            )}
          </li>
        ))}
      </ul>

      {archivedCount > 0 && (
        <button type="button" className={styles.linkBtn} onClick={() => setShowArchived((v) => !v)}>
          {showArchived ? 'Ocultar arquivadas' : `Mostrar arquivadas (${archivedCount})`}
        </button>
      )}
    </Modal>
  );
}
