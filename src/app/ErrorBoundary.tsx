import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createBackup, markBackupDone } from '../services/backup/backup';
import { saveFile } from '../lib/saveFile';
import styles from './ErrorScreen.module.css';

interface Props {
  children: ReactNode;
  /** Muda quando a página muda: permite que o erro "se desfaça" ao navegar. */
  resetKey?: string;
}

interface State {
  error: Error | null;
}

/**
 * Se alguma tela quebrar, mostra uma mensagem calma em vez de uma página
 * em branco — e oferece exportar um backup de emergência, que funciona
 * mesmo com a interface com problema, porque lê direto do banco.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[EIXO] Erro na interface:', error, info.componentStack);
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  private emergencyBackup = async () => {
    try {
      const res = await createBackup({ includePhotos: false });
      const outcome = await saveFile(res.blob, res.filename);
      if (outcome !== 'cancelled') await markBackupDone('dados');
    } catch (e) {
      alert('Não foi possível gerar o backup: ' + (e as Error).message);
    }
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className={styles.box} role="alert">
        <p className="eyebrow">Algo não saiu como esperado</p>
        <h1 className={styles.title}>Esta tela encontrou um erro.</h1>
        <p className={styles.text}>
          Seus dados continuam guardados neste dispositivo. Tente recarregar a página. Se o problema continuar,
          exporte um backup de segurança antes de qualquer outra ação.
        </p>
        <div className={styles.actions}>
          <button className={styles.primary} onClick={() => window.location.reload()}>
            Recarregar
          </button>
          <button className={styles.secondary} onClick={this.emergencyBackup}>
            Exportar backup de emergência
          </button>
        </div>
        <details className={styles.details}>
          <summary>Detalhes técnicos</summary>
          <pre>{this.state.error.message}</pre>
        </details>
      </div>
    );
  }
}
