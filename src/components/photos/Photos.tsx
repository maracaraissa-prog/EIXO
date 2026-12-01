import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import type { PhotoRow } from '../../db/types';
import { usePhotoUrl } from '../../services/photos';
import styles from './Photos.module.css';

/** Fotos de um registro (ex.: um registro corporal, um álbum). */
export function useOwnerPhotos(ownerType: string, ownerId: string | undefined): PhotoRow[] | undefined {
  return useLiveQuery(
    async () => (ownerId ? (await db.photos.where('[ownerType+ownerId]').equals([ownerType, ownerId]).toArray()).sort((a, b) => a.createdAt.localeCompare(b.createdAt)) : []),
    [ownerType, ownerId],
  );
}

interface PhotoThumbProps {
  photo: PhotoRow;
  variant?: 'thumb' | 'full';
  alt?: string;
  className?: string;
  onClick?: () => void;
}

/** Miniatura (ou imagem completa) de uma foto guardada no dispositivo. */
export function PhotoThumb({ photo, variant = 'thumb', alt, className, onClick }: PhotoThumbProps) {
  const url = usePhotoUrl(photo, variant);
  const img = url ? (
    <img src={url} alt={alt ?? photo.caption ?? 'Fotografia'} className={styles.img} loading="lazy" draggable={false} />
  ) : (
    <span className={styles.placeholder} />
  );
  if (onClick) {
    return (
      <button type="button" className={`${styles.thumb} ${className ?? ''}`} onClick={onClick} aria-label={alt ?? 'Ver fotografia'}>
        {img}
      </button>
    );
  }
  return <span className={`${styles.thumb} ${className ?? ''}`}>{img}</span>;
}
