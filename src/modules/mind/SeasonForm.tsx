import { useState } from 'react';
import { Button, FieldRow, Modal, TextArea, TextField, useToast } from '../../components/ui';
import { addDays, dateBR, todayKey } from '../../lib/dates';
import { startSeason, updateSeason } from './repo';
import { SEASON_FIELDS, type Season } from './types';
import styles from './mind.module.css';

type TextKey = 'feeling' | 'happening' | 'priorities' | 'objectives' | 'toConquer' | 'toChange' | 'toLeaveBehind';

/** Criar uma nova temporada ou editar a atual. */
export function SeasonForm({
  open,
  season,
  activeSeason,
  onClose,
}: {
  open: boolean;
  season: Season | null;
  /** Temporada ativa (para avisar que será encerrada ao começar outra). */
  activeSeason?: Season | null;
  onClose: () => void;
}) {
  const toast = useToast();
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState(todayKey());
  const [texts, setTexts] = useState<Record<TextKey, string>>({} as Record<TextKey, string>);
  const [habits, setHabits] = useState('');
  const [letter, setLetter] = useState('');
  const [letterOpenOn, setLetterOpenOn] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const k = open ? (season?.id ?? 'nova') : '';
  if (k !== key) {
    setKey(k);
    setName(season?.name ?? '');
    setStartDate(season?.startDate ?? todayKey());
    setTexts(Object.fromEntries(SEASON_FIELDS.map((f) => [f.key, (season?.[f.key] as string) ?? ''])) as Record<TextKey, string>);
    setHabits((season?.habits ?? []).join('\n'));
    setLetter(season?.letter ?? '');
    setLetterOpenOn(season?.letterOpenOn ?? '');
    setError('');
    setSaving(false);
  }

  const save = async () => {
    if (!name.trim()) return setError('Dê um nome a esta temporada.');
    if (!startDate) return setError('Informe a data de início.');
    if (!season && activeSeason && startDate <= activeSeason.startDate) {
      return setError(`A nova temporada precisa começar depois de ${dateBR(activeSeason.startDate)}, início da atual.`);
    }
    setSaving(true);
    const data = {
      name,
      startDate,
      ...texts,
      habits: habits.split('\n'),
      letter,
      letterOpenOn: letterOpenOn || undefined,
    };
    try {
      if (season) {
        await updateSeason(season.id, data);
        toast('Temporada atualizada', 'ok');
      } else {
        await startSeason(data);
        toast('Nova temporada iniciada', 'ok');
      }
      onClose();
    } catch (err) {
      console.error(err);
      setError('Não foi possível salvar. Tente novamente.');
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Minha temporada"
      title={season ? 'Editar temporada' : 'Nova temporada'}
      size="lg"
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save} disabled={saving}>
            {saving ? 'Salvando…' : season ? 'Salvar' : 'Começar temporada'}
          </Button>
        </>
      }
    >
      {!season && activeSeason && (
        <p className={styles.formNote}>
          A temporada atual, <strong>{activeSeason.name}</strong>, será encerrada em {dateBR(addDays(startDate || todayKey(), -1))} e
          ficará guardada no histórico, com tudo o que foi escrito.
        </p>
      )}
      <FieldRow>
        <TextField label="Nome da temporada" placeholder="Ex.: Raízes, Recomeço, Florescer" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoFocus={!season} />
        <TextField label="Data de início" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
      </FieldRow>

      <p className={styles.formHint}>Escreva com calma — tudo é opcional e pode ser completado depois.</p>

      {SEASON_FIELDS.map((f) => (
        <TextArea
          key={f.key}
          label={f.label}
          placeholder={f.prompt}
          rows={3}
          value={texts[f.key as TextKey] ?? ''}
          onChange={(e) => setTexts({ ...texts, [f.key]: e.target.value })}
        />
      ))}

      <TextArea label="Hábitos que quero desenvolver" placeholder={'Um por linha\nEx.: Caminhar pela manhã'} rows={4} value={habits} onChange={(e) => setHabits(e.target.value)} hint="Um hábito por linha." />

      <TextArea label="Carta para minha versão futura" rows={6} value={letter} onChange={(e) => setLetter(e.target.value)} placeholder="Querida eu do futuro…" />
      <TextField
        label="Lacrar a carta até (opcional)"
        type="date"
        value={letterOpenOn}
        onChange={(e) => setLetterOpenOn(e.target.value)}
        hint="Até essa data, a carta fica fechada — você pode abri-la antes, se quiser."
      />
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}
