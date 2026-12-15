import React, { useMemo, useState } from 'react';
import { BarChart3, Download, TrendingUp, Wallet } from 'lucide-react';
import { useApp } from '../../app/AppContext';
import {
  Badge,
  StatCard,
  StockHealthBadge,
} from '../../components/ui/Primitives';
import { buildBusinessReport } from '../../services/reportService';
import { PeriodFilter } from '../../types/domain';
import { exportToCSV, formatIDR } from '../../utils/format';
import { hasPermission } from '../../utils/permissions';

export function ReportsPage() {
  const { db, activeUser, notify } = useApp();
  const [period, setPeriod] = useState<PeriodFilter>('30d');
  const canExport = hasPermission(activeUser.role, 'export_reports');

  const report = useMemo(() => buildBusinessReport(db, period), [db, period]);

  const handleExportSummaryCSV = () => {
    exportToCSV(
      `xora-laporan-ringkasan-${period}.csv`,
      ['Metrik', 'Nilai'],
      [
        ['Periode', period],
        ['Penjualan Kotor (Subtotal)', report.sales.gross_sales],
        ['Total Diskon', report.sales.total_discount],
        ['Biaya Tambahan', report.sales.additional_fees],
        ['Penjualan Bersih (Non-Batal)', report.sales.net_sales],
        ['Total Pesanan', report.orders.total],
        ['Pesanan Selesai', report.orders.completed],
        ['Pesanan Dibatalkan', report.orders.cancelled],
        ['Pembayaran Diterima', report.payments.total_received],
        ['Piutang Belum Lunas', report.payments.outstanding_receivables],
        ['Total Pengeluaran', report.expenses.total_expenses],
        ['Estimasi HPP', report.profit_summary.estimated_cogs],
        ['Laba Kotor', report.profit_summary.gross_profit],
        ['Pengeluaran Operasional (Non-Stok)', report.profit_summary.operating_expenses],
        ['Estimasi Laba Bersih Sederhana', report.profit_summary.estimated_net_profit],
      ]
    );
    notify('Laporan ringkasan berhasil diekspor ke CSV.', 'success');
  };

  const handleExportBestSellersCSV = () => {
    exportToCSV(
      `xora-produk-terlaris-${period}.csv`,
      ['SKU', 'Nama Produk', 'Qty Terjual', 'Pendapatan (IDR)', 'Estimasi Laba Kotor (IDR)'],
      report.best_sellers.map((b) => [
        b.sku,
        b.product_name,
        b.quantity_sold,
        b.revenue,
        b.gross_profit,
      ])
    );
    notify('Daftar produk terlaris berhasil diekspor ke CSV.', 'success');
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Laporan Bisnis</h1>
          <p className="page-subtitle">
            Seluruh angka laporan dihitung langsung dari data transaksi dan inventori lokal {db.tenant.name}.
          </p>
        </div>
        <div className="page-actions">
          <select
            className="select"
            value={period}
            onChange={(e) => setPeriod(e.target.value as PeriodFilter)}
            aria-label="Filter periode laporan"
          >
            <option value="7d">7 Hari Terakhir</option>
            <option value="30d">30 Hari Terakhir</option>
            <option value="this_month">Bulan Ini</option>
            <option value="all">Semua Periode</option>
          </select>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!canExport}
            onClick={handleExportBestSellersCSV}
          >
            <Download size={15} />
            Ekspor Produk Terlaris (CSV)
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canExport}
            onClick={handleExportSummaryCSV}
          >
            <Download size={15} />
            Ekspor Ringkasan (CSV)
          </button>
        </div>
      </div>

      <div className="stats-grid">
        <StatCard
          label="Penjualan Bersih"
          value={formatIDR(report.sales.net_sales)}
          meta={`Pesanan selesai: ${formatIDR(report.sales.completed_sales)}`}
          icon={<TrendingUp size={18} />}
        />
        <StatCard
          label="Jumlah Pesanan"
          value={`${report.orders.total} Pesanan`}
          meta={`${report.orders.completed} selesai • ${report.orders.active} aktif • ${report.orders.cancelled} batal`}
          icon={<BarChart3 size={18} />}
        />
        <StatCard
          label="Pembayaran Masuk"
          value={formatIDR(report.payments.total_received)}
          meta={`Piutang tersisa: ${formatIDR(report.payments.outstanding_receivables)}`}
          icon={<Wallet size={18} />}
        />
        <StatCard
          label="Estimasi Laba Sederhana"
          value={formatIDR(report.profit_summary.estimated_net_profit)}
          meta={`Laba kotor ${formatIDR(report.profit_summary.gross_profit)} − Operasional`}
          icon={<Wallet size={18} />}
          highlight={report.profit_summary.estimated_net_profit >= 0 ? 'success' : 'danger'}
        />
      </div>

      <div className="grid-2">
        {/* Ringkasan Laba Sederhana */}
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Ringkasan Laba Sederhana (Simulasi)</h2>
              <p className="card-subtitle">
                Perhitungan transparan dari penjualan, estimasi HPP, dan pengeluaran.
              </p>
            </div>
            <Badge variant="blue">Data Lokal</Badge>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Penjualan Kotor (Subtotal Item)</span>
              <strong>{formatIDR(report.sales.gross_sales)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
              <span>Diskon</span>
              <span>− {formatIDR(report.sales.total_discount)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
              <span>Biaya Tambahan / Ongkir</span>
              <span>+ {formatIDR(report.sales.additional_fees)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 8, borderTop: '1px solid var(--border-color)' }}>
              <strong>Penjualan Bersih</strong>
              <strong>{formatIDR(report.sales.net_sales)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
              <span>Estimasi Harga Pokok Penjualan (HPP)</span>
              <span>− {formatIDR(report.profit_summary.estimated_cogs)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <strong>Laba Kotor</strong>
              <strong>{formatIDR(report.profit_summary.gross_profit)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
              <span>Pengeluaran Operasional (Non Pembelian Stok)</span>
              <span>− {formatIDR(report.profit_summary.operating_expenses)}</span>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                paddingTop: 10,
                borderTop: '2px solid var(--border-color)',
                fontSize: 15,
                fontWeight: 700,
              }}
            >
              <span>Estimasi Laba Bersih</span>
              <span
                style={{
                  color:
                    report.profit_summary.estimated_net_profit >= 0
                      ? 'var(--status-green)'
                      : 'var(--status-red)',
                }}
              >
                {formatIDR(report.profit_summary.estimated_net_profit)}
              </span>
            </div>
          </div>
        </div>

        {/* Pengeluaran per Kategori & Pembayaran per Metode */}
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Rincian Pengeluaran & Metode Pembayaran</h2>
              <p className="card-subtitle">Distribusi arus kas pada periode terpilih</p>
            </div>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <h4 style={{ fontSize: 13, marginBottom: 8 }}>
                Pengeluaran per Kategori (Total: {formatIDR(report.expenses.total_expenses)})
              </h4>
              {report.expenses.by_category.length === 0 ? (
                <p className="text-muted" style={{ fontSize: 12.5 }}>
                  Tidak ada pengeluaran pada periode ini.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {report.expenses.by_category.map((row) => (
                    <div
                      key={row.category}
                      style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}
                    >
                      <span>{row.category}</span>
                      <strong>{formatIDR(row.amount)}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ paddingTop: 12, borderTop: '1px solid var(--border-color)' }}>
              <h4 style={{ fontSize: 13, marginBottom: 8 }}>
                Pembayaran Masuk per Metode ({report.payments.transaction_count} transaksi)
              </h4>
              {Object.keys(report.payments.by_method).length === 0 ? (
                <p className="text-muted" style={{ fontSize: 12.5 }}>
                  Belum ada pembayaran tercatat pada periode ini.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {Object.entries(report.payments.by_method).map(([method, amt]) => (
                    <div
                      key={method}
                      style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}
                    >
                      <span>{method}</span>
                      <strong style={{ color: 'var(--status-green)' }}>{formatIDR(amt)}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Produk Terlaris & Stok Menipis */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Produk Terlaris</h2>
              <p className="card-subtitle">Diurutkan berdasarkan nilai pendapatan tertinggi</p>
            </div>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Produk</th>
                  <th className="text-right">Qty</th>
                  <th className="text-right">Pendapatan</th>
                  <th className="text-right">Laba Kotor</th>
                </tr>
              </thead>
              <tbody>
                {report.best_sellers.slice(0, 8).map((row) => (
                  <tr key={row.product_id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{row.product_name}</div>
                      <div className="text-muted font-mono" style={{ fontSize: 11.5 }}>
                        {row.sku}
                      </div>
                    </td>
                    <td className="text-right">{row.quantity_sold}</td>
                    <td className="text-right" style={{ fontWeight: 600 }}>
                      {formatIDR(row.revenue)}
                    </td>
                    <td className="text-right" style={{ color: 'var(--status-green)' }}>
                      {formatIDR(row.gross_profit)}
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
              <h2 className="card-title">Laporan Stok Menipis & Habis</h2>
              <p className="card-subtitle">Kondisi stok inventori terkini</p>
            </div>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Produk</th>
                  <th className="text-right">Fisik</th>
                  <th className="text-right">Reservasi</th>
                  <th className="text-right">Tersedia</th>
                  <th>Kondisi</th>
                </tr>
              </thead>
              <tbody>
                {report.low_stock.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-muted" style={{ textAlign: 'center', padding: 24 }}>
                      Semua produk memiliki stok aman.
                    </td>
                  </tr>
                ) : (
                  report.low_stock.map((row) => (
                    <tr key={row.sku}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{row.name}</div>
                        <div className="text-muted font-mono" style={{ fontSize: 11.5 }}>
                          {row.sku} (Min. {row.min_stock})
                        </div>
                      </td>
                      <td className="text-right">{row.stock_on_hand}</td>
                      <td className="text-right">{row.stock_reserved}</td>
                      <td className="text-right" style={{ fontWeight: 700 }}>
                        {row.available}
                      </td>
                      <td>
                        <StockHealthBadge health={row.health} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
