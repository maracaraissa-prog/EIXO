import { useEffect, useState, type ReactNode } from 'react';
import { db } from '../db/db';
import { getSetting, setSetting, SETTING_KEYS } from '../services/settings';
import { requestPersistence } from '../services/storage';
import styles from './ErrorScreen.module.css';

type GateState =
  | { status: 'opening' }
  | { status: 'ready' }
  | { status: 'error'; title: string; text: string }
  | { status: 'updated' };

/**
 * Abre o banco local antes de mostrar o app e trata os problemas
 * possíveis com mensagens claras (navegador sem suporte, modo anônimo
 * restrito, outra aba aberta com versão antiga…).
 */
export function DbGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<GateState>({ status: 'opening' });

  useEffect(() => {
    let cancelled = false;

    // Se outra aba abrir uma versão mais nova do EIXO, esta aba fecha a
    // conexão para não bloquear a atualização, e pede para recarregar.
    db.on('versionchange', () => {
      db.close();
      setState({ status: 'updated' });
      return false;
    });

    db.on('blocked', () => {
      setState({
        status: 'error',
        title: 'O EIXO está aberto em outra aba.',
        text: 'Uma atualização está esperando. Feche as outras abas ou janelas do EIXO e recarregue esta página.',
      });
    });

    (async () => {
      try {
        if (typeof indexedDB === 'undefined') throw Object.assign(new Error('no-idb'), { name: 'MissingAPIError' });
        await db.open();

        if (!(await getSetting<string | null>(SETTING_KEYS.firstUseAt, null))) {
          await setSetting(SETTING_KEYS.firstUseAt, new Date().toISOString());
        }
        // Pede uma única vez armazenamento persistente (o navegador decide).
        if (!(await getSetting(SETTING_KEYS.persistAsked, false))) {
          await requestPersistence();
          await setSetting(SETTING_KEYS.persistAsked, true);
        }

        if (!cancelled) setState({ status: 'ready' });
      } catch (err) {
        console.error('[EIXO] Falha ao abrir o banco local:', err);
        const name = (err as Error)?.name ?? '';
        if (cancelled) return;
        if (name === 'MissingAPIError' || name === 'InvalidStateError') {
          setState({
            status: 'error',
            title: 'Este navegador não permite guardar dados.',
            text: 'Isso costuma acontecer em janelas anônimas/privadas ou com o armazenamento de sites bloqueado. Abra o EIXO numa janela normal do navegador.',
          });
        } else if (name === 'VersionError') {
          setState({
            status: 'error',
            title: 'Seus dados são de uma versão mais nova do EIXO.',
            text: 'Recarregue a página para receber a versão mais recente do aplicativo. Seus dados não foram alterados.',
          });
        } else {
          setState({
            status: 'error',
            title: 'Não foi possível abrir seus dados.',
            text: 'Seus registros não foram apagados. Recarregue a página; se o problema continuar, feche e abra o navegador novamente.',
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (state.status === 'ready') return <>{children}</>;

  if (state.status === 'opening') {
    return (
      <div className={styles.screen} aria-busy="true">
        <span className={styles.loading}>EIXO</span>
      </div>
    );
  }

  const title = state.status === 'updated' ? 'O EIXO foi atualizado.' : state.title;
  const text =
    state.status === 'updated'
      ? 'Uma versão mais nova foi aberta em outra aba. Recarregue para continuar com segurança.'
      : state.text;

  return (
    <div className={styles.screen}>
      <div className={styles.box} role="alert">
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.text}>{text}</p>
        <div className={styles.actions}>
          <button className={styles.primary} onClick={() => window.location.reload()}>
            Recarregar
          </button>
        </div>
      </div>
    </div>
  );
}
