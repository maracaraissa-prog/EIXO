import { describe, expect, it } from 'vitest';
import { parseMoney, formatMoney, splitInstallments } from '../src/lib/money';
import { addMonths, addMonthsToDate, dateInMonth, monthDiff } from '../src/lib/dates';
import {
  averageMonthlyExpense,
  balanceAt,
  buildTransactions,
  dueState,
  invoiceClosingDate,
  invoiceDueDate,
  invoiceMonthFor,
  isSettled,
  monthTotals,
  monthlyNeeded,
  netWorthAt,
  pendingOccurrences,
  sumByCategory,
  totalYield,
  withYields,
} from '../src/modules/finance/calc';
import type { FinAsset, FinCard, FinRecurrence, FinSnapshot } from '../src/modules/finance/types';

let seq = 0;
const id = () => `id${++seq}`;
const NOW = '2026-12-01T12:00:00.000Z';

describe('dinheiro', () => {
  it('lê valores no padrão brasileiro', () => {
    expect(parseMoney('1.234,56')).toBe(123456);
    expect(parseMoney('1234,5')).toBe(123450);
    expect(parseMoney('R$ 12')).toBe(1200);
    expect(parseMoney('12.50')).toBe(1250);
    expect(parseMoney('1.234')).toBe(123400);
    expect(parseMoney('1.234.567,89')).toBe(123456789);
    expect(parseMoney('0,1')).toBe(10);
    expect(parseMoney('-50,00')).toBe(-5000);
    expect(parseMoney('abc')).toBeNull();
    expect(parseMoney('')).toBeNull();
  });

  it('formata em reais', () => {
    expect(formatMoney(123456)).toBe('R$ 1.234,56');
  });

  it('divide parcelas sem perder centavos', () => {
    const p = splitInstallments(10000, 3);
    expect(p).toEqual([3334, 3333, 3333]);
    expect(p.reduce((a, b) => a + b)).toBe(10000);
  });
});

describe('datas', () => {
  it('soma meses e ajusta meses curtos', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(dateInMonth('2027-02', 31)).toBe('2027-02-28');
    expect(addMonthsToDate('2027-01-31', 1)).toBe('2027-02-28');
    expect(monthDiff('2027-03', '2026-12')).toBe(3);
  });
});

describe('fatura do cartão', () => {
  const card: FinCard = { id: 'c1', name: 'Cartão', closingDay: 3, dueDay: 10, createdAt: NOW };
  const late: FinCard = { id: 'c2', name: 'Cartão 2', closingDay: 28, dueDay: 5, createdAt: NOW };

  it('compra antes do fechamento cai na fatura do mês', () => {
    expect(invoiceMonthFor('2026-12-02', card)).toBe('2026-12');
  });
  it('compra no dia do fechamento ou depois vai para a próxima', () => {
    expect(invoiceMonthFor('2026-12-03', card)).toBe('2027-01');
    expect(invoiceMonthFor('2026-12-20', card)).toBe('2027-01');
  });
  it('vencimento no mês seguinte ao fechamento', () => {
    expect(invoiceMonthFor('2026-12-10', late)).toBe('2027-01');
    expect(invoiceMonthFor('2026-12-28', late)).toBe('2027-02');
    expect(invoiceDueDate('2027-01', late)).toBe('2027-01-05');
    expect(invoiceClosingDate('2027-01', late)).toBe('2026-12-28');
    expect(invoiceClosingDate('2026-12', card)).toBe('2026-12-03');
  });

  it('parcelado no cartão: uma parcela em cada fatura', () => {
    const txs = buildTransactions(
      { type: 'expense', amount: 100000, description: 'Notebook', date: '2026-12-05', paid: false, card, installments: 10 },
      id,
      NOW,
    );
    expect(txs).toHaveLength(10);
    expect(txs[0].month).toBe('2027-01');
    expect(txs[9].month).toBe('2027-10');
    expect(txs.every((t) => t.cardId === 'c1' && t.installmentTotal === 10)).toBe(true);
    expect(txs.reduce((a, t) => a + t.amount, 0)).toBe(100000);
    expect(new Set(txs.map((t) => t.installmentGroup)).size).toBe(1);
  });
});

describe('lançamentos fora do cartão', () => {
  it('à vista e pago', () => {
    const [t] = buildTransactions(
      { type: 'expense', amount: 5000, description: ' Mercado ', date: '2026-12-01', paid: true, installments: 1 },
      id,
      NOW,
    );
    expect(t.status).toBe('paid');
    expect(t.paidAt).toBe('2026-12-01');
    expect(t.description).toBe('Mercado');
    expect(t.installmentGroup).toBeUndefined();
  });

  it('parcelado em boleto: vencimentos mensais e só a 1ª paga', () => {
    const txs = buildTransactions(
      { type: 'expense', amount: 30000, description: 'Curso', date: '2026-12-31', paid: true, installments: 3 },
      id,
      NOW,
    );
    expect(txs.map((t) => t.date)).toEqual(['2026-12-31', '2027-01-31', '2027-02-28']);
    expect(txs.map((t) => t.status)).toEqual(['paid', 'pending', 'pending']);
  });
});

describe('recorrências', () => {
  const rec: FinRecurrence = {
    id: 'r1',
    type: 'expense',
    amount: 150000,
    description: 'Aluguel',
    day: 31,
    startMonth: '2026-11',
    skipped: ['2027-01'],
    createdAt: NOW,
  };

  it('gera só o que falta, respeitando exclusões e dia 31', () => {
    const occ = pendingOccurrences(rec, '2027-02', new Set(['2026-11']));
    expect(occ.map((o) => o.recurrenceMonth)).toEqual(['2026-12', '2027-02']);
    expect(occ[1].date).toBe('2027-02-28');
  });

  it('para no mês final', () => {
    const occ = pendingOccurrences({ ...rec, skipped: [], endMonth: '2026-12' }, '2027-06', new Set());
    expect(occ.map((o) => o.recurrenceMonth)).toEqual(['2026-11', '2026-12']);
  });

  it('no cartão, o mês de referência é o da fatura', () => {
    const occ = pendingOccurrences({ ...rec, day: 15, skipped: [] }, '2026-11', new Set(), { closingDay: 10, dueDay: 17 });
    expect(occ[0].month).toBe('2026-12');
  });
});

describe('totais do mês', () => {
  it('soma previsto e realizado; cartão depende da fatura paga', () => {
    const base = { description: 'x', date: '2026-12-01', month: '2026-12', createdAt: NOW, updatedAt: NOW };
    const txs = [
      { ...base, id: 'a', type: 'income' as const, amount: 500000, status: 'paid' as const },
      { ...base, id: 'b', type: 'expense' as const, amount: 100000, status: 'paid' as const, categoryId: 'casa' },
      { ...base, id: 'c', type: 'expense' as const, amount: 50000, status: 'pending' as const, categoryId: 'casa' },
      { ...base, id: 'd', type: 'expense' as const, amount: 20000, status: 'pending' as const, cardId: 'k' },
    ];
    const paidInv = new Set(['k:2026-12']);
    expect(isSettled(txs[3], paidInv)).toBe(true);
    const t = monthTotals(txs, paidInv);
    expect(t).toEqual({ income: 500000, expense: 170000, incomeSettled: 500000, expenseSettled: 120000, balance: 330000 });
    expect(sumByCategory(txs, 'expense').get('casa')).toBe(150000);
    expect(sumByCategory(txs, 'expense').get('')).toBe(20000);
  });

  it('situação dos vencimentos', () => {
    expect(dueState('2026-11-30', '2026-12-01')).toBe('overdue');
    expect(dueState('2026-12-01', '2026-12-01')).toBe('today');
    expect(dueState('2026-12-08', '2026-12-01')).toBe('soon');
    expect(dueState('2026-12-09', '2026-12-01')).toBe('later');
  });
});

describe('patrimônio', () => {
  const snaps: FinSnapshot[] = [
    { id: 's1', assetId: 'a', date: '2026-10-31', balance: 100000, flow: 0 },
    { id: 's2', assetId: 'a', date: '2026-11-30', balance: 151000, flow: 50000 },
    { id: 's3', assetId: 'a', date: '2026-12-31', balance: 152500, flow: 0 },
  ];

  it('saldo numa data e rendimento descontando aportes', () => {
    expect(balanceAt(snaps, '2026-11-15')).toBe(100000);
    expect(balanceAt(snaps, '2026-10-01')).toBeNull();
    expect(withYields(snaps).map((s) => s.yield)).toEqual([null, 1000, 1500]);
    expect(totalYield(snaps)).toBe(2500);
  });

  it('dívidas reduzem o patrimônio líquido', () => {
    const assets: FinAsset[] = [
      { id: 'a', name: 'Invest', kind: 'investimento', isReserve: false, createdAt: NOW },
      { id: 'd', name: 'Financiamento', kind: 'divida', isReserve: false, createdAt: NOW },
    ];
    const map = new Map([
      ['a', snaps],
      ['d', [{ id: 'x', assetId: 'd', date: '2026-11-01', balance: 40000, flow: 0 }]],
    ]);
    expect(netWorthAt(assets, map, '2026-11-30')).toBe(111000);
  });
});

describe('reserva e metas', () => {
  it('média de despesas ignora meses vazios', () => {
    const m = new Map([
      ['2026-11', 300000],
      ['2026-10', 0],
      ['2026-09', 200000],
      ['2026-12', 999999],
    ]);
    expect(averageMonthlyExpense(m, '2026-12')).toBe(250000);
    expect(averageMonthlyExpense(new Map(), '2026-12')).toBeNull();
  });

  it('valor mensal necessário até o prazo', () => {
    expect(monthlyNeeded(120000, '2026-12-01', '2027-12-01')).toBe(10000);
    expect(monthlyNeeded(0, '2026-12-01', '2027-12-01')).toBeNull();
    expect(monthlyNeeded(500, '2026-12-01')).toBeNull();
  });
});
