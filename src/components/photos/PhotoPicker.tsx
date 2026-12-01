import { useEffect, useMemo, useRef } from 'react';
import { Button, IconButton } from '../ui';
import styles from './Photos.module.css';

/**
 * Escolha de fotos antes de salvar (mostra prévias).
 * As fotos só são gravadas quando o formulário é salvo.
 */
export function PhotoPicker({
  files,
  onChange,
  label = 'Adicionar fotos',
}: {
  files: File[];
  onChange: (files: File[]) => void;
  label?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);

  return (
    <div className={styles.picker}>
      {files.length > 0 && (
        <div className={styles.pickerGrid}>
          {files.map((f, i) => (
            <div key={`${f.name}-${i}`} className={styles.pickerItem}>
              <img src={urls[i]} alt={f.name} className={styles.img} />
              <IconButton icon="close" label={`Remover ${f.name}`} onClick={() => onChange(files.filter((_, j) => j !== i))} className={styles.pickerRemove} />
            </div>
          ))}
        </div>
      )}
      <input
        ref={ref}
        type="file"
        accept="image/*"
        multiple
        className="visually-hidden"
        onChange={(e) => {
          onChange([...files, ...Array.from(e.target.files ?? [])]);
          e.target.value = '';
        }}
      />
      <Button size="sm" icon="plus" onClick={() => ref.current?.click()}>
        {label}
      </Button>
    </div>
  );
}
