import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Checkbox, FieldRow, Modal, Segmented, SelectField, Tag, TextField, useConfirm, useToast } from '../../components/ui';
import { db } from '../../db/db';
import type { DateKey } from '../../lib/dates';
import { formatNumber, numberToInput, parseDecimal } from '../../lib/numbers';
import { entryKcal } from './calc';
import { deleteMealEntry, saveFood, saveMealEntry } from './repo';
import { MEALS, type Food, type MealEntry, type MealSlot } from './types';
import styles from './health.module.css';

interface EntryFormProps {
  open: boolean;
  date: DateKey;
  meal: MealSlot;
  entry: MealEntry | null;
  onClose: () => void;
}

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

/**
 * Adicionar/editar um item de refeição.
 * As calorias nunca são inventadas: vêm do seu catálogo ou são digitadas por você,
 * e podem ser conferidas e ajustadas antes de salvar.
 */
export function EntryForm({ open, date, meal: initialMeal, entry, onClose }: EntryFormProps) {
  const foods = useLiveQuery(() => db.healthFoods.toArray(), []);
  const toast = useToast();
  const confirm = useConfirm();

  const [key, setKey] = useState('');
  const [mode, setMode] = useState<'catalog' | 'free'>('catalog');
  const [query, setQuery] = useState('');
  const [food, setFood] = useState<Food | null>(null);
  const [meal, setMeal] = useState<MealSlot>(initialMeal);
  const [name, setName] = useState('');
  const [portion, setPortion] = useState('');
  const [kcalPer, setKcalPer] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [saveToCatalog, setSaveToCatalog] = useState(true);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState('');

  const activeFoods = useMemo(() => (foods ?? []).filter((f) => !f.archived), [foods]);

  const formKey = open ? `${entry?.id ?? 'novo'}:${initialMeal}:${date}` : '';
  if (formKey !== key && foods) {
    setKey(formKey);
    setError('');
    setQuery('');
    setFood(null);
    setMeal(entry?.meal ?? initialMeal);
    if (entry) {
      setMode('free');
      setName(entry.name);
      setPortion(entry.portion);
      setKcalPer(String(entry.kcalPerPortion));
      setQuantity(numberToInput(entry.quantity));
    } else {
      setMode(activeFoods.length ? 'catalog' : 'free');
      setName('');
      setPortion('');
      setKcalPer('');
      setQuantity('1');
      setSaveToCatalog(true);
      setVerified(false);
    }
  }

  const results = useMemo(() => {
    const q = normalize(query.trim());
    return activeFoods
      .filter((f) => !q || normalize(f.name).includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
      .slice(0, 40);
  }, [activeFoods, query]);

  const pickFood = (f: Food) => {
    setFood(f);
    setName(f.name);
    setPortion(f.portion);
    setKcalPer(String(f.kcal));
    setQuantity('1');
  };

  const q = parseDecimal(quantity);
  const k = parseDecimal(kcalPer);
  const total = q !== null && k !== null ? entryKcal(q, k) : null;
  const showFields = mode === 'free' || food !== null;

  const save = async () => {
    if (!name.trim()) return setError('Informe o alimento.');
    if (k === null || k < 0) return setError('Informe as calorias por porção (número).');
    if (q === null || q <= 0) return setError('A quantidade deve ser maior que zero.');
    try {
      let foodId = entry?.foodId ?? food?.id;
      if (!entry && mode === 'free' && saveToCatalog) {
        foodId = (await saveFood({ name, portion: portion || '1 porção', kcal: k, verified })).id;
      }
      await saveMealEntry({ id: entry?.id, date, meal, foodId, name, portion: portion || '1 porção', quantity: q, kcalPerPortion: k });
      toast(entry ? 'Item atualizado' : 'Item adicionado', 'ok');
      onClose();
    } catch (err) {
      console.error(err);
      setError('Não foi possível salvar. Tente novamente.');
    }
  };

  const remove = async () => {
    if (!entry) return;
    const ok = await confirm({ title: `Remover "${entry.name}"?`, message: 'O item sai desta refeição.', confirmLabel: 'Remover', danger: true });
    if (!ok) return;
    await deleteMealEntry(entry.id);
    toast('Item removido');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Alimentação"
      title={entry ? 'Editar item' : 'Adicionar à refeição'}
      footer={
        <>
          {entry && (
            <Button variant="quiet" icon="trash" onClick={remove} className={styles.footLeft}>
              Remover
            </Button>
          )}
          <Button variant="quiet" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save} disabled={!showFields}>
            Salvar
          </Button>
        </>
      }
    >
      <SelectField label="Refeição" value={meal} onChange={(e) => setMeal(e.target.value as MealSlot)}>
        {MEALS.map((m) => (
          <option key={m.id} value={m.id}>
            {m.label}
          </option>
        ))}
      </SelectField>

      {!entry && (
        <Segmented
          label="Origem"
          value={mode}
          onChange={(v) => {
            setMode(v);
            setFood(null);
            setError('');
            if (v === 'free') {
              setName('');
              setPortion('');
              setKcalPer('');
            }
          }}
          options={[
            { value: 'catalog', label: 'Meus alimentos' },
            { value: 'free', label: 'Novo / avulso' },
          ]}
        />
      )}

      {!entry && mode === 'catalog' && !food && (
        <>
          <TextField label="Buscar alimento" placeholder="Digite o nome" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
          {activeFoods.length === 0 ? (
            <p className={styles.formNote}>Seu catálogo está vazio. Use “Novo / avulso” para cadastrar alimentos com as calorias que você conferir.</p>
          ) : (
            <ul className={styles.pickList}>
              {results.map((f) => (
                <li key={f.id}>
                  <button type="button" className={styles.pickItem} onClick={() => pickFood(f)}>
                    <span>
                      <span className={styles.entryName}>{f.name}</span>
                      <span className={styles.muted}> · {f.portion}</span>
                    </span>
                    <span className={styles.pickKcal}>
                      {formatNumber(f.kcal, 0)} kcal {!f.verified && <Tag tone="warn">a conferir</Tag>}
                    </span>
                  </button>
                </li>
              ))}
              {results.length === 0 && <li className={styles.muted}>Nenhum alimento encontrado.</li>}
            </ul>
          )}
        </>
      )}

      {showFields && (
        <>
          {food && (
            <p className={styles.formNote}>
              {food.name} · {food.portion} — {formatNumber(food.kcal, 0)} kcal por porção
              {!food.verified && ' (ainda não conferido)'}.{' '}
              <button type="button" className={styles.linkBtn} onClick={() => setFood(null)}>
                trocar
              </button>
            </p>
          )}
          {(mode === 'free' || entry) && (
            <FieldRow>
              <TextField label="Alimento" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus={mode === 'free' && !entry} />
              <TextField label="Porção" placeholder="Ex.: 1 fatia (30 g)" value={portion} onChange={(e) => setPortion(e.target.value)} maxLength={40} />
            </FieldRow>
          )}
          <FieldRow>
            <TextField
              label="kcal por porção"
              inputMode="decimal"
              value={kcalPer}
              onChange={(e) => setKcalPer(e.target.value)}
              hint={food ? 'Do seu catálogo — ajuste se necessário.' : 'Consulte o rótulo ou uma tabela confiável.'}
            />
            <TextField label="Quantidade de porções" inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} hint="Ex.: 0,5 · 1 · 1,5" autoFocus={Boolean(food)} />
          </FieldRow>
          <p className={styles.totalLine}>
            Total deste item: <strong className="numeric">{total !== null ? `${formatNumber(total, 0)} kcal` : '—'}</strong>
          </p>
          {!entry && mode === 'free' && (
            <>
              <Checkbox label="Salvar em Meus alimentos" hint="Para reutilizar depois sem digitar de novo." checked={saveToCatalog} onChange={(e) => setSaveToCatalog(e.target.checked)} />
              {saveToCatalog && (
                <Checkbox label="Conferi as calorias" hint="Marque quando o valor vier do rótulo, de uma tabela nutricional ou da nutricionista." checked={verified} onChange={(e) => setVerified(e.target.checked)} />
              )}
            </>
          )}
        </>
      )}
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}
