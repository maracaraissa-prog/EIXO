import { Icon, Tag } from '../../components/ui';
import { formatMoney } from '../../lib/money';
import { dayMonthShort } from '../../lib/dates';
import { isSettled } from './calc';
import { setPaid } from './repo';
import type { FinCard, FinCategory, FinTransaction } from './types';
import styles from './finance.module.css';

interface TxRowProps {
  tx: FinTransaction;
  categories: Map<string, FinCategory>;
  cards: Map<string, FinCard>;
  paidInvoices: Set<string>;
  onEdit: (tx: FinTransaction) => void;
  showDate?: boolean;
}

/** Linha de lançamento: toque para editar; círculo para marcar como pago. */
export function TxRow({ tx, categories, cards, paidInvoices, onEdit, showDate }: TxRowProps) {
  const cat = tx.categoryId ? categories.get(tx.categoryId) : undefined;
  const card = tx.cardId ? cards.get(tx.cardId) : undefined;
  const settled = isSettled(tx, paidInvoices);
  const income = tx.type === 'income';

  const meta: string[] = [];
  if (showDate) meta.push(dayMonthShort(tx.date));
  meta.push(cat?.name ?? 'Sem categoria');
  if (card) meta.push(`Cartão ${card.name}`);
  if (tx.installmentTotal) meta.push(`Parcela ${tx.installmentNumber}/${tx.installmentTotal}`);
  if (tx.recurrenceId) meta.push('Recorrente');

  return (
    <li className={styles.txRow}>
      {card ? (
        <span className={styles.txStatusCard} title={settled ? 'Fatura paga' : 'Na fatura'}>
          <Icon name={settled ? 'check' : 'chevronRight'} size={14} />
        </span>
      ) : (
        <button
          type="button"
          className={`${styles.txStatus} ${settled ? styles.txStatusDone : ''}`}
          onClick={() => setPaid(tx.id, !settled)}
          aria-label={settled ? `Marcar "${tx.description}" como não ${income ? 'recebido' : 'pago'}` : `Marcar "${tx.description}" como ${income ? 'recebido' : 'pago'}`}
          title={settled ? (income ? 'Recebido' : 'Pago') : income ? 'Marcar como recebido' : 'Marcar como pago'}
        >
          {settled && <Icon name="check" size={14} strokeWidth={2.2} />}
        </button>
      )}

      <button type="button" className={styles.txMain} onClick={() => onEdit(tx)}>
        <span className={styles.txText}>
          <span className={styles.txDesc}>{tx.description}</span>
          <span className={styles.txMeta}>{meta.join(' · ')}</span>
        </span>
        <span className={styles.txRight}>
          <span className={`${styles.txAmount} ${income ? styles.amountIncome : ''}`}>
            {income ? '+ ' : '− '}
            {formatMoney(tx.amount)}
          </span>
          {!settled && !card && <Tag tone="warn">{income ? 'A receber' : 'A pagar'}</Tag>}
        </span>
      </button>
    </li>
  );
}
