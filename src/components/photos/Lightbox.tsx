import { useEffect, useState } from 'react';
import type { PhotoRow } from '../../db/types';
import { dateBR } from '../../lib/dates';
import { formatBytes } from '../../lib/format';
import { updatePhoto } from '../../services/photos';
import { Button, IconButton, Modal, TextField } from '../ui';
import { PhotoThumb } from './Photos';
import styles from './Photos.module.css';

interface LightboxProps {
  photos: PhotoRow[];
  index: number | null;
  onIndex: (i: number | null) => void;
  /** Permite editar legenda e data. */
  editable?: boolean;
  onDelete?: (p: PhotoRow) => void;
  extraActions?: (p: PhotoRow) => React.ReactNode;
}

/** Visualizador de fotos em tela cheia, com navegação e legenda. */
export function Lightbox({ photos, index, onIndex, editable, onDelete, extraActions }: LightboxProps) {
  const photo = index !== null ? photos[index] : undefined;
  const [caption, setCaption] = useState('');
  const [takenAt, setTakenAt] = useState('');

  useEffect(() => {
    setCaption(photo?.caption ?? '');
    setTakenAt(photo?.takenAt ?? '');
  }, [photo?.id, photo?.caption, photo?.takenAt]);

  useEffect(() => {
    if (index === null) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'ArrowRight' && index < photos.length - 1) onIndex(index + 1);
      if (e.key === 'ArrowLeft' && index > 0) onIndex(index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, photos.length, onIndex]);

  const saveMeta = async () => {
    if (!photo) return;
    const c = caption.trim() || undefined;
    const t = takenAt || undefined;
    if (c !== photo.caption || t !== photo.takenAt) await updatePhoto(photo.id, { caption: c, takenAt: t });
  };

  return (
    <Modal
      open={photo !== undefined}
      onClose={() => {
        saveMeta();
        onIndex(null);
      }}
      title={photo?.caption || 'Fotografia'}
      eyebrow={index !== null ? `${index + 1} de ${photos.length}` : undefined}
      size="lg"
      footer={
        photo && (
          <>
            {onDelete && (
              <Button variant="quiet" icon="trash" onClick={() => onDelete(photo)}>
                Excluir
              </Button>
            )}
            {extraActions?.(photo)}
            <span className={styles.lbSpacer} />
            <IconButton
              icon="chevronLeft"
              label="Foto anterior"
              disabled={index === 0}
              onClick={() => {
                saveMeta();
                onIndex(index! - 1);
              }}
            />
            <IconButton
              icon="chevronRight"
              label="Próxima foto"
              disabled={index === photos.length - 1}
              onClick={() => {
                saveMeta();
                onIndex(index! + 1);
              }}
            />
          </>
        )
      }
    >
      {photo && (
        <>
          <PhotoThumb photo={photo} variant="full" className={styles.lbImage} />
          {editable ? (
            <div className={styles.lbMeta}>
              <TextField label="Legenda" value={caption} onChange={(e) => setCaption(e.target.value)} onBlur={saveMeta} maxLength={200} />
              <TextField label="Data da foto" type="date" value={takenAt} onChange={(e) => setTakenAt(e.target.value)} onBlur={saveMeta} />
            </div>
          ) : (
            photo.caption && <p className={styles.lbCaption}>{photo.caption}</p>
          )}
          <p className={styles.lbInfo}>
            {photo.takenAt ? `${dateBR(photo.takenAt)} · ` : ''}
            {photo.width}×{photo.height} · {formatBytes(photo.bytes)}
          </p>
        </>
      )}
    </Modal>
  );
}
