import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Edit2, Eye, Plus, Search, Users } from 'lucide-react';
import { useApp } from '../../app/AppContext';
import {
  Badge,
  Drawer,
  EmptyState,
  Modal,
  OrderStatusBadge,
  PaymentStatusBadge,
} from '../../components/ui/Primitives';
import {
  createCustomer,
  getCustomerMetrics,
  updateCustomer,
} from '../../services/customerService';
import { Customer } from '../../types/domain';
import { formatDateID, formatIDR } from '../../utils/format';
import { hasPermission } from '../../utils/permissions';

export function CustomersPage() {
  const { db, activeUser, commitDb, notify } = useApp();
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [segmentFilter, setSegmentFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);

  const canManage = hasPermission(activeUser.role, 'manage_customers');

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [segment, setSegment] = useState<'Reguler' | 'Grosir' | 'VIP'>('Reguler');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  const customersWithMetrics = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.customers
      .filter((c) => {
        if (segmentFilter !== 'all' && c.segment !== segmentFilter) return false;
        if (
          q &&
          !c.name.toLowerCase().includes(q) &&
          !c.phone.toLowerCase().includes(q) &&
          !c.address.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .map((c) => ({
        customer: c,
        metrics: getCustomerMetrics(db, c.id),
      }));
  }, [db, search, segmentFilter]);

  const selectedCustomer = useMemo(
    () => db.customers.find((c) => c.id === selectedId) ?? null,
    [db.customers, selectedId]
  );

  const selectedOrders = useMemo(() => {
    if (!selectedCustomer) return [];
    return db.orders
      .filter((o) => o.customer_id === selectedCustomer.id)
      .sort(
        (a, b) =>
          new Date(b.order_date).getTime() - new Date(a.order_date).getTime()
      );
  }, [db.orders, selectedCustomer]);

  const openCreate = () => {
    setEditingCustomer(null);
    setName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setSegment('Reguler');
    setNotes('');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditingCustomer(c);
    setName(c.name);
    setPhone(c.phone);
    setEmail(c.email);
    setAddress(c.address);
    setSegment(c.segment);
    setNotes(c.notes);
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    try {
      if (editingCustomer) {
        const { db: nextDb } = updateCustomer(db, activeUser, editingCustomer.id, {
          name,
          phone,
          email,
          address,
          segment,
          notes,
        });
        commitDb(nextDb);
        notify(`Data pelanggan "${name}" diperbarui.`, 'success');
      } else {
        const { db: nextDb } = createCustomer(db, activeUser, {
          name,
          phone,
          email,
          address,
          segment,
          notes,
        });
        commitDb(nextDb);
        notify(`Pelanggan baru "${name}" berhasil ditambahkan.`, 'success');
      }
      setModalOpen(false);
    } catch (err) {
      setFormError((err as Error).message);
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Manajemen Pelanggan</h1>
          <p className="page-subtitle">
            Basis data pelanggan simulasi beserta riwayat transaksi dan total pembelian.
          </p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canManage}
            onClick={openCreate}
          >
            <Plus size={16} />
            Tambah Pelanggan
          </button>
        </div>
      </div>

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
                placeholder="Cari nama, telepon, atau alamat..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className="select"
              value={segmentFilter}
              onChange={(e) => setSegmentFilter(e.target.value)}
            >
              <option value="all">Semua Segmen</option>
              <option value="Reguler">Reguler</option>
              <option value="Grosir">Grosir</option>
              <option value="VIP">VIP</option>
            </select>

            <span className="text-muted" style={{ marginLeft: 'auto', fontSize: 12.5 }}>
              Total: <strong>{customersWithMetrics.length}</strong> pelanggan
            </span>
          </div>
        </div>

        <div className="table-wrap">
          {customersWithMetrics.length === 0 ? (
            <EmptyState
              icon={<Users size={32} />}
              title="Pelanggan tidak ditemukan"
              description="Coba kata kunci lain atau tambahkan pelanggan baru."
            />
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nama Pelanggan</th>
                  <th>Kontak</th>
                  <th>Segmen</th>
                  <th className="text-right">Jumlah Pesanan</th>
                  <th className="text-right">Total Transaksi</th>
                  <th className="text-right">Sisa Piutang</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {customersWithMetrics.map(({ customer, metrics }) => (
                  <tr key={customer.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{customer.name}</div>
                      <div className="text-muted" style={{ fontSize: 11.5 }}>
                        {customer.address}
                      </div>
                    </td>
                    <td>
                      <div>{customer.phone}</div>
                      {customer.email && (
                        <div className="text-muted" style={{ fontSize: 11.5 }}>
                          {customer.email}
                        </div>
                      )}
                    </td>
                    <td>
                      <Badge
                        variant={
                          customer.segment === 'VIP'
                            ? 'blue'
                            : customer.segment === 'Grosir'
                            ? 'green'
                            : 'neutral'
                        }
                      >
                        {customer.segment}
                      </Badge>
                    </td>
                    <td className="text-right">{metrics.orderCount}</td>
                    <td className="text-right" style={{ fontWeight: 600 }}>
                      {formatIDR(metrics.totalSpent)}
                    </td>
                    <td className="text-right">
                      {metrics.unpaidAmount > 0 ? (
                        <span style={{ color: 'var(--status-red)', fontWeight: 600 }}>
                          {formatIDR(metrics.unpaidAmount)}
                        </span>
                      ) : (
                        <span className="text-muted">Rp 0</span>
                      )}
                    </td>
                    <td className="text-right">
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setSelectedId(customer.id)}
                        >
                          <Eye size={13} />
                          Detail
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={!canManage}
                          onClick={() => openEdit(customer)}
                        >
                          <Edit2 size={13} />
                          Edit
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Modal Tambah / Edit Pelanggan */}
      <Modal
        open={modalOpen}
        title={editingCustomer ? 'Edit Pelanggan' : 'Tambah Pelanggan Baru'}
        subtitle="Gunakan data fiktif untuk kebutuhan simulasi demo."
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setModalOpen(false)}
            >
              Batal
            </button>
            <button type="submit" form="customer-form" className="btn btn-primary">
              Simpan
            </button>
          </>
        }
      >
        <form
          id="customer-form"
          onSubmit={handleSubmit}
          style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          {formError && <div className="alert alert-danger">{formError}</div>}
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Nama Lengkap / Toko</label>
              <input
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Nomor Telepon</label>
              <input
                className="input"
                placeholder="0812-0000-xxxx"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Email (Opsional)</label>
              <input
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Segmen Pelanggan</label>
              <select
                className="select"
                value={segment}
                onChange={(e) =>
                  setSegment(e.target.value as 'Reguler' | 'Grosir' | 'VIP')
                }
              >
                <option value="Reguler">Reguler</option>
                <option value="Grosir">Grosir</option>
                <option value="VIP">VIP</option>
              </select>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Alamat</label>
            <input
              className="input"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Catatan</label>
            <textarea
              className="textarea"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </form>
      </Modal>

      {/* Drawer Detail Pelanggan */}
      <Drawer
        open={Boolean(selectedCustomer)}
        title={selectedCustomer?.name ?? ''}
        subtitle={
          selectedCustomer
            ? `${selectedCustomer.phone} • Segmen ${selectedCustomer.segment}`
            : ''
        }
        onClose={() => setSelectedId(null)}
      >
        {selectedCustomer && (() => {
          const m = getCustomerMetrics(db, selectedCustomer.id);
          return (
            <>
              <div className="grid-2">
                <div className="stat-card">
                  <span className="stat-label">Total Transaksi</span>
                  <div className="stat-value" style={{ fontSize: 18 }}>
                    {formatIDR(m.totalSpent)}
                  </div>
                  <span className="stat-meta">{m.orderCount} pesanan aktif/selesai</span>
                </div>
                <div className="stat-card">
                  <span className="stat-label">Sisa Belum Dibayar</span>
                  <div className="stat-value" style={{ fontSize: 18 }}>
                    {formatIDR(m.unpaidAmount)}
                  </div>
                  <span className="stat-meta">
                    Terakhir order: {m.lastOrderDate ? formatDateID(m.lastOrderDate) : '-'}
                  </span>
                </div>
              </div>

              <div
                style={{
                  border: '1px solid var(--border-color)',
                  borderRadius: 10,
                  padding: 14,
                  fontSize: 13,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div>
                  <span className="text-muted">Telepon:</span>{' '}
                  <strong>{selectedCustomer.phone}</strong>
                </div>
                <div>
                  <span className="text-muted">Email:</span>{' '}
                  <strong>{selectedCustomer.email || '-'}</strong>
                </div>
                <div>
                  <span className="text-muted">Alamat:</span>{' '}
                  <strong>{selectedCustomer.address}</strong>
                </div>
                <div>
                  <span className="text-muted">Catatan:</span>{' '}
                  <span>{selectedCustomer.notes || '-'}</span>
                </div>
              </div>

              <div>
                <h4 style={{ fontSize: 13.5, marginBottom: 8 }}>
                  Riwayat Transaksi ({selectedOrders.length})
                </h4>
                {selectedOrders.length === 0 ? (
                  <p className="text-muted" style={{ fontSize: 13 }}>
                    Pelanggan ini belum memiliki pesanan.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {selectedOrders.map((ord) => (
                      <div
                        key={ord.id}
                        style={{
                          padding: 12,
                          border: '1px solid var(--border-color)',
                          borderRadius: 8,
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 10,
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 600 }}>{ord.order_number}</div>
                          <div className="text-muted" style={{ fontSize: 12 }}>
                            {formatDateID(ord.order_date)} • {ord.items.length} item •{' '}
                            {ord.channel}
                          </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontWeight: 600, marginBottom: 4 }}>
                            {formatIDR(ord.total_amount)}
                          </div>
                          <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
                            <OrderStatusBadge status={ord.order_status} />
                            <PaymentStatusBadge status={ord.payment_status} />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          );
        })()}
      </Drawer>
    </>
  );
}
