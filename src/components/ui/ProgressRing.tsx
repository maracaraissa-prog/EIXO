import type { ReactNode } from 'react';

interface ProgressRingProps {
  /** Valor atual (ex.: calorias consumidas). */
  value: number;
  /** Total (ex.: meta diária). */
  max: number;
  size?: number;
  stroke?: number;
  /** Conteúdo central (número, rótulo). */
  children?: ReactNode;
  label: string;
}

/**
 * Anel de progresso. Quando o valor ultrapassa o total, o anel fica
 * completo e o excedente é desenhado por cima em rosé queimado —
 * o resultado nunca é escondido.
 */
export function ProgressRing({ value, max, size = 168, stroke = 10, children, label }: ProgressRingProps) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const safeMax = max > 0 ? max : 0;
  const ratio = safeMax > 0 ? value / safeMax : 0;
  const base = Math.min(Math.max(ratio, 0), 1);
  const over = ratio > 1 ? Math.min(ratio - 1, 1) : 0;

  return (
    <div style={{ position: 'relative', width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--sand)" strokeWidth={stroke} />
        {base > 0 && <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--coffee)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * base} ${c}`}
          style={{ transition: 'stroke-dasharray 500ms var(--ease)' }}
        />}
        {over > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--rose-deep)"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${c * over} ${c}`}
            style={{ transition: 'stroke-dasharray 500ms var(--ease)' }}
          />
        )}
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
        }}
      >
        {children}
      </div>
    </div>
  );
}
