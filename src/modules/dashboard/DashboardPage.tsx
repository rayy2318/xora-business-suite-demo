import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  CreditCard,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useApp } from '../../app/AppContext';
import { SalesChart } from '../../components/charts/SalesChart';
import {
  Badge,
  OrderStatusBadge,
  PaymentStatusBadge,
  StatCard,
  StockHealthBadge,
} from '../../components/ui/Primitives';
import { computeDashboardMetrics } from '../../services/dashboardService';
import { PeriodFilter } from '../../types/domain';
import { formatDateID, formatDateTimeID, formatIDR, ROLE_LABELS } from '../../utils/format';

export function DashboardPage() {
  const { db } = useApp();
  const [period, setPeriod] = useState<PeriodFilter>('30d');

  const metrics = useMemo(
    () => computeDashboardMetrics(db, period),
    [db, period]
  );

  const periodLabels: Record<PeriodFilter, string> = {
    '7d': '7 Hari Terakhir',
    '30d': '30 Hari Terakhir',
    this_month: 'Bulan Ini',
    all: 'Semua Periode',
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Ringkasan Operasional</h1>
          <p className="page-subtitle">
            Pantau kinerja penjualan, pesanan, arus kas, dan stok {db.tenant.name} secara real-time dari data lokal.
          </p>
        </div>
        <div className="page-actions">
          <select
            className="select"
            aria-label="Filter periode dashboard"
            value={period}
            onChange={(e) => setPeriod(e.target.value as PeriodFilter)}
          >
            <option value="7d">7 Hari Terakhir</option>
            <option value="30d">30 Hari Terakhir</option>
            <option value="this_month">Bulan Ini</option>
            <option value="all">Semua Periode</option>
          </select>
          <Link to="/orders" className="btn btn-primary">
            Kelola Pesanan
            <ArrowRight size={15} />
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="stats-grid">
        <StatCard
          label={`Total Penjualan (${periodLabels[period]})`}
          value={formatIDR(metrics.totalSales)}
          meta={`Pembayaran diterima: ${formatIDR(metrics.totalPaymentsReceived)}`}
          icon={<TrendingUp size={18} />}
        />
        <StatCard
          label="Jumlah Pesanan"
          value={`${metrics.orderCount} Pesanan`}
          meta={`${metrics.incompleteOrderCount} pesanan belum selesai`}
          icon={<ShoppingCart size={18} />}
        />
        <StatCard
          label="Pembayaran Belum Lunas"
          value={formatIDR(metrics.unpaidAmount)}
          meta={`${metrics.unpaidOrderCount} pesanan memiliki sisa tagihan`}
          icon={<CreditCard size={18} />}
          highlight={metrics.unpaidAmount > 0 ? 'warning' : 'success'}
        />
        <StatCard
          label="Total Pengeluaran"
          value={formatIDR(metrics.totalExpenses)}
          meta={`Periode: ${periodLabels[period]}`}
          icon={<TrendingDown size={18} />}
        />
        <StatCard
          label="Estimasi Laba (Simulasi)"
          value={formatIDR(metrics.estimatedProfit)}
          meta={`Penjualan − HPP (${formatIDR(metrics.estimatedCOGS)}) − Operasional`}
          icon={<Wallet size={18} />}
          highlight={metrics.estimatedProfit >= 0 ? 'success' : 'danger'}
        />
        <StatCard
          label="Produk Perlu Perhatian Stok"
          value={`${metrics.lowStockProducts.length} Produk`}
          meta={`${metrics.lowStockProducts.filter((p) => p.health === 'out').length} habis, ${metrics.lowStockProducts.filter((p) => p.health === 'low').length} menipis`}
          icon={<AlertTriangle size={18} />}
          highlight={metrics.lowStockProducts.length > 0 ? 'danger' : 'success'}
        />
      </div>

      {/* Grafik Penjualan + Peringatan Stok Menipis */}
      <div className="grid-main-side">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Grafik Penjualan & Pengeluaran</h2>
              <p className="card-subtitle">
                Dihitung dinamis dari pesanan non-batal dan catatan pengeluaran lokal.
              </p>
            </div>
            <Badge variant="blue">Data Simulasi Lokal</Badge>
          </div>
          <div className="card-body">
            <SalesChart data={metrics.salesChart} />
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Produk Stok Menipis & Habis</h2>
              <p className="card-subtitle">Stok tersedia = Fisik − Reservasi</p>
            </div>
            <Link to="/products" className="btn btn-ghost btn-sm">
              Lihat Semua
            </Link>
          </div>
          <div className="card-body" style={{ padding: 0 }}>
            {metrics.lowStockProducts.length === 0 ? (
              <div className="empty-state">
                <p>Seluruh produk dalam status stok aman.</p>
              </div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Produk</th>
                      <th className="text-right">Tersedia</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metrics.lowStockProducts.slice(0, 6).map((p) => (
                      <tr key={p.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{p.name}</div>
                          <div className="text-muted" style={{ fontSize: 11.5 }}>
                            {p.sku} • Min. {p.min_stock} {p.unit}
                          </div>
                        </td>
                        <td className="text-right" style={{ fontWeight: 600 }}>
                          {p.available} {p.unit}
                        </td>
                        <td>
                          <StockHealthBadge health={p.health} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Pesanan Terbaru + Aktivitas Terbaru */}
      <div className="grid-main-side">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Pesanan Terbaru</h2>
              <p className="card-subtitle">6 transaksi terakhir lintas kanal</p>
            </div>
            <Link to="/orders" className="btn btn-ghost btn-sm">
              Semua Pesanan
            </Link>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>No. Pesanan</th>
                  <th>Pelanggan</th>
                  <th>Kanal</th>
                  <th className="text-right">Total</th>
                  <th>Status</th>
                  <th>Pembayaran</th>
                </tr>
              </thead>
              <tbody>
                {metrics.recentOrders.map((ord) => (
                  <tr key={ord.id}>
                    <td>
                      <Link
                        to={`/orders?search=${encodeURIComponent(ord.order_number)}`}
                        style={{ fontWeight: 600, color: 'var(--primary)' }}
                      >
                        {ord.order_number}
                      </Link>
                      <div className="text-muted" style={{ fontSize: 11.5 }}>
                        {formatDateID(ord.order_date)}
                      </div>
                    </td>
                    <td>{ord.customer_name}</td>
                    <td>
                      <Badge variant="neutral">{ord.channel}</Badge>
                    </td>
                    <td className="text-right" style={{ fontWeight: 600 }}>
                      {formatIDR(ord.total_amount)}
                    </td>
                    <td>
                      <OrderStatusBadge status={ord.order_status} />
                    </td>
                    <td>
                      <PaymentStatusBadge status={ord.payment_status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Aktivitas Terbaru (Audit Log)</h2>
              <p className="card-subtitle">Jejak operasional & persetujuan AI</p>
            </div>
            <Link to="/settings" className="btn btn-ghost btn-sm">
              Semua Log
            </Link>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {metrics.recentActivities.map((log) => (
              <div
                key={log.id}
                style={{
                  paddingBottom: 10,
                  borderBottom: '1px solid var(--border-color)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 3,
                }}
              >
                <div style={{ fontSize: 13, color: 'var(--text-primary)' }}>
                  {log.summary}
                </div>
                <div
                  style={{
                    fontSize: 11.5,
                    color: 'var(--text-muted)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    flexWrap: 'wrap',
                  }}
                >
                  <Clock size={11} />
                  <span>{formatDateTimeID(log.timestamp)}</span>
                  <span>•</span>
                  <span>
                    {log.actor_name} ({ROLE_LABELS[log.actor_role]})
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
