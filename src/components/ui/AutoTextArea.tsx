import { useEffect, useRef, useState } from 'react';
import { TextArea } from './Field';

interface AutoTextAreaProps {
  label: string;
  value: string;
  onSave: (v: string) => Promise<void> | void;
  placeholder?: string;
  rows?: number;
  hint?: string;
}

/**
 * Campo de texto que salva sozinho: ao sair do campo e após uma pausa
 * na digitação. Mostra "Salvo" para dar segurança.
 */
export function AutoTextArea({ label, value, onSave, placeholder, rows = 4, hint }: AutoTextAreaProps) {
  const [text, setText] = useState(value);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const last = useRef(value);
  const timer = useRef<number | undefined>(undefined);
  const editing = useRef(false);
  /** Último texto digitado (ainda não necessariamente salvo). */
  const pending = useRef(value);

  // Atualiza se o valor mudar por fora (ex.: trocar de mês), mas não durante a digitação.
  useEffect(() => {
    if (!editing.current) {
      setText(value);
      last.current = value;
      pending.current = value;
    }
  }, [value]);

  const flush = async (v: string) => {
    window.clearTimeout(timer.current);
    if (v === last.current) return;
    setStatus('saving');
    try {
      await onSave(v);
      last.current = v;
      setStatus('saved');
    } catch {
      setStatus('error');
    }
  };

  // Se a tela for fechada antes do salvamento automático (ex.: trocar de
  // página logo após digitar), salva o que estiver pendente — nada se perde.
  const saveRef = useRef(onSave);
  saveRef.current = onSave;
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      if (pending.current !== last.current) void Promise.resolve(saveRef.current(pending.current)).catch(() => undefined);
    },
    [],
  );

  const statusText = status === 'saving' ? 'Salvando…' : status === 'saved' ? 'Salvo' : status === 'error' ? 'Não foi possível salvar' : hint;

  return (
    <TextArea
      label={label}
      rows={rows}
      placeholder={placeholder}
      value={text}
      hint={statusText}
      onFocus={() => (editing.current = true)}
      onChange={(e) => {
        const v = e.target.value;
        setText(v);
        pending.current = v;
        setStatus('idle');
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => flush(v), 1200);
      }}
      onBlur={() => {
        editing.current = false;
        flush(text);
      }}
    />
  );
}
