import {
  AuditLog,
  DemoDatabase,
  Order,
  PeriodFilter,
  Product,
} from '../types/domain';
import {
  calculateAvailableStock,
  getStockHealth,
  isDateInPeriod,
} from '../utils/calculations';
import { DEMO_TIMEZONE } from '../utils/format';

export interface SalesChartPoint {
  label: string;
  dateKey: string;
  sales: number;
  expenses: number;
  orderCount: number;
}

export interface DashboardMetrics {
  period: PeriodFilter;
  totalSales: number;
  orderCount: number;
  incompleteOrderCount: number;
  unpaidAmount: number;
  unpaidOrderCount: number;
  totalExpenses: number;
  totalPaymentsReceived: number;
  estimatedCOGS: number;
  estimatedProfit: number;
  lowStockProducts: Array<Product & { available: number; health: 'low' | 'out' }>;
  salesChart: SalesChartPoint[];
  recentOrders: Order[];
  recentActivities: AuditLog[];
}

export function computeDashboardMetrics(
  db: DemoDatabase,
  period: PeriodFilter
): DashboardMetrics {
  const periodOrders = db.orders.filter((o) => isDateInPeriod(o.order_date, period));
  const activeOrders = periodOrders.filter((o) => o.order_status !== 'cancelled');

  const totalSales = activeOrders.reduce((sum, o) => sum + o.total_amount, 0);
  const orderCount = periodOrders.length;
  const incompleteOrderCount = periodOrders.filter(
    (o) => o.order_status !== 'completed' && o.order_status !== 'cancelled'
  ).length;

  const unpaidOrders = activeOrders.filter(
    (o) => o.payment_status !== 'paid' && o.total_amount > o.paid_amount
  );
  const unpaidOrderCount = unpaidOrders.length;
  const unpaidAmount = unpaidOrders.reduce(
    (sum, o) => sum + Math.max(0, o.total_amount - o.paid_amount),
    0
  );

  const periodExpenses = db.expenses.filter((e) =>
    isDateInPeriod(e.expense_date, period)
  );
  const totalExpenses = periodExpenses.reduce((sum, e) => sum + e.amount, 0);

  const periodPayments = db.payments.filter((p) =>
    isDateInPeriod(p.payment_date, period)
  );
  const totalPaymentsReceived = periodPayments.reduce((sum, p) => sum + p.amount, 0);

  // HPP estimasi dari item pesanan aktif
  const estimatedCOGS = activeOrders.reduce(
    (sum, o) =>
      sum +
      o.items.reduce((itemSum, it) => itemSum + it.cost_price * it.quantity, 0),
    0
  );

  // Estimasi laba operasional sederhana: Penjualan - HPP - Pengeluaran non-stok (atau total penjualan - pengeluaran operasional & HPP)
  // Agar transparan dan mudah dipahami di simulasi: Total Penjualan - Total HPP - Pengeluaran Operasional (non pembelian stok)
  const operatingExpenses = periodExpenses
    .filter((e) => e.category !== 'Pembelian Stok')
    .reduce((sum, e) => sum + e.amount, 0);
  const estimatedProfit = totalSales - estimatedCOGS - operatingExpenses;

  const lowStockProducts = db.products
    .filter((p) => p.status === 'active')
    .map((p) => ({
      ...p,
      available: calculateAvailableStock(p),
      health: getStockHealth(p),
    }))
    .filter((p): p is Product & { available: number; health: 'low' | 'out' } =>
      p.health === 'low' || p.health === 'out'
    )
    .sort((a, b) => a.available - b.available);

  // Build chart series grouped by date
  const dateFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: DEMO_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const labelFormatter = new Intl.DateTimeFormat('id-ID', {
    timeZone: DEMO_TIMEZONE,
    day: '2-digit',
    month: 'short',
  });

  const bucketMap = new Map<string, SalesChartPoint>();

  // Buat rentang minimal 7 titik hari terakhir agar grafik selalu rapi
  const daysBack = period === '7d' ? 6 : 13;
  for (let i = daysBack; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = dateFormatter.format(d);
    bucketMap.set(key, {
      dateKey: key,
      label: labelFormatter.format(d),
      sales: 0,
      expenses: 0,
      orderCount: 0,
    });
  }

  for (const ord of activeOrders) {
    const d = new Date(ord.order_date);
    const key = dateFormatter.format(d);
    const existing = bucketMap.get(key) ?? {
      dateKey: key,
      label: labelFormatter.format(d),
      sales: 0,
      expenses: 0,
      orderCount: 0,
    };
    existing.sales += ord.total_amount;
    existing.orderCount += 1;
    bucketMap.set(key, existing);
  }

  for (const exp of periodExpenses) {
    const d = new Date(exp.expense_date);
    const key = dateFormatter.format(d);
    const existing = bucketMap.get(key) ?? {
      dateKey: key,
      label: labelFormatter.format(d),
      sales: 0,
      expenses: 0,
      orderCount: 0,
    };
    existing.expenses += exp.amount;
    bucketMap.set(key, existing);
  }

  const salesChart = Array.from(bucketMap.values())
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    .slice(-14);

  const recentOrders = [...db.orders]
    .sort((a, b) => new Date(b.order_date).getTime() - new Date(a.order_date).getTime())
    .slice(0, 6);

  const recentActivities = db.audit_logs.slice(0, 8);

  return {
    period,
    totalSales,
    orderCount,
    incompleteOrderCount,
    unpaidAmount,
    unpaidOrderCount,
    totalExpenses,
    totalPaymentsReceived,
    estimatedCOGS,
    estimatedProfit,
    lowStockProducts,
    salesChart,
    recentOrders,
    recentActivities,
  };
}
