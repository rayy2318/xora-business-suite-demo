import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  History,
  RotateCcw,
  Save,
  Shield,
  Store,
} from 'lucide-react';
import { useApp } from '../../app/AppContext';
import { Badge, Modal } from '../../components/ui/Primitives';
import { updateTenantSettings } from '../../services/settingsService';
import { formatDateTimeID, ROLE_LABELS } from '../../utils/format';
import { hasPermission } from '../../utils/permissions';

export function SettingsPage() {
  const { db, activeUser, commitDb, resetDemoData, notify } = useApp();
  const [tab, setTab] = useState<'profile' | 'roles' | 'audit'>('profile');

  const canManageSettings = hasPermission(activeUser.role, 'manage_settings');
  const canResetDemo = hasPermission(activeUser.role, 'reset_demo');

  const [name, setName] = useState(db.tenant.name);
  const [businessType, setBusinessType] = useState(db.tenant.businessType);
  const [address, setAddress] = useState(db.tenant.address);
  const [phone, setPhone] = useState(db.tenant.phone);
  const [email, setEmail] = useState(db.tenant.email);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [auditFilter, setAuditFilter] = useState<string>('all');

  useEffect(() => {
    setName(db.tenant.name);
    setBusinessType(db.tenant.businessType);
    setAddress(db.tenant.address);
    setPhone(db.tenant.phone);
    setEmail(db.tenant.email);
  }, [db.tenant]);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { db: nextDb } = updateTenantSettings(db, activeUser, {
        name,
        businessType,
        address,
        phone,
        email,
      });
      commitDb(nextDb);
      notify('Profil bisnis simulasi berhasil diperbarui.', 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleConfirmReset = () => {
    try {
      resetDemoData();
      setResetConfirmOpen(false);
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const filteredLogs = db.audit_logs.filter((log) => {
    if (auditFilter === 'all') return true;
    if (auditFilter === 'ai') return log.action_type.startsWith('ai_');
    if (auditFilter === 'order') return log.action_type.startsWith('order_');
    if (auditFilter === 'finance')
      return (
        log.action_type === 'payment_recorded' ||
        log.action_type === 'expense_recorded'
      );
    if (auditFilter === 'inventory')
      return (
        log.action_type === 'stock_adjusted' ||
        log.action_type.startsWith('product_')
      );
    return true;
  });

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Pengaturan & Audit Log</h1>
          <p className="page-subtitle">
            Kelola profil bisnis demo, matriks role pengguna simulasi, riwayat audit sistem, dan reset data demo.
          </p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-danger-outline"
            disabled={!canResetDemo}
            title={
              canResetDemo
                ? 'Kembalikan seluruh data ke kondisi awal'
                : 'Hanya role Owner / Admin yang dapat mereset data demo'
            }
            onClick={() => setResetConfirmOpen(true)}
          >
            <RotateCcw size={15} />
            Reset Data Demo
          </button>
        </div>
      </div>

      <div className="card">
        <div className="tabs-bar" style={{ padding: '0 16px' }}>
          <button
            type="button"
            className={`tab-btn ${tab === 'profile' ? 'active' : ''}`}
            onClick={() => setTab('profile')}
          >
            <Store size={15} />
            Profil Bisnis & Batasan Demo
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'roles' ? 'active' : ''}`}
            onClick={() => setTab('roles')}
          >
            <Shield size={15} />
            Role & Akses Simulasi
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'audit' ? 'active' : ''}`}
            onClick={() => setTab('audit')}
          >
            <History size={15} />
            Audit Log ({db.audit_logs.length})
          </button>
        </div>

        {tab === 'profile' && (
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {!canManageSettings && (
              <div className="alert alert-warning">
                Pengaturan sensitif hanya dapat diubah oleh role <strong>Owner / Admin</strong>. Role aktif Anda saat ini adalah <strong>{activeUser.roleLabel}</strong>.
              </div>
            )}

            <form
              onSubmit={handleSaveProfile}
              style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 680 }}
            >
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Nama Bisnis</label>
                  <input
                    className="input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    disabled={!canManageSettings}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Tenant ID (Persiapan Multi-Tenant)</label>
                  <input className="input font-mono" value={db.tenant.id} disabled />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Jenis Usaha</label>
                <input
                  className="input"
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value)}
                  disabled={!canManageSettings}
                />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Telepon (Fiktif)</label>
                  <input
                    className="input"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    disabled={!canManageSettings}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Email Operasional (Fiktif)</label>
                  <input
                    className="input"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={!canManageSettings}
                  />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Alamat</label>
                <input
                  className="input"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  disabled={!canManageSettings}
                />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Zona Waktu Demo</label>
                  <input className="input" value={`${db.tenant.timezone} (WITA)`} disabled />
                </div>
                <div className="form-group">
                  <label className="form-label">Mata Uang</label>
                  <input className="input" value="IDR (Rupiah Indonesia)" disabled />
                </div>
              </div>
              <div>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={!canManageSettings}
                >
                  <Save size={15} />
                  Simpan Pengaturan
                </button>
              </div>
            </form>

            <div className="alert alert-info" style={{ flexDirection: 'column', gap: 6 }}>
              <strong>Catatan Transparansi Simulasi V1 (Non-Production):</strong>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5 }}>
                <li>Penyimpanan saat ini menggunakan <code>localStorage</code> browser melalui lapisan repository agar siap diganti backend/database di tahap selanjutnya.</li>
                <li>Switch role di header adalah simulasi UI & validasi fungsi lokal — bukan implementasi autentikasi, sesi, atau keamanan produksi.</li>
                <li>Tidak ada layanan cloud berbayar, API AI berbayar, WhatsApp API, maupun payment gateway sungguhan yang terhubung.</li>
                <li>Keputusan deployment final, database produksi, kepemilikan source code, dan model lisensi pelanggan sepenuhnya berada di tangan pemilik produk (Xora Lab).</li>
              </ul>
            </div>
          </div>
        )}

        {tab === 'roles' && (
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p className="text-secondary" style={{ fontSize: 13 }}>
              Gunakan dropdown <strong>Role Demo</strong> di header kanan atas untuk menguji perilaku izin pada UI dan fungsi service.
            </p>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Akun Demo</th>
                    <th>Role</th>
                    <th>Cakupan Akses Utama</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {db.users.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{u.name}</div>
                        <div className="text-muted" style={{ fontSize: 11.5 }}>{u.email}</div>
                      </td>
                      <td>
                        <Badge variant="blue">{u.roleLabel}</Badge>
                      </td>
                      <td style={{ fontSize: 13 }}>{u.description}</td>
                      <td>
                        {u.role === activeUser.role ? (
                          <Badge variant="green">Sedang Aktif</Badge>
                        ) : (
                          <Badge variant="neutral">Tersedia</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'audit' && (
          <>
            <div className="card-body" style={{ padding: 14 }}>
              <div className="toolbar">
                <select
                  className="select"
                  value={auditFilter}
                  onChange={(e) => setAuditFilter(e.target.value)}
                >
                  <option value="all">Semua Aktivitas</option>
                  <option value="order">Pesanan & Status</option>
                  <option value="inventory">Produk & Stok</option>
                  <option value="finance">Pembayaran & Pengeluaran</option>
                  <option value="ai">Proposal & Eksekusi AI</option>
                </select>
                <span className="text-muted" style={{ marginLeft: 'auto', fontSize: 12.5 }}>
                  Menampilkan <strong>{filteredLogs.length}</strong> catatan audit
                </span>
              </div>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Waktu</th>
                    <th>Aktor & Role</th>
                    <th>Tindakan</th>
                    <th>Entitas</th>
                    <th>Ringkasan Perubahan</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLogs.map((log) => (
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
                            log.action_type.includes('rejected')
                              ? 'red'
                              : log.action_type.includes('executed') ||
                                log.action_type === 'payment_recorded'
                              ? 'green'
                              : 'blue'
                          }
                        >
                          {log.action_type}
                        </Badge>
                      </td>
                      <td className="font-mono" style={{ fontSize: 12 }}>
                        {log.entity_type} • {log.entity_id}
                      </td>
                      <td>{log.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Modal Konfirmasi Reset Demo */}
      <Modal
        open={resetConfirmOpen}
        title="Reset Seluruh Data Demo?"
        subtitle="Semua pesanan, pelanggan, stok, pembayaran, pengeluaran, proposal AI, dan audit log akan dikembalikan ke data simulasi awal."
        onClose={() => setResetConfirmOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setResetConfirmOpen(false)}
            >
              Batal
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleConfirmReset}
            >
              Ya, Reset Data Demo
            </button>
          </>
        }
      >
        <div className="alert alert-warning">
          <AlertTriangle size={18} style={{ flexShrink: 0 }} />
          <span>
            Tindakan ini akan menghapus seluruh perubahan lokal yang Anda buat selama simulasi dan memulihkan dataset awal <strong>Nusa Mart Demo</strong>.
          </span>
        </div>
      </Modal>
    </>
  );
}
