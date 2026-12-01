import { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, EmptyState, FieldRow, Icon, Modal, PageHeader, ProgressBar, Segmented, TextArea, TextField, useConfirm, useToast } from '../../components/ui';
import { PhotoThumb, useOwnerPhotos } from '../../components/photos/Photos';
import { Lightbox } from '../../components/photos/Lightbox';
import { sectionNumber } from '../../app/sections';
import { db } from '../../db/db';
import type { PhotoRow } from '../../db/types';
import { dateBR, monthLabel, todayKey } from '../../lib/dates';
import { formatBytes } from '../../lib/format';
import { getStorageInfo } from '../../services/storage';
import { groupByMonth } from './calc';
import { addAlbumPhotos, deleteAlbum, deleteAlbumPhoto, saveAlbum, setCover } from './repo';
import { MEMORY_PHOTO_OWNER, type Album } from './types';
import styles from './memories.module.css';

type View = 'albuns' | 'mosaico' | 'linha';

export function MemoriesPage() {
  const [params, setParams] = useSearchParams();
  const view = (['albuns', 'mosaico', 'linha'].includes(params.get('vista') ?? '') ? params.get('vista') : 'albuns') as View;
  const albumId = params.get('album');
  const albums = useLiveQuery(() => db.albums.toArray(), []);
  const [form, setForm] = useState<{ open: boolean; album: Album | null }>({ open: false, album: null });

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) (v === null ? next.delete(k) : next.set(k, v));
    setParams(next);
  };

  const album = albums?.find((a) => a.id === albumId);

  return (
    <>
      <PageHeader
        eyebrow={`Área ${sectionNumber('memories')}`}
        title="Memórias"
        subtitle="Photodumps de cada fase."
        actions={
          <Button variant="primary" icon="plus" onClick={() => setForm({ open: true, album: null })}>
            Novo álbum
          </Button>
        }
      />

      {albums && album ? (
        <AlbumDetail album={album} onBack={() => set({ album: null })} onEdit={() => setForm({ open: true, album })} />
      ) : albums ? (
        <>
          <StorageStrip />
          {albums.length > 0 && (
            <div className={styles.viewBar}>
              <Segmented
                label="Visualização"
                value={view}
                onChange={(v) => set({ vista: v === 'albuns' ? null : v })}
                options={[
                  { value: 'albuns', label: 'Álbuns' },
                  { value: 'mosaico', label: 'Mosaico' },
                  { value: 'linha', label: 'Linha do tempo' },
                ]}
              />
            </div>
          )}
          {albums.length === 0 ? (
            <Card tone="flat">
              <EmptyState
                title="Nenhuma memória guardada ainda"
                text="Crie um álbum para um dia, uma viagem ou uma fase, e adicione quantas fotos quiser. Tudo fica guardado só neste dispositivo."
                action={
                  <Button icon="plus" onClick={() => setForm({ open: true, album: null })}>
                    Criar primeiro álbum
                  </Button>
                }
              />
            </Card>
          ) : view === 'albuns' ? (
            <AlbumsView albums={albums} onOpen={(id) => set({ album: id })} />
          ) : view === 'mosaico' ? (
            <MosaicView albums={albums} onOpenAlbum={(id) => set({ album: id })} />
          ) : (
            <TimelineView albums={albums} onOpen={(id) => set({ album: id })} />
          )}
        </>
      ) : null}

      <AlbumForm
        open={form.open}
        album={form.album}
        onClose={(createdId) => {
          setForm({ open: false, album: null });
          if (createdId) set({ album: createdId });
        }}
      />
    </>
  );
}

/* ------------------------------ Espaço ------------------------------ */

function StorageStrip() {
  const count = useLiveQuery(() => db.photos.where('ownerType').equals(MEMORY_PHOTO_OWNER).count(), []);
  const bytes = useLiveQuery(async () => {
    let b = 0;
    await db.photos.where('ownerType').equals(MEMORY_PHOTO_OWNER).each((p) => (b += p.bytes));
    return b;
  }, [count]);
  const info = useLiveQuery(() => getStorageInfo(), [count]);
  if (!count || bytes === undefined) return null;
  const low = info?.supported && info.free < 200 * 1024 * 1024;
  return (
    <p className={`${styles.storage} ${low ? styles.storageLow : ''}`}>
      <Icon name="shield" size={14} />
      {count} {count === 1 ? 'foto' : 'fotos'} · {formatBytes(bytes)}
      {info?.supported && ` · ${formatBytes(info.free)} livres para o EIXO`}
      {low && ' — espaço ficando curto: faça um backup completo e considere liberar espaço.'}
    </p>
  );
}

/* ------------------------------ Visões ------------------------------ */

function useAlbumPhotos() {
  return useLiveQuery(async () => {
    const map = new Map<string, PhotoRow[]>();
    await db.photos
      .where('ownerType')
      .equals(MEMORY_PHOTO_OWNER)
      .each((p) => map.set(p.ownerId, [...(map.get(p.ownerId) ?? []), p]));
    for (const list of map.values()) list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return map;
  }, []);
}

function AlbumCard({ album, photos, onOpen }: { album: Album; photos: PhotoRow[]; onOpen: () => void }) {
  const cover = photos.find((p) => p.id === album.coverPhotoId) ?? photos[0];
  return (
    <button type="button" className={styles.albumCard} onClick={onOpen}>
      <span className={styles.cover}>{cover ? <PhotoThumb photo={cover} alt={album.title} /> : <span className={styles.noCover}>sem fotos</span>}</span>
      <span className={styles.albumTitle}>{album.title}</span>
      <span className={styles.albumMeta}>
        {dateBR(album.date)}
        {album.endDate ? ` – ${dateBR(album.endDate)}` : ''}
        {album.location ? ` · ${album.location}` : ''} · {photos.length} {photos.length === 1 ? 'foto' : 'fotos'}
      </span>
    </button>
  );
}

function AlbumsView({ albums, onOpen }: { albums: Album[]; onOpen: (id: string) => void }) {
  const photos = useAlbumPhotos();
  if (!photos) return null;
  return (
    <div className={styles.stack}>
      {groupByMonth(albums).map((g) => (
        <section key={g.month}>
          <h2 className={styles.monthTitle}>{monthLabel(g.month)}</h2>
          <div className={styles.albumGrid}>
            {g.items.map((a) => (
              <AlbumCard key={a.id} album={a} photos={photos.get(a.id) ?? []} onOpen={() => onOpen(a.id)} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function MosaicView({ albums, onOpenAlbum }: { albums: Album[]; onOpenAlbum: (id: string) => void }) {
  const photos = useAlbumPhotos();
  const [viewer, setViewer] = useState<number | null>(null);
  const albumMap = useMemo(() => new Map(albums.map((a) => [a.id, a])), [albums]);
  const all = useMemo(() => {
    const list: (PhotoRow & { date: string })[] = [];
    for (const [albumId, ps] of photos ?? []) {
      const a = albumMap.get(albumId);
      if (!a) continue;
      for (const p of ps) list.push({ ...p, date: p.takenAt ?? a.date });
    }
    return list.sort((x, y) => y.date.localeCompare(x.date) || x.createdAt.localeCompare(y.createdAt));
  }, [photos, albumMap]);

  if (!photos) return null;
  if (!all.length) return <p className={styles.muted}>Os álbuns ainda não têm fotos.</p>;
  const groups = groupByMonth(all);
  let offset = 0;

  return (
    <div className={styles.stack}>
      {groups.map((g) => {
        const start = offset;
        offset += g.items.length;
        return (
          <section key={g.month}>
            <h2 className={styles.monthTitle}>{monthLabel(g.month)}</h2>
            <div className={styles.masonry}>
              {g.items.map((p, i) => (
                <PhotoThumb key={p.id} photo={p} className={styles.masonryItem} onClick={() => setViewer(start + i)} alt={p.caption ?? albumMap.get(p.ownerId)?.title} />
              ))}
            </div>
          </section>
        );
      })}
      <Lightbox
        photos={all}
        index={viewer}
        onIndex={setViewer}
        extraActions={(p) => (
          <Button size="sm" variant="quiet" onClick={() => onOpenAlbum(p.ownerId)}>
            Abrir álbum “{albumMap.get(p.ownerId)?.title}”
          </Button>
        )}
      />
    </div>
  );
}

function TimelineView({ albums, onOpen }: { albums: Album[]; onOpen: (id: string) => void }) {
  const photos = useAlbumPhotos();
  if (!photos) return null;
  const byYear = new Map<string, ReturnType<typeof groupByMonth<Album>>>();
  for (const g of groupByMonth(albums)) {
    const y = g.month.slice(0, 4);
    byYear.set(y, [...(byYear.get(y) ?? []), g]);
  }
  return (
    <div className={styles.timeline}>
      {[...byYear.entries()].map(([year, months]) => (
        <section key={year} className={styles.year}>
          <h2 className={styles.yearTitle}>{year}</h2>
          {months.map((g) => (
            <div key={g.month} className={styles.tlMonth}>
              <h3 className={styles.tlMonthTitle}>{monthLabel(g.month).split(' de ')[0]}</h3>
              <ul className={styles.tlList}>
                {g.items.map((a) => {
                  const ps = photos.get(a.id) ?? [];
                  return (
                    <li key={a.id}>
                      <button type="button" className={styles.tlItem} onClick={() => onOpen(a.id)}>
                        <span className={styles.tlText}>
                          <span className={styles.albumTitle}>{a.title}</span>
                          <span className={styles.albumMeta}>
                            {dateBR(a.date)}
                            {a.location ? ` · ${a.location}` : ''} · {ps.length} {ps.length === 1 ? 'foto' : 'fotos'}
                          </span>
                        </span>
                        <span className={styles.tlStrip}>
                          {ps.slice(0, 4).map((p) => (
                            <PhotoThumb key={p.id} photo={p} />
                          ))}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

/* ------------------------------ Álbum ------------------------------ */

function AlbumDetail({ album, onBack, onEdit }: { album: Album; onBack: () => void; onEdit: () => void }) {
  const photos = useOwnerPhotos(MEMORY_PHOTO_OWNER, album.id);
  const toast = useToast();
  const confirm = useConfirm();
  const fileRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [viewer, setViewer] = useState<number | null>(null);

  const upload = async (files: File[]) => {
    if (!files.length) return;
    const info = await getStorageInfo();
    const estimate = files.length * 600 * 1024;
    if (info.supported && info.free - estimate < 25 * 1024 * 1024) {
      const ok = await confirm({
        title: 'Pouco espaço disponível',
        message: `Restam cerca de ${formatBytes(info.free)} para o EIXO. Algumas fotos podem não ser guardadas. Deseja continuar?`,
        confirmLabel: 'Continuar',
      });
      if (!ok) return;
    }
    setProgress({ done: 0, total: files.length });
    const res = await addAlbumPhotos(album, files, (done, total) => setProgress({ done, total }));
    setProgress(null);
    if (res.failed.length) toast(`${res.saved.length} guardadas, ${res.failed.length} com problema: ${res.failed[0]}`, 'danger');
    else toast(`${res.saved.length} ${res.saved.length === 1 ? 'foto guardada' : 'fotos guardadas'}`, 'ok');
  };

  const removeAlbum = async () => {
    const ok = await confirm({
      title: `Excluir o álbum “${album.title}”?`,
      message: `O álbum e suas ${photos?.length ?? 0} fotos serão apagados deste dispositivo. Esta ação não pode ser desfeita — se quiser guardá-las, faça antes um backup completo.`,
      confirmLabel: 'Excluir álbum e fotos',
      danger: true,
    });
    if (!ok) return;
    await deleteAlbum(album.id);
    toast('Álbum excluído');
    onBack();
  };

  const removePhoto = async (p: PhotoRow) => {
    const ok = await confirm({ title: 'Excluir esta foto?', message: 'Ela será apagada deste dispositivo.', confirmLabel: 'Excluir', danger: true });
    if (!ok) return;
    await deleteAlbumPhoto(album, p.id);
    if (photos && viewer !== null) setViewer(photos.length > 1 ? Math.min(viewer, photos.length - 2) : null);
  };

  const bytes = (photos ?? []).reduce((a, p) => a + p.bytes, 0);

  return (
    <div className={styles.stack}>
      <button type="button" className={styles.back} onClick={onBack}>
        <Icon name="chevronLeft" size={16} /> Todas as memórias
      </button>

      <header className={styles.albumHead}>
        <div>
          <p className="eyebrow">
            {dateBR(album.date)}
            {album.endDate ? ` – ${dateBR(album.endDate)}` : ''}
            {album.location ? ` · ${album.location}` : ''}
          </p>
          <h2 className={styles.albumName}>{album.title}</h2>
          {album.description && <p className={styles.albumDesc}>{album.description}</p>}
          <p className={styles.muted}>
            {photos?.length ?? 0} {photos?.length === 1 ? 'foto' : 'fotos'} · {formatBytes(bytes)}
          </p>
        </div>
        <div className={styles.albumActions}>
          <Button variant="primary" icon="plus" onClick={() => fileRef.current?.click()} disabled={progress !== null}>
            Adicionar fotos
          </Button>
          <Button icon="edit" onClick={onEdit}>
            Editar
          </Button>
          <Button variant="quiet" icon="trash" onClick={removeAlbum}>
            Excluir
          </Button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          className="visually-hidden"
          onChange={(e) => {
            upload(Array.from(e.target.files ?? []));
            e.target.value = '';
          }}
        />
      </header>

      {progress && (
        <Card tone="rose">
          <p className={styles.muted}>
            Otimizando e guardando fotos… {progress.done} de {progress.total}
          </p>
          <ProgressBar value={progress.done} max={progress.total} label="Progresso do envio" />
        </Card>
      )}

      {photos && photos.length === 0 && !progress ? (
        <Card tone="flat">
          <EmptyState
            title="Álbum vazio"
            text="Adicione várias fotos de uma vez. Elas são otimizadas para ocupar pouco espaço."
            action={
              <Button icon="plus" onClick={() => fileRef.current?.click()}>
                Escolher fotos
              </Button>
            }
          />
        </Card>
      ) : (
        <div className={styles.masonry}>
          {(photos ?? []).map((p, i) => (
            <div key={p.id} className={styles.masonryWrap}>
              <PhotoThumb photo={p} className={styles.masonryItem} onClick={() => setViewer(i)} />
              {p.id === album.coverPhotoId && <span className={styles.coverBadge}>capa</span>}
              {p.caption && <span className={styles.caption}>{p.caption}</span>}
            </div>
          ))}
        </div>
      )}

      {photos && (
        <Lightbox
          photos={photos}
          index={viewer}
          onIndex={setViewer}
          editable
          onDelete={removePhoto}
          extraActions={(p) =>
            p.id !== album.coverPhotoId ? (
              <Button size="sm" variant="quiet" onClick={() => setCover(album.id, p.id).then(() => toast('Capa definida', 'ok'))}>
                Usar como capa
              </Button>
            ) : null
          }
        />
      )}
    </div>
  );
}

/* ------------------------------ Formulário ------------------------------ */

function AlbumForm({ open, album, onClose }: { open: boolean; album: Album | null; onClose: (createdId?: string) => void }) {
  const toast = useToast();
  const [key, setKey] = useState('');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayKey());
  const [endDate, setEndDate] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  const k = open ? (album?.id ?? 'novo') : '';
  if (k !== key) {
    setKey(k);
    setTitle(album?.title ?? '');
    setDate(album?.date ?? todayKey());
    setEndDate(album?.endDate ?? '');
    setLocation(album?.location ?? '');
    setDescription(album?.description ?? '');
    setError('');
  }

  const save = async () => {
    if (!title.trim()) return setError('Dê um título ao álbum.');
    if (!date) return setError('Informe a data.');
    const id = await saveAlbum({ id: album?.id, title, date, endDate, location, description });
    toast(album ? 'Álbum atualizado' : 'Álbum criado — agora adicione as fotos', 'ok');
    onClose(album ? undefined : id);
  };

  return (
    <Modal
      open={open}
      onClose={() => onClose()}
      eyebrow="Memórias"
      title={album ? 'Editar álbum' : 'Novo álbum'}
      footer={
        <>
          <Button variant="quiet" onClick={() => onClose()}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save}>
            {album ? 'Salvar' : 'Criar álbum'}
          </Button>
        </>
      }
    >
      <TextField label="Título" placeholder="Ex.: Fim de semana na serra" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} autoFocus={!album} />
      <FieldRow>
        <TextField label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <TextField label="Até (opcional)" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} hint="Para viagens e períodos." />
      </FieldRow>
      <TextField label="Local (opcional)" value={location} onChange={(e) => setLocation(e.target.value)} maxLength={80} />
      <TextArea label="Sobre este momento (opcional)" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
      {error && <p className={styles.errorText}>{error}</p>}
    </Modal>
  );
}
