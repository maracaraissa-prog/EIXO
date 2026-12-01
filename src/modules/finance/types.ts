import type { DateKey, MonthKey } from '../../lib/dates';

/** Valores em centavos (inteiros). Datas como texto ("2026-12-01"). */

export type FlowType = 'income' | 'expense';

export interface FinCategory {
  id: string;
  name: string;
  kind: FlowType;
  archived?: boolean;
  createdAt: string;
}

export interface FinTransaction {
  id: string;
  type: FlowType;
  /** Valor positivo, em centavos. */
  amount: number;
  description: string;
  categoryId?: string;
  /** Data da compra / do lançamento / do vencimento. */
  date: DateKey;
  /**
   * Mês de referência (onde o valor "pesa" no orçamento):
   *  - lançamento comum: mês da data;
   *  - cartão: mês da fatura em que a compra cai.
   */
  month: MonthKey;
  /** Para lançamentos fora do cartão. No cartão, quem é paga é a fatura. */
  status: 'paid' | 'pending';
  paidAt?: DateKey;
  cardId?: string;
  recurrenceId?: string;
  /** Mês da ocorrência da recorrência (evita gerar duplicado). */
  recurrenceMonth?: MonthKey;
  installmentGroup?: string;
  installmentNumber?: number;
  installmentTotal?: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinRecurrence {
  id: string;
  type: FlowType;
  amount: number;
  description: string;
  categoryId?: string;
  cardId?: string;
  /** Dia do mês (1–31; ajustado em meses curtos). */
  day: number;
  startMonth: MonthKey;
  /** Último mês incluído; vazio = sem fim. */
  endMonth?: MonthKey;
  /** Meses cuja ocorrência foi excluída de propósito. */
  skipped: MonthKey[];
  notes?: string;
  createdAt: string;
}

export interface FinCard {
  id: string;
  name: string;
  closingDay: number;
  dueDay: number;
  limit?: number;
  archived?: boolean;
  createdAt: string;
}

export interface FinInvoice {
  /** `${cardId}:${month}` */
  id: string;
  cardId: string;
  month: MonthKey;
  paidAt?: DateKey;
  paidAmount?: number;
}

export interface FinBudget {
  /** `${month}:${categoryId}` */
  id: string;
  month: MonthKey;
  categoryId: string;
  amount: number;
}

export type AssetKind = 'conta' | 'investimento' | 'imovel' | 'veiculo' | 'outro' | 'divida';

export interface FinAsset {
  id: string;
  name: string;
  kind: AssetKind;
  institution?: string;
  /** Conta como reserva de emergência. */
  isReserve: boolean;
  archived?: boolean;
  notes?: string;
  createdAt: string;
}

/** Registro do saldo de um ativo numa data. */
export interface FinSnapshot {
  id: string;
  assetId: string;
  date: DateKey;
  balance: number;
  /** Aportes (+) ou resgates (−) desde o registro anterior, para calcular o rendimento. */
  flow: number;
  note?: string;
}

export interface FinGoal {
  id: string;
  name: string;
  target: number;
  deadline?: DateKey;
  /** Se vinculada a um ativo, o progresso é o saldo dele. */
  assetId?: string;
  notes?: string;
  achievedAt?: DateKey;
  createdAt: string;
}

export interface FinGoalEntry {
  id: string;
  goalId: string;
  date: DateKey;
  /** Valor guardado (+) ou retirado (−). */
  amount: number;
  note?: string;
}

export const ASSET_KIND_LABEL: Record<AssetKind, string> = {
  conta: 'Conta / saldo',
  investimento: 'Investimento',
  imovel: 'Imóvel',
  veiculo: 'Veículo',
  outro: 'Outro bem',
  divida: 'Dívida',
};
