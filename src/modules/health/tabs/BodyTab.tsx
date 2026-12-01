import { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  Button,
  Card,
  EmptyState,
  FieldRow,
  Grid,
  IconButton,
  Modal,
  SelectField,
  Stat,
  TextArea,
  TextField,
  useConfirm,
  useToast,
} from '../../../components/ui';
import { PhotoThumb, useOwnerPhotos } from '../../../components/photos/Photos';
import { db } from '../../../db/db';
import type { PhotoRow } from '../../../db/types';
import { dateBR, todayKey } from '../../../lib/dates';
import { formatNumber, numberToInput, parseDecimal } from '../../../lib/numbers';
import { deletePhotos, PhotoError, savePhoto } from '../../../services/photos';
import { bodyDiff } from '../calc';
import { BODY_PHOTO_OWNER, deleteBodyRecord, saveBodyRecord } from '../repo';
import { BODY_MEASURES, type BodyRecord, type MeasureId } from '../types';
import styles from '../health.module.css';

const signed = (v: number, unit: string) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${formatNumber(Math.abs(v), 1)} ${unit}`;
type TipProps = { active?: boolean; payload?: readonly { payload?: unknown }[] };

export function BodyTab() {
  const records = useLiveQuery(() => db.healthBody.orderBy('date').toArray(), []);
  const [form, setForm] = useState<{ open: boolean; record: BodyRecord | null }>({ open: false, record: null });
  const [cmpA, setCmpA] = useState('');
  const [cmpB, setCmpB] = useState('');
  const [viewer, setViewer] = useState<PhotoRow | null>(null);

  const weights = useMemo(() => (records ?? []).filter((r) => r.weightKg !== undefined).map((r) => ({ date: r.date, value: r.weightKg! })), [records]);
  const fats = useMemo(() => (records ?? []).filter((r) => r.bodyFatPct !== undefined).map((r) => ({ date: r.date, value: r.bodyFatPct! })), [records]);

  if (!records) return null;

  const newBtn = (
    <Button variant="primary" icon="plus" onClick={() => setForm({ open: true, record: null })}>
      Novo registro
    </Button>
  );

  if (records.length === 0) {
    return (
      <>
        <Card tone="flat">
          <EmptyState
            title="Comece seu acompanhamento"
            text="Registre peso, percentual de gordura, medidas e, se quiser, fotos. Com dois ou mais registros, aparecem gráficos e comparações."
            action={newBtn}
          />
        </Card>
        <BodyForm open={form.open} record={form.record} onClose={() => setForm({ open: false, record: null })} />
      </>
    );
  }

  const lastW = weights[weights.length - 1];
  const prevW = weights[weights.length - 2];
  const firstW = weights[0];
  const lastF = fats[fats.length - 1];
  const prevF = fats[fats.length - 2];
  const desc = [...records].reverse();
  const a = records.find((r) => r.id === cmpA) ?? records[0];
  const b = records.find((r) => r.id === cmpB) ?? records[records.length - 1];

  return (
    <div className={styles.stack}>
      <div className={styles.toolbar}>
        <p className={styles.muted}>Último registro em {dateBR(records[records.length - 1].date)}.</p>
        {newBtn}
      </div>

      <div className={styles.stats}>
        <Stat
          label="Peso atual"
          value={lastW ? `${formatNumber(lastW.value, 1)} kg` : '—'}
          sub={prevW ? `${signed(lastW.value - prevW.value, 'kg')} desde o registro anterior` : undefined}
        />
        <Stat label="Desde o início" value={lastW && firstW && weights.length > 1 ? signed(lastW.value - firstW.value, 'kg') : '—'} sub={firstW ? `Primeiro registro: ${dateBR(firstW.date)}` : undefined} />
        <Stat
          label="Gordura corporal"
          value={lastF ? `${formatNumber(lastF.value, 1)}%` : '—'}
          sub={prevF ? `${signed(lastF.value - prevF.value, 'p.p.')} desde o anterior` : undefined}
        />
      </div>

      {(weights.length > 1 || fats.length > 1) && (
        <Grid min={320}>
          {weights.length > 1 && <MetricChart title="Peso" unit="kg" data={weights} />}
          {fats.length > 1 && <MetricChart title="Gordura corporal" unit="%" data={fats} />}
        </Grid>
      )}

      {records.length > 1 && (
        <Card title="Comparar datas" eyebrow="Evolução">
          <FieldRow>
            <SelectField label="De" value={a.id} onChange={(e) => setCmpA(e.target.value)}>
              {records.map((r) => (
                <option key={r.id} value={r.id}>
                  {dateBR(r.date)}
                </option>
              ))}
            </SelectField>
            <SelectField label="Até" value={b.id} onChange={(e) => setCmpB(e.target.value)}>
              {records.map((r) => (
                <option key={r.id} value={r.id}>
                  {dateBR(r.date)}
                </option>
              ))}
            </SelectField>
          </FieldRow>
          <Comparison a={a} b={b} onPhoto={setViewer} />
        </Card>
      )}

      <Card title="Registros">
        <ul className={styles.entryList}>
          {desc.map((r) => (
            <RecordRow key={r.id} record={r} onEdit={() => setForm({ open: true, record: r })} onPhoto={setViewer} />
          ))}
        </ul>
      </Card>

      <BodyForm open={form.open} record={form.record} onClose={() => setForm({ open: false, record: null })} />
      <Modal open={viewer !== null} onClose={() => setViewer(null)} title="Fotografia" size="lg" footer={<Button onClick={() => setViewer(null)}>Fechar</Button>}>
        {viewer && <PhotoThumb photo={viewer} variant="full" className={styles.viewerImg} />}
      </Modal>
    </div>
  );
}

function MetricChart({ title, unit, data }: { title: string; unit: string; data: { date: string; value: number }[] }) {
  const tip = ({ active, payload }: TipProps) => {
    if (!active || !payload?.length) return null;
    const p = payload[0].payload as { date: string; value: number };
    return (
      <div className={styles.tooltip}>
        <p className={styles.tooltipTitle}>{dateBR(p.date)}</p>
        <p>
          <strong className="numeric">
            {formatNumber(p.value, 1)} {unit}
          </strong>
        </p>
      </div>
    );
  };
  const values = data.map((d) => d.value);
  const pad = Math.max((Math.max(...values) - Math.min(...values)) * 0.2, 1);
  const last = data[data.length - 1];
  return (
    <Card title={title} eyebrow={`${data.length} registros`}>
      <div role="img" aria-label={`Gráfico de ${title.toLowerCase()}`}>
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={data} margin={{ top: 12, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis dataKey="date" tickFormatter={(d: string) => dateBR(d).slice(0, 5)} tick={{ fontSize: 11, fill: '#8b7d72' }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
            <YAxis
              domain={[Math.floor(Math.min(...values) - pad), Math.ceil(Math.max(...values) + pad)]}
              tick={{ fontSize: 11, fill: '#8b7d72' }}
              axisLine={false}
              tickLine={false}
              width={36}
            />
            <Tooltip content={(p) => tip(p as unknown as TipProps)} cursor={{ stroke: '#b3a79c', strokeWidth: 1 }} />
            <Line type="monotone" dataKey="value" stroke="var(--chart-line)" strokeWidth={2} dot={{ r: 4, fill: 'var(--chart-line)', stroke: '#fcfaf5', strokeWidth: 2 }} activeDot={{ r: 5 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className={styles.muted}>
        Último: <strong className="numeric">{formatNumber(last.value, 1)} {unit}</strong> em {dateBR(last.date)}
      </p>
    </Card>
  );
}

function Comparison({ a, b, onPhoto }: { a: BodyRecord; b: BodyRecord; onPhoto: (p: PhotoRow) => void }) {
  const diff = bodyDiff(a, b);
  const photosA = useOwnerPhotos(BODY_PHOTO_OWNER, a.id);
  const photosB = useOwnerPhotos(BODY_PHOTO_OWNER, b.id);
  const rows: { label: string; a?: number; b?: number; d?: number; unit: string }[] = [
    { label: 'Peso', a: a.weightKg, b: b.weightKg, d: diff.weightKg, unit: 'kg' },
    { label: 'Gordura', a: a.bodyFatPct, b: b.bodyFatPct, d: diff.bodyFatPct, unit: '%' },
    ...BODY_MEASURES.map((m) => ({ label: m.label, a: a.measures[m.id], b: b.measures[m.id], d: diff[m.id], unit: 'cm' })),
  ].filter((r) => r.a !== undefined || r.b !== undefined);

  return (
    <>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Medida</th>
            <th>{dateBR(a.date)}</th>
            <th>{dateBR(b.date)}</th>
            <th>Diferença</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <td>{r.label}</td>
              <td className="numeric">{r.a !== undefined ? `${formatNumber(r.a, 1)} ${r.unit}` : '—'}</td>
              <td className="numeric">{r.b !== undefined ? `${formatNumber(r.b, 1)} ${r.unit}` : '—'}</td>
              <td className="numeric">{r.d !== undefined ? signed(r.d, r.unit === '%' ? 'p.p.' : r.unit) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {((photosA?.length ?? 0) > 0 || (photosB?.length ?? 0) > 0) && (
        <div className={styles.compareFotos}>
          {[
            { d: a.date, list: photosA },
            { d: b.date, list: photosB },
          ].map((col) => (
            <div key={col.d}>
              <p className="eyebrow">{dateBR(col.d)}</p>
              <div className={styles.photoGrid}>
                {(col.list ?? []).map((p) => (
                  <PhotoThumb key={p.id} photo={p} onClick={() => onPhoto(p)} />
                ))}
                {!col.list?.length && <p className={styles.muted}>Sem fotos.</p>}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function RecordRow({ record, onEdit, onPhoto }: { record: BodyRecord; onEdit: () => void; onPhoto: (p: PhotoRow) => void }) {
  const photos = useOwnerPhotos(BODY_PHOTO_OWNER, record.id);
  const measures = BODY_MEASURES.filter((m) => record.measures[m.id] !== undefined).map((m) => `${m.label} ${formatNumber(record.measures[m.id]!, 1)} cm`);
  return (
    <li className={styles.recordRow}>
      <button type="button" className={styles.entry} onClick={onEdit}>
        <span className={styles.entryText}>
          <span className={styles.entryName}>{dateBR(record.date)}</span>
          <span className={styles.muted}>
            {[record.weightKg !== undefined ? `${formatNumber(record.weightKg, 1)} kg` : null, record.bodyFatPct !== undefined ? `${formatNumber(record.bodyFatPct, 1)}% gordura` : null]
              .filter(Boolean)
              .join(' · ') || 'Sem peso registrado'}
          </span>
          {measures.length > 0 && <span className={styles.exList}>{measures.join(' · ')}</span>}
          {record.notes && <span className={styles.noteText}>{record.notes}</span>}
        </span>
      </button>
      {photos && photos.length > 0 && (
        <div className={styles.photoStrip}>
          {photos.map((p) => (
            <PhotoThumb key={p.id} photo={p} onClick={() => onPhoto(p)} />
          ))}
        </div>
      )}
    </li>
  );
}

/* ------------------------------ Formulário ------------------------------ */

function BodyForm({ open, record, onClose }: { open: boolean; record: BodyRecord | null; onClose: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const fileRef = useRef<HTMLInputElement>(null);
  const existingPhotos = useOwnerPhotos(BODY_PHOTO_OWNER, record?.id);
  const [key, setKey] = useState('');
  const [date, setDate] = useState(todayKey());
  const [weight, setWeight] = useState('');
  const [fat, setFat] = useState('');
  const [measures, setMeasures] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [removeIds, setRemoveIds] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const k = open ? (record?.id ?? 'novo') : '';
  if (k !== key) {
    setKey(k);
    setDate(record?.date ?? todayKey());
    setWeight(numberToInput(record?.weightKg));
    setFat(numberToInput(record?.bodyFatPct));
    setMeasures(Object.fromEntries(Object.entries(record?.measures ?? {}).map(([id, v]) => [id, numberToInput(v)])));
    setNotes(record?.notes ?? '');
    setNewFiles([]);
    setRemoveIds([]);
    setError('');
    setSaving(false);
  }

  const save = async () => {
    const w = weight.trim() ? parseDecimal(weight) : undefined;
    const f = fat.trim() ? parseDecimal(fat) : undefined;
    if (w === null || (w !== undefined && (w < 20 || w > 400))) return setError('Peso inválido (em kg).');
    if (f === null || (f !== undefined && (f < 1 || f > 75))) return setError('Percentual de gordura inválido.');
    const m: Partial<Record<MeasureId, number>> = {};
    for (const [id, v] of Object.entries(measures)) {
      if (!v.trim()) continue;
      const n = parseDecimal(v);
      if (n === null || n <= 0 || n > 300) return setError('Confira as medidas (em centímetros).');
      m[id as MeasureId] = n;
    }
    if (w === undefined && f === undefined && Object.keys(m).length === 0 && newFiles.length === 0 && !(existingPhotos?.length)) {
      return setError('Preencha ao menos um dado ou adicione uma foto.');
    }

    setSaving(true);
    try {
      const id = await saveBodyRecord({ id: record?.id, date, weightKg: w, bodyFatPct: f, measures: m, notes });
      if (removeIds.length) await deletePhotos(removeIds);
      const failed: string[] = [];
      for (const file of newFiles) {
        try {
          await savePhoto({ file, ownerType: BODY_PHOTO_OWNER, ownerId: id, takenAt: date });
        } catch (err) {
          failed.push(err instanceof PhotoError ? err.message : file.name);
        }
      }
      if (failed.length) toast(`Registro salvo, mas ${failed.length} foto(s) não foram guardadas: ${failed[0]}`, 'danger');
      else toast(record ? 'Registro atualizado' : 'Registro salvo', 'ok');
      onClose();
    } catch (err) {
      console.error(err);
      setError('Não foi possível salvar. Tente novamente.');
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!record) return;
    const ok = await confirm({
      title: `Excluir o registro de ${dateBR(record.date)}?`,
      message: 'Os dados e as fotos deste registro serão apagados. Esta ação não pode ser desfeita.',
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (!ok) return;
    await deleteBodyRecord(record.id);
    toast('Registro excluído');
    onClose();
  };

  const keptPhotos = (existingPhotos ?? []).filter((p) => !removeIds.includes(p.id));

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Evolução corporal"
      title={record ? 'Editar registro' : 'Novo registro'}
      size="lg"
      footer={
        <>
          {record && (
            <Button variant="quiet" icon="trash" onClick={remove} className={styles.footLeft}>
              Excluir
            </Button>
          )}
          <Button variant="quiet" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save} disabled={saving}>
            {saving ? 'Salvando…' : 'Salvar'}
          </Button>
        </>
      }
    >
      <FieldRow>
        <TextField label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <TextField label="Peso (kg)" inputMode="decimal" placeholder="Ex.: 68,5" value={weight} onChange={(e) => setWeight(e.target.value)} />
        <TextField label="Gordura corporal (%)" inputMode="decimal" value={fat} onChange={(e) => setFat(e.target.value)} />
      </FieldRow>

      <div>
        <p className="eyebrow">Medidas (cm) — preencha só as que quiser</p>
        <div className={styles.measureGrid}>
          {BODY_MEASURES.map((m) => (
            <TextField key={m.id} label={m.label} inputMode="decimal" value={measures[m.id] ?? ''} onChange={(e) => setMeasures({ ...measures, [m.id]: e.target.value })} />
          ))}
        </div>
      </div>

      <div>
        <p className="eyebrow">Fotografias (opcional)</p>
        <p className={styles.muted}>Ficam guardadas só neste dispositivo, otimizadas para ocupar pouco espaço.</p>
        <div className={styles.photoStrip}>
          {keptPhotos.map((p) => (
            <div key={p.id} className={styles.photoEdit}>
              <PhotoThumb photo={p} />
              <IconButton icon="close" label="Remover foto" onClick={() => setRemoveIds((ids) => [...ids, p.id])} />
            </div>
          ))}
          {newFiles.map((f, i) => (
            <div key={`${f.name}-${i}`} className={styles.photoEdit}>
              <span className={styles.newPhoto}>{f.name}</span>
              <IconButton icon="close" label="Remover foto" onClick={() => setNewFiles((l) => l.filter((_, j) => j !== i))} />
            </div>
          ))}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          className="visually-hidden"
          onChange={(e) => {
            setNewFiles((l) => [...l, ...Array.from(e.target.files ?? [])]);
            e.target.value = '';
          }}
        />
        <Button size="sm" icon="plus" onClick={() => fileRef.current?.click()}>
          Adicionar fotos
        </Button>
      </div>

      <TextArea label="Observações" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}
