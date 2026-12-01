import { useEffect } from 'react';
import { useToast } from '../components/ui';
import { isQuotaError } from '../services/storage';

/**
 * Captura erros que escapam das telas (ex.: falha ao salvar) e avisa a
 * usuária com uma mensagem compreensível, em vez de falhar em silêncio.
 */
export function GlobalErrors() {
  const toast = useToast();

  useEffect(() => {
    const onRejection = (e: PromiseRejectionEvent) => {
      console.error('[EIXO] Erro não tratado:', e.reason);
      toast(
        isQuotaError(e.reason)
          ? 'O espaço de armazenamento está cheio. A última alteração pode não ter sido salva.'
          : 'Algo deu errado e a última ação pode não ter sido concluída. Tente novamente.',
        'danger',
      );
    };
    window.addEventListener('unhandledrejection', onRejection);
    return () => window.removeEventListener('unhandledrejection', onRejection);
  }, [toast]);

  return null;
}
