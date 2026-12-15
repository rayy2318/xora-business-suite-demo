import React from 'react';
import { Link } from 'react-router-dom';
import {
  ClipboardList,
  ExternalLink,
  Globe,
  Info,
  MessageSquare,
  Store,
} from 'lucide-react';
import { useApp } from '../../app/AppContext';
import { Badge } from '../../components/ui/Primitives';

export function IntegrationsPage() {
  const { db } = useApp();

  const manualCount = db.orders.filter((o) => o.channel === 'Manual').length;
  const webCount = db.orders.filter((o) => o.channel === 'Website').length;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Integrasi Kanal Penjualan</h1>
          <p className="page-subtitle">
            Kelola sumber masuknya pesanan ke Xora Business Suite. Status integrasi ditampilkan secara transparan sesuai tahap Demo V1.
          </p>
        </div>
      </div>

      <div className="alert alert-info">
        <Info size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>Kebijakan Transparansi Demo V1:</strong> Aplikasi ini berjalan 100% secara lokal tanpa menghubungkan API WhatsApp, Marketplace, maupun payment gateway sungguhan. Kanal <strong>Input Manual</strong> dan <strong>Formulir Website (/order)</strong> aktif penuh di mode simulasi lokal.
        </div>
      </div>

      <div className="grid-2">
        {/* Input Manual */}
        <div className="card">
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="stat-icon">
                <ClipboardList size={18} />
              </div>
              <div>
                <h3 className="card-title">Input Pesanan Manual</h3>
                <p className="card-subtitle">Entri langsung oleh Operator / Owner</p>
              </div>
            </div>
            <Badge variant="green">Aktif (Demo Lokal)</Badge>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p className="text-secondary" style={{ fontSize: 13 }}>
              Digunakan untuk mencatat pesanan telepon, walk-in, atau transaksi B2B secara langsung di dalam modul Pesanan.
            </p>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
              Total pesanan tercatat dari kanal ini: <strong>{manualCount} pesanan</strong>
            </div>
            <div>
              <Link to="/orders" className="btn btn-primary btn-sm">
                Buka Modul Pesanan
              </Link>
            </div>
          </div>
        </div>

        {/* Website Order Form */}
        <div className="card">
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="stat-icon" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
                <Globe size={18} />
              </div>
              <div>
                <h3 className="card-title">Website Order Form (/order)</h3>
                <p className="card-subtitle">Formulir pemesanan pelanggan terhubung langsung</p>
              </div>
            </div>
            <Badge variant="green">Aktif (Demo Lokal)</Badge>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p className="text-secondary" style={{ fontSize: 13 }}>
              Halaman publik simulasi tempat pelanggan memilih produk, mengisi alamat, dan mengirim pesanan. Menggunakan service pesanan yang sama persis dan otomatis masuk dengan kanal <strong>Website</strong>.
            </p>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
              Total pesanan tercatat dari kanal Website: <strong>{webCount} pesanan</strong>
            </div>
            <div>
              <Link to="/order" className="btn btn-primary btn-sm">
                <ExternalLink size={14} />
                Buka Halaman /order
              </Link>
            </div>
          </div>
        </div>

        {/* WhatsApp */}
        <div className="card">
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="stat-icon">
                <MessageSquare size={18} />
              </div>
              <div>
                <h3 className="card-title">WhatsApp Business API</h3>
                <p className="card-subtitle">Penerimaan pesanan & notifikasi otomatis</p>
              </div>
            </div>
            <Badge variant="neutral">Belum Terhubung (Simulasi)</Badge>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p className="text-secondary" style={{ fontSize: 13 }}>
              Belum terhubung ke WhatsApp Business Cloud API sungguhan pada versi Demo V1. Anda tetap dapat mencatat pesanan dari WhatsApp menggunakan label kanal <em>WhatsApp</em> pada input manual.
            </p>
            <div className="form-hint">
              Kebutuhan tahap produksi: Webhook backend, verifikasi Meta Business, dan antrean pesan (message queue).
            </div>
          </div>
        </div>

        {/* Marketplace */}
        <div className="card">
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="stat-icon">
                <Store size={18} />
              </div>
              <div>
                <h3 className="card-title">Marketplace (Tokopedia / Shopee / TikTok Shop)</h3>
                <p className="card-subtitle">Sinkronisasi pesanan & stok multi-kanal</p>
              </div>
            </div>
            <Badge variant="neutral">Belum Terhubung (Simulasi)</Badge>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p className="text-secondary" style={{ fontSize: 13 }}>
              Integrasi API marketplace belum diaktifkan di simulasi lokal ini. Tidak ada kredensial atau sinkronisasi eksternal yang aktif.
            </p>
            <div className="form-hint">
              Kebutuhan tahap produksi: OAuth partner marketplace, pemetaan SKU terpusat, dan rekonsiliasi settlement otomatis.
            </div>
          </div>
        </div>
      </div>

      {/* Area Informasi Integrasi Masa Depan */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Rencana Arsitektur Integrasi Masa Depan</h2>
            <p className="card-subtitle">
              Disiapkan pada lapisan service & repository agar mudah diperluas setelah keputusan teknis produksi ditetapkan.
            </p>
          </div>
        </div>
        <div className="card-body">
          <div className="grid-3">
            <div style={{ padding: 14, border: '1px solid var(--border-color)', borderRadius: 10 }}>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>1. Payment Gateway & Rekonsiliasi</div>
              <p className="text-secondary" style={{ fontSize: 12.5 }}>
                Integrasi Virtual Account, QRIS dinamis, dan webhook pelunasan otomatis ke modul Keuangan (belum aktif di Demo V1).
              </p>
            </div>
            <div style={{ padding: 14, border: '1px solid var(--border-color)', borderRadius: 10 }}>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>2. Kurir & Pelacakan Pengiriman</div>
              <p className="text-secondary" style={{ fontSize: 12.5 }}>
                Estimasi ongkir otomatis, pencetakan resi, dan pembaruan status pengiriman secara real-time.
              </p>
            </div>
            <div style={{ padding: 14, border: '1px solid var(--border-color)', borderRadius: 10 }}>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>3. LLM & Tool-Calling Terkendali</div>
              <p className="text-secondary" style={{ fontSize: 12.5 }}>
                Peningkatan Xora AI Center dengan model bahasa di sisi server sambil tetap mempertahankan kebijakan mutlak human-in-the-loop approval.
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
