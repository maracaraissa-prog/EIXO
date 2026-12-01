import { useLocation, useNavigate } from 'react-router-dom';
import { addDays } from 'date-fns';
import { Button, Icon } from '../components/ui';
import { setSetting, SETTING_KEYS } from '../services/settings';
import { useBackupStatus } from './useBackupStatus';
import styles from './BackupReminder.module.css';

/** Faixa discreta no topo lembrando de fazer backup periodicamente. */
export function BackupReminder() {
  const status = useBackupStatus();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  if (!status?.due || pathname === '/configuracoes') return null;

  const msg =
    status.daysSinceBackup === null
      ? 'Você ainda não fez nenhum backup dos seus registros.'
      : `Seu último backup foi há ${status.daysSinceBackup} ${status.daysSinceBackup === 1 ? 'dia' : 'dias'}.`;

  return (
    <div className={styles.bar} role="status">
      <Icon name="shield" size={18} className={styles.icon} />
      <p className={styles.text}>
        {msg} <span className={styles.sub}>Seus dados existem só neste dispositivo.</span>
      </p>
      <div className={styles.actions}>
        <Button size="sm" variant="primary" onClick={() => navigate('/configuracoes')}>
          Fazer backup
        </Button>
        <Button
          size="sm"
          variant="quiet"
          onClick={() => setSetting(SETTING_KEYS.reminderSnoozeUntil, addDays(new Date(), 1).toISOString())}
        >
          Lembrar amanhã
        </Button>
      </div>
    </div>
  );
}
