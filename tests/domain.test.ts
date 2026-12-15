import { describe, expect, it } from 'vitest';
import { createSeedDatabase } from '../src/data/seedData';
import {
  approveAndExecuteAiProposal,
  createAiProposal,
  rejectAiProposal,
} from '../src/services/aiProposalService';
import { recordExpense, recordPayment } from '../src/services/financeService';
import { changeOrderStatus, createOrder } from '../src/services/orderService';
import { adjustProductStock } from '../src/services/productInventoryService';
import { updateTenantSettings } from '../src/services/settingsService';
import {
  calculateAvailableStock,
  calculateOrderTotals,
  calculatePaymentSummary,
  validateOrderStatusTransition,
  validateStockAdjustment,
} from '../src/utils/calculations';
import {
  assertPermission,
  canApproveProposalAction,
  hasPermission,
} from '../src/utils/permissions';

describe('1. Perhitungan Total Pesanan', () => {
  it('menghitung subtotal, diskon terbatasi, biaya tambahan, dan total secara akurat', () => {
    const db = createSeedDatabase();
    const beras = db.products.find((p) => p.id === 'prod_01')!; // 78.000
    const gula = db.products.find((p) => p.id === 'prod_03')!; // 18.500

    const result = calculateOrderTotals(
      [
        { product: beras, quantity: 2 }, // 156.000
        { product: gula, quantity: 4 }, // 74.000
      ],
      10000,
      15000
    );

    expect(result.subtotal).toBe(230000);
    expect(result.discount).toBe(10000);
    expect(result.additional_fee).toBe(15000);
    expect(result.total_amount).toBe(235000);
  });

  it('membatasi diskon agar tidak melebihi subtotal dan menolak kuantitas <= 0', () => {
    const db = createSeedDatabase();
    const gula = db.products.find((p) => p.id === 'prod_03')!;
    const capped = calculateOrderTotals([{ product: gula, quantity: 1 }], 999999, 5000);
    expect(capped.discount).toBe(18500);
    expect(capped.total_amount).toBe(5000);

    expect(() =>
      calculateOrderTotals([{ product: gula, quantity: 0 }], 0, 0)
    ).toThrow();
  });
});

describe('2. Perhitungan & Pencatatan Pembayaran', () => {
  it('mendukung pembayaran sebagian hingga lunas dan menolak kelebihan bayar', () => {
    const partial = calculatePaymentSummary(500000, 0, 200000);
    expect(partial.paid_amount).toBe(200000);
    expect(partial.remaining_amount).toBe(300000);
    expect(partial.payment_status).toBe('partially_paid');

    const full = calculatePaymentSummary(500000, 200000, 300000);
    expect(full.paid_amount).toBe(500000);
    expect(full.remaining_amount).toBe(0);
    expect(full.payment_status).toBe('paid');

    const db = createSeedDatabase();
    const financeUser = db.users.find((u) => u.role === 'finance')!;
    const unpaidOrder = db.orders.find((o) => o.id === 'ord_09')!;

    // Bayar sebagian
    const step1 = recordPayment(db, financeUser, {
      order_id: unpaidOrder.id,
      amount: 50000,
      method: 'QRIS',
    });
    expect(step1.order.payment_status).toBe('partially_paid');
    expect(step1.order.paid_amount).toBe(50000);

    // Tolak kelebihan bayar
    expect(() =>
      recordPayment(step1.db, financeUser, {
        order_id: unpaidOrder.id,
        amount: unpaidOrder.total_amount,
        method: 'Transfer Bank',
      })
    ).toThrow(/melebihi sisa tagihan/i);

    // Pelunasan
    const remaining = step1.order.total_amount - step1.order.paid_amount;
    const step2 = recordPayment(step1.db, financeUser, {
      order_id: unpaidOrder.id,
      amount: remaining,
      method: 'Transfer Bank',
    });
    expect(step2.order.payment_status).toBe('paid');
    expect(step2.db.payments.filter((p) => p.order_id === unpaidOrder.id).length).toBe(2);
  });
});

describe('3. Perhitungan Stok, Reservasi, Pengeluaran & Pencegahan Stok Negatif', () => {
  it('mencegah stok negatif atau pengurangan di bawah jumlah reservasi', () => {
    expect(validateStockAdjustment(10, 4, -7).valid).toBe(false);
    expect(validateStockAdjustment(10, 4, -11).valid).toBe(false);
    const ok = validateStockAdjustment(10, 4, -6);
    expect(ok.valid).toBe(true);
    expect(ok.nextOnHand).toBe(4);
    expect(ok.nextAvailable).toBe(0);
  });

  it('melakukan reservasi saat konfirmasi, pelepasan saat batal, dan pengurangan saat selesai', () => {
    const db = createSeedDatabase();
    const operator = db.users.find((u) => u.role === 'operator')!;
    const berasBefore = db.products.find((p) => p.id === 'prod_01')!;
    const availBefore = calculateAvailableStock(berasBefore);

    // Buat pesanan baru (pending -> belum reservasi)
    const created = createOrder(db, operator, {
      customer_id: 'cust_01',
      channel: 'Website',
      items: [{ product_id: 'prod_01', quantity: 3 }],
      isPublicWebsiteOrder: true,
    });
    expect(created.order.channel).toBe('Website');
    expect(created.order.stock_reserved).toBe(false);
    expect(
      calculateAvailableStock(
        created.db.products.find((p) => p.id === 'prod_01')!
      )
    ).toBe(availBefore);

    // Konfirmasi -> reservasi +3
    const confirmed = changeOrderStatus(
      created.db,
      operator,
      created.order.id,
      'confirmed'
    );
    const berasAfterConfirm = confirmed.db.products.find((p) => p.id === 'prod_01')!;
    expect(confirmed.order.stock_reserved).toBe(true);
    expect(berasAfterConfirm.stock_reserved).toBe(berasBefore.stock_reserved + 3);
    expect(calculateAvailableStock(berasAfterConfirm)).toBe(availBefore - 3);

    // Cabang A: Dibatalkan -> reservasi dilepaskan kembali
    const cancelled = changeOrderStatus(
      confirmed.db,
      operator,
      created.order.id,
      'cancelled'
    );
    const berasAfterCancel = cancelled.db.products.find((p) => p.id === 'prod_01')!;
    expect(cancelled.order.stock_reserved).toBe(false);
    expect(berasAfterCancel.stock_reserved).toBe(berasBefore.stock_reserved);
    expect(berasAfterCancel.stock_on_hand).toBe(berasBefore.stock_on_hand);

    // Cabang B: Diproses lalu Selesai -> stok fisik berkurang 3 & reservasi kembali normal
    const processing = changeOrderStatus(
      confirmed.db,
      operator,
      created.order.id,
      'processing'
    );
    const completed = changeOrderStatus(
      processing.db,
      operator,
      created.order.id,
      'completed'
    );
    const berasAfterComplete = completed.db.products.find((p) => p.id === 'prod_01')!;
    expect(completed.order.stock_deducted).toBe(true);
    expect(berasAfterComplete.stock_on_hand).toBe(berasBefore.stock_on_hand - 3);
    expect(berasAfterComplete.stock_reserved).toBe(berasBefore.stock_reserved);
  });
});

describe('4. Validasi Perubahan Status Pesanan', () => {
  it('mengizinkan alur valid dan menolak transisi tidak valid atau dari status final', () => {
    expect(validateOrderStatusTransition('pending', 'confirmed').valid).toBe(true);
    expect(validateOrderStatusTransition('pending', 'completed').valid).toBe(false);
    expect(validateOrderStatusTransition('completed', 'cancelled').valid).toBe(false);
    expect(validateOrderStatusTransition('cancelled', 'confirmed').valid).toBe(false);
  });
});

describe('5. Permission Check Antar Role', () => {
  it('memvalidasi izin pada level fungsi dan service', () => {
    expect(hasPermission('owner', 'manage_settings')).toBe(true);
    expect(hasPermission('operator', 'manage_settings')).toBe(false);
    expect(hasPermission('finance', 'record_payments')).toBe(true);
    expect(hasPermission('finance', 'adjust_stock')).toBe(false);
    expect(hasPermission('inventory', 'adjust_stock')).toBe(true);
    expect(hasPermission('inventory', 'manage_expenses')).toBe(false);

    expect(() => assertPermission('operator', 'manage_settings')).toThrow(/Akses ditolak/i);

    const db = createSeedDatabase();
    const operator = db.users.find((u) => u.role === 'operator')!;
    const inventory = db.users.find((u) => u.role === 'inventory')!;

    expect(() =>
      updateTenantSettings(db, operator, { name: 'Nama Ilegal' })
    ).toThrow(/Akses ditolak/i);

    expect(() =>
      recordExpense(db, inventory, {
        category: 'Operasional',
        description: 'Tes tidak berizin',
        amount: 50000,
        payment_method: 'Tunai',
      })
    ).toThrow(/Akses ditolak/i);

    expect(canApproveProposalAction('finance', 'record_payment')).toBe(true);
    expect(canApproveProposalAction('finance', 'adjust_stock')).toBe(false);
  });
});

describe('6. Persetujuan, Penolakan & Validasi Ulang Proposal AI', () => {
  it('tidak mengubah data bisnis saat proposal dibuat, baru berubah setelah disetujui, dan mencegah eksekusi ganda', () => {
    const db = createSeedDatabase();
    const owner = db.users.find((u) => u.role === 'owner')!;
    const telurBefore = db.products.find((p) => p.id === 'prod_07')!.stock_on_hand;

    // 1. Buat proposal -> data bisnis TIDAK boleh berubah
    const { db: dbWithProp, proposal } = createAiProposal(db, owner, {
      action_type: 'adjust_stock',
      product_id: 'prod_07',
      adjustment_type: 'restock',
      quantity: 25,
      note: 'Restok simulasi unit test',
    });
    expect(proposal.status).toBe('pending_approval');
    expect(dbWithProp.products.find((p) => p.id === 'prod_07')!.stock_on_hand).toBe(
      telurBefore
    );

    // 2. Tolak proposal -> data tetap tidak berubah, status menjadi rejected, audit log tercatat
    const rejectedRes = rejectAiProposal(dbWithProp, owner, proposal.id, 'Belum perlu');
    expect(rejectedRes.proposal.status).toBe('rejected');
    expect(
      rejectedRes.db.products.find((p) => p.id === 'prod_07')!.stock_on_hand
    ).toBe(telurBefore);
    expect(
      rejectedRes.db.audit_logs.some(
        (l) => l.action_type === 'ai_proposal_rejected' && l.entity_id === proposal.id
      )
    ).toBe(true);

    // 3. Setujui & eksekusi proposal -> stok benar-benar bertambah & audit log tercatat
    const approvedRes = approveAndExecuteAiProposal(
      dbWithProp,
      owner,
      proposal.id,
      'Setuju restok'
    );
    expect(approvedRes.proposal.status).toBe('executed');
    expect(
      approvedRes.db.products.find((p) => p.id === 'prod_07')!.stock_on_hand
    ).toBe(telurBefore + 25);
    expect(
      approvedRes.db.audit_logs.some(
        (l) => l.action_type === 'ai_proposal_executed' && l.entity_id === proposal.id
      )
    ).toBe(true);

    // 4. Cegah eksekusi ganda
    expect(() =>
      approveAndExecuteAiProposal(approvedRes.db, owner, proposal.id)
    ).toThrow(/Eksekusi ganda dilarang/i);
  });

  it('menolak eksekusi jika data berubah sebelum disetujui atau proposal sudah kedaluwarsa', () => {
    const db = createSeedDatabase();
    const owner = db.users.find((u) => u.role === 'owner')!;
    const inventory = db.users.find((u) => u.role === 'inventory')!;

    // Stale data check
    const { db: dbWithProp, proposal } = createAiProposal(db, owner, {
      action_type: 'adjust_stock',
      product_id: 'prod_07',
      adjustment_type: 'restock',
      quantity: 10,
      note: 'Tes stale',
    });

    const { db: dbMutated } = adjustProductStock(dbWithProp, inventory, {
      product_id: 'prod_07',
      adjustment_type: 'restock',
      quantity: 5,
      note: 'Ubah manual sebelum approval',
    });

    expect(() =>
      approveAndExecuteAiProposal(dbMutated, owner, proposal.id)
    ).toThrow(/Validasi ulang gagal/i);

    // Expired proposal check
    const { db: dbExpired, proposal: expProp } = createAiProposal(db, owner, {
      action_type: 'generate_report',
      period: 'this_month',
      expires_in_hours: -2,
    });

    expect(() =>
      approveAndExecuteAiProposal(dbExpired, owner, expProp.id)
    ).toThrow(/kedaluwarsa/i);
  });
});
