import { DemoDatabase, ExpenseCategory, PeriodFilter } from '../types/domain';
import {
  calculateAvailableStock,
  getStockHealth,
  isDateInPeriod,
} from '../utils/calculations';

export interface BestSellerRow {
  product_id: string;
  sku: string;
  product_name: string;
  quantity_sold: number;
  revenue: number;
  gross_profit: number;
}

export interface BusinessReport {
  period: PeriodFilter;
  generated_at: string;
  sales: {
    gross_sales: number;
    total_discount: number;
    additional_fees: number;
    net_sales: number;
    completed_sales: number;
  };
  orders: {
    total: number;
    completed: number;
    active: number;
    cancelled: number;
    by_channel: Record<string, number>;
  };
  best_sellers: BestSellerRow[];
  low_stock: Array<{
    sku: string;
    name: string;
    stock_on_hand: number;
    stock_reserved: number;
    available: number;
    min_stock: number;
    health: 'low' | 'out';
  }>;
  payments: {
    total_received: number;
    transaction_count: number;
    outstanding_receivables: number;
    by_method: Record<string, number>;
  };
  expenses: {
    total_expenses: number;
    transaction_count: number;
    by_category: Array<{ category: ExpenseCategory; amount: number }>;
  };
  profit_summary: {
    net_sales: number;
    estimated_cogs: number;
    gross_profit: number;
    operating_expenses: number;
    total_recorded_expenses: number;
    estimated_net_profit: number;
    cash_net_flow: number;
  };
}

export function buildBusinessReport(
  db: DemoDatabase,
  period: PeriodFilter
): BusinessReport {
  const periodOrders = db.orders.filter((o) => isDateInPeriod(o.order_date, period));
  const nonCancelled = periodOrders.filter((o) => o.order_status !== 'cancelled');
  const completedOrders = periodOrders.filter((o) => o.order_status === 'completed');
  const cancelledOrders = periodOrders.filter((o) => o.order_status === 'cancelled');

  const gross_sales = nonCancelled.reduce((s, o) => s + o.subtotal, 0);
  const total_discount = nonCancelled.reduce((s, o) => s + o.discount, 0);
  const additional_fees = nonCancelled.reduce((s, o) => s + o.additional_fee, 0);
  const net_sales = nonCancelled.reduce((s, o) => s + o.total_amount, 0);
  const completed_sales = completedOrders.reduce((s, o) => s + o.total_amount, 0);

  const by_channel: Record<string, number> = {};
  for (const ord of periodOrders) {
    by_channel[ord.channel] = (by_channel[ord.channel] || 0) + 1;
  }

  const bestSellerMap = new Map<string, BestSellerRow>();
  let estimated_cogs = 0;

  for (const ord of nonCancelled) {
    for (const item of ord.items) {
      const itemCost = item.cost_price * item.quantity;
      estimated_cogs += itemCost;
      const existing = bestSellerMap.get(item.product_id) ?? {
        product_id: item.product_id,
        sku: item.sku,
        product_name: item.product_name,
        quantity_sold: 0,
        revenue: 0,
        gross_profit: 0,
      };
      existing.quantity_sold += item.quantity;
      existing.revenue += item.subtotal;
      existing.gross_profit += item.subtotal - itemCost;
      bestSellerMap.set(item.product_id, existing);
    }
  }

  const best_sellers = Array.from(bestSellerMap.values()).sort(
    (a, b) => b.revenue - a.revenue
  );

  const low_stock = db.products
    .filter((p) => p.status === 'active')
    .map((p) => ({
      sku: p.sku,
      name: p.name,
      stock_on_hand: p.stock_on_hand,
      stock_reserved: p.stock_reserved,
      available: calculateAvailableStock(p),
      min_stock: p.min_stock,
      health: getStockHealth(p),
    }))
    .filter((p): p is {
      sku: string;
      name: string;
      stock_on_hand: number;
      stock_reserved: number;
      available: number;
      min_stock: number;
      health: 'low' | 'out';
    } => p.health === 'low' || p.health === 'out')
    .sort((a, b) => a.available - b.available);

  const periodPayments = db.payments.filter((p) =>
    isDateInPeriod(p.payment_date, period)
  );
  const total_received = periodPayments.reduce((s, p) => s + p.amount, 0);
  const by_method: Record<string, number> = {};
  for (const pay of periodPayments) {
    by_method[pay.method] = (by_method[pay.method] || 0) + pay.amount;
  }
  const outstanding_receivables = nonCancelled.reduce(
    (s, o) => s + Math.max(0, o.total_amount - o.paid_amount),
    0
  );

  const periodExpenses = db.expenses.filter((e) =>
    isDateInPeriod(e.expense_date, period)
  );
  const total_expenses = periodExpenses.reduce((s, e) => s + e.amount, 0);
  const expenseByCatMap = new Map<ExpenseCategory, number>();
  for (const exp of periodExpenses) {
    expenseByCatMap.set(
      exp.category,
      (expenseByCatMap.get(exp.category) ?? 0) + exp.amount
    );
  }
  const by_category = Array.from(expenseByCatMap.entries())
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);

  const operating_expenses = periodExpenses
    .filter((e) => e.category !== 'Pembelian Stok')
    .reduce((s, e) => s + e.amount, 0);

  const gross_profit = net_sales - estimated_cogs;
  const estimated_net_profit = gross_profit - operating_expenses;
  const cash_net_flow = total_received - total_expenses;

  return {
    period,
    generated_at: new Date().toISOString(),
    sales: {
      gross_sales,
      total_discount,
      additional_fees,
      net_sales,
      completed_sales,
    },
    orders: {
      total: periodOrders.length,
      completed: completedOrders.length,
      active: nonCancelled.length - completedOrders.length,
      cancelled: cancelledOrders.length,
      by_channel,
    },
    best_sellers,
    low_stock,
    payments: {
      total_received,
      transaction_count: periodPayments.length,
      outstanding_receivables,
      by_method,
    },
    expenses: {
      total_expenses,
      transaction_count: periodExpenses.length,
      by_category,
    },
    profit_summary: {
      net_sales,
      estimated_cogs,
      gross_profit,
      operating_expenses,
      total_recorded_expenses: total_expenses,
      estimated_net_profit,
      cash_net_flow,
    },
  };
}
