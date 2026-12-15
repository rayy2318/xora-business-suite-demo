import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  FlaskConical,
  Minus,
  Plus,
  ShoppingBag,
} from 'lucide-react';
import { useApp } from '../app/AppContext';
import { Badge, StockHealthBadge } from '../components/ui/Primitives';
import { createOrder } from '../services/orderService';
import { Order } from '../types/domain';
import {
  calculateAvailableStock,
  calculateOrderTotals,
  getStockHealth,
} from '../utils/calculations';
import { formatDateTimeID, formatIDR } from '../utils/format';

export function CustomerOrderFormPage() {
  const { db, activeUser, commitDb } = useApp();
  const [cart, setCart] = useState<Record<string, number>>({});
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [submittedOrder, setSubmittedOrder] = useState<Order | null>(null);

  const activeProducts = useMemo(
    () => db.products.filter((p) => p.status === 'active'),
    [db.products]
  );

  const cartItems = useMemo(() => {
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([productId, quantity]) => {
        const product = db.products.find((p) => p.id === productId);
        return product ? { product, quantity } : null;
      })
      .filter((x): x is { product: (typeof db.products)[number]; quantity: number } => Boolean(x));
  }, [cart, db.products]);

  const summary = useMemo(() => {
    if (!cartItems.length) return null;
    try {
      return calculateOrderTotals(cartItems, 0, 10000);
    } catch {
      return null;
    }
  }, [cartItems]);

  const updateQty = (productId: string, delta: number, maxAvail: number) => {
    setCart((prev) => {
      const next = Math.max(0, Math.min(maxAvail, (prev[productId] || 0) + delta));
      if (next === 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: next };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!cartItems.length) {
      setError('Silakan pilih minimal 1 produk sebelum mengirim pesanan.');
      return;
    }
    try {
      const { db: nextDb, order } = createOrder(db, activeUser, {
        customer_name: customerName,
        customer_phone: customerPhone,
        shipping_address: address,
        channel: 'Website',
        items: cartItems.map((it) => ({
          product_id: it.product.id,
          quantity: it.quantity,
        })),
        additional_fee: 10000,
        notes,
        isPublicWebsiteOrder: true,
      });
      commitDb(nextDb);
      setSubmittedOrder(order);
      setCart({});
      setCustomerName('');
      setCustomerPhone('');
      setAddress('');
      setNotes('');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="public-order-page">
      <header className="public-order-header">
        <div
          style={{
            maxWidth: 1120,
            margin: '0 auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="brand-logo">X</div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 16 }}>
                {db.tenant.name} — Formulir Pemesanan Pelanggan
              </div>
              <div style={{ fontSize: 12, color: '#94a3b8' }}>
                Kanal Website Aktif (Mode Simulasi V1 • Xora Business Suite)
              </div>
            </div>
          </div>

          <Link
            to="/orders"
            className="btn btn-secondary btn-sm"
            style={{ background: 'rgba(255,255,255,0.1)', color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}
          >
            <ArrowLeft size={14} />
            Kembali ke Dashboard Admin
          </Link>
        </div>
      </header>

      <div className="demo-strip">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <FlaskConical size={14} />
          <strong>Simulasi Pemesanan Website (/order):</strong> Pesanan yang dikirim di sini otomatis masuk ke modul <strong>Pesanan</strong> dengan kanal <strong>Website</strong>. Tidak ada pembayaran sungguhan.
        </span>
      </div>

      {submittedOrder ? (
        <div style={{ maxWidth: 640, margin: '36px auto', padding: '0 20px' }}>
          <div className="card">
            <div className="card-body" style={{ textAlign: 'center', padding: 32, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
              <CheckCircle2 size={46} color="#15803d" />
              <h2 style={{ fontSize: 20 }}>Pesanan Berhasil Dikirim!</h2>
              <p className="text-secondary" style={{ maxWidth: 460 }}>
                Terima kasih, <strong>{submittedOrder.customer_name}</strong>. Pesanan simulasi Anda telah tercatat pada sistem <strong>{db.tenant.name}</strong> melalui kanal <strong>Website</strong>.
              </p>
              <div
                style={{
                  width: '100%',
                  textAlign: 'left',
                  background: 'var(--bg-page)',
                  border: '1px solid var(--border-color)',
                  borderRadius: 10,
                  padding: 16,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  fontSize: 13,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="text-muted">Nomor Pesanan</span>
                  <strong>{submittedOrder.order_number}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="text-muted">Waktu</span>
                  <span>{formatDateTimeID(submittedOrder.order_date)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="text-muted">Kanal</span>
                  <Badge variant="blue">{submittedOrder.channel}</Badge>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="text-muted">Total Belanja</span>
                  <strong>{formatIDR(submittedOrder.total_amount)}</strong>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 10, marginTop: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                <Link
                  to={`/orders?search=${encodeURIComponent(submittedOrder.order_number)}`}
                  className="btn btn-primary"
                >
                  Lihat Pesanan di Modul Pesanan
                </Link>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setSubmittedOrder(null)}
                >
                  Buat Pesanan Lagi
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="public-order-container">
          {/* Katalog Produk */}
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">1. Pilih Produk</h2>
                <p className="card-subtitle">
                  Stok yang ditampilkan adalah stok tersedia secara langsung dari inventori lokal.
                </p>
              </div>
            </div>
            <div className="card-body">
              <div className="product-catalog-grid">
                {activeProducts.map((p) => {
                  const avail = calculateAvailableStock(p);
                  const health = getStockHealth(p);
                  const qty = cart[p.id] || 0;
                  return (
                    <div
                      key={p.id}
                      style={{
                        border: qty > 0 ? '1.5px solid var(--primary)' : '1px solid var(--border-color)',
                        borderRadius: 10,
                        padding: 14,
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 10,
                        background: qty > 0 ? '#f8fbff' : '#ffffff',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, alignItems: 'flex-start' }}>
                          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            {p.category}
                          </span>
                          <StockHealthBadge health={health} />
                        </div>
                        <div style={{ fontWeight: 600, fontSize: 14, marginTop: 6 }}>
                          {p.name}
                        </div>
                        <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--primary)', marginTop: 4 }}>
                          {formatIDR(p.selling_price)}{' '}
                          <span style={{ fontSize: 11.5, fontWeight: 400, color: 'var(--text-muted)' }}>
                            / {p.unit}
                          </span>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                          Tersedia: {avail} {p.unit}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        {qty === 0 ? (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ width: '100%' }}
                            disabled={avail <= 0}
                            onClick={() => updateQty(p.id, 1, avail)}
                          >
                            <Plus size={14} />
                            {avail > 0 ? 'Tambah ke Keranjang' : 'Stok Habis'}
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="icon-btn"
                              style={{ width: 30, height: 30 }}
                              onClick={() => updateQty(p.id, -1, avail)}
                              aria-label="Kurangi jumlah"
                            >
                              <Minus size={14} />
                            </button>
                            <strong style={{ fontSize: 14 }}>{qty}</strong>
                            <button
                              type="button"
                              className="icon-btn"
                              style={{ width: 30, height: 30 }}
                              disabled={qty >= avail}
                              onClick={() => updateQty(p.id, 1, avail)}
                              aria-label="Tambah jumlah"
                            >
                              <Plus size={14} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Ringkasan Belanja & Formulir Pelanggan */}
          <div className="card" style={{ position: 'sticky', top: 20 }}>
            <div className="card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <ShoppingBag size={18} color="var(--primary)" />
                <div>
                  <h2 className="card-title">2. Ringkasan & Data Pengiriman</h2>
                  <p className="card-subtitle">Total dihitung otomatis oleh sistem</p>
                </div>
              </div>
            </div>
            <div className="card-body">
              <form
                onSubmit={handleSubmit}
                style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                {error && <div className="alert alert-danger">{error}</div>}

                {/* Ringkasan Keranjang */}
                <div
                  style={{
                    background: 'var(--bg-page)',
                    border: '1px solid var(--border-color)',
                    borderRadius: 8,
                    padding: 12,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  {cartItems.length === 0 ? (
                    <div className="text-muted" style={{ fontSize: 12.5 }}>
                      Keranjang masih kosong. Pilih produk di sebelah kiri.
                    </div>
                  ) : (
                    <>
                      {cartItems.map(({ product, quantity }) => (
                        <div
                          key={product.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: 13,
                            gap: 8,
                          }}
                        >
                          <span>
                            {product.name} × <strong>{quantity}</strong>
                          </span>
                          <span>{formatIDR(product.selling_price * quantity)}</span>
                        </div>
                      ))}
                      {summary && (
                        <>
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              fontSize: 12.5,
                              color: 'var(--text-secondary)',
                              paddingTop: 6,
                              borderTop: '1px solid var(--border-color)',
                            }}
                          >
                            <span>Biaya Pengantaran Lokal (Flat Demo)</span>
                            <span>{formatIDR(summary.additional_fee)}</span>
                          </div>
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              fontWeight: 700,
                              fontSize: 15,
                            }}
                          >
                            <span>Total Estimasi</span>
                            <span style={{ color: 'var(--primary)' }}>
                              {formatIDR(summary.total_amount)}
                            </span>
                          </div>
                        </>
                      )}
                    </>
                  )}
                </div>

                <div className="form-group">
                  <label className="form-label">Nama Lengkap (Fiktif)</label>
                  <input
                    className="input"
                    placeholder="Contoh: Dian Permatasari"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Nomor Telepon / WhatsApp (Fiktif)</label>
                  <input
                    className="input"
                    placeholder="Contoh: 0812-0000-2233"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Alamat Pengiriman</label>
                  <textarea
                    className="textarea"
                    placeholder="Masukkan alamat lengkap tujuan pengiriman..."
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Catatan (Opsional)</label>
                  <input
                    className="input"
                    placeholder="Contoh: Kirim siang hari"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>

                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ width: '100%', height: 40 }}
                  disabled={cartItems.length === 0}
                >
                  Kirim Pesanan
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
