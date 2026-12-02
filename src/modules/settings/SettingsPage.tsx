import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, Grid, Modal, PageHeader, SelectField, Tag, useConfirm, useToast } from '../../components/ui';
import { db, SYSTEM_TABLES } from '../../db/db';
import { useBackupStatus } from '../../app/useBackupStatus';
import {
  createBackup,
  isEmptyBackup,
  loadBackupFile,
  markBackupDone,
  restoreBackup,
  type LoadedBackup,
} from '../../services/backup/backup';
import { BackupError } from '../../services/backup/format';
import { getSafetySnapshotInfo, safetyDb, undoLastRestore } from '../../services/backup/safety';
import { DEFAULT_REMINDER_DAYS, setSetting, SETTING_KEYS } from '../../services/settings';
import { getStorageInfo, requestPersistence } from '../../services/storage';
import { photoStats } from '../../services/photos';
import { formatAgo, formatBytes, formatDateTime } from '../../lib/format';
import { saveFile } from '../../lib/saveFile';
import { useInstall } from '../../services/install';
import styles from './SettingsPage.module.css';

export function SettingsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Configurações"
        title="Seus dados"
        subtitle="Onde ficam, como protegê-los e como levá-los com você."
      />
      <div className={styles.stack}>
        <InstallSection />
        <BackupSection />
        <RestoreSection />
        <Grid min={320}>
          <StorageSection />
          <PrivacySection />
        </Grid>
      </div>
      <p className={styles.styleLink}>
        <Link to="/estilo">Ver o guia de estilo do EIXO →</Link>
      </p>
    </>
  );
}

/* =====================================================================
 * BACKUP
 * =================================================================== */

function BackupSection() {
  const status = useBackupStatus();
  const toast = useToast();
  const [busy, setBusy] = useState<null | 'dados' | 'completo'>(null);
  const photos = useLiveQuery(() => db.photos.count(), []);

  const runBackup = async (kind: 'dados' | 'completo') => {
    setBusy(kind);
    try {
      const res = await createBackup({ includePhotos: kind === 'completo' });
      const outcome = await saveFile(res.blob, res.filename);
      if (outcome === 'cancelled') {
        toast('Backup cancelado');
        return;
      }
      await markBackupDone(kind);
      toast(
        outcome === 'shared'
          ? 'Backup gerado. Guarde o arquivo em local seguro.'
          : `Backup salvo em Downloads (${formatBytes(res.blob.size)})`,
        'ok',
      );
    } catch (err) {
      console.error(err);
      toast('Não foi possível gerar o backup. Tente novamente.', 'danger');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card title="Backup" eyebrow="Proteção">
      <div className={styles.status}>
        {status?.lastBackupAt ? (
          <>
            <p className={styles.statusMain}>
              Último backup <strong>{formatAgo(status.lastBackupAt)}</strong>
            </p>
            <p className={styles.statusSub}>
              {formatDateTime(status.lastBackupAt)} ·{' '}
              {status.lastBackupKind === 'completo' ? 'completo, com fotos' : 'apenas dados'}
            </p>
          </>
        ) : (
          <p className={styles.statusMain}>Nenhum backup feito ainda neste dispositivo.</p>
        )}
      </div>

      <div className={styles.options}>
        <div className={styles.option}>
          <div>
            <p className={styles.optionTitle}>Backup dos dados</p>
            <p className={styles.optionText}>
              Arquivo <strong>.json</strong> leve, com todos os registros. Não inclui fotografias. Ideal para fazer com
              frequência.
            </p>
          </div>
          <Button variant="primary" icon="download" disabled={busy !== null} onClick={() => runBackup('dados')}>
            {busy === 'dados' ? 'Gerando…' : 'Exportar dados'}
          </Button>
        </div>

        <div className={styles.option}>
          <div>
            <p className={styles.optionTitle}>Backup completo</p>
            <p className={styles.optionText}>
              Arquivo <strong>.zip</strong> com todos os registros e{' '}
              {photos ? `as ${photos} fotografias` : 'as fotografias'}. Maior — faça de tempos em tempos.
            </p>
          </div>
          <Button icon="download" disabled={busy !== null} onClick={() => runBackup('completo')}>
            {busy === 'completo' ? 'Gerando…' : 'Exportar completo'}
          </Button>
        </div>
      </div>

      <div className={styles.reminder}>
        <SelectField
          label="Lembrete de backup"
          value={String(status?.reminderDays ?? DEFAULT_REMINDER_DAYS)}
          onChange={(e) => setSetting(SETTING_KEYS.reminderDays, Number(e.target.value))}
          hint="Um aviso discreto aparece no topo quando o prazo passar."
        >
          <option value="3">A cada 3 dias</option>
          <option value="7">A cada 7 dias</option>
          <option value="14">A cada 14 dias</option>
          <option value="30">A cada 30 dias</option>
        </SelectField>
      </div>
    </Card>
  );
}

/* =====================================================================
 * RESTAURAÇÃO
 * =================================================================== */

function RestoreSection() {
  const toast = useToast();
  const confirm = useConfirm();
  const inputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [loaded, setLoaded] = useState<LoadedBackup | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const snapshot = useLiveQuery(() => safetyDb.snapshots.count().then((n) => (n ? getSafetySnapshotInfo() : null)), []);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setLoading(true);
    setLoadError(null);
    try {
      setLoaded(await loadBackupFile(file, file.name));
    } catch (err) {
      console.error(err);
      setLoadError(err instanceof BackupError ? err.message : 'Não foi possível ler este arquivo.');
    } finally {
      setLoading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const doRestore = async () => {
    if (!loaded) return;
    setRestoring(true);
    try {
      await restoreBackup(loaded);
      setLoaded(null);
      toast('Backup restaurado com sucesso', 'ok');
    } catch (err) {
      console.error(err);
      toast(err instanceof BackupError ? err.message : 'A restauração falhou. Seus dados não foram alterados.', 'danger');
    } finally {
      setRestoring(false);
    }
  };

  const doUndo = async () => {
    const ok = await confirm({
      title: 'Desfazer a última restauração?',
      message:
        'Os dados voltarão a ser exatamente como estavam antes da restauração. O que foi registrado depois dela será perdido.',
      confirmLabel: 'Desfazer restauração',
      danger: true,
    });
    if (!ok) return;
    try {
      await undoLastRestore(db);
      toast('Restauração desfeita', 'ok');
    } catch (err) {
      console.error(err);
      toast('Não foi possível desfazer. Seus dados atuais não foram alterados.', 'danger');
    }
  };

  const userCounts = loaded?.counts.filter((c) => !SYSTEM_TABLES.has(c.table)) ?? [];

  return (
    <Card title="Restaurar backup" eyebrow="Recuperação">
      <p className={styles.optionText}>
        Use para recuperar seus registros ou para levá-los de um aparelho para outro (exporte em um, restaure no outro).
        Você verá um resumo do arquivo antes de confirmar.
      </p>

      <div className={styles.restoreActions}>
        <input
          ref={inputRef}
          type="file"
          accept=".json,.zip,application/json,application/zip"
          className="visually-hidden"
          id="restore-file"
          onChange={(e) => onFile(e.target.files?.[0])}
        />
        <Button icon="upload" disabled={loading} onClick={() => inputRef.current?.click()}>
          {loading ? 'Lendo arquivo…' : 'Escolher arquivo de backup'}
        </Button>
        {snapshot && (
          <Button variant="quiet" onClick={doUndo}>
            Desfazer a última restauração
          </Button>
        )}
      </div>

      {loadError && (
        <p className={styles.error} role="alert">
          {loadError}
        </p>
      )}
      {snapshot && (
        <p className={styles.statusSub}>
          Cópia de segurança automática de {formatDateTime(snapshot.createdAt)}
          {!snapshot.photosIncluded && ' (sem fotos, por falta de espaço)'}.
        </p>
      )}

      <Modal
        open={loaded !== null}
        onClose={() => !restoring && setLoaded(null)}
        eyebrow="Conferir antes de restaurar"
        title="Resumo do backup"
        footer={
          <>
            <Button variant="quiet" disabled={restoring} onClick={() => setLoaded(null)}>
              Cancelar
            </Button>
            <Button variant="danger" disabled={restoring} onClick={doRestore}>
              {restoring ? 'Restaurando…' : 'Substituir e restaurar'}
            </Button>
          </>
        }
      >
        {loaded && (
          <>
            <dl className={styles.meta}>
              <div>
                <dt>Arquivo</dt>
                <dd>{loaded.fileName}</dd>
              </div>
              <div>
                <dt>Criado em</dt>
                <dd>{formatDateTime(loaded.data.exportedAt)}</dd>
              </div>
              <div>
                <dt>Tipo</dt>
                <dd>
                  {loaded.data.includesPhotos ? (
                    <Tag tone="rose">Completo, com fotos</Tag>
                  ) : (
                    <Tag>Apenas dados</Tag>
                  )}
                </dd>
              </div>
            </dl>

            {userCounts.length > 0 && !isEmptyBackup(loaded) ? (
              <table className={styles.counts}>
                <tbody>
                  {userCounts.map((c) => (
                    <tr key={c.table}>
                      <td>{c.label}</td>
                      <td className="numeric">{c.count.toLocaleString('pt-BR')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className={styles.optionText}>Este backup não contém registros pessoais, apenas preferências.</p>
            )}

            <div className={styles.warning}>
              <p>
                <strong>Todos os dados atuais deste dispositivo serão substituídos</strong> pelos dados deste backup.
              </p>
              {!loaded.data.includesPhotos && (
                <p>Como este backup não contém fotos, as fotografias atuais deste dispositivo serão mantidas.</p>
              )}
              <p>
                Uma cópia de segurança do estado atual é guardada automaticamente — você poderá desfazer a restauração.
              </p>
            </div>

            {loaded.unknownTables.length > 0 && (
              <p className={styles.statusSub}>
                Algumas seções do arquivo não são reconhecidas por esta versão e serão ignoradas:{' '}
                {loaded.unknownTables.join(', ')}.
              </p>
            )}
          </>
        )}
      </Modal>
    </Card>
  );
}

/* =====================================================================
 * ARMAZENAMENTO
 * =================================================================== */

function StorageSection() {
  const toast = useToast();
  const [tick, setTick] = useState(0);
  // Recalcula quando fotos mudam ou quando a usuária pede proteção.
  const photoCount = useLiveQuery(() => db.photos.count(), []);
  const info = useLiveQuery(() => getStorageInfo(), [photoCount, tick]);
  const stats = useLiveQuery(() => photoStats(), [photoCount]);

  const protect = async () => {
    const ok = await requestPersistence();
    setTick((t) => t + 1);
    toast(
      ok
        ? 'Proteção ativada: o navegador não apagará os dados automaticamente.'
        : 'O navegador não concedeu a proteção agora. Instalar o EIXO como aplicativo (Etapa 6) costuma resolver.',
      ok ? 'ok' : 'default',
    );
  };

  const pct = info && info.supported && info.quota > 0 ? Math.min((info.usage / info.quota) * 100, 100) : 0;

  return (
    <Card title="Armazenamento" eyebrow="Espaço">
      {!info ? (
        <p className={styles.statusSub}>Calculando…</p>
      ) : info.supported ? (
        <>
          <div className={styles.meter} aria-label={`Uso de ${pct.toFixed(1)}%`}>
            <span style={{ width: `${Math.max(pct, 0.5)}%` }} />
          </div>
          <p className={styles.statusMain}>
            <strong className="numeric">{formatBytes(info.usage)}</strong> usados de{' '}
            <span className="numeric">{formatBytes(info.quota)}</span> disponíveis para o EIXO
          </p>
        </>
      ) : (
        <p className={styles.statusSub}>Este navegador não informa o espaço disponível.</p>
      )}

      <ul className={styles.facts}>
        <li>
          <span>Fotografias guardadas</span>
          <span className="numeric">
            {stats ? `${stats.count} · ${formatBytes(stats.bytes)}` : '—'}
          </span>
        </li>
        <li>
          <span>Proteção contra limpeza automática</span>
          {info?.persisted ? <Tag tone="ok">Ativa</Tag> : <Tag tone="warn">Não ativa</Tag>}
        </li>
      </ul>

      {info && !info.persisted && (
        <Button size="sm" onClick={protect}>
          Ativar proteção
        </Button>
      )}

      <p className={styles.note}>
        As fotos são otimizadas ao serem adicionadas (cerca de 0,3–0,6 MB cada). Se o espaço ficar curto, o EIXO avisa
        e não salva a foto, em vez de arriscar seus dados.
      </p>
    </Card>
  );
}

/* =====================================================================
 * PRIVACIDADE
 * =================================================================== */

/* =====================================================================
 * INSTALAÇÃO
 * =================================================================== */

function InstallSection() {
  const install = useInstall();
  const toast = useToast();

  return (
    <Card title="Instalar o EIXO" eyebrow="Celular e computador">
      {install.installed ? (
        <p className={styles.statusMain}>
          <Tag tone="ok">Instalado</Tag> Você está usando o EIXO como aplicativo. Ele funciona mesmo sem internet.
        </p>
      ) : (
        <div className={styles.prose}>
          <p>Instale o EIXO para abri-lo como um aplicativo, com ícone próprio, em tela cheia e funcionando sem internet. Instalar também ajuda a proteger os dados contra limpeza automática do navegador.</p>
          {install.canPrompt && (
            <p>
              <Button
                variant="primary"
                icon="download"
                onClick={async () => {
                  const ok = await install.prompt();
                  toast(ok ? 'EIXO instalado' : 'Instalação cancelada', ok ? 'ok' : 'default');
                }}
              >
                Instalar agora
              </Button>
            </p>
          )}
          {install.ios ? (
            <ol className={styles.steps}>
              <li>Abra este endereço no <strong>Safari</strong>.</li>
              <li>Toque em <strong>Compartilhar</strong> (o quadrado com a seta para cima).</li>
              <li>Escolha <strong>Adicionar à Tela de Início</strong> e confirme.</li>
            </ol>
          ) : (
            !install.canPrompt && (
              <ol className={styles.steps}>
                <li>
                  <strong>Android (Chrome):</strong> menu ⋮ → <strong>Instalar app</strong> ou <strong>Adicionar à tela inicial</strong>.
                </li>
                <li>
                  <strong>iPhone (Safari):</strong> Compartilhar → <strong>Adicionar à Tela de Início</strong>.
                </li>
                <li>
                  <strong>Computador (Chrome ou Edge):</strong> ícone de instalação na barra de endereço.
                </li>
              </ol>
            )
          )}
          <p className={styles.note}>
            Importante: cada aparelho guarda os próprios dados. O EIXO instalado no celular não vê os registros do computador. Para levar os dados de um para o outro, use o backup abaixo.
          </p>
        </div>
      )}
    </Card>
  );
}

function PrivacySection() {
  return (
    <Card title="Onde seus dados ficam" eyebrow="Privacidade">
      <div className={styles.prose}>
        <p>
          Tudo o que você registra no EIXO fica guardado <strong>somente neste navegador, neste dispositivo</strong>.
          Nada é enviado para servidores, nuvem ou terceiros.
        </p>
        <p>
          Os dados do computador e do celular são <strong>independentes</strong>: não há sincronização automática.
          Para levar seus registros de um aparelho para outro, exporte um backup em um e restaure no outro.
        </p>
        <p>
          Limpar os dados de navegação deste site apaga o EIXO. <strong>O backup é a sua garantia.</strong>
        </p>
      </div>
    </Card>
  );
}
