import { useEffect, useId, useRef, type ReactNode } from 'react';
import { IconButton } from './Button';
import styles from './Modal.module.css';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
}

/**
 * Janela sobreposta baseada no <dialog> nativo: acessível, fecha com Esc
 * e com clique fora. No celular, abre como uma folha a partir de baixo.
 */
export function Modal({ open, onClose, title, eyebrow, children, footer, size = 'md' }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // O <dialog> move o foco para o 1º botão; devolvemos ao campo marcado.
      requestAnimationFrame(() => d.querySelector<HTMLElement>('[data-autofocus]')?.focus());
    }
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`${styles.dialog} ${styles[size]}`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // Toque fora da janela NÃO fecha: evita perder um formulário meio
      // preenchido por um toque acidental (fechar: Esc, × ou Cancelar).
      aria-labelledby={titleId}
    >
      {open && (
        <div className={styles.inner}>
          <header className={styles.head}>
            <div>
              {eyebrow && <p className="eyebrow">{eyebrow}</p>}
              <h2 id={titleId} className={styles.title}>
                {title}
              </h2>
            </div>
            <IconButton icon="close" label="Fechar" onClick={onClose} />
          </header>
          <div className={styles.body}>{children}</div>
          {footer && <footer className={styles.foot}>{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}
