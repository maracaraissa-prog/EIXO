import { useState } from 'react';
import { Button, Modal, TextField, useToast } from '../../components/ui';
import { dateBR, type DateKey } from '../../lib/dates';
import { formatNumber, parseDecimal } from '../../lib/numbers';
import { setCalorieGoal, useGoals } from './repo';
import styles from './health.module.css';

/** Meta diária de calorias — vale a partir da data escolhida; dias anteriores mantêm a meta da época. */
export function GoalForm({ open, date, current, onClose }: { open: boolean; date: DateKey; current: number | null; onClose: () => void }) {
  const goals = useGoals();
  const toast = useToast();
  const [value, setValue] = useState('');
  const [from, setFrom] = useState(date);
  const [error, setError] = useState('');
  const [wasOpen, setWasOpen] = useState(false);

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setValue(current ? String(current) : '');
      setFrom(date);
      setError('');
    }
  }

  const save = async () => {
    const v = parseDecimal(value);
    if (v === null || v < 300 || v > 10000) return setError('Informe uma meta entre 300 e 10.000 kcal.');
    if (!from) return setError('Informe a data de início.');
    await setCalorieGoal(v, from);
    toast('Meta diária salva', 'ok');
    onClose();
  };

  const history = [...(goals ?? [])].sort((a, b) => b.from.localeCompare(a.from));

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Alimentação"
      title="Meta diária de calorias"
      size="sm"
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save}>
            Salvar
          </Button>
        </>
      }
    >
      <TextField label="Meta (kcal por dia)" inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
      <TextField label="Vale a partir de" type="date" value={from} onChange={(e) => setFrom(e.target.value)} hint="Os dias anteriores continuam comparados com a meta que valia na época." />
      {error && <p className={styles.errorText}>{error}</p>}
      {history.length > 0 && (
        <div>
          <p className="eyebrow">Histórico de metas</p>
          <ul className={styles.simpleList}>
            {history.map((g) => (
              <li key={g.id}>
                <span>desde {dateBR(g.from)}</span>
                <span className="numeric">{formatNumber(g.kcal, 0)} kcal</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}
