import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Modal } from './Modal';
import { Button } from './Button';
import { Icon } from './Icon';
import styles from './Feedback.module.css';

/* =========================================================
 * Confirmação para operações destrutivas
 * Uso:  const confirm = useConfirm();
 *       if (await confirm({ title: 'Excluir?', danger: true })) { ... }
 * ======================================================= */

interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

type ConfirmFn = (opts: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

/* =========================================================
 * Avisos rápidos (toasts)
 * Uso:  const toast = useToast();  toast('Registro salvo');
 * ======================================================= */

type ToastTone = 'default' | 'ok' | 'danger';
interface ToastItem {
  id: number;
  text: string;
  tone: ToastTone;
}
type ToastFn = (text: string, tone?: ToastTone) => void;

const ToastContext = createContext<ToastFn | null>(null);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  // Confirmação
  const [confirmState, setConfirmState] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((v: boolean) => void) | null>(null);

  const confirm = useCallback<ConfirmFn>((opts) => {
    setConfirmState(opts);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const settle = (value: boolean) => {
    resolver.current?.(value);
    resolver.current = null;
    setConfirmState(null);
  };

  // Toasts
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const toast = useCallback<ToastFn>((text, tone = 'default') => {
    const id = nextId.current++;
    setToasts((t) => [...t, { id, text, tone }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === 'danger' ? 6000 : 3200);
  }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      <ToastContext.Provider value={toast}>
        {children}

        <Modal
          open={confirmState !== null}
          onClose={() => settle(false)}
          title={confirmState?.title ?? ''}
          size="sm"
          footer={
            <>
              <Button variant="quiet" onClick={() => settle(false)}>
                {confirmState?.cancelLabel ?? 'Cancelar'}
              </Button>
              <Button variant={confirmState?.danger ? 'danger' : 'primary'} onClick={() => settle(true)}>
                {confirmState?.confirmLabel ?? 'Confirmar'}
              </Button>
            </>
          }
        >
          {confirmState?.message && <p className={styles.confirmText}>{confirmState.message}</p>}
        </Modal>

        <div className={styles.toasts} role="status" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`${styles.toast} ${styles[t.tone]}`}>
              {t.tone === 'ok' && <Icon name="check" size={16} />}
              <span>{t.text}</span>
            </div>
          ))}
        </div>
      </ToastContext.Provider>
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm precisa estar dentro de <FeedbackProvider>');
  return ctx;
}

export function useToast(): ToastFn {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast precisa estar dentro de <FeedbackProvider>');
  return ctx;
}
