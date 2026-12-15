import React, { useMemo, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  ClipboardCheck,
  History,
  Lightbulb,
  Send,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../app/AppContext';
import {
  Badge,
  EmptyState,
  ProposalStatusBadge,
} from '../../components/ui/Primitives';
import {
  AiRecommendation,
  generateAiRecommendations,
  processAssistantQuery,
} from '../../services/aiAssistantService';
import {
  approveAndExecuteAiProposal,
  createAiProposal,
  rejectAiProposal,
} from '../../services/aiProposalService';
import { computeDashboardMetrics } from '../../services/dashboardService';
import {
  AiChatMessage,
  AiProposal,
  AiProposalActionType,
  OrderChannel,
  OrderStatus,
  PaymentMethod,
  PeriodFilter,
} from '../../types/domain';
import {
  ALLOWED_ORDER_TRANSITIONS,
  calculateAvailableStock,
} from '../../utils/calculations';
import {
  formatDateTimeID,
  formatIDR,
  ORDER_STATUS_LABELS,
  ROLE_LABELS,
} from '../../utils/format';
import { canApproveProposalAction } from '../../utils/permissions';

const QUICK_PROMPTS = [
  'Berapa total penjualan bulan ini?',
  'Pesanan mana yang belum dibayar?',
  'Produk mana yang stoknya menipis?',
  'Siapa pelanggan dengan transaksi terbanyak?',
  'Berapa total pengeluaran bulan ini?',
  'Buatkan ringkasan kondisi bisnis',
];

function renderFormattedText(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return <em key={idx}>{part.slice(1, -1)}</em>;
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function AiCenterPage() {
  const { db, activeUser, commitDb, notify } = useApp();
  const [tab, setTab] = useState<
    'chat' | 'summary' | 'recommendations' | 'approvals' | 'history'
  >('chat');

  const [messages, setMessages] = useState<AiChatMessage[]>([
    {
      id: 'welcome_ai',
      sender: 'assistant',
      timestamp: new Date().toISOString(),
      content:
        'Halo! Saya **Xora AI Assistant & Business Manager (Mode Simulasi Lokal)**.\n\nSaya membantu menjawab pertanyaan bisnis secara akurat dari data lokal Nusa Mart Demo, serta menyiapkan proposal tindakan operasional.\n\n**Kebijakan Mutlak:** AI tidak pernah mengubah data bisnis secara langsung. Setiap usulan tindakan wajib melalui persetujuan eksplisit di **Action Approval Center**.',
    },
  ]);
  const [chatInput, setChatInput] = useState('');

  // Proposal builder form state
  const [builderAction, setBuilderAction] =
    useState<AiProposalActionType>('update_order_status');
  const [builderOrderId, setBuilderOrderId] = useState(
    db.orders.find((o) => ALLOWED_ORDER_TRANSITIONS[o.order_status].length > 0)?.id ??
      db.orders[0]?.id ??
      ''
  );
  const [builderNextStatus, setBuilderNextStatus] = useState<OrderStatus>('confirmed');
  const [builderProductId, setBuilderProductId] = useState(db.products[6]?.id ?? db.products[0]?.id ?? '');
  const [builderAdjType, setBuilderAdjType] = useState<'restock' | 'adjustment_in' | 'adjustment_out'>('restock');
  const [builderQty, setBuilderQty] = useState(15);
  const [builderPayOrderId, setBuilderPayOrderId] = useState(
    db.orders.find(
      (o) => o.order_status !== 'cancelled' && o.payment_status !== 'paid'
    )?.id ?? ''
  );
  const [builderPayAmount, setBuilderPayAmount] = useState(100000);
  const [builderPayMethod, setBuilderPayMethod] = useState<PaymentMethod>('Transfer Bank');
  const [builderCustomerId, setBuilderCustomerId] = useState(db.customers[0]?.id ?? '');
  const [builderChannel, setBuilderChannel] = useState<OrderChannel>('Manual');
  const [builderOrderProductId, setBuilderOrderProductId] = useState(db.products[0]?.id ?? '');
  const [builderOrderQty, setBuilderOrderQty] = useState(2);
  const [builderPeriod, setBuilderPeriod] = useState<PeriodFilter>('this_month');
  const [builderNote, setBuilderNote] = useState('');
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});

  const metricsMonth = useMemo(() => computeDashboardMetrics(db, 'this_month'), [db]);
  const recommendations = useMemo(() => generateAiRecommendations(db), [db]);

  const pendingProposals = useMemo(
    () => db.ai_proposals.filter((p) => p.status === 'pending_approval'),
    [db.ai_proposals]
  );

  const aiAuditHistory = useMemo(
    () =>
      db.audit_logs.filter((log) => log.action_type.startsWith('ai_proposal_')),
    [db.audit_logs]
  );

  const handleSendChat = (promptText?: string) => {
    const text = (promptText ?? chatInput).trim();
    if (!text) return;
    const userMsg: AiChatMessage = {
      id: `usr_${Date.now()}`,
      sender: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    };
    const result = processAssistantQuery(db, activeUser, text);
    if (result.updatedDb) {
      commitDb(result.updatedDb);
      if (result.createdProposal) {
        notify(
          `Proposal AI "${result.createdProposal.title}" dibuat dan menunggu persetujuan.`,
          'info'
        );
      }
    }
    setMessages((prev) => [...prev, userMsg, result.message]);
    setChatInput('');
  };

  const handleCreateProposalFromRecommendation = (rec: AiRecommendation) => {
    if (!rec.suggestedProposal) return;
    try {
      let res;
      if (rec.suggestedProposal.type === 'adjust_stock') {
        res = createAiProposal(db, activeUser, {
          action_type: 'adjust_stock',
          product_id: rec.suggestedProposal.product_id,
          adjustment_type: 'restock',
          quantity: rec.suggestedProposal.quantity,
          note: `Disiapkan dari rekomendasi AI: ${rec.title}`,
        });
      } else if (rec.suggestedProposal.type === 'update_order_status') {
        res = createAiProposal(db, activeUser, {
          action_type: 'update_order_status',
          order_id: rec.suggestedProposal.order_id,
          next_status: rec.suggestedProposal.next_status,
          note: `Disiapkan dari rekomendasi AI: ${rec.title}`,
        });
      } else {
        res = createAiProposal(db, activeUser, {
          action_type: 'record_payment',
          order_id: rec.suggestedProposal.order_id,
          amount: rec.suggestedProposal.amount,
          method: 'Transfer Bank',
          notes: `Disiapkan dari rekomendasi AI: ${rec.title}`,
        });
      }
      commitDb(res.db);
      notify(
        `Proposal "${res.proposal.title}" ditambahkan ke Action Approval Center.`,
        'success'
      );
      setTab('approvals');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleManualProposalCreate = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let res;
      if (builderAction === 'update_order_status') {
        res = createAiProposal(db, activeUser, {
          action_type: 'update_order_status',
          order_id: builderOrderId,
          next_status: builderNextStatus,
          note: builderNote || 'Proposal perubahan status dari Xora AI Center',
        });
      } else if (builderAction === 'adjust_stock') {
        res = createAiProposal(db, activeUser, {
          action_type: 'adjust_stock',
          product_id: builderProductId,
          adjustment_type: builderAdjType,
          quantity: builderQty,
          note: builderNote || 'Proposal penyesuaian stok dari Xora AI Center',
        });
      } else if (builderAction === 'record_payment') {
        res = createAiProposal(db, activeUser, {
          action_type: 'record_payment',
          order_id: builderPayOrderId,
          amount: builderPayAmount,
          method: builderPayMethod,
          notes: builderNote || 'Proposal pencatatan pembayaran dari Xora AI Center',
        });
      } else if (builderAction === 'create_order') {
        res = createAiProposal(db, activeUser, {
          action_type: 'create_order',
          customer_id: builderCustomerId,
          channel: builderChannel,
          items: [{ product_id: builderOrderProductId, quantity: builderOrderQty }],
          notes: builderNote || 'Proposal pembuatan pesanan dari Xora AI Center',
        });
      } else {
        res = createAiProposal(db, activeUser, {
          action_type: 'generate_report',
          period: builderPeriod,
        });
      }
      commitDb(res.db);
      setBuilderNote('');
      notify(
        `Proposal "${res.proposal.title}" berhasil dibuat. Menunggu persetujuan eksplisit.`,
        'success'
      );
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleApprove = (proposal: AiProposal) => {
    try {
      const { db: nextDb, proposal: executed } = approveAndExecuteAiProposal(
        db,
        activeUser,
        proposal.id,
        decisionNotes[proposal.id]
      );
      commitDb(nextDb);
      notify(
        executed.execution_result?.message ||
          `Proposal "${executed.title}" disetujui & dieksekusi.`,
        'success'
      );
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleReject = (proposal: AiProposal) => {
    try {
      const { db: nextDb, proposal: rejected } = rejectAiProposal(
        db,
        activeUser,
        proposal.id,
        decisionNotes[proposal.id]
      );
      commitDb(nextDb);
      notify(
        `Proposal "${rejected.title}" ditolak. Tidak ada data bisnis yang berubah.`,
        'info'
      );
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const selectedBuilderOrder = db.orders.find((o) => o.id === builderOrderId);
  const validNextStatuses = selectedBuilderOrder
    ? ALLOWED_ORDER_TRANSITIONS[selectedBuilderOrder.order_status]
    : [];

  const unpaidOrders = db.orders.filter(
    (o) =>
      o.order_status !== 'cancelled' &&
      o.payment_status !== 'paid' &&
      o.total_amount > o.paid_amount
  );

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Xora AI Center</h1>
          <p className="page-subtitle">
            Pusat asisten operasional & persetujuan tindakan AI berbasis aturan lokal (tanpa API AI eksternal/berbayar).
          </p>
        </div>
        <div className="page-actions">
          <Badge variant="blue">Simulasi AI Lokal (Rule-Based)</Badge>
          {pendingProposals.length > 0 && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setTab('approvals')}
            >
              <ClipboardCheck size={15} />
              {pendingProposals.length} Proposal Menunggu Persetujuan
            </button>
          )}
        </div>
      </div>

      <div className="alert alert-info">
        <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>Kebijakan Mutlak Xora AI Business Manager:</strong> AI tidak boleh dan tidak pernah mengubah data bisnis secara langsung. Setiap usulan wajib dibuat sebagai proposal terstruktur, ditampilkan perbandingan Sebelum/Sesudah, divalidasi ulang terhadap role & data terkini, lalu dieksekusi hanya setelah Anda menekan <strong>Setujui</strong>.
        </div>
      </div>

      <div className="card">
        <div className="tabs-bar" style={{ padding: '0 16px' }}>
          <button
            type="button"
            className={`tab-btn ${tab === 'chat' ? 'active' : ''}`}
            onClick={() => setTab('chat')}
          >
            <Bot size={15} />
            Chat Assistant
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'summary' ? 'active' : ''}`}
            onClick={() => setTab('summary')}
          >
            <Sparkles size={15} />
            Ringkasan Bisnis
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'recommendations' ? 'active' : ''}`}
            onClick={() => setTab('recommendations')}
          >
            <Lightbulb size={15} />
            Rekomendasi ({recommendations.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'approvals' ? 'active' : ''}`}
            onClick={() => setTab('approvals')}
          >
            <ClipboardCheck size={15} />
            Action Approval Center ({pendingProposals.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'history' ? 'active' : ''}`}
            onClick={() => setTab('history')}
          >
            <History size={15} />
            Riwayat Aktivitas AI ({aiAuditHistory.length})
          </button>
        </div>

        {/* TAB 1: CHAT ASSISTANT */}
        {tab === 'chat' && (
          <div className="ai-chat-box">
            <div
              style={{
                padding: '10px 16px',
                borderBottom: '1px solid var(--border-color)',
                display: 'flex',
                gap: 6,
                flexWrap: 'wrap',
                background: 'var(--bg-surface)',
              }}
            >
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleSendChat(q)}
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="ai-messages">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`ai-bubble ${
                    msg.sender === 'user'
                      ? 'ai-bubble-user'
                      : 'ai-bubble-assistant'
                  }`}
                >
                  <div>{renderFormattedText(msg.content)}</div>
                  {msg.dataPoints && msg.dataPoints.length > 0 && (
                    <div className="ai-datapoints">
                      {msg.dataPoints.map((dp, idx) => (
                        <div key={idx} className="ai-datapoint">
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {dp.label}
                          </div>
                          <div style={{ fontWeight: 700, fontSize: 13 }}>
                            {dp.value}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {msg.relatedProposalId && (
                    <div style={{ marginTop: 10 }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => setTab('approvals')}
                      >
                        Tinjau Proposal di Approval Center
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendChat();
              }}
              style={{
                padding: 12,
                borderTop: '1px solid var(--border-color)',
                display: 'flex',
                gap: 8,
                background: 'var(--bg-surface)',
              }}
            >
              <input
                className="input"
                style={{ flex: 1 }}
                placeholder='Tanya data bisnis atau minta proposal (cth: "Siapkan konfirmasi pesanan NM-2026-0009")...'
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
              />
              <button type="submit" className="btn btn-primary">
                <Send size={15} />
                Kirim
              </button>
            </form>
          </div>
        )}

        {/* TAB 2: RINGKASAN BISNIS */}
        {tab === 'summary' && (
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="stats-grid">
              <div className="stat-card">
                <span className="stat-label">Penjualan Bulan Ini</span>
                <div className="stat-value">{formatIDR(metricsMonth.totalSales)}</div>
                <span className="stat-meta">{metricsMonth.orderCount} pesanan</span>
              </div>
              <div className="stat-card">
                <span className="stat-label">Piutang Belum Lunas</span>
                <div className="stat-value">{formatIDR(metricsMonth.unpaidAmount)}</div>
                <span className="stat-meta">{metricsMonth.unpaidOrderCount} pesanan</span>
              </div>
              <div className="stat-card">
                <span className="stat-label">Pengeluaran Bulan Ini</span>
                <div className="stat-value">{formatIDR(metricsMonth.totalExpenses)}</div>
                <span className="stat-meta">Estimasi laba: {formatIDR(metricsMonth.estimatedProfit)}</span>
              </div>
              <div className="stat-card">
                <span className="stat-label">Risiko Stok</span>
                <div className="stat-value">{metricsMonth.lowStockProducts.length} Produk</div>
                <span className="stat-meta">Stok menipis atau habis</span>
              </div>
            </div>

            <div
              style={{
                background: 'var(--bg-page)',
                border: '1px solid var(--border-color)',
                borderRadius: 10,
                padding: 16,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <h3 className="card-title">Analisis Operasional Otomatis (Data Lokal)</h3>
              <p className="text-secondary">
                • <strong>Kinerja Penjualan:</strong> Selama bulan berjalan, {db.tenant.name} mencatat penjualan sebesar{' '}
                <strong>{formatIDR(metricsMonth.totalSales)}</strong> dengan{' '}
                <strong>{metricsMonth.incompleteOrderCount}</strong> pesanan yang masih dalam proses pemenuhan.
              </p>
              <p className="text-secondary">
                • <strong>Kesehatan Arus Kas:</strong> Total pembayaran diterima bulan ini{' '}
                <strong>{formatIDR(metricsMonth.totalPaymentsReceived)}</strong>, sedangkan sisa tagihan yang perlu ditagih sebesar{' '}
                <strong>{formatIDR(metricsMonth.unpaidAmount)}</strong>.
              </p>
              <p className="text-secondary">
                • <strong>Inventori:</strong> Terdapat{' '}
                <strong>{metricsMonth.lowStockProducts.length}</strong> produk dengan stok di bawah batas minimum. Prioritaskan restok untuk produk berstatus <em>Stok Habis</em>.
              </p>
            </div>
          </div>
        )}

        {/* TAB 3: REKOMENDASI */}
        {tab === 'recommendations' && (
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {recommendations.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 size={32} />}
                title="Tidak ada isu mendesak"
                description="Semua indikator stok, pesanan, dan pembayaran dalam kondisi terkendali."
              />
            ) : (
              recommendations.map((rec) => (
                <div
                  key={rec.id}
                  style={{
                    border: '1px solid var(--border-color)',
                    borderRadius: 10,
                    padding: 16,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 14,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ flex: '1 1 320px' }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
                      <Badge
                        variant={
                          rec.severity === 'high'
                            ? 'red'
                            : rec.severity === 'medium'
                            ? 'yellow'
                            : 'blue'
                        }
                      >
                        {rec.severity === 'high' ? 'Prioritas Tinggi' : 'Perlu Tindakan'}
                      </Badge>
                      <Badge variant="neutral">{rec.category}</Badge>
                    </div>
                    <div style={{ fontWeight: 600, fontSize: 14.5 }}>{rec.title}</div>
                    <p className="text-secondary" style={{ fontSize: 13, marginTop: 4 }}>
                      {rec.description}
                    </p>
                  </div>
                  {rec.suggestedProposal && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleCreateProposalFromRecommendation(rec)}
                    >
                      {rec.suggestedActionLabel || 'Siapkan Proposal'}
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 4: ACTION APPROVAL CENTER */}
        {tab === 'approvals' && (
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Form Siapkan Proposal Baru */}
            <div
              style={{
                background: 'var(--bg-page)',
                border: '1px solid var(--border-color)',
                borderRadius: 10,
                padding: 16,
              }}
            >
              <h3 className="card-title" style={{ marginBottom: 4 }}>
                Siapkan Proposal Tindakan AI Business Manager
              </h3>
              <p className="card-subtitle" style={{ marginBottom: 14 }}>
                Pilih tindakan yang ingin disiapkan AI. Sistem akan membentuk proposal terstruktur tanpa mengubah data terlebih dahulu.
              </p>

              <form
                onSubmit={handleManualProposalCreate}
                style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Jenis Tindakan</label>
                    <select
                      className="select"
                      value={builderAction}
                      onChange={(e) =>
                        setBuilderAction(e.target.value as AiProposalActionType)
                      }
                    >
                      <option value="update_order_status">Siapkan Perubahan Status Pesanan</option>
                      <option value="adjust_stock">Siapkan Penyesuaian Stok</option>
                      <option value="record_payment">Siapkan Pencatatan Pembayaran</option>
                      <option value="create_order">Siapkan Pembuatan Pesanan</option>
                      <option value="generate_report">Siapkan Laporan Bisnis</option>
                    </select>
                  </div>

                  {builderAction === 'update_order_status' && (
                    <div className="form-group">
                      <label className="form-label">Pilih Pesanan</label>
                      <select
                        className="select"
                        value={builderOrderId}
                        onChange={(e) => {
                          const id = e.target.value;
                          setBuilderOrderId(id);
                          const ord = db.orders.find((o) => o.id === id);
                          const nextList = ord
                            ? ALLOWED_ORDER_TRANSITIONS[ord.order_status]
                            : [];
                          if (nextList[0]) setBuilderNextStatus(nextList[0]);
                        }}
                      >
                        {db.orders
                          .filter(
                            (o) => ALLOWED_ORDER_TRANSITIONS[o.order_status].length > 0
                          )
                          .map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.order_number} — {o.customer_name} (
                              {ORDER_STATUS_LABELS[o.order_status]})
                            </option>
                          ))}
                      </select>
                    </div>
                  )}

                  {builderAction === 'adjust_stock' && (
                    <div className="form-group">
                      <label className="form-label">Pilih Produk</label>
                      <select
                        className="select"
                        value={builderProductId}
                        onChange={(e) => setBuilderProductId(e.target.value)}
                      >
                        {db.products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} (Fisik: {p.stock_on_hand}, Tersedia:{' '}
                            {calculateAvailableStock(p)})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {builderAction === 'record_payment' && (
                    <div className="form-group">
                      <label className="form-label">Pesanan Belum Lunas</label>
                      <select
                        className="select"
                        value={builderPayOrderId}
                        onChange={(e) => {
                          const id = e.target.value;
                          setBuilderPayOrderId(id);
                          const ord = unpaidOrders.find((o) => o.id === id);
                          if (ord) setBuilderPayAmount(ord.total_amount - ord.paid_amount);
                        }}
                      >
                        {unpaidOrders.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.order_number} — Sisa{' '}
                            {formatIDR(o.total_amount - o.paid_amount)}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {builderAction === 'create_order' && (
                    <div className="form-group">
                      <label className="form-label">Pelanggan</label>
                      <select
                        className="select"
                        value={builderCustomerId}
                        onChange={(e) => setBuilderCustomerId(e.target.value)}
                      >
                        {db.customers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {builderAction === 'generate_report' && (
                    <div className="form-group">
                      <label className="form-label">Periode Laporan</label>
                      <select
                        className="select"
                        value={builderPeriod}
                        onChange={(e) =>
                          setBuilderPeriod(e.target.value as PeriodFilter)
                        }
                      >
                        <option value="7d">7 Hari Terakhir</option>
                        <option value="30d">30 Hari Terakhir</option>
                        <option value="this_month">Bulan Ini</option>
                        <option value="all">Semua Periode</option>
                      </select>
                    </div>
                  )}
                </div>

                {/* Parameter spesifik */}
                {builderAction === 'update_order_status' && (
                  <div className="form-row">
                    <div className="form-group">
                      <label className="form-label">Status Tujuan</label>
                      <select
                        className="select"
                        value={builderNextStatus}
                        onChange={(e) =>
                          setBuilderNextStatus(e.target.value as OrderStatus)
                        }
                      >
                        {validNextStatuses.map((st) => (
                          <option key={st} value={st}>
                            {ORDER_STATUS_LABELS[st]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-group">
                      <label className="form-label">Catatan Proposal</label>
                      <input
                        className="input"
                        placeholder="Alasan perubahan status..."
                        value={builderNote}
                        onChange={(e) => setBuilderNote(e.target.value)}
                      />
                    </div>
                  </div>
                )}

                {builderAction === 'adjust_stock' && (
                  <div className="form-row">
                    <div className="form-group">
                      <label className="form-label">Jenis & Jumlah</label>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: 8 }}>
                        <select
                          className="select"
                          value={builderAdjType}
                          onChange={(e) =>
                            setBuilderAdjType(
                              e.target.value as
                                | 'restock'
                                | 'adjustment_in'
                                | 'adjustment_out'
                            )
                          }
                        >
                          <option value="restock">Restok (+)</option>
                          <option value="adjustment_in">Penyesuaian Masuk (+)</option>
                          <option value="adjustment_out">Penyesuaian Keluar (−)</option>
                        </select>
                        <input
                          type="number"
                          min={1}
                          className="input"
                          value={builderQty}
                          onChange={(e) =>
                            setBuilderQty(Math.max(1, Number(e.target.value) || 1))
                          }
                        />
                      </div>
                    </div>
                    <div className="form-group">
                      <label className="form-label">Catatan</label>
                      <input
                        className="input"
                        placeholder="Alasan penyesuaian stok..."
                        value={builderNote}
                        onChange={(e) => setBuilderNote(e.target.value)}
                      />
                    </div>
                  </div>
                )}

                {builderAction === 'record_payment' && (
                  <div className="form-row">
                    <div className="form-group">
                      <label className="form-label">Nominal (Rp)</label>
                      <input
                        type="number"
                        min={1}
                        className="input"
                        value={builderPayAmount}
                        onChange={(e) =>
                          setBuilderPayAmount(Math.max(1, Number(e.target.value) || 0))
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Metode Pembayaran</label>
                      <select
                        className="select"
                        value={builderPayMethod}
                        onChange={(e) =>
                          setBuilderPayMethod(e.target.value as PaymentMethod)
                        }
                      >
                        <option value="Transfer Bank">Transfer Bank</option>
                        <option value="QRIS">QRIS</option>
                        <option value="Tunai">Tunai</option>
                        <option value="E-Wallet">E-Wallet</option>
                      </select>
                    </div>
                  </div>
                )}

                {builderAction === 'create_order' && (
                  <div className="form-row">
                    <div className="form-group">
                      <label className="form-label">Produk & Kuantitas</label>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: 8 }}>
                        <select
                          className="select"
                          value={builderOrderProductId}
                          onChange={(e) => setBuilderOrderProductId(e.target.value)}
                        >
                          {db.products
                            .filter(
                              (p) =>
                                p.status === 'active' &&
                                calculateAvailableStock(p) > 0
                            )
                            .map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} — {formatIDR(p.selling_price)} (Tersedia:{' '}
                                {calculateAvailableStock(p)})
                              </option>
                            ))}
                        </select>
                        <input
                          type="number"
                          min={1}
                          className="input"
                          value={builderOrderQty}
                          onChange={(e) =>
                            setBuilderOrderQty(Math.max(1, Number(e.target.value) || 1))
                          }
                        />
                      </div>
                    </div>
                    <div className="form-group">
                      <label className="form-label">Kanal</label>
                      <select
                        className="select"
                        value={builderChannel}
                        onChange={(e) =>
                          setBuilderChannel(e.target.value as OrderChannel)
                        }
                      >
                        <option value="Manual">Manual</option>
                        <option value="Website">Website</option>
                      </select>
                    </div>
                  </div>
                )}

                <div>
                  <button type="submit" className="btn btn-primary">
                    <Sparkles size={15} />
                    Buat Proposal untuk Ditinjau
                  </button>
                </div>
              </form>
            </div>

            {/* Daftar Proposal */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <h3 className="card-title">
                Daftar Proposal Tindakan ({db.ai_proposals.length})
              </h3>
              {db.ai_proposals.length === 0 ? (
                <EmptyState
                  icon={<ClipboardCheck size={32} />}
                  title="Belum ada proposal"
                  description="Buat proposal dari formulir di atas, tab Rekomendasi, atau Chat Assistant."
                />
              ) : (
                db.ai_proposals.map((prop) => {
                  const canDecide = canApproveProposalAction(
                    activeUser.role,
                    prop.action_type
                  );
                  const isPending = prop.status === 'pending_approval';
                  return (
                    <div
                      key={prop.id}
                      style={{
                        border: isPending
                          ? '1.5px solid var(--primary-border)'
                          : '1px solid var(--border-color)',
                        borderRadius: 12,
                        padding: 16,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 12,
                        background: '#ffffff',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: 10,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: 15 }}>{prop.title}</strong>
                            <ProposalStatusBadge status={prop.status} />
                            <Badge variant="neutral">{prop.action_type}</Badge>
                          </div>
                          <div className="text-muted" style={{ fontSize: 12, marginTop: 4 }}>
                            ID: <span className="font-mono">{prop.id}</span> • Peminta:{' '}
                            {prop.requester_name} ({ROLE_LABELS[prop.requester_role]}) • Dibuat:{' '}
                            {formatDateTimeID(prop.created_at)} • Kedaluwarsa:{' '}
                            {formatDateTimeID(prop.expires_at)}
                          </div>
                        </div>
                      </div>

                      <p style={{ fontSize: 13.5, color: 'var(--text-primary)' }}>
                        {prop.summary}
                      </p>

                      {/* Before & After Comparison */}
                      <div className="diff-grid">
                        <div className="diff-box">
                          <div style={{ fontWeight: 700, marginBottom: 6, color: 'var(--text-secondary)' }}>
                            Data Sebelum Perubahan
                          </div>
                          {Object.entries(prop.before_state).map(([k, v]) => (
                            <div
                              key={k}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                gap: 8,
                                padding: '2px 0',
                              }}
                            >
                              <span className="text-muted">{k.replace(/_/g, ' ')}:</span>
                              <strong>{String(v)}</strong>
                            </div>
                          ))}
                        </div>
                        <div className="diff-box diff-box-after">
                          <div style={{ fontWeight: 700, marginBottom: 6, color: 'var(--primary)' }}>
                            Data Sesudah Disetujui
                          </div>
                          {Object.entries(prop.after_state).map(([k, v]) => (
                            <div
                              key={k}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                gap: 8,
                                padding: '2px 0',
                              }}
                            >
                              <span className="text-secondary">{k.replace(/_/g, ' ')}:</span>
                              <strong>{String(v)}</strong>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Dampak Tindakan */}
                      <div style={{ fontSize: 12.5 }}>
                        <div style={{ fontWeight: 600, marginBottom: 4 }}>Dampak Tindakan:</div>
                        <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--text-secondary)' }}>
                          {prop.impact_summary.map((imp, idx) => (
                            <li key={idx}>{imp}</li>
                          ))}
                        </ul>
                      </div>

                      {/* Hasil Eksekusi atau Tombol Persetujuan */}
                      {isPending ? (
                        <div
                          style={{
                            paddingTop: 10,
                            borderTop: '1px solid var(--border-color)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            flexWrap: 'wrap',
                          }}
                        >
                          <input
                            className="input"
                            style={{ flex: '1 1 220px' }}
                            placeholder="Catatan keputusan persetujuan/penolakan (opsional)..."
                            value={decisionNotes[prop.id] || ''}
                            onChange={(e) =>
                              setDecisionNotes((prev) => ({
                                ...prev,
                                [prop.id]: e.target.value,
                              }))
                            }
                          />
                          <button
                            type="button"
                            className="btn btn-danger-outline"
                            disabled={!canDecide}
                            onClick={() => handleReject(prop)}
                          >
                            <XCircle size={15} />
                            Tolak
                          </button>
                          <button
                            type="button"
                            className="btn btn-success"
                            disabled={!canDecide}
                            onClick={() => handleApprove(prop)}
                          >
                            <CheckCircle2 size={15} />
                            Setujui & Eksekusi
                          </button>
                          {!canDecide && (
                            <div className="text-muted" style={{ fontSize: 12, width: '100%' }}>
                              Role aktif <strong>{activeUser.roleLabel}</strong> tidak memiliki wewenang untuk memutus jenis tindakan ini.
                            </div>
                          )}
                        </div>
                      ) : (
                        <div
                          className={`alert ${
                            prop.status === 'executed'
                              ? 'alert-success'
                              : prop.status === 'rejected'
                              ? 'alert-danger'
                              : 'alert-warning'
                          }`}
                          style={{ flexDirection: 'column', gap: 4 }}
                        >
                          <div>
                            <strong>
                              {prop.status === 'executed'
                                ? 'Dieksekusi'
                                : prop.status === 'rejected'
                                ? 'Ditolak'
                                : 'Kedaluwarsa'}
                            </strong>
                            {prop.decided_by && (
                              <span>
                                {' '}
                                oleh {prop.decided_by} ({ROLE_LABELS[prop.decided_by_role!]}) pada{' '}
                                {formatDateTimeID(prop.decided_at!)}
                              </span>
                            )}
                          </div>
                          {prop.execution_result?.message && (
                            <div>{prop.execution_result.message}</div>
                          )}
                          {prop.decision_note && (
                            <div style={{ fontSize: 12 }}>Catatan: {prop.decision_note}</div>
                          )}
                          {prop.execution_result?.report_snapshot && (
                            <div
                              style={{
                                marginTop: 6,
                                padding: 8,
                                background: '#ffffff',
                                borderRadius: 6,
                                display: 'grid',
                                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                                gap: 6,
                                fontSize: 12,
                              }}
                            >
                              {Object.entries(
                                prop.execution_result.report_snapshot
                              ).map(([k, v]) => (
                                <div key={k}>
                                  <span className="text-muted">{k.replace(/_/g, ' ')}:</span>{' '}
                                  <strong>{String(v)}</strong>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 5: RIWAYAT AKTIVITAS AI */}
        {tab === 'history' && (
          <div className="table-wrap">
            {aiAuditHistory.length === 0 ? (
              <EmptyState
                icon={<History size={32} />}
                title="Belum ada riwayat aktivitas AI"
                description="Semua pembuatan, persetujuan, penolakan, dan eksekusi proposal AI dicatat di sini."
              />
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Waktu</th>
                    <th>Aktor & Role</th>
                    <th>Jenis Tindakan</th>
                    <th>ID Proposal</th>
                    <th>Ringkasan</th>
                  </tr>
                </thead>
                <tbody>
                  {aiAuditHistory.map((log) => (
                    <tr key={log.id}>
                      <td style={{ whiteSpace: 'nowrap', fontSize: 12.5 }}>
                        {formatDateTimeID(log.timestamp)}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{log.actor_name}</div>
                        <div className="text-muted" style={{ fontSize: 11.5 }}>
                          {ROLE_LABELS[log.actor_role]}
                        </div>
                      </td>
                      <td>
                        <Badge
                          variant={
                            log.action_type === 'ai_proposal_executed'
                              ? 'green'
                              : log.action_type === 'ai_proposal_rejected'
                              ? 'red'
                              : 'blue'
                          }
                        >
                          {log.action_type}
                        </Badge>
                      </td>
                      <td className="font-mono">{log.entity_id}</td>
                      <td>{log.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </>
  );
}
