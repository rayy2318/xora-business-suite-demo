import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  Plus,
  Receipt,
  Wallet,
} from 'lucide-react';
import { useApp } from '../../app/AppContext';
import {
  Badge,
  EmptyState,
  Modal,
  OrderStatusBadge,
  PaymentStatusBadge,
  StatCard,
} from '../../components/ui/Primitives';
import { recordExpense, recordPayment } from '../../services/financeService';
import { ExpenseCategory, PaymentMethod } from '../../types/domain';
import { formatDateID, formatDateTimeID, formatIDR } from '../../utils/format';
import { hasPermission } from '../../utils/permissions';

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Pembelian Stok',
  'Operasional',
  'Logistik & Pengiriman',
  'Utilitas',
  'Gaji & Upah',
  'Pemasaran',
  'Lainnya',
];

export function FinancePage() {
  const { db, activeUser, commitDb, notify } = useApp();
  const [tab, setTab] = useState<'payments' | 'orders_status' | 'expenses'>('payments');
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [expModalOpen, setExpModalOpen] = useState(false);

  const canRecordPayments = hasPermission(activeUser.role, 'record_payments');
  const canManageExpenses = hasPermission(activeUser.role, 'manage_expenses');

  const unpaidOrders = useMemo(
    () =>
      db.orders.filter(
        (o) =>
          o.order_status !== 'cancelled' &&
          o.payment_status !== 'paid' &&
          o.total_amount > o.paid_amount
      ),
    [db.orders]
  );

  const summary = useMemo(() => {
    const totalIn = db.payments.reduce((s, p) => s + p.amount, 0);
    const totalOut = db.expenses.reduce((s, e) => s + e.amount, 0);
    const totalReceivable = unpaidOrders.reduce(
      (s, o) => s + (o.total_amount - o.paid_amount),
      0
    );
    return {
      totalIn,
      totalOut,
      netCash: totalIn - totalOut,
      totalReceivable,
    };
  }, [db.payments, db.expenses, unpaidOrders]);

  // Payment form state
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Transfer Bank');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [payError, setPayError] = useState('');

  const openPaymentModal = (presetOrderId?: string) => {
    const target =
      unpaidOrders.find((o) => o.id === presetOrderId) ?? unpaidOrders[0];
    setSelectedOrderId(target?.id ?? '');
    setPayAmount(target ? target.total_amount - target.paid_amount : 0);
    setPayMethod('Transfer Bank');
    setPayRef('');
    setPayNotes('');
    setPayError('');
    setPayModalOpen(true);
  };

  const handleOrderSelectChange = (orderId: string) => {
    setSelectedOrderId(orderId);
    const ord = unpaidOrders.find((o) => o.id === orderId);
    if (ord) setPayAmount(ord.total_amount - ord.paid_amount);
  };

  const handleSavePayment = (e: React.FormEvent) => {
    e.preventDefault();
    setPayError('');
    try {
      const { db: nextDb, payment } = recordPayment(db, activeUser, {
        order_id: selectedOrderId,
        amount: payAmount,
        method: payMethod,
        reference_code: payRef,
        notes: payNotes,
      });
      commitDb(nextDb);
      notify(
        `Pembayaran ${formatIDR(payment.amount)} (${payment.order_number}) tercatat.`,
        'success'
      );
      setPayModalOpen(false);
    } catch (err) {
      setPayError((err as Error).message);
    }
  };

  // Expense form state
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('Operasional');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState(0);
  const [expMethod, setExpMethod] = useState<PaymentMethod>('Transfer Bank');
  const [expNotes, setExpNotes] = useState('');
  const [expError, setExpError] = useState('');

  const handleSaveExpense = (e: React.FormEvent) => {
    e.preventDefault();
    setExpError('');
    try {
      const { db: nextDb, expense } = recordExpense(db, activeUser, {
        category: expCategory,
        description: expDesc,
        amount: expAmount,
        payment_method: expMethod,
        notes: expNotes,
      });
      commitDb(nextDb);
      notify(`Pengeluaran ${formatIDR(expense.amount)} berhasil dicatat.`, 'success');
      setExpModalOpen(false);
      setExpDesc('');
      setExpAmount(0);
      setExpNotes('');
    } catch (err) {
      setExpError((err as Error).message);
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Keuangan & Arus Kas</h1>
          <p className="page-subtitle">
            Kelola pembayaran pesanan (termasuk cicilan/sebagian), tagihan belum lunas, dan pencatatan pengeluaran.
          </p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!canManageExpenses}
            onClick={() => {
              setExpError('');
              setExpModalOpen(true);
            }}
          >
            <Plus size={16} />
            Tambah Pengeluaran
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canRecordPayments || unpaidOrders.length === 0}
            onClick={() => openPaymentModal()}
          >
            <CreditCard size={16} />
            Catat Pembayaran
          </button>
        </div>
      </div>

      {!canRecordPayments && !canManageExpenses && (
        <div className="alert alert-warning">
          Role aktif <strong>{activeUser.roleLabel}</strong> hanya dapat melihat data keuangan. Beralihlah ke role <strong>Finance</strong> atau <strong>Owner / Admin</strong> untuk mencatat transaksi.
        </div>
      )}

      <div className="stats-grid">
        <StatCard
          label="Total Pemasukan Tercatat"
          value={formatIDR(summary.totalIn)}
          meta={`${db.payments.length} transaksi pembayaran`}
          icon={<ArrowDownLeft size={18} />}
          highlight="success"
        />
        <StatCard
          label="Total Pengeluaran"
          value={formatIDR(summary.totalOut)}
          meta={`${db.expenses.length} transaksi pengeluaran`}
          icon={<ArrowUpRight size={18} />}
        />
        <StatCard
          label="Arus Kas Bersih (Simulasi)"
          value={formatIDR(summary.netCash)}
          meta="Pemasukan − Pengeluaran"
          icon={<Wallet size={18} />}
          highlight={summary.netCash >= 0 ? 'success' : 'danger'}
        />
        <StatCard
          label="Piutang Belum Lunas"
          value={formatIDR(summary.totalReceivable)}
          meta={`${unpaidOrders.length} pesanan menunggu pelunasan`}
          icon={<Receipt size={18} />}
          highlight={summary.totalReceivable > 0 ? 'warning' : 'success'}
        />
      </div>

      <div className="card">
        <div className="tabs-bar" style={{ padding: '0 16px' }}>
          <button
            type="button"
            className={`tab-btn ${tab === 'payments' ? 'active' : ''}`}
            onClick={() => setTab('payments')}
          >
            Daftar Pembayaran ({db.payments.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'orders_status' ? 'active' : ''}`}
            onClick={() => setTab('orders_status')}
          >
            Status Pembayaran Pesanan ({db.orders.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'expenses' ? 'active' : ''}`}
            onClick={() => setTab('expenses')}
          >
            Daftar Pengeluaran ({db.expenses.length})
          </button>
        </div>

        {tab === 'payments' && (
          <div className="table-wrap">
            {db.payments.length === 0 ? (
              <EmptyState
                icon={<CreditCard size={32} />}
                title="Belum ada pembayaran"
                description="Catat pembayaran pertama untuk pesanan yang masih belum lunas."
              />
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Referensi</th>
                    <th>Pesanan & Pelanggan</th>
                    <th>Metode</th>
                    <th className="text-right">Nominal</th>
                    <th>Dicatat Oleh</th>
                  </tr>
                </thead>
                <tbody>
                  {db.payments.map((p) => (
                    <tr key={p.id}>
                      <td>{formatDateTimeID(p.payment_date)}</td>
                      <td className="font-mono">{p.reference_code}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{p.order_number}</div>
                        <div className="text-muted" style={{ fontSize: 11.5 }}>
                          {p.customer_name} • {p.notes}
                        </div>
                      </td>
                      <td>
                        <Badge variant="neutral">{p.method}</Badge>
                      </td>
                      <td
                        className="text-right"
                        style={{ fontWeight: 700, color: 'var(--status-green)' }}
                      >
                        {formatIDR(p.amount)}
                      </td>
                      <td>{p.recorded_by}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === 'orders_status' && (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nomor Pesanan</th>
                  <th>Pelanggan</th>
                  <th>Status Pesanan</th>
                  <th className="text-right">Total Tagihan</th>
                  <th className="text-right">Sudah Dibayar</th>
                  <th className="text-right">Sisa</th>
                  <th>Status Bayar</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {db.orders.map((ord) => {
                  const remaining = Math.max(0, ord.total_amount - ord.paid_amount);
                  return (
                    <tr key={ord.id}>
                      <td style={{ fontWeight: 600 }}>{ord.order_number}</td>
                      <td>{ord.customer_name}</td>
                      <td>
                        <OrderStatusBadge status={ord.order_status} />
                      </td>
                      <td className="text-right">{formatIDR(ord.total_amount)}</td>
                      <td className="text-right" style={{ color: 'var(--status-green)' }}>
                        {formatIDR(ord.paid_amount)}
                      </td>
                      <td className="text-right" style={{ fontWeight: 600 }}>
                        {formatIDR(remaining)}
                      </td>
                      <td>
                        <PaymentStatusBadge status={ord.payment_status} />
                      </td>
                      <td className="text-right">
                        {ord.order_status !== 'cancelled' && remaining > 0 ? (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={!canRecordPayments}
                            onClick={() => openPaymentModal(ord.id)}
                          >
                            Catat Bayar
                          </button>
                        ) : (
                          <span className="text-muted" style={{ fontSize: 12 }}>—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'expenses' && (
          <div className="table-wrap">
            {db.expenses.length === 0 ? (
              <EmptyState
                icon={<Receipt size={32} />}
                title="Belum ada pengeluaran"
                description="Catat pengeluaran operasional atau pembelian stok untuk memantau arus kas."
              />
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Kategori</th>
                    <th>Deskripsi</th>
                    <th>Metode</th>
                    <th className="text-right">Nominal</th>
                    <th>Dicatat Oleh</th>
                  </tr>
                </thead>
                <tbody>
                  {db.expenses.map((e) => (
                    <tr key={e.id}>
                      <td>{formatDateID(e.expense_date)}</td>
                      <td>
                        <Badge variant="neutral">{e.category}</Badge>
                      </td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{e.description}</div>
                        {e.notes && (
                          <div className="text-muted" style={{ fontSize: 11.5 }}>
                            {e.notes}
                          </div>
                        )}
                      </td>
                      <td>{e.payment_method}</td>
                      <td
                        className="text-right"
                        style={{ fontWeight: 700, color: 'var(--status-red)' }}
                      >
                        − {formatIDR(e.amount)}
                      </td>
                      <td>{e.recorded_by}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {/* Modal Tambah Pembayaran */}
      <Modal
        open={payModalOpen}
        title="Catat Pembayaran Pesanan"
        subtitle="Riwayat pembayaran tersimpan permanen dan terhubung langsung ke pesanan."
        onClose={() => setPayModalOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setPayModalOpen(false)}
            >
              Batal
            </button>
            <button type="submit" form="finance-payment-form" className="btn btn-primary">
              Simpan Pembayaran
            </button>
          </>
        }
      >
        <form
          id="finance-payment-form"
          onSubmit={handleSavePayment}
          style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          {payError && <div className="alert alert-danger">{payError}</div>}
          <div className="form-group">
            <label className="form-label">Pilih Pesanan Belum Lunas</label>
            <select
              className="select"
              value={selectedOrderId}
              onChange={(e) => handleOrderSelectChange(e.target.value)}
              required
            >
              {unpaidOrders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.order_number} — {o.customer_name} (Sisa:{' '}
                  {formatIDR(o.total_amount - o.paid_amount)})
                </option>
              ))}
            </select>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Nominal (Rp)</label>
              <input
                type="number"
                min={1}
                className="input"
                value={payAmount}
                onChange={(e) => setPayAmount(Number(e.target.value) || 0)}
                required
              />
              <span className="form-hint">
                Bisa diisi lebih kecil dari sisa tagihan untuk pembayaran sebagian.
              </span>
            </div>
            <div className="form-group">
              <label className="form-label">Metode Pembayaran</label>
              <select
                className="select"
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
              >
                <option value="Transfer Bank">Transfer Bank</option>
                <option value="QRIS">QRIS</option>
                <option value="Tunai">Tunai</option>
                <option value="E-Wallet">E-Wallet</option>
              </select>
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Kode Referensi</label>
              <input
                className="input"
                placeholder="Otomatis jika dikosongkan"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Catatan</label>
              <input
                className="input"
                placeholder="Contoh: Termin 1 / Pelunasan"
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* Modal Tambah Pengeluaran */}
      <Modal
        open={expModalOpen}
        title="Catat Pengeluaran Bisnis"
        subtitle="Semua pengeluaran langsung memperbarui ringkasan keuangan dan laporan."
        onClose={() => setExpModalOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setExpModalOpen(false)}
            >
              Batal
            </button>
            <button type="submit" form="finance-expense-form" className="btn btn-primary">
              Simpan Pengeluaran
            </button>
          </>
        }
      >
        <form
          id="finance-expense-form"
          onSubmit={handleSaveExpense}
          style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          {expError && <div className="alert alert-danger">{expError}</div>}
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Kategori</label>
              <select
                className="select"
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Metode Pembayaran</label>
              <select
                className="select"
                value={expMethod}
                onChange={(e) => setExpMethod(e.target.value as PaymentMethod)}
              >
                <option value="Transfer Bank">Transfer Bank</option>
                <option value="Tunai">Tunai</option>
                <option value="QRIS">QRIS</option>
                <option value="E-Wallet">E-Wallet</option>
              </select>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Deskripsi Pengeluaran</label>
            <input
              className="input"
              placeholder="Contoh: Pembelian bahan packing dan lakban"
              value={expDesc}
              onChange={(e) => setExpDesc(e.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Nominal (Rp)</label>
            <input
              type="number"
              min={1}
              className="input"
              value={expAmount}
              onChange={(e) => setExpAmount(Number(e.target.value) || 0)}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Catatan (Opsional)</label>
            <textarea
              className="textarea"
              value={expNotes}
              onChange={(e) => setExpNotes(e.target.value)}
            />
          </div>
        </form>
      </Modal>
    </>
  );
}
