import {
  OrderItem,
  OrderStatus,
  PaymentStatus,
  PeriodFilter,
  Product,
  StockHealth,
} from '../types/domain';
import { DEMO_TIMEZONE } from './format';

export interface OrderItemInput {
  product: Product;
  quantity: number;
}

export interface CalculatedOrderTotals {
  items: OrderItem[];
  subtotal: number;
  discount: number;
  additional_fee: number;
  total_amount: number;
}

/**
 * Menghitung harga item dan total pesanan murni dari data produk di aplikasi,
 * tidak pernah mempercayai total/harga dari input pengguna.
 */
export function calculateOrderTotals(
  itemInputs: OrderItemInput[],
  discountInput = 0,
  additionalFeeInput = 0
): CalculatedOrderTotals {
  if (!itemInputs.length) {
    throw new Error('Pesanan harus memiliki minimal 1 item produk.');
  }

  const items: OrderItem[] = itemInputs.map((input, idx) => {
    const qty = Math.floor(Number(input.quantity));
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new Error(
        `Kuantitas produk "${input.product.name}" harus lebih dari 0.`
      );
    }
    const unitPrice = Math.max(0, Math.round(input.product.selling_price));
    const costPrice = Math.max(0, Math.round(input.product.cost_price));
    const subtotal = unitPrice * qty;

    return {
      id: `item_${idx + 1}_${input.product.id}`,
      product_id: input.product.id,
      sku: input.product.sku,
      product_name: input.product.name,
      quantity: qty,
      unit_price: unitPrice,
      cost_price: costPrice,
      subtotal,
    };
  });

  const subtotal = items.reduce((sum, item) => sum + item.subtotal, 0);
  const discount = Math.max(0, Math.min(subtotal, Math.round(discountInput || 0)));
  const additional_fee = Math.max(0, Math.round(additionalFeeInput || 0));
  const total_amount = Math.max(0, subtotal - discount + additional_fee);

  return {
    items,
    subtotal,
    discount,
    additional_fee,
    total_amount,
  };
}

export function calculateAvailableStock(product: Pick<Product, 'stock_on_hand' | 'stock_reserved'>): number {
  return Math.max(0, product.stock_on_hand - product.stock_reserved);
}

export function getStockHealth(product: Pick<Product, 'stock_on_hand' | 'stock_reserved' | 'min_stock'>): StockHealth {
  const available = calculateAvailableStock(product);
  if (available <= 0) return 'out';
  if (available <= product.min_stock) return 'low';
  return 'safe';
}

export function validateStockAdjustment(
  currentOnHand: number,
  currentReserved: number,
  deltaOnHand: number
): { valid: boolean; nextOnHand: number; nextAvailable: number; reason?: string } {
  const nextOnHand = currentOnHand + deltaOnHand;
  if (nextOnHand < 0) {
    return {
      valid: false,
      nextOnHand: currentOnHand,
      nextAvailable: currentOnHand - currentReserved,
      reason: `Penyesuaian ditolak: stok fisik tidak boleh negatif (saat ini ${currentOnHand}, perubahan ${deltaOnHand}).`,
    };
  }
  const nextAvailable = nextOnHand - currentReserved;
  if (nextAvailable < 0) {
    return {
      valid: false,
      nextOnHand: currentOnHand,
      nextAvailable: currentOnHand - currentReserved,
      reason: `Penyesuaian ditolak: stok fisik (${nextOnHand}) lebih kecil dari stok yang sedang direservasi pesanan (${currentReserved}).`,
    };
  }
  return {
    valid: true,
    nextOnHand,
    nextAvailable,
  };
}

export function calculatePaymentSummary(
  orderTotal: number,
  existingPaid: number,
  newPaymentAmount = 0
): {
  paid_amount: number;
  remaining_amount: number;
  payment_status: PaymentStatus;
} {
  const safeTotal = Math.max(0, Math.round(orderTotal));
  const safeExisting = Math.max(0, Math.round(existingPaid));
  const safeNew = Math.max(0, Math.round(newPaymentAmount));
  const paid_amount = safeExisting + safeNew;
  const remaining_amount = Math.max(0, safeTotal - paid_amount);

  let payment_status: PaymentStatus = 'unpaid';
  if (safeTotal === 0 || paid_amount >= safeTotal) {
    payment_status = 'paid';
  } else if (paid_amount > 0) {
    payment_status = 'partially_paid';
  }

  return {
    paid_amount,
    remaining_amount,
    payment_status,
  };
}

/**
 * Validasi aturan transisi status pesanan.
 */
export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  draft: ['pending', 'confirmed', 'cancelled'],
  pending: ['confirmed', 'on_hold', 'cancelled'],
  on_hold: ['pending', 'confirmed', 'processing', 'cancelled'],
  confirmed: ['processing', 'ready', 'on_hold', 'cancelled'],
  processing: ['ready', 'completed', 'on_hold', 'cancelled'],
  ready: ['completed', 'on_hold', 'cancelled'],
  completed: [],
  cancelled: [],
};

export function validateOrderStatusTransition(
  from: OrderStatus,
  to: OrderStatus
): { valid: boolean; reason?: string } {
  if (from === to) {
    return {
      valid: false,
      reason: `Status pesanan sudah berada pada "${to}".`,
    };
  }
  const allowed = ALLOWED_ORDER_TRANSITIONS[from] || [];
  if (!allowed.includes(to)) {
    return {
      valid: false,
      reason: `Transisi status dari "${from}" ke "${to}" tidak diizinkan oleh alur operasional.`,
    };
  }
  return { valid: true };
}

export function canEditOrderFields(status: OrderStatus): boolean {
  return status === 'draft' || status === 'pending' || status === 'on_hold';
}

export function isDateInPeriod(isoDate: string, period: PeriodFilter, now = new Date()): boolean {
  if (period === 'all') return true;
  const target = new Date(isoDate);
  if (Number.isNaN(target.getTime())) return false;

  const diffMs = now.getTime() - target.getTime();
  const diffDays = diffMs / (1000 * 60 * 60 * 24);

  if (period === '7d') return diffDays <= 7 && diffDays >= -1;
  if (period === '30d') return diffDays <= 30 && diffDays >= -1;
  if (period === 'this_month') {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: DEMO_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
    });
    return fmt.format(target) === fmt.format(now);
  }
  return true;
}
