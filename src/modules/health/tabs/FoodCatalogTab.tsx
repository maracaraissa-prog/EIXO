import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, Checkbox, EmptyState, FieldRow, Modal, Tag, TextArea, TextField, useConfirm, useToast } from '../../../components/ui';
import { db } from '../../../db/db';
import { formatNumber, parseDecimal } from '../../../lib/numbers';
import { deleteOrArchiveFood, saveFood } from '../repo';
import type { Food } from '../types';
import styles from '../health.module.css';

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

export function FoodCatalogTab() {
  const foods = useLiveQuery(() => db.healthFoods.toArray(), []);
  const [query, setQuery] = useState('');
  const [onlyUnverified, setOnlyUnverified] = useState(false);
  const [form, setForm] = useState<{ open: boolean; food: Food | null }>({ open: false, food: null });

  const list = useMemo(() => {
    const q = normalize(query.trim());
    return (foods ?? [])
      .filter((f) => !f.archived)
      .filter((f) => !q || normalize(f.name).includes(q))
      .filter((f) => !onlyUnverified || !f.verified)
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [foods, query, onlyUnverified]);

  if (!foods) return null;
  const unverified = foods.filter((f) => !f.archived && !f.verified).length;

  return (
    <div className={styles.stack}>
      <p className={styles.formNote}>
        O EIXO não traz uma tabela de calorias pronta: cada alimento é cadastrado por você, com o valor do rótulo, de uma tabela confiável ou
        da sua nutricionista. Marque como <strong>conferido</strong> quando tiver certeza do valor.
      </p>

      <div className={styles.toolbar}>
        <TextField label="Buscar" placeholder="Nome do alimento" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Button variant="primary" icon="plus" onClick={() => setForm({ open: true, food: null })}>
          Novo alimento
        </Button>
      </div>
      {unverified > 0 && <Checkbox label={`Mostrar só os que faltam conferir (${unverified})`} checked={onlyUnverified} onChange={(e) => setOnlyUnverified(e.target.checked)} />}

      {foods.filter((f) => !f.archived).length === 0 ? (
        <Card tone="flat">
          <EmptyState
            title="Seu catálogo está vazio"
            text="Cadastre os alimentos que você mais consome, com a porção e as calorias. Depois, registrar uma refeição leva segundos."
            action={
              <Button icon="plus" onClick={() => setForm({ open: true, food: null })}>
                Cadastrar alimento
              </Button>
            }
          />
        </Card>
      ) : (
        <Card>
          <ul className={styles.entryList}>
            {list.map((f) => (
              <li key={f.id}>
                <button type="button" className={styles.entry} onClick={() => setForm({ open: true, food: f })}>
                  <span className={styles.entryText}>
                    <span className={styles.entryName}>{f.name}</span>
                    <span className={styles.muted}>{f.portion}</span>
                  </span>
                  <span className={styles.pickKcal}>
                    {f.verified ? <Tag tone="ok">conferido</Tag> : <Tag tone="warn">a conferir</Tag>}
                    <span className={styles.entryKcal}>{formatNumber(f.kcal, 0)} kcal</span>
                  </span>
                </button>
              </li>
            ))}
            {list.length === 0 && <li className={styles.muted}>Nenhum alimento encontrado.</li>}
          </ul>
        </Card>
      )}

      <FoodForm open={form.open} food={form.food} onClose={() => setForm({ open: false, food: null })} />
    </div>
  );
}

function FoodForm({ open, food, onClose }: { open: boolean; food: Food | null; onClose: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [portion, setPortion] = useState('');
  const [kcal, setKcal] = useState('');
  const [verified, setVerified] = useState(false);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const k = open ? (food?.id ?? 'novo') : '';
  if (k !== key) {
    setKey(k);
    setName(food?.name ?? '');
    setPortion(food?.portion ?? '');
    setKcal(food ? String(food.kcal) : '');
    setVerified(food?.verified ?? false);
    setNotes(food?.notes ?? '');
    setError('');
  }

  const save = async () => {
    const v = parseDecimal(kcal);
    if (!name.trim()) return setError('Informe o nome.');
    if (!portion.trim()) return setError('Descreva a porção (ex.: 100 g, 1 unidade).');
    if (v === null || v < 0) return setError('Informe as calorias da porção.');
    await saveFood({ id: food?.id, name, portion, kcal: v, verified, notes });
    toast(food ? 'Alimento atualizado' : 'Alimento cadastrado', 'ok');
    onClose();
  };

  const remove = async () => {
    if (!food) return;
    const ok = await confirm({
      title: `Remover "${food.name}" do catálogo?`,
      message: 'As refeições já registradas não mudam — elas guardam os valores do momento.',
      confirmLabel: 'Remover',
      danger: true,
    });
    if (!ok) return;
    await deleteOrArchiveFood(food.id);
    toast('Alimento removido do catálogo');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Meus alimentos"
      title={food ? 'Editar alimento' : 'Novo alimento'}
      footer={
        <>
          {food && (
            <Button variant="quiet" icon="trash" onClick={remove} className={styles.footLeft}>
              Remover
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
      <TextField label="Nome" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus={!food} />
      <FieldRow>
        <TextField label="Porção" placeholder="Ex.: 1 fatia (30 g)" value={portion} onChange={(e) => setPortion(e.target.value)} maxLength={40} />
        <TextField label="Calorias da porção (kcal)" inputMode="decimal" value={kcal} onChange={(e) => setKcal(e.target.value)} />
      </FieldRow>
      <Checkbox label="Conferi as calorias" hint="Rótulo, tabela nutricional confiável ou orientação profissional." checked={verified} onChange={(e) => setVerified(e.target.checked)} />
      {food && <p className={styles.formNote}>Mudanças valem para os próximos registros. Refeições já salvas mantêm os valores do momento.</p>}
      <TextArea label="Observações" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}
