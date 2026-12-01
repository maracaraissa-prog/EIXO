import type { ReactNode } from 'react';
import styles from './Layout.module.css';

/* ---------- Cabeçalho de página, em estilo editorial ---------- */

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

export function PageHeader({ eyebrow, title, subtitle, actions }: PageHeaderProps) {
  return (
    <header className={styles.pageHeader}>
      <div className={styles.pageHeaderText}>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className={styles.pageTitle}>{title}</h1>
        {subtitle && <p className={styles.pageSubtitle}>{subtitle}</p>}
      </div>
      {actions && <div className={styles.pageActions}>{actions}</div>}
    </header>
  );
}

/* ---------- Cartão ---------- */

interface CardProps {
  title?: string;
  eyebrow?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  tone?: 'default' | 'rose' | 'flat';
}

export function Card({ title, eyebrow, action, children, className, tone = 'default' }: CardProps) {
  return (
    <section className={[styles.card, styles[`tone_${tone}`], className].filter(Boolean).join(' ')}>
      {(title || eyebrow || action) && (
        <div className={styles.cardHead}>
          <div>
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            {title && <h2 className={styles.cardTitle}>{title}</h2>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/* ---------- Estado vazio ---------- */

interface EmptyStateProps {
  title: string;
  text?: string;
  action?: ReactNode;
}

export function EmptyState({ title, text, action }: EmptyStateProps) {
  return (
    <div className={styles.empty}>
      <span className={styles.emptyOrnament} aria-hidden="true">
        ❦
      </span>
      <p className={styles.emptyTitle}>{title}</p>
      {text && <p className={styles.emptyText}>{text}</p>}
      {action && <div className={styles.emptyAction}>{action}</div>}
    </div>
  );
}

/* ---------- Grade responsiva ---------- */

export function Grid({ children, min = 280 }: { children: ReactNode; min?: number }) {
  return (
    <div className={styles.grid} style={{ ['--grid-min' as string]: `${min}px` }}>
      {children}
    </div>
  );
}

/* ---------- Etiqueta ---------- */

export function Tag({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'rose' | 'ok' | 'warn' | 'danger';
}) {
  return <span className={`${styles.tag} ${styles[`tag_${tone}`]}`}>{children}</span>;
}

/* ---------- Divisor ornamental ---------- */

export function Divider({ label }: { label?: string }) {
  return (
    <div className={styles.divider} role="separator">
      {label && <span className="eyebrow">{label}</span>}
    </div>
  );
}
