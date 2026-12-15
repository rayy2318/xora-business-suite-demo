import React, { useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Bot,
  Box,
  ExternalLink,
  FlaskConical,
  LayoutDashboard,
  Menu,
  Plug,
  Search,
  Settings,
  ShoppingCart,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../app/AppContext';
import { UserRole } from '../types/domain';
import { calculateAvailableStock, getStockHealth } from '../utils/calculations';
import { formatIDR } from '../utils/format';

export function MainLayout() {
  const { db, activeRole, activeUser, setActiveRole, toasts, dismissToast } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const navigate = useNavigate();

  const pendingProposalsCount = useMemo(
    () => db.ai_proposals.filter((p) => p.status === 'pending_approval').length,
    [db.ai_proposals]
  );

  const pendingOrdersCount = useMemo(
    () => db.orders.filter((o) => o.order_status === 'pending').length,
    [db.orders]
  );

  const lowStockList = useMemo(
    () =>
      db.products.filter((p) => {
        const h = getStockHealth(p);
        return p.status === 'active' && (h === 'low' || h === 'out');
      }),
    [db.products]
  );

  const notifications = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      detail: string;
      to: string;
    }> = [];
    if (pendingProposalsCount > 0) {
      items.push({
        id: 'n_ai',
        title: `${pendingProposalsCount} Proposal AI Menunggu Persetujuan`,
        detail: 'Tinjau sebelum dieksekusi di Xora AI Center.',
        to: '/ai-center',
      });
    }
    if (pendingOrdersCount > 0) {
      items.push({
        id: 'n_ord',
        title: `${pendingOrdersCount} Pesanan Menunggu Konfirmasi`,
        detail: 'Konfirmasi pesanan agar stok direservasi otomatis.',
        to: '/orders',
      });
    }
    lowStockList.slice(0, 3).forEach((p) => {
      const avail = calculateAvailableStock(p);
      items.push({
        id: `n_stk_${p.id}`,
        title: avail === 0 ? `Stok Habis: ${p.name}` : `Stok Menipis: ${p.name}`,
        detail: `Tersedia ${avail} ${p.unit} (batas min. ${p.min_stock} ${p.unit}).`,
        to: '/products',
      });
    });
    return items;
  }, [pendingProposalsCount, pendingOrdersCount, lowStockList]);

  const searchResults = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (q.length < 2) return [];
    const results: Array<{
      id: string;
      group: string;
      title: string;
      subtitle: string;
      to: string;
    }> = [];

    db.orders
      .filter(
        (o) =>
          o.order_number.toLowerCase().includes(q) ||
          o.customer_name.toLowerCase().includes(q)
      )
      .slice(0, 4)
      .forEach((o) =>
        results.push({
          id: `sr_o_${o.id}`,
          group: 'Pesanan',
          title: `${o.order_number} — ${o.customer_name}`,
          subtitle: `${formatIDR(o.total_amount)} • ${o.channel}`,
          to: `/orders?search=${encodeURIComponent(o.order_number)}`,
        })
      );

    db.customers
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
      )
      .slice(0, 3)
      .forEach((c) =>
        results.push({
          id: `sr_c_${c.id}`,
          group: 'Pelanggan',
          title: c.name,
          subtitle: `${c.phone} • ${c.segment}`,
          to: `/customers?search=${encodeURIComponent(c.name)}`,
        })
      );

    db.products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
      )
      .slice(0, 3)
      .forEach((p) =>
        results.push({
          id: `sr_p_${p.id}`,
          group: 'Produk',
          title: p.name,
          subtitle: `${p.sku} • Tersedia ${calculateAvailableStock(p)} ${p.unit}`,
          to: `/products?search=${encodeURIComponent(p.sku)}`,
        })
      );

    return results;
  }, [searchTerm, db.orders, db.customers, db.products]);

  const navItems = [
    { to: '/', label: 'Ringkasan', icon: LayoutDashboard, end: true },
    {
      to: '/orders',
      label: 'Pesanan',
      icon: ShoppingCart,
      badge: pendingOrdersCount > 0 ? pendingOrdersCount : undefined,
    },
    { to: '/customers', label: 'Pelanggan', icon: Users },
    {
      to: '/products',
      label: 'Produk & Stok',
      icon: Box,
      badge: lowStockList.length > 0 ? lowStockList.length : undefined,
    },
    { to: '/finance', label: 'Keuangan', icon: Wallet },
    { to: '/reports', label: 'Laporan', icon: BarChart3 },
    { to: '/integrations', label: 'Integrasi', icon: Plug },
    {
      to: '/ai-center',
      label: 'Xora AI Center',
      icon: Bot,
      badge: pendingProposalsCount > 0 ? pendingProposalsCount : undefined,
    },
    { to: '/settings', label: 'Pengaturan', icon: Settings },
  ];

  return (
    <div className="app-shell">
      <div
        className={`sidebar-overlay ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">
            <div className="brand-logo">X</div>
            <div>
              <div className="brand-title">Xora Suite</div>
              <div className="brand-subtitle">by Xora Lab • Demo V1</div>
            </div>
          </div>
          <button
            type="button"
            className="mobile-menu-btn"
            style={{ color: '#cbd5e1', borderColor: 'rgba(255,255,255,0.15)' }}
            onClick={() => setSidebarOpen(false)}
            aria-label="Tutup menu"
          >
            <X size={16} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Navigasi Utama">
          <div className="nav-section-label">Operasional Bisnis</div>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `nav-item ${isActive ? 'active' : ''}`
                }
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={17} />
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span className="nav-badge">{item.badge}</span>
                )}
              </NavLink>
            );
          })}

          <div className="nav-section-label" style={{ marginTop: 10 }}>
            Kanal Pelanggan
          </div>
          <Link
            to="/order"
            className="nav-item"
            onClick={() => setSidebarOpen(false)}
          >
            <ExternalLink size={17} />
            <span>Formulir Pesanan (/order)</span>
          </Link>
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-demo-pill">
            <FlaskConical size={16} style={{ flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: 600, color: '#ffffff' }}>
                Mode Demo Lokal
              </div>
              <div>Data tersimpan di localStorage. Tidak terhubung API berbayar.</div>
            </div>
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="top-header">
          <div className="header-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Buka menu navigasi"
            >
              <Menu size={18} />
            </button>

            <div className="business-chip">
              <span className="business-name">{db.tenant.name}</span>
              <span className="demo-mode-tag">
                <FlaskConical size={11} />
                DEMO MODE
              </span>
            </div>

            <div className="header-search">
              <Search size={15} className="header-search-icon" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari pesanan, pelanggan, SKU..."
                aria-label="Pencarian cepat"
              />
              {searchResults.length > 0 && (
                <div className="search-dropdown">
                  {searchResults.map((r) => (
                    <div
                      key={r.id}
                      className="search-result-item"
                      onClick={() => {
                        setSearchTerm('');
                        navigate(r.to);
                      }}
                    >
                      <span style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--primary)' }}>
                        {r.group}
                      </span>
                      <span style={{ fontWeight: 600, fontSize: 13 }}>{r.title}</span>
                      <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {r.subtitle}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="header-right">
            <div className="role-switcher" title="Simulasi pergantian role pengguna (bukan autentikasi produksi)">
              <label htmlFor="demo-role-select">Role Demo:</label>
              <select
                id="demo-role-select"
                value={activeRole}
                onChange={(e) => setActiveRole(e.target.value as UserRole)}
              >
                {db.users.map((u) => (
                  <option key={u.id} value={u.role}>
                    {u.roleLabel}
                  </option>
                ))}
              </select>
            </div>

            <div className="popover-wrapper">
              <button
                type="button"
                className="icon-btn"
                aria-label="Notifikasi"
                onClick={() => setNotifOpen((v) => !v)}
              >
                <Bell size={17} />
                {notifications.length > 0 && (
                  <span className="notif-dot">{notifications.length}</span>
                )}
              </button>
              {notifOpen && (
                <div className="popover-panel">
                  <div
                    style={{
                      padding: '12px 14px',
                      borderBottom: '1px solid var(--border-color)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <strong style={{ fontSize: 13 }}>Notifikasi Operasional</strong>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setNotifOpen(false)}
                    >
                      Tutup
                    </button>
                  </div>
                  <div style={{ maxHeight: 300, overflowY: 'auto' }}>
                    {notifications.length === 0 ? (
                      <div style={{ padding: 16, fontSize: 12.5, color: 'var(--text-muted)' }}>
                        Semua indikator operasional dalam kondisi baik.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          style={{
                            padding: '10px 14px',
                            borderBottom: '1px solid var(--border-color)',
                            cursor: 'pointer',
                          }}
                          onClick={() => {
                            setNotifOpen(false);
                            navigate(n.to);
                          }}
                        >
                          <div style={{ fontWeight: 600, fontSize: 12.5 }}>{n.title}</div>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            {n.detail}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="profile-pill" title={`${activeUser.name} (${activeUser.email})`}>
              <div className="avatar-circle">{activeUser.avatarInitials}</div>
              <div className="profile-meta">
                <span className="profile-name">{activeUser.name}</span>
                <span className="profile-role">{activeUser.roleLabel}</span>
              </div>
            </div>
          </div>
        </header>

        <div className="demo-strip">
          <span>
            <strong>Simulasi V1 (Data Contoh Lokal):</strong> Seluruh data pelanggan, transaksi, dan AI di{' '}
            <strong>{db.tenant.name}</strong> adalah data simulasi lokal (WITA / Asia/Makassar).
          </span>
          <Link
            to="/order"
            style={{
              color: 'var(--primary)',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            Buka Halaman Pemesanan Pelanggan (/order)
            <ExternalLink size={12} />
          </Link>
        </div>

        <main className="page-content">
          <Outlet />
        </main>
      </div>

      {/* Toast Notifications */}
      <div className="toast-container" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.type}`}>
            <span style={{ flex: 1 }}>{t.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#94a3b8',
                cursor: 'pointer',
                padding: 0,
              }}
              aria-label="Tutup notifikasi"
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
