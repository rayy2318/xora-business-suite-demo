import {
  DemoDatabase,
  DemoUser,
  Expense,
  ExpenseCategory,
  Order,
  Payment,
  PaymentMethod,
} from '../types/domain';
import { calculatePaymentSummary } from '../utils/calculations';
import { formatIDR, generateId } from '../utils/format';
import { assertPermission } from '../utils/permissions';
import { appendAuditLog } from './auditService';

export interface RecordPaymentInput {
  order_id: string;
  amount: number;
  method: PaymentMethod;
  payment_date?: string;
  reference_code?: string;
  notes?: string;
}

export function recordPayment(
  currentDb: DemoDatabase,
  actor: DemoUser,
  input: RecordPaymentInput
): { db: DemoDatabase; payment: Payment; order: Order } {
  assertPermission(actor.role, 'record_payments', 'mencatat pembayaran');

  const db = structuredClone(currentDb);
  const order = db.orders.find((o) => o.id === input.order_id);
  if (!order) {
    throw new Error('Pesanan tidak ditemukan.');
  }
  if (order.order_status === 'cancelled') {
    throw new Error('Tidak dapat mencatat pembayaran pada pesanan yang dibatalkan.');
  }

  const amount = Math.round(Number(input.amount));
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Nominal pembayaran harus lebih dari Rp 0.');
  }

  const remaining = Math.max(0, order.total_amount - order.paid_amount);
  if (remaining <= 0) {
    throw new Error(`Pesanan ${order.order_number} sudah lunas.`);
  }
  if (amount > remaining) {
    throw new Error(
      `Nominal pembayaran (${formatIDR(amount)}) melebihi sisa tagihan pesanan (${formatIDR(remaining)}).`
    );
  }

  const now = new Date().toISOString();
  const summary = calculatePaymentSummary(
    order.total_amount,
    order.paid_amount,
    amount
  );

  const refCode =
    input.reference_code?.trim() ||
    `PAY-SIM-${String(db.payments.length + 1).padStart(3, '0')}`;

  const payment: Payment = {
    id: generateId('pay'),
    tenant_id: db.tenant.id,
    order_id: order.id,
    order_number: order.order_number,
    customer_name: order.customer_name,
    amount,
    method: input.method,
    payment_date: input.payment_date || now,
    reference_code: refCode,
    notes: input.notes?.trim() || 'Pembayaran tercatat (Simulasi)',
    recorded_by: actor.name,
    recorded_by_role: actor.role,
    created_at: now,
  };

  // Riwayat pembayaran bersifat append-only (tidak menghapus riwayat sebelumnya)
  db.payments.unshift(payment);
  order.paid_amount = summary.paid_amount;
  order.payment_status = summary.payment_status;
  order.updated_at = now;

  appendAuditLog(db, actor, {
    action_type: 'payment_recorded',
    entity_type: 'Payment',
    entity_id: payment.reference_code,
    summary: `Mencatat pembayaran ${formatIDR(amount)} (${payment.method}) untuk pesanan ${order.order_number}. Status pembayaran: ${order.payment_status}.`,
  });

  return { db, payment, order };
}

export interface RecordExpenseInput {
  expense_date?: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  payment_method: PaymentMethod;
  notes?: string;
}

export function recordExpense(
  currentDb: DemoDatabase,
  actor: DemoUser,
  input: RecordExpenseInput
): { db: DemoDatabase; expense: Expense } {
  assertPermission(actor.role, 'manage_expenses', 'mencatat pengeluaran');

  const amount = Math.round(Number(input.amount));
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Nominal pengeluaran harus lebih dari Rp 0.');
  }
  const desc = input.description.trim();
  if (!desc) {
    throw new Error('Deskripsi pengeluaran wajib diisi.');
  }

  const db = structuredClone(currentDb);
  const now = new Date().toISOString();

  const expense: Expense = {
    id: generateId('exp'),
    tenant_id: db.tenant.id,
    expense_date: input.expense_date || now,
    category: input.category,
    description: desc,
    amount,
    payment_method: input.payment_method,
    notes: input.notes?.trim() || '',
    recorded_by: actor.name,
    recorded_by_role: actor.role,
    created_at: now,
  };

  db.expenses.unshift(expense);

  appendAuditLog(db, actor, {
    action_type: 'expense_recorded',
    entity_type: 'Expense',
    entity_id: expense.id,
    summary: `Mencatat pengeluaran kategori ${expense.category} sebesar ${formatIDR(expense.amount)} (${expense.description}).`,
  });

  return { db, expense };
}
