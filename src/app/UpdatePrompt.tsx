import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from '../components/ui';
import styles from './UpdatePrompt.module.css';

/**
 * Registra o "service worker" (o que permite instalar e usar offline) e
 * avisa quando há uma versão nova. A atualização só acontece quando você
 * toca em "Atualizar" — nunca no meio de um registro. Os dados não são
 * afetados: eles ficam no banco local, separado do código do aplicativo.
 */
export function UpdatePrompt() {
  const [offlineReadyShown, setOfflineReadyShown] = useState(false);
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Procura atualizações a cada hora enquanto o app estiver aberto.
      if (registration) window.setInterval(() => registration.update().catch(() => undefined), 60 * 60 * 1000);
    },
    onRegisterError(err) {
      console.warn('[EIXO] Não foi possível ativar o modo offline:', err);
    },
  });

  useEffect(() => {
    if (!offlineReady || offlineReadyShown) return;
    setOfflineReadyShown(true);
    const t = window.setTimeout(() => setOfflineReady(false), 5000);
    return () => window.clearTimeout(t);
  }, [offlineReady, offlineReadyShown, setOfflineReady]);

  if (needRefresh) {
    return (
      <div className={styles.bar} role="status">
        <p>Há uma nova versão do EIXO. Seus dados continuam como estão.</p>
        <div className={styles.actions}>
          <Button size="sm" variant="quiet" onClick={() => setNeedRefresh(false)}>
            Depois
          </Button>
          <Button size="sm" variant="primary" onClick={() => updateServiceWorker(true)}>
            Atualizar
          </Button>
        </div>
      </div>
    );
  }

  if (offlineReady) {
    return (
      <div className={styles.bar} role="status">
        <p>Pronto: o EIXO agora também funciona sem internet.</p>
      </div>
    );
  }
  return null;
}
