import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CreditCard,
  ExternalLink,
  Eye,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../app/AppContext';
import {
  Badge,
  Drawer,
  EmptyState,
  Modal,
  OrderStatusBadge,
  PaymentStatusBadge,
} from '../../components/ui/Primitives';
import { recordPayment } from '../../services/financeService';
import {
  changeOrderStatus,
  createOrder,
  updateOrderDetails,
} from '../../services/orderService';
import {
  Order,
  OrderChannel,
  OrderStatus,
  PaymentMethod,
} from '../../types/domain';
import {
  ALLOWED_ORDER_TRANSITIONS,
  calculateAvailableStock,
  calculateOrderTotals,
  canEditOrderFields,
} from '../../utils/calculations';
import {
  formatDateID,
  formatDateTimeID,
  formatIDR,
  ORDER_STATUS_LABELS,
} from '../../utils/format';
import { hasPermission } from '../../utils/permissions';

export function OrdersPage() {
  const { db, activeUser, commitDb, notify } = useApp();
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [channelFilter, setChannelFilter] = useState<string>('all');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [paymentModalOrder, setPaymentModalOrder] = useState<Order | null>(null);

  const canManageOrders = hasPermission(activeUser.role, 'manage_orders');
  const canCancelOrders = hasPermission(activeUser.role, 'cancel_orders');
  const canRecordPayment = hasPermission(activeUser.role, 'record_payments');

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.orders
      .filter((o) => {
        if (statusFilter !== 'all' && o.order_status !== statusFilter) return false;
        if (channelFilter !== 'all' && o.channel !== channelFilter) return false;
        if (
          q &&
          !o.order_number.toLowerCase().includes(q) &&
          !o.customer_name.toLowerCase().includes(q) &&
          !o.customer_phone.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.order_date).getTime() - new Date(a.order_date).getTime()
      );
  }, [db.orders, search, statusFilter, channelFilter]);

  const selectedOrder = useMemo(
    () => db.orders.find((o) => o.id === selectedOrderId) ?? null,
    [db.orders, selectedOrderId]
  );

  // Create order form state
  const [customerId, setCustomerId] = useState(db.customers[0]?.id ?? '');
  const [channel, setChannel] = useState<OrderChannel>('Manual');
  const [initialStatus, setInitialStatus] = useState<'draft' | 'pending' | 'confirmed'>('pending');
  const [orderItems, setOrderItems] = useState<Array<{ product_id: string; quantity: number }>>([
    { product_id: db.products[0]?.id ?? '', quantity: 1 },
  ]);
  const [discount, setDiscount] = useState(0);
  const [additionalFee, setAdditionalFee] = useState(0);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  const previewTotals = useMemo(() => {
    try {
      const resolved = orderItems
        .map((row) => {
          const product = db.products.find((p) => p.id === row.product_id);
          return product ? { product, quantity: row.quantity } : null;
        })
        .filter((x): x is { product: (typeof db.products)[number]; quantity: number } => Boolean(x));
      if (!resolved.length) return null;
      return calculateOrderTotals(resolved, discount, additionalFee);
    } catch {
      return null;
    }
  }, [orderItems, discount, additionalFee, db.products]);

  const handleCreateOrder = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    try {
      const { db: nextDb, order } = createOrder(db, activeUser, {
        customer_id: customerId,
        channel,
        items: orderItems,
        discount,
        additional_fee: additionalFee,
        initial_status: initialStatus,
        notes,
      });
      commitDb(nextDb);
      notify(`Pesanan ${order.order_number} berhasil dibuat.`, 'success');
      setCreateOpen(false);
      setOrderItems([{ product_id: db.products[0]?.id ?? '', quantity: 1 }]);
      setDiscount(0);
      setAdditionalFee(0);
      setNotes('');
      setSelectedOrderId(order.id);
    } catch (err) {
      setFormError((err as Error).message);
    }
  };

  // Detail drawer editable fields
  const [editNote, setEditNote] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editDiscount, setEditDiscount] = useState(0);
  const [editFee, setEditFee] = useState(0);
  const [statusNote, setStatusNote] = useState('');

  const openOrderDetail = (ord: Order) => {
    setSelectedOrderId(ord.id);
    setEditNote(ord.notes);
    setEditAddress(ord.shipping_address);
    setEditDiscount(ord.discount);
    setEditFee(ord.additional_fee);
    setStatusNote('');
  };

  const handleStatusChange = (ord: Order, nextStatus: OrderStatus) => {
    try {
      const { db: nextDb } = changeOrderStatus(
        db,
        activeUser,
        ord.id,
        nextStatus,
        statusNote
      );
      commitDb(nextDb);
      setStatusNote('');
      notify(
        `Status ${ord.order_number} diubah menjadi ${ORDER_STATUS_LABELS[nextStatus]}.`,
        'success'
      );
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleSaveOrderDetails = (ord: Order) => {
    try {
      const editable = canEditOrderFields(ord.order_status);
      const { db: nextDb } = updateOrderDetails(db, activeUser, ord.id, {
        notes: editNote,
        ...(editable
          ? {
              shipping_address: editAddress,
              discount: editDiscount,
              additional_fee: editFee,
            }
          : {}),
      });
      commitDb(nextDb);
      notify(`Perubahan pada ${ord.order_number} disimpan.`, 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  // Payment modal state
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Transfer Bank');
  const [payRef, setPayRef] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payError, setPayError] = useState('');

  const openPaymentModal = (ord: Order) => {
    setPaymentModalOrder(ord);
    setPayAmount(Math.max(0, ord.total_amount - ord.paid_amount));
    setPayMethod('Transfer Bank');
    setPayRef('');
    setPayNote('');
    setPayError('');
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalOrder) return;
    setPayError('');
    try {
      const { db: nextDb, payment } = recordPayment(db, activeUser, {
        order_id: paymentModalOrder.id,
        amount: payAmount,
        method: payMethod,
        reference_code: payRef,
        notes: payNote,
      });
      commitDb(nextDb);
      notify(
        `Pembayaran ${formatIDR(payment.amount)} untuk ${paymentModalOrder.order_number} berhasil dicatat.`,
        'success'
      );
      setPaymentModalOrder(null);
    } catch (err) {
      setPayError((err as Error).message);
    }
  };

  const orderHistory = useMemo(() => {
    if (!selectedOrder) return [];
    return db.order_status_history
      .filter((h) => h.order_id === selectedOrder.id)
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
  }, [db.order_status_history, selectedOrder]);

  const orderPayments = useMemo(() => {
    if (!selectedOrder) return [];
    return db.payments.filter((p) => p.order_id === selectedOrder.id);
  }, [db.payments, selectedOrder]);

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Manajemen Pesanan</h1>
          <p className="page-subtitle">
            Kelola seluruh pesanan lintas kanal, konfirmasi reservasi stok, hingga pencatatan pembayaran.
          </p>
        </div>
        <div className="page-actions">
          <Link to="/order" className="btn btn-secondary">
            <ExternalLink size={15} />
            Formulir Website (/order)
          </Link>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canManageOrders}
            title={
              canManageOrders
                ? 'Buat pesanan manual baru'
                : `Role ${activeUser.roleLabel} tidak memiliki izin membuat pesanan`
            }
            onClick={() => {
              setFormError('');
              setCustomerId(db.customers[0]?.id ?? '');
              setCreateOpen(true);
            }}
          >
            <Plus size={16} />
            Buat Pesanan Manual
          </button>
        </div>
      </div>

      {!canManageOrders && (
        <div className="alert alert-warning">
          Mode Baca Saja untuk Pesanan: Role aktif <strong>{activeUser.roleLabel}</strong> tidak memiliki izin membuat atau mengubah status pesanan.
        </div>
      )}

      {/* Filter Bar */}
      <div className="card">
        <div className="card-body" style={{ padding: 14 }}>
          <div className="toolbar">
            <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 340 }}>
              <Search
                size={15}
                style={{
                  position: 'absolute',
                  left: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                }}
              />
              <input
                type="search"
                className="input"
                style={{ width: '100%', paddingLeft: 32 }}
                placeholder="Cari nomor pesanan, nama, telepon..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className="select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter status pesanan"
            >
              <option value="all">Semua Status</option>
              {(Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]).map((st) => (
                <option key={st} value={st}>
                  {ORDER_STATUS_LABELS[st]}
                </option>
              ))}
            </select>

            <select
              className="select"
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              aria-label="Filter kanal pesanan"
            >
              <option value="all">Semua Kanal</option>
              <option value="Manual">Manual</option>
              <option value="Website">Website</option>
              <option value="WhatsApp">WhatsApp</option>
              <option value="Marketplace">Marketplace</option>
            </select>

            <span className="text-muted" style={{ marginLeft: 'auto', fontSize: 12.5 }}>
              Menampilkan <strong>{filteredOrders.length}</strong> dari {db.orders.length} pesanan
            </span>
          </div>
        </div>

        <div className="table-wrap">
          {filteredOrders.length === 0 ? (
            <EmptyState
              icon={<ShoppingCart size={32} />}
              title="Pesanan tidak ditemukan"
              description="Ubah kata kunci pencarian atau filter status untuk melihat pesanan lain."
            />
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nomor Pesanan</th>
                  <th>Pelanggan</th>
                  <th>Kanal</th>
                  <th>Tanggal</th>
                  <th className="text-right">Total</th>
                  <th>Status Pesanan</th>
                  <th>Pembayaran</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((ord) => (
                  <tr key={ord.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{ord.order_number}</div>
                      <div className="text-muted" style={{ fontSize: 11.5 }}>
                        {ord.items.length} item produk
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{ord.customer_name}</div>
                      <div className="text-muted" style={{ fontSize: 11.5 }}>
                        {ord.customer_phone}
                      </div>
                    </td>
                    <td>
                      <Badge variant={ord.channel === 'Website' ? 'blue' : 'neutral'}>
                        {ord.channel}
                      </Badge>
                    </td>
                    <td>{formatDateID(ord.order_date)}</td>
                    <td className="text-right">
                      <div style={{ fontWeight: 600 }}>{formatIDR(ord.total_amount)}</div>
                      {ord.paid_amount > 0 && ord.paid_amount < ord.total_amount && (
                        <div className="text-muted" style={{ fontSize: 11.5 }}>
                          Dibayar: {formatIDR(ord.paid_amount)}
                        </div>
                      )}
                    </td>
                    <td>
                      <OrderStatusBadge status={ord.order_status} />
                    </td>
                    <td>
                      <PaymentStatusBadge status={ord.payment_status} />
                    </td>
                    <td className="text-right">
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => openOrderDetail(ord)}
                        >
                          <Eye size={13} />
                          Detail
                        </button>
                        {canRecordPayment &&
                          ord.order_status !== 'cancelled' &&
                          ord.payment_status !== 'paid' && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => openPaymentModal(ord)}
                            >
                              <CreditCard size={13} />
                              Bayar
                            </button>
                          )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Modal Buat Pesanan Manual */}
      <Modal
        open={createOpen}
        large
        title="Buat Pesanan Manual"
        subtitle="Harga satuan dan total dihitung otomatis oleh sistem berdasarkan katalog produk aktif."
        onClose={() => setCreateOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setCreateOpen(false)}
            >
              Batal
            </button>
            <button
              type="submit"
              form="create-order-form"
              className="btn btn-primary"
            >
              Simpan Pesanan
            </button>
          </>
        }
      >
        <form id="create-order-form" onSubmit={handleCreateOrder} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {formError && <div className="alert alert-danger">{formError}</div>}

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Pelanggan</label>
              <select
                className="select"
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                required
              >
                {db.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Kanal & Status Awal</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <select
                  className="select"
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as OrderChannel)}
                >
                  <option value="Manual">Manual</option>
                  <option value="Website">Website</option>
                  <option value="WhatsApp">WhatsApp (Simulasi)</option>
                  <option value="Marketplace">Marketplace (Simulasi)</option>
                </select>
                <select
                  className="select"
                  value={initialStatus}
                  onChange={(e) =>
                    setInitialStatus(e.target.value as 'draft' | 'pending' | 'confirmed')
                  }
                >
                  <option value="draft">Draf</option>
                  <option value="pending">Menunggu Konfirmasi</option>
                  <option value="confirmed">Dikonfirmasi (Reservasi Stok)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className="form-label">Item Produk</label>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  setOrderItems((prev) => [
                    ...prev,
                    { product_id: db.products[0]?.id ?? '', quantity: 1 },
                  ])
                }
              >
                <Plus size={13} />
                Tambah Item
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {orderItems.map((row, idx) => {
                const prod = db.products.find((p) => p.id === row.product_id);
                const avail = prod ? calculateAvailableStock(prod) : 0;
                return (
                  <div
                    key={idx}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'minmax(0, 1fr) 90px 120px 36px',
                      gap: 8,
                      alignItems: 'center',
                    }}
                  >
                    <select
                      className="select"
                      value={row.product_id}
                      onChange={(e) =>
                        setOrderItems((prev) =>
                          prev.map((it, i) =>
                            i === idx ? { ...it, product_id: e.target.value } : it
                          )
                        )
                      }
                    >
                      {db.products
                        .filter((p) => p.status === 'active')
                        .map((p) => {
                          const av = calculateAvailableStock(p);
                          return (
                            <option key={p.id} value={p.id}>
                              {p.name} — {formatIDR(p.selling_price)} (Tersedia: {av})
                            </option>
                          );
                        })}
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, avail)}
                      className="input"
                      value={row.quantity}
                      onChange={(e) =>
                        setOrderItems((prev) =>
                          prev.map((it, i) =>
                            i === idx
                              ? { ...it, quantity: Math.max(1, Number(e.target.value) || 1) }
                              : it
                          )
                        )
                      }
                    />
                    <div className="text-right" style={{ fontWeight: 600, fontSize: 13 }}>
                      {prod ? formatIDR(prod.selling_price * row.quantity) : '-'}
                    </div>
                    <button
                      type="button"
                      className="icon-btn"
                      disabled={orderItems.length <= 1}
                      onClick={() =>
                        setOrderItems((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Hapus item"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Diskon (Rp)</label>
              <input
                type="number"
                min={0}
                className="input"
                value={discount}
                onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Biaya Tambahan / Ongkir (Rp)</label>
              <input
                type="number"
                min={0}
                className="input"
                value={additionalFee}
                onChange={(e) =>
                  setAdditionalFee(Math.max(0, Number(e.target.value) || 0))
                }
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Catatan Pesanan</label>
            <textarea
              className="textarea"
              placeholder="Instruksi pengiriman atau catatan operasional..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {previewTotals && (
            <div
              style={{
                background: 'var(--bg-page)',
                border: '1px solid var(--border-color)',
                borderRadius: 10,
                padding: 14,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span className="text-secondary">Subtotal Item (dihitung sistem)</span>
                <span>{formatIDR(previewTotals.subtotal)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span className="text-secondary">Diskon</span>
                <span>− {formatIDR(previewTotals.discount)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span className="text-secondary">Biaya Tambahan</span>
                <span>+ {formatIDR(previewTotals.additional_fee)}</span>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 15,
                  fontWeight: 700,
                  paddingTop: 6,
                  borderTop: '1px solid var(--border-color)',
                }}
              >
                <span>Total Pesanan</span>
                <span>{formatIDR(previewTotals.total_amount)}</span>
              </div>
            </div>
          )}
        </form>
      </Modal>

      {/* Drawer Detail Pesanan */}
      <Drawer
        open={Boolean(selectedOrder)}
        title={selectedOrder ? `Pesanan ${selectedOrder.order_number}` : ''}
        subtitle={
          selectedOrder
            ? `${selectedOrder.customer_name} • Kanal ${selectedOrder.channel} • ${formatDateTimeID(selectedOrder.order_date)}`
            : ''
        }
        onClose={() => setSelectedOrderId(null)}
        footer={
          selectedOrder && (
            <>
              {canRecordPayment &&
                selectedOrder.order_status !== 'cancelled' &&
                selectedOrder.payment_status !== 'paid' && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => openPaymentModal(selectedOrder)}
                  >
                    <CreditCard size={15} />
                    Catat Pembayaran
                  </button>
                )}
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setSelectedOrderId(null)}
              >
                Tutup
              </button>
            </>
          )
        }
      >
        {selectedOrder && (
          <>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <OrderStatusBadge status={selectedOrder.order_status} />
              <PaymentStatusBadge status={selectedOrder.payment_status} />
              {selectedOrder.stock_reserved && (
                <Badge variant="blue">Stok Direservasi</Badge>
              )}
              {selectedOrder.stock_deducted && (
                <Badge variant="green">Stok Sudah Dikeluarkan</Badge>
              )}
            </div>

            {/* Transisi Status */}
            {ALLOWED_ORDER_TRANSITIONS[selectedOrder.order_status].length > 0 && (
              <div
                style={{
                  background: 'var(--bg-page)',
                  border: '1px solid var(--border-color)',
                  borderRadius: 10,
                  padding: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ fontWeight: 600, fontSize: 13 }}>
                  Perbarui Status Pesanan
                </div>
                <input
                  type="text"
                  className="input"
                  placeholder="Catatan perubahan status (opsional)..."
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                />
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {ALLOWED_ORDER_TRANSITIONS[selectedOrder.order_status].map((nextSt) => {
                    const isCancel = nextSt === 'cancelled';
                    const allowed = isCancel ? canCancelOrders : canManageOrders;
                    return (
                      <button
                        key={nextSt}
                        type="button"
                        disabled={!allowed}
                        className={`btn btn-sm ${
                          isCancel
                            ? 'btn-danger-outline'
                            : nextSt === 'completed'
                            ? 'btn-success'
                            : 'btn-primary'
                        }`}
                        onClick={() => handleStatusChange(selectedOrder, nextSt)}
                      >
                        {isCancel
                          ? 'Batalkan Pesanan'
                          : `Ubah ke ${ORDER_STATUS_LABELS[nextSt]}`}
                      </button>
                    );
                  })}
                </div>
                <div className="form-hint">
                  Aturan stok: Dikonfirmasi → reservasi stok • Selesai → pengeluaran stok • Dibatalkan → pelepasan reservasi.
                </div>
              </div>
            )}

            {/* Daftar Item */}
            <div>
              <h4 style={{ fontSize: 13.5, marginBottom: 8 }}>Rincian Item Produk</h4>
              <div className="table-wrap" style={{ border: '1px solid var(--border-color)', borderRadius: 8 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Produk</th>
                      <th className="text-right">Qty</th>
                      <th className="text-right">Harga</th>
                      <th className="text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedOrder.items.map((it) => (
                      <tr key={it.id}>
                        <td>
                          <div style={{ fontWeight: 500 }}>{it.product_name}</div>
                          <div className="text-muted" style={{ fontSize: 11.5 }}>{it.sku}</div>
                        </td>
                        <td className="text-right">{it.quantity}</td>
                        <td className="text-right">{formatIDR(it.unit_price)}</td>
                        <td className="text-right" style={{ fontWeight: 600 }}>
                          {formatIDR(it.subtotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Ringkasan Keuangan Pesanan */}
            <div
              style={{
                border: '1px solid var(--border-color)',
                borderRadius: 10,
                padding: 14,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                fontSize: 13,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="text-secondary">Subtotal</span>
                <span>{formatIDR(selectedOrder.subtotal)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="text-secondary">Diskon</span>
                <span>− {formatIDR(selectedOrder.discount)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="text-secondary">Biaya Tambahan</span>
                <span>+ {formatIDR(selectedOrder.additional_fee)}</span>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontWeight: 700,
                  fontSize: 14.5,
                  paddingTop: 6,
                  borderTop: '1px solid var(--border-color)',
                }}
              >
                <span>Total Tagihan</span>
                <span>{formatIDR(selectedOrder.total_amount)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--status-green)' }}>
                <span>Sudah Dibayar</span>
                <strong>{formatIDR(selectedOrder.paid_amount)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--status-red)' }}>
                <span>Sisa Tagihan</span>
                <strong>
                  {formatIDR(Math.max(0, selectedOrder.total_amount - selectedOrder.paid_amount))}
                </strong>
              </div>
            </div>

            {/* Edit Detail yang Diizinkan */}
            {selectedOrder.order_status !== 'completed' &&
              selectedOrder.order_status !== 'cancelled' && (
                <div
                  style={{
                    border: '1px solid var(--border-color)',
                    borderRadius: 10,
                    padding: 14,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ fontWeight: 600, fontSize: 13 }}>
                    Edit Detail & Catatan Pesanan
                  </div>
                  {canEditOrderFields(selectedOrder.order_status) && (
                    <>
                      <div className="form-group">
                        <label className="form-label">Alamat Pengiriman</label>
                        <input
                          className="input"
                          value={editAddress}
                          onChange={(e) => setEditAddress(e.target.value)}
                          disabled={!canManageOrders}
                        />
                      </div>
                      <div className="form-row">
                        <div className="form-group">
                          <label className="form-label">Diskon (Rp)</label>
                          <input
                            type="number"
                            min={0}
                            className="input"
                            value={editDiscount}
                            onChange={(e) =>
                              setEditDiscount(Math.max(0, Number(e.target.value) || 0))
                            }
                            disabled={!canManageOrders}
                          />
                        </div>
                        <div className="form-group">
                          <label className="form-label">Biaya Tambahan (Rp)</label>
                          <input
                            type="number"
                            min={0}
                            className="input"
                            value={editFee}
                            onChange={(e) =>
                              setEditFee(Math.max(0, Number(e.target.value) || 0))
                            }
                            disabled={!canManageOrders}
                          />
                        </div>
                      </div>
                    </>
                  )}
                  <div className="form-group">
                    <label className="form-label">Catatan Operasional</label>
                    <textarea
                      className="textarea"
                      value={editNote}
                      onChange={(e) => setEditNote(e.target.value)}
                      disabled={!canManageOrders}
                    />
                  </div>
                  <div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={!canManageOrders}
                      onClick={() => handleSaveOrderDetails(selectedOrder)}
                    >
                      Simpan Perubahan
                    </button>
                  </div>
                </div>
              )}

            {/* Riwayat Pembayaran */}
            <div>
              <h4 style={{ fontSize: 13.5, marginBottom: 8 }}>
                Riwayat Pembayaran ({orderPayments.length})
              </h4>
              {orderPayments.length === 0 ? (
                <p className="text-muted" style={{ fontSize: 12.5 }}>
                  Belum ada pembayaran tercatat untuk pesanan ini.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {orderPayments.map((p) => (
                    <div
                      key={p.id}
                      style={{
                        padding: 10,
                        border: '1px solid var(--border-color)',
                        borderRadius: 8,
                        fontSize: 12.5,
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600 }}>
                          {p.method} • {p.reference_code}
                        </div>
                        <div className="text-muted">
                          {formatDateTimeID(p.payment_date)} • Dicatat oleh {p.recorded_by}
                        </div>
                      </div>
                      <strong style={{ color: 'var(--status-green)' }}>
                        {formatIDR(p.amount)}
                      </strong>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Riwayat Perubahan Status */}
            <div>
              <h4 style={{ fontSize: 13.5, marginBottom: 8 }}>Riwayat Status Pesanan</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {orderHistory.map((h) => (
                  <div
                    key={h.id}
                    style={{
                      paddingLeft: 12,
                      borderLeft: '2px solid var(--primary)',
                      fontSize: 12.5,
                    }}
                  >
                    <div style={{ fontWeight: 600 }}>
                      {h.from_status
                        ? `${ORDER_STATUS_LABELS[h.from_status]} → ${ORDER_STATUS_LABELS[h.to_status]}`
                        : `Dibuat (${ORDER_STATUS_LABELS[h.to_status]})`}
                    </div>
                    <div className="text-secondary">{h.note}</div>
                    <div className="text-muted" style={{ fontSize: 11.5 }}>
                      {formatDateTimeID(h.created_at)} • {h.changed_by}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </Drawer>

      {/* Modal Catat Pembayaran */}
      <Modal
        open={Boolean(paymentModalOrder)}
        title={
          paymentModalOrder
            ? `Catat Pembayaran — ${paymentModalOrder.order_number}`
            : ''
        }
        subtitle="Mendukung pembayaran sebagian (DP/termin) maupun pelunasan penuh."
        onClose={() => setPaymentModalOrder(null)}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setPaymentModalOrder(null)}
            >
              Batal
            </button>
            <button
              type="submit"
              form="record-payment-form"
              className="btn btn-primary"
            >
              Simpan Pembayaran
            </button>
          </>
        }
      >
        {paymentModalOrder && (
          <form
            id="record-payment-form"
            onSubmit={handleRecordPayment}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            {payError && <div className="alert alert-danger">{payError}</div>}
            <div className="alert alert-info">
              Sisa tagihan pesanan <strong>{paymentModalOrder.order_number}</strong>:{' '}
              <strong>
                {formatIDR(
                  Math.max(
                    0,
                    paymentModalOrder.total_amount - paymentModalOrder.paid_amount
                  )
                )}
              </strong>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Nominal Pembayaran (Rp)</label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(
                    1,
                    paymentModalOrder.total_amount - paymentModalOrder.paid_amount
                  )}
                  className="input"
                  value={payAmount}
                  onChange={(e) => setPayAmount(Number(e.target.value) || 0)}
                  required
                />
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
            <div className="form-group">
              <label className="form-label">Kode Referensi (Opsional)</label>
              <input
                className="input"
                placeholder="Contoh: TRF-SIM-099"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Catatan</label>
              <input
                className="input"
                placeholder="Contoh: DP 50% atau Pelunasan"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
              />
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
