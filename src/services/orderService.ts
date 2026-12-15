import {
  DemoDatabase,
  DemoUser,
  Order,
  OrderChannel,
  OrderStatus,
} from '../types/domain';
import {
  calculateAvailableStock,
  calculateOrderTotals,
  canEditOrderFields,
  validateOrderStatusTransition,
} from '../utils/calculations';
import { formatIDR, generateId, ORDER_STATUS_LABELS } from '../utils/format';
import { assertPermission } from '../utils/permissions';
import { appendAuditLog } from './auditService';
import {
  deductStockForOrderInPlace,
  releaseStockForOrderInPlace,
  reserveStockForOrderInPlace,
} from './productInventoryService';

export interface CreateOrderInput {
  customer_id?: string;
  customer_name?: string;
  customer_phone?: string;
  shipping_address?: string;
  channel: OrderChannel;
  items: Array<{ product_id: string; quantity: number }>;
  discount?: number;
  additional_fee?: number;
  initial_status?: 'draft' | 'pending' | 'confirmed';
  notes?: string;
  isPublicWebsiteOrder?: boolean;
}

function generateNextOrderNumber(db: DemoDatabase): string {
  const year = new Date().getFullYear();
  const prefix = `NM-${year}-`;
  let maxSeq = 0;
  for (const ord of db.orders) {
    if (ord.order_number.startsWith(prefix)) {
      const seq = Number.parseInt(ord.order_number.slice(prefix.length), 10);
      if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export function createOrder(
  currentDb: DemoDatabase,
  actor: DemoUser,
  input: CreateOrderInput
): { db: DemoDatabase; order: Order } {
  if (!input.isPublicWebsiteOrder) {
    assertPermission(actor.role, 'manage_orders', 'membuat pesanan baru');
  }

  const db = structuredClone(currentDb);
  const now = new Date().toISOString();

  // Cari atau buat pelanggan
  let customer = input.customer_id
    ? db.customers.find((c) => c.id === input.customer_id)
    : undefined;

  if (!customer) {
    const cleanPhone = (input.customer_phone || '').trim();
    const cleanName = (input.customer_name || '').trim();
    if (!cleanName || !cleanPhone) {
      throw new Error('Data pelanggan (nama dan nomor telepon) wajib diisi.');
    }
    const existingByPhone = db.customers.find(
      (c) => c.phone.replace(/\D/g, '') === cleanPhone.replace(/\D/g, '')
    );
    if (existingByPhone) {
      customer = existingByPhone;
    } else {
      customer = {
        id: generateId('cust'),
        tenant_id: db.tenant.id,
        name: cleanName,
        phone: cleanPhone,
        email: '',
        address: (input.shipping_address || '').trim() || '-',
        segment: 'Reguler',
        notes:
          input.channel === 'Website'
            ? 'Pelanggan terdaftar otomatis dari Formulir Website (/order).'
            : '',
        created_at: now,
        updated_at: now,
      };
      db.customers.unshift(customer);
    }
  }

  // Resolve produk & hitung total dari harga di aplikasi
  if (!input.items || input.items.length === 0) {
    throw new Error('Minimal satu produk harus dipilih.');
  }

  // Gabungkan item dengan product_id sama
  const mergedQty = new Map<string, number>();
  for (const row of input.items) {
    const qty = Math.floor(Number(row.quantity));
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new Error('Kuantitas setiap item harus lebih dari 0.');
    }
    mergedQty.set(row.product_id, (mergedQty.get(row.product_id) ?? 0) + qty);
  }

  const resolvedInputs = Array.from(mergedQty.entries()).map(
    ([productId, quantity]) => {
      const product = db.products.find((p) => p.id === productId);
      if (!product) {
        throw new Error(`Produk dengan ID "${productId}" tidak ditemukan.`);
      }
      if (product.status !== 'active') {
        throw new Error(`Produk "${product.name}" sedang nonaktif.`);
      }
      const available = calculateAvailableStock(product);
      if (available < quantity) {
        throw new Error(
          `Stok "${product.name}" tidak mencukupi. Tersedia ${available} ${product.unit}, diminta ${quantity} ${product.unit}.`
        );
      }
      return { product, quantity };
    }
  );

  const totals = calculateOrderTotals(
    resolvedInputs,
    input.discount ?? 0,
    input.additional_fee ?? 0
  );

  const initialStatus: OrderStatus = input.isPublicWebsiteOrder
    ? 'pending'
    : input.initial_status ?? 'pending';

  const orderNumber = generateNextOrderNumber(db);
  const order: Order = {
    id: generateId('ord'),
    tenant_id: db.tenant.id,
    order_number: orderNumber,
    customer_id: customer.id,
    customer_name: customer.name,
    customer_phone: input.customer_phone?.trim() || customer.phone,
    shipping_address: input.shipping_address?.trim() || customer.address,
    channel: input.isPublicWebsiteOrder ? 'Website' : input.channel,
    order_date: now,
    items: totals.items,
    subtotal: totals.subtotal,
    discount: totals.discount,
    additional_fee: totals.additional_fee,
    total_amount: totals.total_amount,
    paid_amount: 0,
    order_status: initialStatus,
    payment_status: totals.total_amount === 0 ? 'paid' : 'unpaid',
    stock_reserved: false,
    stock_deducted: false,
    notes: (input.notes || '').trim(),
    created_at: now,
    updated_at: now,
  };

  if (initialStatus === 'confirmed') {
    reserveStockForOrderInPlace(db, order, actor);
  }

  db.orders.unshift(order);

  db.order_status_history.unshift({
    id: generateId('osh'),
    tenant_id: db.tenant.id,
    order_id: order.id,
    from_status: null,
    to_status: initialStatus,
    changed_by: input.isPublicWebsiteOrder ? customer.name : actor.name,
    changed_by_role: actor.role,
    note: input.isPublicWebsiteOrder
      ? 'Pesanan dikirim pelanggan melalui halaman /order (Website).'
      : `Pesanan dibuat melalui kanal ${order.channel}.`,
    created_at: now,
  });

  appendAuditLog(
    db,
    input.isPublicWebsiteOrder
      ? { name: `${customer.name} (Formulir Website)`, role: 'operator' }
      : actor,
    {
      action_type: 'order_created',
      entity_type: 'Order',
      entity_id: order.order_number,
      summary: `Pesanan baru ${order.order_number} (${order.channel}) untuk ${order.customer_name} senilai ${formatIDR(order.total_amount)}.`,
    }
  );

  return { db, order };
}

export interface UpdateOrderDetailsInput {
  shipping_address?: string;
  discount?: number;
  additional_fee?: number;
  notes?: string;
}

export function updateOrderDetails(
  currentDb: DemoDatabase,
  actor: DemoUser,
  orderId: string,
  input: UpdateOrderDetailsInput
): { db: DemoDatabase; order: Order } {
  assertPermission(actor.role, 'manage_orders', 'mengubah detail pesanan');

  const db = structuredClone(currentDb);
  const order = db.orders.find((o) => o.id === orderId);
  if (!order) {
    throw new Error('Pesanan tidak ditemukan.');
  }

  const editable = canEditOrderFields(order.order_status);
  // Catatan tetap boleh ditambahkan pada pesanan yang belum selesai/batal
  const isTerminal =
    order.order_status === 'completed' || order.order_status === 'cancelled';
  if (isTerminal) {
    throw new Error(
      'Pesanan yang sudah selesai atau dibatalkan tidak dapat diubah lagi.'
    );
  }

  if (typeof input.notes === 'string') {
    order.notes = input.notes.trim();
  }

  if (editable) {
    if (typeof input.shipping_address === 'string' && input.shipping_address.trim()) {
      order.shipping_address = input.shipping_address.trim();
    }
    if (
      typeof input.discount === 'number' ||
      typeof input.additional_fee === 'number'
    ) {
      const nextDiscount = Math.max(
        0,
        Math.min(order.subtotal, Math.round(input.discount ?? order.discount))
      );
      const nextFee = Math.max(
        0,
        Math.round(input.additional_fee ?? order.additional_fee)
      );
      order.discount = nextDiscount;
      order.additional_fee = nextFee;
      order.total_amount = Math.max(0, order.subtotal - nextDiscount + nextFee);
      if (order.paid_amount >= order.total_amount) {
        order.payment_status = 'paid';
      } else if (order.paid_amount > 0) {
        order.payment_status = 'partially_paid';
      } else {
        order.payment_status = 'unpaid';
      }
    }
  } else if (
    input.discount !== undefined ||
    input.additional_fee !== undefined ||
    input.shipping_address !== undefined
  ) {
    throw new Error(
      `Alamat, diskon, dan biaya tambahan hanya bisa diedit saat status Draf, Menunggu Konfirmasi, atau Ditahan (status saat ini: ${ORDER_STATUS_LABELS[order.order_status]}). Anda tetap bisa memperbarui catatan.`
    );
  }

  order.updated_at = new Date().toISOString();

  appendAuditLog(db, actor, {
    action_type: 'order_updated',
    entity_type: 'Order',
    entity_id: order.order_number,
    summary: `Memperbarui detail/catatan pesanan ${order.order_number}.`,
  });

  return { db, order };
}

export function changeOrderStatus(
  currentDb: DemoDatabase,
  actor: DemoUser,
  orderId: string,
  nextStatus: OrderStatus,
  note?: string
): { db: DemoDatabase; order: Order } {
  if (nextStatus === 'cancelled') {
    assertPermission(actor.role, 'cancel_orders', 'membatalkan pesanan');
  } else {
    assertPermission(actor.role, 'manage_orders', 'mengubah status pesanan');
  }

  const db = structuredClone(currentDb);
  const order = db.orders.find((o) => o.id === orderId);
  if (!order) {
    throw new Error('Pesanan tidak ditemukan.');
  }

  const transition = validateOrderStatusTransition(order.order_status, nextStatus);
  if (!transition.valid) {
    throw new Error(transition.reason || 'Perubahan status tidak valid.');
  }

  const prevStatus = order.order_status;

  // Integrasi stok berdasarkan aturan status:
  // 1. Saat dikonfirmasi -> reservasi stok (jika belum direservasi)
  if (nextStatus === 'confirmed' && !order.stock_reserved) {
    reserveStockForOrderInPlace(db, order, actor);
  }
  // 2. Saat selesai -> keluarkan stok fisik & bersihkan reservasi
  if (nextStatus === 'completed') {
    deductStockForOrderInPlace(db, order, actor);
  }
  // 3. Saat dibatalkan -> lepaskan reservasi stok (jika sebelumnya sudah direservasi)
  if (nextStatus === 'cancelled') {
    releaseStockForOrderInPlace(db, order, actor);
    if (order.paid_amount > 0) {
      order.payment_status = 'refunded';
    }
  }

  order.order_status = nextStatus;
  order.updated_at = new Date().toISOString();

  db.order_status_history.unshift({
    id: generateId('osh'),
    tenant_id: db.tenant.id,
    order_id: order.id,
    from_status: prevStatus,
    to_status: nextStatus,
    changed_by: actor.name,
    changed_by_role: actor.role,
    note:
      note?.trim() ||
      `Status diubah dari ${ORDER_STATUS_LABELS[prevStatus]} menjadi ${ORDER_STATUS_LABELS[nextStatus]}.`,
    created_at: order.updated_at,
  });

  appendAuditLog(db, actor, {
    action_type: 'order_status_changed',
    entity_type: 'Order',
    entity_id: order.order_number,
    summary: `Mengubah status pesanan ${order.order_number}: ${ORDER_STATUS_LABELS[prevStatus]} → ${ORDER_STATUS_LABELS[nextStatus]}.`,
  });

  return { db, order };
}
