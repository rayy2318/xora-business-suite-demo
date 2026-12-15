import {
  DemoDatabase,
  DemoUser,
  Order,
  Product,
  ProductStatus,
  StockMovement,
  StockMovementType,
} from '../types/domain';
import {
  calculateAvailableStock,
  validateStockAdjustment,
} from '../utils/calculations';
import { generateId } from '../utils/format';
import { assertPermission } from '../utils/permissions';
import { appendAuditLog } from './auditService';

export interface ProductInput {
  sku: string;
  name: string;
  category: string;
  unit: string;
  selling_price: number;
  cost_price: number;
  stock_on_hand?: number;
  min_stock: number;
  status: ProductStatus;
  description?: string;
}

export function createProduct(
  currentDb: DemoDatabase,
  actor: DemoUser,
  input: ProductInput
): { db: DemoDatabase; product: Product } {
  assertPermission(actor.role, 'manage_products', 'menambah produk baru');

  const db = structuredClone(currentDb);
  const skuTrimmed = input.sku.trim().toUpperCase();
  const nameTrimmed = input.name.trim();
  if (!skuTrimmed || !nameTrimmed) {
    throw new Error('SKU dan nama produk wajib diisi.');
  }
  if (db.products.some((p) => p.sku.toUpperCase() === skuTrimmed)) {
    throw new Error(`SKU "${skuTrimmed}" sudah digunakan oleh produk lain.`);
  }
  if (input.selling_price < 0 || input.cost_price < 0) {
    throw new Error('Harga jual dan harga modal tidak boleh negatif.');
  }
  const initialStock = Math.max(0, Math.floor(Number(input.stock_on_hand ?? 0)));
  const minStock = Math.max(0, Math.floor(Number(input.min_stock ?? 0)));
  const now = new Date().toISOString();

  const product: Product = {
    id: generateId('prod'),
    tenant_id: db.tenant.id,
    sku: skuTrimmed,
    name: nameTrimmed,
    category: input.category.trim() || 'Umum',
    unit: input.unit.trim() || 'Pcs',
    selling_price: Math.round(input.selling_price),
    cost_price: Math.round(input.cost_price),
    stock_on_hand: initialStock,
    stock_reserved: 0,
    min_stock: minStock,
    status: input.status,
    description: input.description?.trim() || '',
    created_at: now,
    updated_at: now,
  };

  db.products.unshift(product);

  if (initialStock > 0) {
    db.stock_movements.unshift({
      id: generateId('stk'),
      tenant_id: db.tenant.id,
      product_id: product.id,
      product_name: product.name,
      sku: product.sku,
      type: 'initial',
      quantity: initialStock,
      on_hand_before: 0,
      on_hand_after: initialStock,
      reserved_before: 0,
      reserved_after: 0,
      available_after: initialStock,
      reference_type: 'manual',
      note: 'Stok awal saat penambahan produk baru',
      actor_name: actor.name,
      actor_role: actor.role,
      created_at: now,
    });
  }

  appendAuditLog(db, actor, {
    action_type: 'product_created',
    entity_type: 'Product',
    entity_id: product.sku,
    summary: `Menambahkan produk "${product.name}" (SKU: ${product.sku}) dengan stok awal ${initialStock} ${product.unit}.`,
  });

  return { db, product };
}

export function updateProduct(
  currentDb: DemoDatabase,
  actor: DemoUser,
  productId: string,
  input: Omit<ProductInput, 'stock_on_hand'>
): { db: DemoDatabase; product: Product } {
  assertPermission(actor.role, 'manage_products', 'mengubah data produk');

  const db = structuredClone(currentDb);
  const product = db.products.find((p) => p.id === productId);
  if (!product) {
    throw new Error('Produk tidak ditemukan.');
  }

  const skuTrimmed = input.sku.trim().toUpperCase();
  const nameTrimmed = input.name.trim();
  if (!skuTrimmed || !nameTrimmed) {
    throw new Error('SKU dan nama produk wajib diisi.');
  }
  if (
    db.products.some(
      (p) => p.id !== productId && p.sku.toUpperCase() === skuTrimmed
    )
  ) {
    throw new Error(`SKU "${skuTrimmed}" sudah digunakan oleh produk lain.`);
  }
  if (input.selling_price < 0 || input.cost_price < 0) {
    throw new Error('Harga jual dan harga modal tidak boleh negatif.');
  }

  product.sku = skuTrimmed;
  product.name = nameTrimmed;
  product.category = input.category.trim() || product.category;
  product.unit = input.unit.trim() || product.unit;
  product.selling_price = Math.round(input.selling_price);
  product.cost_price = Math.round(input.cost_price);
  product.min_stock = Math.max(0, Math.floor(Number(input.min_stock)));
  product.status = input.status;
  product.description = input.description?.trim() ?? product.description;
  product.updated_at = new Date().toISOString();

  appendAuditLog(db, actor, {
    action_type: 'product_updated',
    entity_type: 'Product',
    entity_id: product.sku,
    summary: `Memperbarui informasi produk "${product.name}" (SKU: ${product.sku}).`,
  });

  return { db, product };
}

export interface StockAdjustmentInput {
  product_id: string;
  adjustment_type: 'restock' | 'adjustment_in' | 'adjustment_out';
  quantity: number;
  note: string;
  reference_type?: 'manual' | 'ai_proposal';
  reference_id?: string;
}

export function adjustProductStock(
  currentDb: DemoDatabase,
  actor: DemoUser,
  input: StockAdjustmentInput
): { db: DemoDatabase; product: Product; movement: StockMovement } {
  assertPermission(actor.role, 'adjust_stock', 'melakukan penyesuaian stok');

  const db = structuredClone(currentDb);
  const product = db.products.find((p) => p.id === input.product_id);
  if (!product) {
    throw new Error('Produk tidak ditemukan.');
  }

  const qty = Math.floor(Number(input.quantity));
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new Error('Jumlah penyesuaian stok harus lebih dari 0.');
  }

  const delta = input.adjustment_type === 'adjustment_out' ? -qty : qty;
  const check = validateStockAdjustment(
    product.stock_on_hand,
    product.stock_reserved,
    delta
  );
  if (!check.valid) {
    throw new Error(check.reason || 'Penyesuaian stok tidak valid.');
  }

  const onHandBefore = product.stock_on_hand;
  const reservedBefore = product.stock_reserved;
  product.stock_on_hand = check.nextOnHand;
  product.updated_at = new Date().toISOString();

  const movement: StockMovement = {
    id: generateId('stk'),
    tenant_id: db.tenant.id,
    product_id: product.id,
    product_name: product.name,
    sku: product.sku,
    type: input.adjustment_type as StockMovementType,
    quantity: qty,
    on_hand_before: onHandBefore,
    on_hand_after: product.stock_on_hand,
    reserved_before: reservedBefore,
    reserved_after: product.stock_reserved,
    available_after: calculateAvailableStock(product),
    reference_type: input.reference_type ?? 'manual',
    reference_id: input.reference_id,
    note: input.note.trim() || 'Penyesuaian stok manual',
    actor_name: actor.name,
    actor_role: actor.role,
    created_at: new Date().toISOString(),
  };

  db.stock_movements.unshift(movement);

  appendAuditLog(db, actor, {
    action_type: 'stock_adjusted',
    entity_type: 'Product',
    entity_id: product.sku,
    summary: `Penyesuaian stok "${product.name}" (${delta > 0 ? `+${qty}` : `-${qty}`} ${product.unit}). Stok fisik: ${onHandBefore} → ${product.stock_on_hand}.`,
  });

  return { db, product, movement };
}

/**
 * Helper internal untuk reservasi stok saat pesanan dikonfirmasi.
 * Memvalidasi ketersediaan stok semua item sebelum mengubah satu pun data.
 */
export function reserveStockForOrderInPlace(
  db: DemoDatabase,
  order: Order,
  actor: Pick<DemoUser, 'name' | 'role'>
): void {
  if (order.stock_reserved || order.stock_deducted) return;

  // Validasi semua item terlebih dahulu (atomic check)
  for (const item of order.items) {
    const product = db.products.find((p) => p.id === item.product_id);
    if (!product) {
      throw new Error(`Produk "${item.product_name}" tidak ditemukan di inventori.`);
    }
    const available = calculateAvailableStock(product);
    if (available < item.quantity) {
      throw new Error(
        `Stok tersedia tidak mencukupi untuk "${product.name}". Dibutuhkan ${item.quantity} ${product.unit}, tersedia ${available} ${product.unit}.`
      );
    }
  }

  const now = new Date().toISOString();
  for (const item of order.items) {
    const product = db.products.find((p) => p.id === item.product_id)!;
    const resBefore = product.stock_reserved;
    product.stock_reserved += item.quantity;
    product.updated_at = now;

    db.stock_movements.unshift({
      id: generateId('stk'),
      tenant_id: db.tenant.id,
      product_id: product.id,
      product_name: product.name,
      sku: product.sku,
      type: 'reserve',
      quantity: item.quantity,
      on_hand_before: product.stock_on_hand,
      on_hand_after: product.stock_on_hand,
      reserved_before: resBefore,
      reserved_after: product.stock_reserved,
      available_after: calculateAvailableStock(product),
      reference_type: 'order',
      reference_id: order.order_number,
      note: `Reservasi stok untuk konfirmasi pesanan ${order.order_number}`,
      actor_name: actor.name,
      actor_role: actor.role,
      created_at: now,
    });
  }

  order.stock_reserved = true;
}

/**
 * Helper internal untuk pengeluaran stok saat pesanan selesai.
 */
export function deductStockForOrderInPlace(
  db: DemoDatabase,
  order: Order,
  actor: Pick<DemoUser, 'name' | 'role'>
): void {
  if (order.stock_deducted) return;

  // Pastikan stok cukup jika entah bagaimana belum direservasi
  for (const item of order.items) {
    const product = db.products.find((p) => p.id === item.product_id);
    if (!product) {
      throw new Error(`Produk "${item.product_name}" tidak ditemukan.`);
    }
    if (product.stock_on_hand < item.quantity) {
      throw new Error(
        `Stok fisik "${product.name}" tidak mencukupi untuk menyelesaikan pesanan (stok fisik: ${product.stock_on_hand}, butuh: ${item.quantity}).`
      );
    }
  }

  const now = new Date().toISOString();
  for (const item of order.items) {
    const product = db.products.find((p) => p.id === item.product_id)!;
    const onHandBefore = product.stock_on_hand;
    const resBefore = product.stock_reserved;

    product.stock_on_hand = Math.max(0, product.stock_on_hand - item.quantity);
    if (order.stock_reserved) {
      product.stock_reserved = Math.max(0, product.stock_reserved - item.quantity);
    }
    product.updated_at = now;

    db.stock_movements.unshift({
      id: generateId('stk'),
      tenant_id: db.tenant.id,
      product_id: product.id,
      product_name: product.name,
      sku: product.sku,
      type: 'deduct',
      quantity: item.quantity,
      on_hand_before: onHandBefore,
      on_hand_after: product.stock_on_hand,
      reserved_before: resBefore,
      reserved_after: product.stock_reserved,
      available_after: calculateAvailableStock(product),
      reference_type: 'order',
      reference_id: order.order_number,
      note: `Pengeluaran stok untuk pesanan selesai ${order.order_number}`,
      actor_name: actor.name,
      actor_role: actor.role,
      created_at: now,
    });
  }

  order.stock_reserved = false;
  order.stock_deducted = true;
}

/**
 * Helper internal untuk melepas reservasi stok saat pesanan dibatalkan.
 */
export function releaseStockForOrderInPlace(
  db: DemoDatabase,
  order: Order,
  actor: Pick<DemoUser, 'name' | 'role'>
): void {
  if (!order.stock_reserved) return;

  const now = new Date().toISOString();
  for (const item of order.items) {
    const product = db.products.find((p) => p.id === item.product_id);
    if (!product) continue;

    const resBefore = product.stock_reserved;
    product.stock_reserved = Math.max(0, product.stock_reserved - item.quantity);
    product.updated_at = now;

    db.stock_movements.unshift({
      id: generateId('stk'),
      tenant_id: db.tenant.id,
      product_id: product.id,
      product_name: product.name,
      sku: product.sku,
      type: 'release',
      quantity: item.quantity,
      on_hand_before: product.stock_on_hand,
      on_hand_after: product.stock_on_hand,
      reserved_before: resBefore,
      reserved_after: product.stock_reserved,
      available_after: calculateAvailableStock(product),
      reference_type: 'order',
      reference_id: order.order_number,
      note: `Pelepasan reservasi stok karena pembatalan pesanan ${order.order_number}`,
      actor_name: actor.name,
      actor_role: actor.role,
      created_at: now,
    });
  }

  order.stock_reserved = false;
}
