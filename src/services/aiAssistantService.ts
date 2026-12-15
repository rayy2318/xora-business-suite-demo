import {
  AiChatMessage,
  AiProposal,
  DemoDatabase,
  DemoUser,
} from '../types/domain';
import {
  calculateAvailableStock,
  getStockHealth,
} from '../utils/calculations';
import {
  formatDateID,
  formatIDR,
  generateId,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../utils/format';
import { createAiProposal } from './aiProposalService';
import { getCustomerMetrics } from './customerService';
import { computeDashboardMetrics } from './dashboardService';
import { buildBusinessReport } from './reportService';

export interface AiRecommendation {
  id: string;
  severity: 'high' | 'medium' | 'low';
  category: 'Stok' | 'Pesanan' | 'Keuangan';
  title: string;
  description: string;
  suggestedActionLabel?: string;
  suggestedProposal?:
    | {
        type: 'adjust_stock';
        product_id: string;
        quantity: number;
      }
    | {
        type: 'update_order_status';
        order_id: string;
        next_status: 'confirmed';
      }
    | {
        type: 'record_payment';
        order_id: string;
        amount: number;
      };
}

export function generateAiRecommendations(db: DemoDatabase): AiRecommendation[] {
  const recs: AiRecommendation[] = [];

  // 1. Produk stok habis
  const outProducts = db.products.filter(
    (p) => p.status === 'active' && getStockHealth(p) === 'out'
  );
  for (const prod of outProducts.slice(0, 2)) {
    recs.push({
      id: `rec_out_${prod.id}`,
      severity: 'high',
      category: 'Stok',
      title: `Stok Habis: ${prod.name}`,
      description: `Stok tersedia untuk ${prod.name} (${prod.sku}) saat ini 0 ${prod.unit} (batas minimum ${prod.min_stock} ${prod.unit}). Siapkan proposal penambahan stok agar pesanan tidak terhambat.`,
      suggestedActionLabel: 'Siapkan Proposal Restok (+20)',
      suggestedProposal: {
        type: 'adjust_stock',
        product_id: prod.id,
        quantity: Math.max(20, prod.min_stock * 2),
      },
    });
  }

  // 2. Produk stok menipis
  const lowProducts = db.products.filter(
    (p) => p.status === 'active' && getStockHealth(p) === 'low'
  );
  if (lowProducts.length > 0) {
    const prod = lowProducts[0];
    const avail = calculateAvailableStock(prod);
    recs.push({
      id: `rec_low_${prod.id}`,
      severity: 'medium',
      category: 'Stok',
      title: `Stok Menipis (${lowProducts.length} Produk)`,
      description: `${prod.name} tersisa ${avail} ${prod.unit} (minimum ${prod.min_stock} ${prod.unit}). Total ${lowProducts.length} produk perlu dijadwalkan restok.`,
      suggestedActionLabel: `Siapkan Proposal Restok ${prod.name}`,
      suggestedProposal: {
        type: 'adjust_stock',
        product_id: prod.id,
        quantity: Math.max(15, prod.min_stock * 2),
      },
    });
  }

  // 3. Pesanan menunggu konfirmasi
  const pendingOrders = db.orders.filter((o) => o.order_status === 'pending');
  if (pendingOrders.length > 0) {
    const firstPending = pendingOrders[0];
    recs.push({
      id: `rec_ord_${firstPending.id}`,
      severity: 'medium',
      category: 'Pesanan',
      title: `${pendingOrders.length} Pesanan Menunggu Konfirmasi`,
      description: `Pesanan ${firstPending.order_number} (${firstPending.customer_name}, ${formatIDR(firstPending.total_amount)}) masih menunggu konfirmasi agar stok dapat direservasi.`,
      suggestedActionLabel: `Siapkan Konfirmasi ${firstPending.order_number}`,
      suggestedProposal: {
        type: 'update_order_status',
        order_id: firstPending.id,
        next_status: 'confirmed',
      },
    });
  }

  // 4. Tagihan belum lunas
  const unpaidOrders = db.orders
    .filter(
      (o) =>
        o.order_status !== 'cancelled' &&
        o.payment_status !== 'paid' &&
        o.total_amount > o.paid_amount
    )
    .sort((a, b) => b.total_amount - b.paid_amount - (a.total_amount - a.paid_amount));

  if (unpaidOrders.length > 0) {
    const topUnpaid = unpaidOrders[0];
    const remaining = topUnpaid.total_amount - topUnpaid.paid_amount;
    recs.push({
      id: `rec_pay_${topUnpaid.id}`,
      severity: 'high',
      category: 'Keuangan',
      title: `Piutang Terbesar pada ${topUnpaid.order_number}`,
      description: `Pelanggan ${topUnpaid.customer_name} masih memiliki sisa tagihan sebesar ${formatIDR(remaining)} (status: ${PAYMENT_STATUS_LABELS[topUnpaid.payment_status]}).`,
      suggestedActionLabel: `Siapkan Pencatatan Pelunasan`,
      suggestedProposal: {
        type: 'record_payment',
        order_id: topUnpaid.id,
        amount: remaining,
      },
    });
  }

  return recs;
}

export interface AssistantReplyResult {
  message: AiChatMessage;
  updatedDb?: DemoDatabase;
  createdProposal?: AiProposal;
}

/**
 * Local Demo AI Assistant berbasis intent & aturan deterministik.
 * Semua angka dihitung langsung dari data lokal (tidak pernah mengarang data).
 * Untuk permintaan tindakan, selalu membuat proposal lewat aiProposalService.
 */
export function processAssistantQuery(
  db: DemoDatabase,
  actor: DemoUser,
  rawQuery: string
): AssistantReplyResult {
  const query = rawQuery.trim();
  const q = query.toLowerCase();
  const now = new Date().toISOString();

  // --- A. Cek apakah pengguna meminta AI Business Manager menyiapkan tindakan ---
  const wantsProposal =
    q.includes('siapkan') ||
    q.includes('buatkan proposal') ||
    q.includes('ajukan') ||
    q.includes('usulkan');

  // 1) Siapkan perubahan status pesanan (contoh: "siapkan konfirmasi NM-2026-0009")
  if (
    wantsProposal &&
    (q.includes('status') || q.includes('konfirmasi') || q.includes('selesaikan'))
  ) {
    const orderMatch = query.match(/NM-\d{4}-\d{4}/i);
    const targetOrder = orderMatch
      ? db.orders.find(
          (o) => o.order_number.toLowerCase() === orderMatch[0].toLowerCase()
        )
      : db.orders.find((o) => o.order_status === 'pending');

    if (!targetOrder) {
      return {
        message: {
          id: generateId('msg'),
          sender: 'assistant',
          timestamp: now,
          content:
            'Tidak ditemukan pesanan yang cocok untuk disiapkan perubahan statusnya. Anda dapat menyebutkan nomor pesanan (misalnya NM-2026-0009) atau gunakan formulir Proposal Cepat di tab Action Approval Center.',
        },
      };
    }

    const nextStatus = q.includes('selesai')
      ? 'completed'
      : q.includes('proses')
      ? 'processing'
      : q.includes('siap')
      ? 'ready'
      : 'confirmed';

    try {
      const { db: nextDb, proposal } = createAiProposal(db, actor, {
        action_type: 'update_order_status',
        order_id: targetOrder.id,
        next_status: nextStatus,
        note: `Disiapkan dari instruksi chat: "${query}"`,
      });
      return {
        updatedDb: nextDb,
        createdProposal: proposal,
        message: {
          id: generateId('msg'),
          sender: 'assistant',
          timestamp: now,
          relatedProposalId: proposal.id,
          content: `Proposal perubahan status telah dibuat (ID: ${proposal.id}).\n\nSesuai kebijakan keamanan Xora, AI tidak mengubah data secara langsung. Silakan tinjau detail sebelum/sesudah pada Action Approval Center dan klik **Setujui** atau **Tolak**.`,
          dataPoints: [
            { label: 'Pesanan', value: targetOrder.order_number },
            {
              label: 'Perubahan Status',
              value: `${ORDER_STATUS_LABELS[targetOrder.order_status]} → ${ORDER_STATUS_LABELS[nextStatus]}`,
            },
            { label: 'Status Proposal', value: 'Menunggu Persetujuan' },
          ],
        },
      };
    } catch (err) {
      return {
        message: {
          id: generateId('msg'),
          sender: 'assistant',
          timestamp: now,
          content: `Gagal menyiapkan proposal perubahan status: ${(err as Error).message}`,
        },
      };
    }
  }

  // 2) Siapkan penyesuaian stok
  if (wantsProposal && (q.includes('stok') || q.includes('restok'))) {
    const matchedProd =
      db.products.find(
        (p) =>
          q.includes(p.name.toLowerCase()) ||
          q.includes(p.sku.toLowerCase()) ||
          p.name
            .toLowerCase()
            .split(' ')
            .some((word) => word.length > 3 && q.includes(word))
      ) ||
      db.products.find((p) => getStockHealth(p) === 'out') ||
      db.products.find((p) => getStockHealth(p) === 'low');

    const numMatch = query.match(/\b(\d{1,4})\b/);
    const qty = numMatch ? Number.parseInt(numMatch[1], 10) : 20;

    if (!matchedProd) {
      return {
        message: {
          id: generateId('msg'),
          sender: 'assistant',
          timestamp: now,
          content:
            'Tidak ada produk yang cocok untuk penyesuaian stok. Sebutkan nama produk atau SKU secara spesifik.',
        },
      };
    }

    try {
      const { db: nextDb, proposal } = createAiProposal(db, actor, {
        action_type: 'adjust_stock',
        product_id: matchedProd.id,
        adjustment_type: 'restock',
        quantity: qty,
        note: `Disiapkan dari chat asisten lokal: "${query}"`,
      });
      return {
        updatedDb: nextDb,
        createdProposal: proposal,
        message: {
          id: generateId('msg'),
          sender: 'assistant',
          timestamp: now,
          relatedProposalId: proposal.id,
          content: `Proposal penyesuaian stok untuk **${matchedProd.name}** sebanyak **+${qty} ${matchedProd.unit}** sudah disiapkan.\n\nData stok belum berubah sampai Anda menyetujui proposal di Action Approval Center.`,
          dataPoints: [
            { label: 'Produk', value: `${matchedProd.name} (${matchedProd.sku})` },
            { label: 'Stok Fisik Saat Ini', value: `${matchedProd.stock_on_hand} ${matchedProd.unit}` },
            { label: 'Setelah Disetujui', value: `${matchedProd.stock_on_hand + qty} ${matchedProd.unit}` },
          ],
        },
      };
    } catch (err) {
      return {
        message: {
          id: generateId('msg'),
          sender: 'assistant',
          timestamp: now,
          content: `Gagal menyiapkan proposal stok: ${(err as Error).message}`,
        },
      };
    }
  }

  // 3) Siapkan pencatatan pembayaran
  if (wantsProposal && (q.includes('pembayaran') || q.includes('bayar') || q.includes('lunas'))) {
    const orderMatch = query.match(/NM-\d{4}-\d{4}/i);
    const targetOrder = orderMatch
      ? db.orders.find(
          (o) => o.order_number.toLowerCase() === orderMatch[0].toLowerCase()
        )
      : db.orders.find(
          (o) =>
            o.order_status !== 'cancelled' &&
            o.payment_status !== 'paid' &&
            o.total_amount > o.paid_amount
        );

    if (!targetOrder) {
      return {
        message: {
          id: generateId('msg'),
          sender: 'assistant',
          timestamp: now,
          content: 'Semua pesanan aktif saat ini sudah lunas sehingga tidak ada proposal pembayaran yang perlu disiapkan.',
        },
      };
    }

    const remaining = targetOrder.total_amount - targetOrder.paid_amount;
    try {
      const { db: nextDb, proposal } = createAiProposal(db, actor, {
        action_type: 'record_payment',
        order_id: targetOrder.id,
        amount: remaining,
        method: 'Transfer Bank',
        notes: `Proposal pelunasan dari chat asisten lokal`,
      });
      return {
        updatedDb: nextDb,
        createdProposal: proposal,
        message: {
          id: generateId('msg'),
          sender: 'assistant',
          timestamp: now,
          relatedProposalId: proposal.id,
          content: `Proposal pencatatan pembayaran untuk pesanan **${targetOrder.order_number}** sebesar **${formatIDR(remaining)}** telah disiapkan dan menunggu persetujuan Anda di Action Approval Center.`,
          dataPoints: [
            { label: 'Nomor Pesanan', value: targetOrder.order_number },
            { label: 'Nominal', value: formatIDR(remaining) },
            { label: 'Status Proposal', value: 'Menunggu Persetujuan' },
          ],
        },
      };
    } catch (err) {
      return {
        message: {
          id: generateId('msg'),
          sender: 'assistant',
          timestamp: now,
          content: `Gagal menyiapkan proposal pembayaran: ${(err as Error).message}`,
        },
      };
    }
  }

  // 4) Siapkan laporan
  if (wantsProposal && q.includes('laporan')) {
    try {
      const { db: nextDb, proposal } = createAiProposal(db, actor, {
        action_type: 'generate_report',
        period: q.includes('7') ? '7d' : q.includes('semua') ? 'all' : 'this_month',
      });
      return {
        updatedDb: nextDb,
        createdProposal: proposal,
        message: {
          id: generateId('msg'),
          sender: 'assistant',
          timestamp: now,
          relatedProposalId: proposal.id,
          content: `Proposal pembuatan laporan bisnis sudah disiapkan (${proposal.title}). Silakan setujui di Action Approval Center untuk menghasilkan snapshot laporan.`,
        },
      };
    } catch (err) {
      return {
        message: {
          id: generateId('msg'),
          sender: 'assistant',
          timestamp: now,
          content: `Gagal menyiapkan proposal laporan: ${(err as Error).message}`,
        },
      };
    }
  }

  // --- B. Pertanyaan Analitik & Pencarian Data (AI Assistant Read-Only) ---

  // Cari nomor pesanan spesifik
  const orderNumberMatch = query.match(/NM-\d{4}-\d{4}/i);
  if (orderNumberMatch) {
    const order = db.orders.find(
      (o) => o.order_number.toLowerCase() === orderNumberMatch[0].toLowerCase()
    );
    if (order) {
      const remaining = Math.max(0, order.total_amount - order.paid_amount);
      return {
        message: {
          id: generateId('msg'),
          sender: 'assistant',
          timestamp: now,
          content: `Berikut detail pesanan **${order.order_number}** dari data simulasi lokal:\n- Pelanggan: ${order.customer_name} (${order.customer_phone})\n- Kanal: ${order.channel}\n- Tanggal: ${formatDateID(order.order_date)}\n- Item: ${order.items.map((i) => `${i.product_name} (${i.quantity}x)`).join(', ')}`,
          dataPoints: [
            { label: 'Total Pesanan', value: formatIDR(order.total_amount) },
            { label: 'Status Pesanan', value: ORDER_STATUS_LABELS[order.order_status] },
            { label: 'Status Pembayaran', value: PAYMENT_STATUS_LABELS[order.payment_status] },
            { label: 'Sisa Tagihan', value: formatIDR(remaining) },
          ],
        },
      };
    }
  }

  // 1. Total penjualan bulan ini / penjualan
  if (q.includes('penjualan') || q.includes('omzet') || q.includes('omset')) {
    const metricsMonth = computeDashboardMetrics(db, 'this_month');
    const metricsAll = computeDashboardMetrics(db, 'all');
    const reportMonth = buildBusinessReport(db, 'this_month');
    return {
      message: {
        id: generateId('msg'),
        sender: 'assistant',
        timestamp: now,
        content: `Berdasarkan data lokal **Nusa Mart Demo** (Mode Simulasi):\nTotal penjualan bulan ini (pesanan non-batal) adalah **${formatIDR(metricsMonth.totalSales)}** dari **${metricsMonth.orderCount} pesanan** (${reportMonth.orders.completed} selesai). Sebagai perbandingan, total penjualan seluruh periode tercatat **${formatIDR(metricsAll.totalSales)}**.`,
        dataPoints: [
          { label: 'Penjualan Bulan Ini', value: formatIDR(metricsMonth.totalSales) },
          { label: 'Pesanan Bulan Ini', value: `${metricsMonth.orderCount} pesanan` },
          { label: 'Pembayaran Masuk', value: formatIDR(metricsMonth.totalPaymentsReceived) },
          { label: 'Estimasi Laba Bulan Ini', value: formatIDR(metricsMonth.estimatedProfit) },
        ],
      },
    };
  }

  // 2. Pesanan belum dibayar / piutang
  if (
    q.includes('belum dibayar') ||
    q.includes('belum lunas') ||
    q.includes('piutang') ||
    q.includes('tagihan')
  ) {
    const unpaid = db.orders.filter(
      (o) =>
        o.order_status !== 'cancelled' &&
        o.payment_status !== 'paid' &&
        o.total_amount > o.paid_amount
    );
    const totalRemaining = unpaid.reduce(
      (s, o) => s + (o.total_amount - o.paid_amount),
      0
    );

    if (unpaid.length === 0) {
      return {
        message: {
          id: generateId('msg'),
          sender: 'assistant',
          timestamp: now,
          content: 'Saat ini tidak ada pesanan aktif yang belum lunas pada data simulasi.',
        },
      };
    }

    const lines = unpaid.map(
      (o) =>
        `• **${o.order_number}** — ${o.customer_name}: sisa ${formatIDR(o.total_amount - o.paid_amount)} (${PAYMENT_STATUS_LABELS[o.payment_status]}, status: ${ORDER_STATUS_LABELS[o.order_status]})`
    );

    return {
      message: {
        id: generateId('msg'),
        sender: 'assistant',
        timestamp: now,
        content: `Ditemukan **${unpaid.length} pesanan** yang belum lunas dengan total sisa tagihan **${formatIDR(totalRemaining)}**:\n\n${lines.join('\n')}\n\nTip: Anda dapat mengetik *"Siapkan pencatatan pembayaran ${unpaid[0].order_number}"* untuk membuat proposal pelunasan.`,
        dataPoints: [
          { label: 'Pesanan Belum Lunas', value: `${unpaid.length} pesanan` },
          { label: 'Total Sisa Tagihan', value: formatIDR(totalRemaining) },
        ],
      },
    };
  }

  // 3. Stok menipis / habis
  if (q.includes('stok') || q.includes('menipis') || q.includes('habis') || q.includes('inventori')) {
    const alerts = db.products
      .filter((p) => p.status === 'active')
      .map((p) => ({
        ...p,
        available: calculateAvailableStock(p),
        health: getStockHealth(p),
      }))
      .filter((p) => p.health === 'out' || p.health === 'low')
      .sort((a, b) => a.available - b.available);

    if (alerts.length === 0) {
      return {
        message: {
          id: generateId('msg'),
          sender: 'assistant',
          timestamp: now,
          content: 'Seluruh produk aktif saat ini berada pada kondisi stok aman.',
        },
      };
    }

    const lines = alerts.map(
      (p) =>
        `• **${p.name}** (${p.sku}): tersedia **${p.available} ${p.unit}** (fisik ${p.stock_on_hand}, reservasi ${p.stock_reserved}, min. ${p.min_stock}) — ${p.health === 'out' ? 'STOK HABIS' : 'Stok Menipis'}`
    );

    return {
      message: {
        id: generateId('msg'),
        sender: 'assistant',
        timestamp: now,
        content: `Terdapat **${alerts.length} produk** yang memerlukan perhatian stok:\n\n${lines.join('\n')}\n\nTip: Ketik *"Siapkan restok ${alerts[0].name} 20"* untuk membuat proposal penambahan stok.`,
        dataPoints: [
          {
            label: 'Stok Habis',
            value: `${alerts.filter((a) => a.health === 'out').length} produk`,
          },
          {
            label: 'Stok Menipis',
            value: `${alerts.filter((a) => a.health === 'low').length} produk`,
          },
        ],
      },
    };
  }

  // 4. Pelanggan terbanyak / top customer
  if (q.includes('pelanggan') || q.includes('customer') || q.includes('pembeli')) {
    const ranked = db.customers
      .map((c) => ({
        customer: c,
        metrics: getCustomerMetrics(db, c.id),
      }))
      .sort((a, b) => b.metrics.totalSpent - a.metrics.totalSpent);

    const top5 = ranked.slice(0, 5);
    const lines = top5.map(
      (r, i) =>
        `${i + 1}. **${r.customer.name}** (${r.customer.segment}) — ${r.metrics.orderCount} pesanan, total ${formatIDR(r.metrics.totalSpent)}`
    );

    return {
      message: {
        id: generateId('msg'),
        sender: 'assistant',
        timestamp: now,
        content: `Berikut 5 pelanggan dengan nilai transaksi tertinggi pada data lokal **Nusa Mart Demo**:\n\n${lines.join('\n')}`,
        dataPoints: top5[0]
          ? [
              { label: 'Pelanggan Tertinggi', value: top5[0].customer.name },
              { label: 'Total Transaksi', value: formatIDR(top5[0].metrics.totalSpent) },
              { label: 'Jumlah Pesanan', value: `${top5[0].metrics.orderCount} pesanan` },
            ]
          : undefined,
      },
    };
  }

  // 5. Pengeluaran bulan ini
  if (q.includes('pengeluaran') || q.includes('biaya') || q.includes('expense')) {
    const reportMonth = buildBusinessReport(db, 'this_month');
    const reportAll = buildBusinessReport(db, 'all');
    const catLines = reportMonth.expenses.by_category.map(
      (c) => `• ${c.category}: **${formatIDR(c.amount)}**`
    );

    return {
      message: {
        id: generateId('msg'),
        sender: 'assistant',
        timestamp: now,
        content: `Total pengeluaran tercatat bulan ini adalah **${formatIDR(reportMonth.expenses.total_expenses)}** dari **${reportMonth.expenses.transaction_count} transaksi** (seluruh periode: ${formatIDR(reportAll.expenses.total_expenses)}).\n\nRincian per kategori bulan ini:\n${catLines.length ? catLines.join('\n') : '• Belum ada pengeluaran bulan ini.'}`,
        dataPoints: [
          { label: 'Pengeluaran Bulan Ini', value: formatIDR(reportMonth.expenses.total_expenses) },
          { label: 'Jumlah Transaksi', value: `${reportMonth.expenses.transaction_count} catatan` },
          { label: 'Arus Kas Bersih', value: formatIDR(reportMonth.profit_summary.cash_net_flow) },
        ],
      },
    };
  }

  // 6. Pesanan bermasalah / tertunda / pending / on_hold
  if (q.includes('bermasalah') || q.includes('tertunda') || q.includes('pending') || q.includes('ditahan')) {
    const issues = db.orders.filter(
      (o) => o.order_status === 'pending' || o.order_status === 'on_hold'
    );
    const lines = issues.map(
      (o) =>
        `• **${o.order_number}** (${o.customer_name}) — ${ORDER_STATUS_LABELS[o.order_status]}, ${formatIDR(o.total_amount)}. Catatan: ${o.notes || '-'}`
    );
    return {
      message: {
        id: generateId('msg'),
        sender: 'assistant',
        timestamp: now,
        content:
          issues.length > 0
            ? `Ditemukan **${issues.length} pesanan** yang perlu segera ditindaklanjuti (Menunggu Konfirmasi / Ditahan):\n\n${lines.join('\n')}`
            : 'Tidak ada pesanan yang berstatus Menunggu Konfirmasi atau Ditahan saat ini.',
      },
    };
  }

  // 7. Ringkasan kondisi bisnis
  if (
    q.includes('ringkasan') ||
    q.includes('kondisi') ||
    q.includes('status bisnis') ||
    q.includes('laba') ||
    q.includes('profit')
  ) {
    const m = computeDashboardMetrics(db, 'this_month');
    const pendingProposals = db.ai_proposals.filter(
      (p) => p.status === 'pending_approval'
    ).length;

    return {
      message: {
        id: generateId('msg'),
        sender: 'assistant',
        timestamp: now,
        content: `**Ringkasan Kondisi Bisnis — Nusa Mart Demo (Bulan Ini, Data Simulasi)**\n\n• **Penjualan:** ${formatIDR(m.totalSales)} dari ${m.orderCount} pesanan (${m.incompleteOrderCount} masih berjalan).\n• **Piutang:** ${formatIDR(m.unpaidAmount)} pada ${m.unpaidOrderCount} pesanan belum lunas.\n• **Pengeluaran:** ${formatIDR(m.totalExpenses)} | **Estimasi Laba:** ${formatIDR(m.estimatedProfit)}.\n• **Inventori:** ${m.lowStockProducts.length} produk berstatus stok menipis/habis.\n• **AI Approval Center:** ${pendingProposals} proposal menunggu persetujuan Anda.`,
        dataPoints: [
          { label: 'Total Penjualan', value: formatIDR(m.totalSales) },
          { label: 'Piutang Belum Lunas', value: formatIDR(m.unpaidAmount) },
          { label: 'Total Pengeluaran', value: formatIDR(m.totalExpenses) },
          { label: 'Estimasi Laba', value: formatIDR(m.estimatedProfit) },
        ],
      },
    };
  }

  // Fallback informatif tanpa mengarang data
  return {
    message: {
      id: generateId('msg'),
      sender: 'assistant',
      timestamp: now,
      content: `Saya adalah **Xora AI Assistant (Simulasi Lokal berbasis aturan)**. Saya belum mengenali maksud spesifik dari pertanyaan tersebut dan tidak akan mengarang data.\n\nAnda dapat mencoba pertanyaan seperti:\n• "Berapa total penjualan bulan ini?"\n• "Pesanan mana yang belum dibayar?"\n• "Produk mana yang stoknya menipis?"\n• "Siapa pelanggan dengan transaksi terbanyak?"\n• "Berapa total pengeluaran bulan ini?"\n• "Buatkan ringkasan kondisi bisnis"\n• Atau minta tindakan: "Siapkan konfirmasi pesanan NM-2026-0009" / "Siapkan restok Telur Ayam 20"`,
    },
  };
}
