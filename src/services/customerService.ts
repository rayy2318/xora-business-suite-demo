import { Customer, DemoDatabase, DemoUser } from '../types/domain';
import { generateId } from '../utils/format';
import { assertPermission } from '../utils/permissions';
import { appendAuditLog } from './auditService';

export interface CustomerInput {
  name: string;
  phone: string;
  email?: string;
  address: string;
  segment: 'Reguler' | 'Grosir' | 'VIP';
  notes?: string;
}

export interface CustomerMetrics {
  orderCount: number;
  completedOrderCount: number;
  totalSpent: number;
  unpaidAmount: number;
  lastOrderDate?: string;
}

export function getCustomerMetrics(
  db: DemoDatabase,
  customerId: string
): CustomerMetrics {
  const customerOrders = db.orders.filter(
    (o) => o.customer_id === customerId && o.order_status !== 'cancelled'
  );
  const completed = customerOrders.filter((o) => o.order_status === 'completed');
  const totalSpent = customerOrders.reduce((sum, o) => sum + o.total_amount, 0);
  const unpaidAmount = customerOrders.reduce(
    (sum, o) => sum + Math.max(0, o.total_amount - o.paid_amount),
    0
  );
  const sorted = [...customerOrders].sort(
    (a, b) => new Date(b.order_date).getTime() - new Date(a.order_date).getTime()
  );

  return {
    orderCount: customerOrders.length,
    completedOrderCount: completed.length,
    totalSpent,
    unpaidAmount,
    lastOrderDate: sorted[0]?.order_date,
  };
}

export function createCustomer(
  currentDb: DemoDatabase,
  actor: DemoUser,
  input: CustomerInput,
  options?: { bypassPermissionForPublicOrder?: boolean }
): { db: DemoDatabase; customer: Customer } {
  if (!options?.bypassPermissionForPublicOrder) {
    assertPermission(actor.role, 'manage_customers', 'menambah pelanggan baru');
  }

  const name = input.name.trim();
  const phone = input.phone.trim();
  const address = input.address.trim();

  if (!name || !phone) {
    throw new Error('Nama pelanggan dan nomor telepon wajib diisi.');
  }

  const db = structuredClone(currentDb);
  const now = new Date().toISOString();

  const customer: Customer = {
    id: generateId('cust'),
    tenant_id: db.tenant.id,
    name,
    phone,
    email: input.email?.trim() || '',
    address: address || '-',
    segment: input.segment || 'Reguler',
    notes: input.notes?.trim() || '',
    created_at: now,
    updated_at: now,
  };

  db.customers.unshift(customer);

  appendAuditLog(db, actor, {
    action_type: 'customer_created',
    entity_type: 'Customer',
    entity_id: customer.id,
    summary: `Menambahkan pelanggan "${customer.name}" (${customer.phone}).`,
  });

  return { db, customer };
}

export function updateCustomer(
  currentDb: DemoDatabase,
  actor: DemoUser,
  customerId: string,
  input: CustomerInput
): { db: DemoDatabase; customer: Customer } {
  assertPermission(actor.role, 'manage_customers', 'mengubah data pelanggan');

  const db = structuredClone(currentDb);
  const customer = db.customers.find((c) => c.id === customerId);
  if (!customer) {
    throw new Error('Pelanggan tidak ditemukan.');
  }
  const name = input.name.trim();
  const phone = input.phone.trim();
  if (!name || !phone) {
    throw new Error('Nama pelanggan dan nomor telepon wajib diisi.');
  }

  customer.name = name;
  customer.phone = phone;
  customer.email = input.email?.trim() ?? '';
  customer.address = input.address.trim() || '-';
  customer.segment = input.segment;
  customer.notes = input.notes?.trim() ?? '';
  customer.updated_at = new Date().toISOString();

  appendAuditLog(db, actor, {
    action_type: 'customer_updated',
    entity_type: 'Customer',
    entity_id: customer.id,
    summary: `Memperbarui profil pelanggan "${customer.name}".`,
  });

  return { db, customer };
}
