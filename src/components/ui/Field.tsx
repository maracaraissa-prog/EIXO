import { useEffect, useId, useRef, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import styles from './Field.module.css';

interface WrapProps {
  label: string;
  hint?: string;
  error?: string;
  id: string;
  children: ReactNode;
}

function Wrap({ label, hint, error, id, children }: WrapProps) {
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      {children}
      {error ? (
        <p className={styles.error} id={`${id}-msg`} role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className={styles.hint} id={`${id}-msg`}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

type Common = { label: string; hint?: string; error?: string };

export function TextField({ label, hint, error, id, className, autoFocus, ...rest }: Common & InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId();
  const fid = id ?? auto;
  const ref = useRef<HTMLInputElement>(null);
  // Foco ao aparecer (inclusive campos que surgem depois que a janela já abriu).
  useEffect(() => {
    if (!autoFocus) return;
    const r = requestAnimationFrame(() => ref.current?.focus());
    return () => cancelAnimationFrame(r);
  }, [autoFocus]);
  return (
    <Wrap label={label} hint={hint} error={error} id={fid}>
      <input
        ref={ref}
        id={fid}
        data-autofocus={autoFocus || undefined}
        className={[styles.control, error ? styles.invalid : '', className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint || error ? `${fid}-msg` : undefined}
        {...rest}
      />
    </Wrap>
  );
}

export function TextArea({ label, hint, error, id, className, rows = 4, ...rest }: Common & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId();
  const fid = id ?? auto;
  const ref = useRef<HTMLTextAreaElement>(null);
  const { autoFocus } = rest;
  useEffect(() => {
    if (!autoFocus) return;
    const r = requestAnimationFrame(() => ref.current?.focus());
    return () => cancelAnimationFrame(r);
  }, [autoFocus]);
  return (
    <Wrap label={label} hint={hint} error={error} id={fid}>
      <textarea
        ref={ref}
        data-autofocus={autoFocus || undefined}
        id={fid}
        rows={rows}
        className={[styles.control, styles.textarea, error ? styles.invalid : '', className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint || error ? `${fid}-msg` : undefined}
        {...rest}
      />
    </Wrap>
  );
}

export function SelectField({
  label,
  hint,
  error,
  id,
  className,
  children,
  ...rest
}: Common & SelectHTMLAttributes<HTMLSelectElement>) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Wrap label={label} hint={hint} error={error} id={fid}>
      <select
        id={fid}
        className={[styles.control, styles.select, error ? styles.invalid : '', className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint || error ? `${fid}-msg` : undefined}
        {...rest}
      >
        {children}
      </select>
    </Wrap>
  );
}

/** Linha de campos lado a lado, que empilha no celular. */
export function FieldRow({ children }: { children: ReactNode }) {
  return <div className={styles.row}>{children}</div>;
}
