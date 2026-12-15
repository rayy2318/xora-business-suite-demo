import {
  AiProposal,
  AiProposalActionType,
  DemoDatabase,
  DemoUser,
  OrderChannel,
  OrderStatus,
  PaymentMethod,
  PeriodFilter,
} from '../types/domain';
import {
  calculateAvailableStock,
  calculateOrderTotals,
  calculatePaymentSummary,
  validateOrderStatusTransition,
  validateStockAdjustment,
} from '../utils/calculations';
import { formatIDR, generateId, ORDER_STATUS_LABELS } from '../utils/format';
import {
  assertPermission,
  canApproveProposalAction,
  requiredPermissionForProposal,
} from '../utils/permissions';
import { appendAuditLog } from './auditService';
import { recordPayment } from './financeService';
import { changeOrderStatus, createOrder } from './orderService';
import { adjustProductStock } from './productInventoryService';
import { buildBusinessReport } from './reportService';

export type ProposalCreationRequest =
  | {
      action_type: 'update_order_status';
      order_id: string;
      next_status: OrderStatus;
      note?: string;
      expires_in_hours?: number;
    }
  | {
      action_type: 'adjust_stock';
      product_id: string;
      adjustment_type: 'restock' | 'adjustment_in' | 'adjustment_out';
      quantity: number;
      note: string;
      expires_in_hours?: number;
    }
  | {
      action_type: 'record_payment';
      order_id: string;
      amount: number;
      method: PaymentMethod;
      reference_code?: string;
      notes?: string;
      expires_in_hours?: number;
    }
  | {
      action_type: 'create_order';
      customer_id: string;
      channel: OrderChannel;
      items: Array<{ product_id: string; quantity: number }>;
      discount?: number;
      additional_fee?: number;
      notes?: string;
      expires_in_hours?: number;
    }
  | {
      action_type: 'generate_report';
      period: PeriodFilter;
      expires_in_hours?: number;
    };

/**
 * AI Business Manager: Menyiapkan proposal tindakan terstruktur.
 * TIDAK PERNAH mengubah data bisnis secara langsung.
 */
export function createAiProposal(
  currentDb: DemoDatabase,
  actor: DemoUser,
  req: ProposalCreationRequest
): { db: DemoDatabase; proposal: AiProposal } {
  const requiredPerm = requiredPermissionForProposal(req.action_type);
  assertPermission(
    actor.role,
    requiredPerm,
    `menyiapkan proposal tindakan "${req.action_type}"`
  );

  const db = structuredClone(currentDb);
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + (req.expires_in_hours ?? 24) * 60 * 60 * 1000
  ).toISOString();

  let title = '';
  let summary = '';
  let impact_summary: string[] = [];
  let payload: Record<string, unknown> = {};
  let before_state: Record<string, unknown> = {};
  let after_state: Record<string, unknown> = {};

  if (req.action_type === 'update_order_status') {
    const order = db.orders.find((o) => o.id === req.order_id);
    if (!order) throw new Error('Pesanan tidak ditemukan.');
    const check = validateOrderStatusTransition(order.order_status, req.next_status);
    if (!check.valid) throw new Error(check.reason);

    // Pre-check stok jika akan konfirmasi
    if (req.next_status === 'confirmed' && !order.stock_reserved) {
      for (const item of order.items) {
        const prod = db.products.find((p) => p.id === item.product_id);
        if (!prod || calculateAvailableStock(prod) < item.quantity) {
          throw new Error(
            `Stok "${item.product_name}" tidak cukup untuk mengonfirmasi pesanan ini.`
          );
        }
      }
    }

    title = `Ubah Status Pesanan ${order.order_number}`;
    summary = `Mengubah status pesanan ${order.order_number} (${order.customer_name}) dari "${ORDER_STATUS_LABELS[order.order_status]}" menjadi "${ORDER_STATUS_LABELS[req.next_status]}".`;
    impact_summary = [
      `Status pesanan ${order.order_number} berubah: ${ORDER_STATUS_LABELS[order.order_status]} → ${ORDER_STATUS_LABELS[req.next_status]}.`,
      req.next_status === 'confirmed'
        ? 'Stok item pesanan akan direservasi secara otomatis di Stock Movement Ledger.'
        : req.next_status === 'completed'
        ? 'Stok fisik akan dikurangi sesuai item pesanan dan reservasi diselesaikan.'
        : req.next_status === 'cancelled'
        ? 'Reservasi stok (jika ada) akan dilepaskan kembali ke stok tersedia.'
        : 'Riwayat status pesanan dan Audit Log akan diperbarui.',
    ];
    payload = {
      order_id: order.id,
      order_number: order.order_number,
      expected_current_status: order.order_status,
      next_status: req.next_status,
      note: req.note || `Diperbarui melalui persetujuan Xora AI Business Manager`,
    };
    before_state = {
      nomor_pesanan: order.order_number,
      pelanggan: order.customer_name,
      status_pesanan: ORDER_STATUS_LABELS[order.order_status],
      stok_direservasi: order.stock_reserved ? 'Ya' : 'Tidak',
    };
    after_state = {
      nomor_pesanan: order.order_number,
      pelanggan: order.customer_name,
      status_pesanan: ORDER_STATUS_LABELS[req.next_status],
      stok_direservasi:
        req.next_status === 'confirmed' ||
        req.next_status === 'processing' ||
        req.next_status === 'ready'
          ? 'Ya'
          : 'Tidak',
    };
  } else if (req.action_type === 'adjust_stock') {
    const prod = db.products.find((p) => p.id === req.product_id);
    if (!prod) throw new Error('Produk tidak ditemukan.');
    const qty = Math.floor(Number(req.quantity));
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new Error('Kuantitas penyesuaian stok harus lebih dari 0.');
    }
    const delta = req.adjustment_type === 'adjustment_out' ? -qty : qty;
    const valid = validateStockAdjustment(
      prod.stock_on_hand,
      prod.stock_reserved,
      delta
    );
    if (!valid.valid) throw new Error(valid.reason);

    title = `Penyesuaian Stok: ${prod.name}`;
    summary = `${delta > 0 ? 'Penambahan' : 'Pengurangan'} stok sebanyak ${delta > 0 ? `+${qty}` : `-${qty}`} ${prod.unit} untuk ${prod.name} (${prod.sku}).`;
    impact_summary = [
      `Stok fisik berubah dari ${prod.stock_on_hand} menjadi ${valid.nextOnHand} ${prod.unit}.`,
      `Stok tersedia menjadi ${valid.nextAvailable} ${prod.unit}.`,
      'Pergerakan stok dicatat permanen pada Stock Movement Ledger.',
    ];
    payload = {
      product_id: prod.id,
      sku: prod.sku,
      product_name: prod.name,
      adjustment_type: req.adjustment_type,
      quantity: qty,
      note: req.note || 'Penyesuaian stok via Xora AI Business Manager',
      expected_stock_on_hand: prod.stock_on_hand,
    };
    before_state = {
      produk: prod.name,
      sku: prod.sku,
      stok_fisik: prod.stock_on_hand,
      stok_reservasi: prod.stock_reserved,
      stok_tersedia: calculateAvailableStock(prod),
    };
    after_state = {
      produk: prod.name,
      sku: prod.sku,
      stok_fisik: valid.nextOnHand,
      stok_reservasi: prod.stock_reserved,
      stok_tersedia: valid.nextAvailable,
    };
  } else if (req.action_type === 'record_payment') {
    const order = db.orders.find((o) => o.id === req.order_id);
    if (!order) throw new Error('Pesanan tidak ditemukan.');
    if (order.order_status === 'cancelled') {
      throw new Error('Pesanan yang dibatalkan tidak bisa dicatat pembayarannya.');
    }
    const remaining = Math.max(0, order.total_amount - order.paid_amount);
    const amount = Math.round(Number(req.amount));
    if (amount <= 0 || amount > remaining) {
      throw new Error(
        `Nominal pembayaran tidak valid. Sisa tagihan pesanan ${order.order_number} adalah ${formatIDR(remaining)}.`
      );
    }

    const nextPay = calculatePaymentSummary(
      order.total_amount,
      order.paid_amount,
      amount
    );

    title = `Catat Pembayaran ${order.order_number}`;
    summary = `Mencatat pembayaran sebesar ${formatIDR(amount)} (${req.method}) untuk pesanan ${order.order_number} milik ${order.customer_name}.`;
    impact_summary = [
      `Total terbayar pesanan ${order.order_number}: ${formatIDR(order.paid_amount)} → ${formatIDR(nextPay.paid_amount)}.`,
      `Sisa tagihan menjadi ${formatIDR(nextPay.remaining_amount)}.`,
      `Status pembayaran: ${order.payment_status} → ${nextPay.payment_status}.`,
    ];
    payload = {
      order_id: order.id,
      order_number: order.order_number,
      amount,
      method: req.method,
      reference_code: req.reference_code || '',
      notes: req.notes || 'Dicatat melalui persetujuan Xora AI Business Manager',
      expected_paid_amount: order.paid_amount,
    };
    before_state = {
      nomor_pesanan: order.order_number,
      total_tagihan: formatIDR(order.total_amount),
      sudah_dibayar: formatIDR(order.paid_amount),
      status_pembayaran: order.payment_status,
    };
    after_state = {
      nomor_pesanan: order.order_number,
      total_tagihan: formatIDR(order.total_amount),
      sudah_dibayar: formatIDR(nextPay.paid_amount),
      status_pembayaran: nextPay.payment_status,
    };
  } else if (req.action_type === 'create_order') {
    const customer = db.customers.find((c) => c.id === req.customer_id);
    if (!customer) throw new Error('Pelanggan tidak ditemukan.');
    const resolved = req.items.map((row) => {
      const product = db.products.find((p) => p.id === row.product_id);
      if (!product) throw new Error('Produk tidak ditemukan.');
      if (calculateAvailableStock(product) < row.quantity) {
        throw new Error(`Stok "${product.name}" tidak mencukupi.`);
      }
      return { product, quantity: row.quantity };
    });
    const totals = calculateOrderTotals(
      resolved,
      req.discount ?? 0,
      req.additional_fee ?? 0
    );

    title = `Buat Pesanan Baru untuk ${customer.name}`;
    summary = `Menyiapkan pesanan baru (${req.channel}) berisi ${totals.items.length} jenis produk untuk ${customer.name} dengan estimasi total ${formatIDR(totals.total_amount)}.`;
    impact_summary = [
      `Menambahkan 1 pesanan baru berstatus Menunggu Konfirmasi (pending).`,
      `Total nilai pesanan dihitung oleh sistem: ${formatIDR(totals.total_amount)}.`,
      'Pesanan baru akan tampil di modul Pesanan dan tercatat di Audit Log.',
    ];
    payload = {
      customer_id: customer.id,
      channel: req.channel,
      items: req.items,
      discount: totals.discount,
      additional_fee: totals.additional_fee,
      notes: req.notes || 'Pesanan disiapkan melalui Xora AI Business Manager',
    };
    before_state = {
      jumlah_pesanan_saat_ini: db.orders.length,
      pelanggan: customer.name,
    };
    after_state = {
      jumlah_pesanan_saat_ini: db.orders.length + 1,
      pelanggan: customer.name,
      kanal: req.channel,
      item: totals.items.map((i) => `${i.product_name} x${i.quantity}`).join(', '),
      total_dihitung: formatIDR(totals.total_amount),
    };
  } else {
    const periodLabel =
      req.period === '7d'
        ? '7 Hari Terakhir'
        : req.period === '30d'
        ? '30 Hari Terakhir'
        : req.period === 'this_month'
        ? 'Bulan Ini'
        : 'Semua Periode';

    title = `Siapkan Laporan Kinerja (${periodLabel})`;
    summary = `Menyiapkan snapshot laporan penjualan, pesanan, pembayaran, pengeluaran, dan laba sederhana untuk periode ${periodLabel}.`;
    impact_summary = [
      `Menghitung ulang seluruh metrik bisnis dari data lokal untuk periode ${periodLabel}.`,
      'Snapshot laporan akan disimpan di hasil eksekusi proposal & dicatat di Audit Log.',
    ];
    payload = {
      period: req.period,
      report_type: 'business_summary',
    };
    before_state = {
      periode: periodLabel,
      snapshot_laporan: 'Belum dibuat',
    };
    after_state = {
      periode: periodLabel,
      snapshot_laporan: 'Tersedia setelah disetujui',
    };
  }

  const proposal: AiProposal = {
    id: generateId('prop'),
    tenant_id: db.tenant.id,
    requester_id: actor.id,
    requester_name: actor.name,
    requester_role: actor.role,
    action_type: req.action_type as AiProposalActionType,
    title,
    summary,
    impact_summary,
    payload,
    before_state,
    after_state,
    status: 'pending_approval',
    created_at: now.toISOString(),
    expires_at: expiresAt,
  };

  db.ai_proposals.unshift(proposal);

  appendAuditLog(db, actor, {
    action_type: 'ai_proposal_created',
    entity_type: 'AiProposal',
    entity_id: proposal.id,
    summary: `Menyiapkan proposal AI: ${proposal.title} (menunggu persetujuan).`,
  });

  return { db, proposal };
}

/**
 * Menyetujui dan mengeksekusi proposal AI dengan validasi ulang ketat:
 * - Cek izin role
 * - Cek status (tidak boleh dieksekusi 2x)
 * - Cek kedaluwarsa
 * - Validasi ulang kesesuaian data sebelum eksekusi
 */
export function approveAndExecuteAiProposal(
  currentDb: DemoDatabase,
  actor: DemoUser,
  proposalId: string,
  decisionNote?: string
): { db: DemoDatabase; proposal: AiProposal } {
  const initialDb = structuredClone(currentDb);
  const target = initialDb.ai_proposals.find((p) => p.id === proposalId);
  if (!target) {
    throw new Error('Proposal AI tidak ditemukan.');
  }

  // 1. Cegah eksekusi ganda atau eksekusi proposal non-pending
  if (target.status !== 'pending_approval') {
    throw new Error(
      `Proposal "${target.title}" tidak dapat disetujui karena berstatus "${target.status}". Eksekusi ganda dilarang.`
    );
  }

  // 2. Validasi kedaluwarsa
  const now = new Date();
  if (now.getTime() > new Date(target.expires_at).getTime()) {
    target.status = 'expired';
    target.decided_at = now.toISOString();
    target.decision_note = 'Proposal melewati batas waktu kedaluwarsa.';
    appendAuditLog(initialDb, actor, {
      action_type: 'ai_proposal_rejected',
      entity_type: 'AiProposal',
      entity_id: target.id,
      summary: `Proposal AI "${target.title}" ditandai kedaluwarsa saat upaya eksekusi.`,
    });
    throw new Error(
      'Proposal ini sudah kedaluwarsa dan tidak dapat dieksekusi. Silakan buat proposal baru.'
    );
  }

  // 3. Validasi izin role
  if (!canApproveProposalAction(actor.role, target.action_type)) {
    throw new Error(
      `Akses ditolak: Role "${actor.role}" tidak memiliki wewenang untuk menyetujui tindakan "${target.action_type}".`
    );
  }

  // 4. Validasi ulang data terkini (stale-data protection) sebelum eksekusi
  let workingDb = initialDb;
  let executionMessage = '';
  let createdEntityId: string | undefined;
  let reportSnapshot: Record<string, unknown> | undefined;

  if (target.action_type === 'update_order_status') {
    const orderId = String(target.payload.order_id);
    const expectedStatus = String(target.payload.expected_current_status);
    const nextStatus = String(target.payload.next_status) as OrderStatus;
    const order = workingDb.orders.find((o) => o.id === orderId);
    if (!order) {
      throw new Error('Validasi ulang gagal: Pesanan sudah tidak ditemukan.');
    }
    if (order.order_status !== expectedStatus) {
      throw new Error(
        `Validasi ulang gagal: Status pesanan ${order.order_number} telah berubah (diharapkan "${expectedStatus}", aktual "${order.order_status}"). Buat proposal baru.`
      );
    }

    const res = changeOrderStatus(
      workingDb,
      actor,
      orderId,
      nextStatus,
      String(target.payload.note || '')
    );
    workingDb = res.db;
    createdEntityId = res.order.order_number;
    executionMessage = `Status pesanan ${res.order.order_number} berhasil diubah menjadi ${ORDER_STATUS_LABELS[res.order.order_status]}.`;
  } else if (target.action_type === 'adjust_stock') {
    const productId = String(target.payload.product_id);
    const expectedOnHand = Number(target.payload.expected_stock_on_hand);
    const prod = workingDb.products.find((p) => p.id === productId);
    if (!prod) {
      throw new Error('Validasi ulang gagal: Produk sudah tidak ditemukan.');
    }
    if (
      Number.isFinite(expectedOnHand) &&
      prod.stock_on_hand !== expectedOnHand
    ) {
      throw new Error(
        `Validasi ulang gagal: Stok fisik "${prod.name}" telah berubah sejak proposal dibuat (saat proposal: ${expectedOnHand}, aktual: ${prod.stock_on_hand}). Buat proposal baru agar akurat.`
      );
    }

    const res = adjustProductStock(workingDb, actor, {
      product_id: productId,
      adjustment_type: target.payload.adjustment_type as
        | 'restock'
        | 'adjustment_in'
        | 'adjustment_out',
      quantity: Number(target.payload.quantity),
      note: String(target.payload.note || 'Eksekusi proposal AI'),
      reference_type: 'ai_proposal',
      reference_id: target.id,
    });
    workingDb = res.db;
    createdEntityId = res.product.sku;
    executionMessage = `Stok "${res.product.name}" berhasil diperbarui menjadi ${res.product.stock_on_hand} ${res.product.unit}.`;
  } else if (target.action_type === 'record_payment') {
    const orderId = String(target.payload.order_id);
    const expectedPaid = Number(target.payload.expected_paid_amount);
    const order = workingDb.orders.find((o) => o.id === orderId);
    if (!order) {
      throw new Error('Validasi ulang gagal: Pesanan tidak ditemukan.');
    }
    if (Number.isFinite(expectedPaid) && order.paid_amount !== expectedPaid) {
      throw new Error(
        `Validasi ulang gagal: Total terbayar pesanan ${order.order_number} telah berubah (${formatIDR(expectedPaid)} → ${formatIDR(order.paid_amount)}). Buat proposal baru.`
      );
    }

    const res = recordPayment(workingDb, actor, {
      order_id: orderId,
      amount: Number(target.payload.amount),
      method: target.payload.method as PaymentMethod,
      reference_code: String(target.payload.reference_code || ''),
      notes: String(target.payload.notes || 'Eksekusi proposal AI'),
    });
    workingDb = res.db;
    createdEntityId = res.payment.reference_code;
    executionMessage = `Pembayaran ${formatIDR(res.payment.amount)} untuk ${res.order.order_number} berhasil dicatat.`;
  } else if (target.action_type === 'create_order') {
    const res = createOrder(workingDb, actor, {
      customer_id: String(target.payload.customer_id),
      channel: (target.payload.channel as OrderChannel) || 'Manual',
      items: target.payload.items as Array<{
        product_id: string;
        quantity: number;
      }>,
      discount: Number(target.payload.discount || 0),
      additional_fee: Number(target.payload.additional_fee || 0),
      notes: String(target.payload.notes || ''),
      initial_status: 'pending',
    });
    workingDb = res.db;
    createdEntityId = res.order.order_number;
    executionMessage = `Pesanan baru ${res.order.order_number} senilai ${formatIDR(res.order.total_amount)} berhasil dibuat.`;
  } else if (target.action_type === 'generate_report') {
    const period = (target.payload.period as PeriodFilter) || 'this_month';
    const report = buildBusinessReport(workingDb, period);
    reportSnapshot = {
      periode: period,
      total_penjualan: formatIDR(report.sales.net_sales),
      jumlah_pesanan: report.orders.total,
      pembayaran_masuk: formatIDR(report.payments.total_received),
      total_pengeluaran: formatIDR(report.expenses.total_expenses),
      estimasi_laba: formatIDR(report.profit_summary.estimated_net_profit),
    };
    executionMessage = `Laporan periode "${period}" berhasil dihasilkan dari data lokal terkini.`;
  }

  // 5. Update status proposal pada workingDb dan catat audit log persetujuan & eksekusi
  const updatedProposal = workingDb.ai_proposals.find((p) => p.id === proposalId)!;
  const executedAt = new Date().toISOString();
  updatedProposal.status = 'executed';
  updatedProposal.decided_at = executedAt;
  updatedProposal.decided_by = actor.name;
  updatedProposal.decided_by_role = actor.role;
  updatedProposal.decision_note = decisionNote?.trim() || 'Disetujui oleh pengguna.';
  updatedProposal.execution_result = {
    success: true,
    message: executionMessage,
    executed_at: executedAt,
    entity_id: createdEntityId,
    report_snapshot: reportSnapshot,
  };

  appendAuditLog(workingDb, actor, {
    action_type: 'ai_proposal_approved',
    entity_type: 'AiProposal',
    entity_id: updatedProposal.id,
    summary: `Menyetujui proposal AI "${updatedProposal.title}".`,
  });

  appendAuditLog(workingDb, actor, {
    action_type: 'ai_proposal_executed',
    entity_type: 'AiProposal',
    entity_id: updatedProposal.id,
    summary: `Mengeksekusi proposal AI "${updatedProposal.title}": ${executionMessage}`,
  });

  return { db: workingDb, proposal: updatedProposal };
}

/**
 * Menolak proposal AI tanpa mengubah data bisnis apa pun.
 */
export function rejectAiProposal(
  currentDb: DemoDatabase,
  actor: DemoUser,
  proposalId: string,
  decisionNote?: string
): { db: DemoDatabase; proposal: AiProposal } {
  const db = structuredClone(currentDb);
  const target = db.ai_proposals.find((p) => p.id === proposalId);
  if (!target) {
    throw new Error('Proposal AI tidak ditemukan.');
  }
  if (target.status !== 'pending_approval') {
    throw new Error(
      `Proposal "${target.title}" sudah berstatus "${target.status}" dan tidak dapat ditolak lagi.`
    );
  }

  if (!canApproveProposalAction(actor.role, target.action_type)) {
    throw new Error(
      `Akses ditolak: Role "${actor.role}" tidak memiliki wewenang untuk memutus proposal "${target.action_type}".`
    );
  }

  target.status = 'rejected';
  target.decided_at = new Date().toISOString();
  target.decided_by = actor.name;
  target.decided_by_role = actor.role;
  target.decision_note =
    decisionNote?.trim() || 'Ditolak oleh pengguna. Tidak ada perubahan data.';

  appendAuditLog(db, actor, {
    action_type: 'ai_proposal_rejected',
    entity_type: 'AiProposal',
    entity_id: target.id,
    summary: `Menolak proposal AI "${target.title}". Tidak ada data bisnis yang diubah.`,
  });

  return { db, proposal: target };
}

export function refreshExpiredProposals(currentDb: DemoDatabase): DemoDatabase {
  const now = Date.now();
  let changed = false;
  const db = structuredClone(currentDb);
  for (const prop of db.ai_proposals) {
    if (
      prop.status === 'pending_approval' &&
      now > new Date(prop.expires_at).getTime()
    ) {
      prop.status = 'expired';
      prop.decision_note = 'Kedaluwarsa otomatis karena melewati batas waktu.';
      changed = true;
    }
  }
  return changed ? db : currentDb;
}
