import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowDownUp,
  Box,
  Edit2,
  History,
  Plus,
  Search,
} from 'lucide-react';
import { useApp } from '../../app/AppContext';
import {
  Badge,
  EmptyState,
  Modal,
  StockHealthBadge,
} from '../../components/ui/Primitives';
import {
  adjustProductStock,
  createProduct,
  updateProduct,
} from '../../services/productInventoryService';
import { Product, ProductStatus } from '../../types/domain';
import { calculateAvailableStock, getStockHealth } from '../../utils/calculations';
import {
  formatDateTimeID,
  formatIDR,
  STOCK_MOVEMENT_LABELS,
} from '../../utils/format';
import { hasPermission } from '../../utils/permissions';

export function ProductsPage() {
  const { db, activeUser, commitDb, notify } = useApp();
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<'products' | 'ledger'>('products');
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [healthFilter, setHealthFilter] = useState<string>('all');

  const canManageProducts = hasPermission(activeUser.role, 'manage_products');
  const canAdjustStock = hasPermission(activeUser.role, 'adjust_stock');

  // Product modal state
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Sembako');
  const [unit, setUnit] = useState('Pcs');
  const [sellingPrice, setSellingPrice] = useState(0);
  const [costPrice, setCostPrice] = useState(0);
  const [initialStock, setInitialStock] = useState(0);
  const [minStock, setMinStock] = useState(10);
  const [status, setStatus] = useState<ProductStatus>('active');
  const [description, setDescription] = useState('');
  const [prodError, setProdError] = useState('');

  // Stock adjustment modal state
  const [adjustTarget, setAdjustTarget] = useState<Product | null>(null);
  const [adjType, setAdjType] = useState<'restock' | 'adjustment_in' | 'adjustment_out'>('restock');
  const [adjQty, setAdjQty] = useState(10);
  const [adjNote, setAdjNote] = useState('');
  const [adjError, setAdjError] = useState('');

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.products.filter((p) => {
      const h = getStockHealth(p);
      if (healthFilter !== 'all' && h !== healthFilter) return false;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.sku.toLowerCase().includes(q) &&
        !p.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [db.products, search, healthFilter]);

  const openCreateProduct = () => {
    setEditingProduct(null);
    setSku(`NM-PRD-${String(db.products.length + 1).padStart(3, '0')}`);
    setName('');
    setCategory('Sembako');
    setUnit('Pcs');
    setSellingPrice(0);
    setCostPrice(0);
    setInitialStock(10);
    setMinStock(5);
    setStatus('active');
    setDescription('');
    setProdError('');
    setProductModalOpen(true);
  };

  const openEditProduct = (p: Product) => {
    setEditingProduct(p);
    setSku(p.sku);
    setName(p.name);
    setCategory(p.category);
    setUnit(p.unit);
    setSellingPrice(p.selling_price);
    setCostPrice(p.cost_price);
    setInitialStock(p.stock_on_hand);
    setMinStock(p.min_stock);
    setStatus(p.status);
    setDescription(p.description);
    setProdError('');
    setProductModalOpen(true);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    setProdError('');
    try {
      if (editingProduct) {
        const { db: nextDb } = updateProduct(db, activeUser, editingProduct.id, {
          sku,
          name,
          category,
          unit,
          selling_price: sellingPrice,
          cost_price: costPrice,
          min_stock: minStock,
          status,
          description,
        });
        commitDb(nextDb);
        notify(`Produk "${name}" berhasil diperbarui.`, 'success');
      } else {
        const { db: nextDb } = createProduct(db, activeUser, {
          sku,
          name,
          category,
          unit,
          selling_price: sellingPrice,
          cost_price: costPrice,
          stock_on_hand: initialStock,
          min_stock: minStock,
          status,
          description,
        });
        commitDb(nextDb);
        notify(`Produk "${name}" berhasil ditambahkan.`, 'success');
      }
      setProductModalOpen(false);
    } catch (err) {
      setProdError((err as Error).message);
    }
  };

  const openAdjustModal = (p: Product) => {
    setAdjustTarget(p);
    setAdjType('restock');
    setAdjQty(10);
    setAdjNote('');
    setAdjError('');
  };

  const handleAdjustStock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    setAdjError('');
    try {
      const { db: nextDb, product } = adjustProductStock(db, activeUser, {
        product_id: adjustTarget.id,
        adjustment_type: adjType,
        quantity: adjQty,
        note: adjNote || 'Penyesuaian stok manual',
      });
      commitDb(nextDb);
      notify(
        `Stok "${product.name}" diperbarui. Fisik: ${product.stock_on_hand} ${product.unit}.`,
        'success'
      );
      setAdjustTarget(null);
    } catch (err) {
      setAdjError((err as Error).message);
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Produk & Inventori</h1>
          <p className="page-subtitle">
            Kelola katalog produk, reservasi pesanan, dan Stock Movement Ledger yang tidak dapat diubah diam-diam.
          </p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canManageProducts}
            onClick={openCreateProduct}
          >
            <Plus size={16} />
            Tambah Produk
          </button>
        </div>
      </div>

      {!canManageProducts && !canAdjustStock && (
        <div className="alert alert-warning">
          Role aktif <strong>{activeUser.roleLabel}</strong> hanya dapat melihat katalog produk dan riwayat stok.
        </div>
      )}

      <div className="card">
        <div className="tabs-bar" style={{ padding: '0 16px' }}>
          <button
            type="button"
            className={`tab-btn ${tab === 'products' ? 'active' : ''}`}
            onClick={() => setTab('products')}
          >
            <Box size={15} />
            Daftar Produk ({db.products.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'ledger' ? 'active' : ''}`}
            onClick={() => setTab('ledger')}
          >
            <History size={15} />
            Riwayat Pergerakan Stok ({db.stock_movements.length})
          </button>
        </div>

        {tab === 'products' ? (
          <>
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
                    placeholder="Cari nama produk, SKU, kategori..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <select
                  className="select"
                  value={healthFilter}
                  onChange={(e) => setHealthFilter(e.target.value)}
                >
                  <option value="all">Semua Kondisi Stok</option>
                  <option value="safe">Stok Aman</option>
                  <option value="low">Stok Menipis</option>
                  <option value="out">Stok Habis</option>
                </select>
              </div>
            </div>

            <div className="table-wrap">
              {filteredProducts.length === 0 ? (
                <EmptyState
                  icon={<Box size={32} />}
                  title="Produk tidak ditemukan"
                  description="Sesuaikan filter pencarian atau tambahkan produk baru."
                />
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>SKU & Produk</th>
                      <th>Kategori</th>
                      <th className="text-right">Harga Jual</th>
                      <th className="text-right">Harga Modal</th>
                      <th className="text-right">Fisik / Reservasi / Tersedia</th>
                      <th>Kondisi</th>
                      <th className="text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredProducts.map((p) => {
                      const available = calculateAvailableStock(p);
                      const health = getStockHealth(p);
                      return (
                        <tr key={p.id}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{p.name}</div>
                            <div className="text-muted font-mono" style={{ fontSize: 11.5 }}>
                              {p.sku} • Min. {p.min_stock} {p.unit}
                            </div>
                          </td>
                          <td>
                            <Badge variant="neutral">{p.category}</Badge>
                          </td>
                          <td className="text-right" style={{ fontWeight: 600 }}>
                            {formatIDR(p.selling_price)}
                          </td>
                          <td className="text-right text-secondary">
                            {formatIDR(p.cost_price)}
                          </td>
                          <td className="text-right">
                            <div>
                              <span title="Stok fisik">{p.stock_on_hand}</span>
                              {' / '}
                              <span title="Direservasi pesanan" style={{ color: 'var(--primary)' }}>
                                {p.stock_reserved}
                              </span>
                              {' / '}
                              <strong title="Stok tersedia">
                                {available} {p.unit}
                              </strong>
                            </div>
                          </td>
                          <td>
                            <StockHealthBadge health={health} />
                          </td>
                          <td className="text-right">
                            <div style={{ display: 'inline-flex', gap: 6 }}>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                disabled={!canAdjustStock}
                                onClick={() => openAdjustModal(p)}
                              >
                                <ArrowDownUp size={13} />
                                Stok
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                disabled={!canManageProducts}
                                onClick={() => openEditProduct(p)}
                              >
                                <Edit2 size={13} />
                                Edit
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Waktu</th>
                  <th>Produk</th>
                  <th>Jenis Pergerakan</th>
                  <th className="text-right">Jumlah</th>
                  <th className="text-right">Fisik (Seb → Ses)</th>
                  <th className="text-right">Tersedia Akhir</th>
                  <th>Referensi & Catatan</th>
                </tr>
              </thead>
              <tbody>
                {db.stock_movements.map((mv) => (
                  <tr key={mv.id}>
                    <td style={{ whiteSpace: 'nowrap', fontSize: 12.5 }}>
                      {formatDateTimeID(mv.created_at)}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{mv.product_name}</div>
                      <div className="text-muted font-mono" style={{ fontSize: 11.5 }}>
                        {mv.sku}
                      </div>
                    </td>
                    <td>
                      <Badge
                        variant={
                          mv.type === 'restock' ||
                          mv.type === 'adjustment_in' ||
                          mv.type === 'release'
                            ? 'green'
                            : mv.type === 'reserve'
                            ? 'blue'
                            : mv.type === 'deduct' || mv.type === 'adjustment_out'
                            ? 'yellow'
                            : 'neutral'
                        }
                      >
                        {STOCK_MOVEMENT_LABELS[mv.type]}
                      </Badge>
                    </td>
                    <td className="text-right" style={{ fontWeight: 600 }}>
                      {mv.type === 'deduct' || mv.type === 'adjustment_out'
                        ? `−${mv.quantity}`
                        : mv.type === 'reserve'
                        ? `(${mv.quantity})`
                        : `+${mv.quantity}`}
                    </td>
                    <td className="text-right">
                      {mv.on_hand_before} → <strong>{mv.on_hand_after}</strong>
                    </td>
                    <td className="text-right" style={{ fontWeight: 600 }}>
                      {mv.available_after}
                    </td>
                    <td>
                      <div style={{ fontSize: 12.5 }}>{mv.note}</div>
                      <div className="text-muted" style={{ fontSize: 11.5 }}>
                        {mv.reference_id ? `Ref: ${mv.reference_id} • ` : ''}
                        Oleh {mv.actor_name}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Tambah / Edit Produk */}
      <Modal
        open={productModalOpen}
        title={editingProduct ? `Edit Produk: ${editingProduct.name}` : 'Tambah Produk Baru'}
        subtitle={
          editingProduct
            ? 'Perubahan stok wajib melalui menu Penyesuaian Stok agar tercatat di Stock Movement Ledger.'
            : 'Stok awal akan langsung dicatat sebagai saldo awal pada Stock Movement Ledger.'
        }
        onClose={() => setProductModalOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setProductModalOpen(false)}
            >
              Batal
            </button>
            <button type="submit" form="product-form" className="btn btn-primary">
              Simpan Produk
            </button>
          </>
        }
      >
        <form
          id="product-form"
          onSubmit={handleSaveProduct}
          style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          {prodError && <div className="alert alert-danger">{prodError}</div>}
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">SKU</label>
              <input
                className="input"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Nama Produk</label>
              <input
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Kategori</label>
              <input
                className="input"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Satuan</label>
              <input
                className="input"
                placeholder="Sak / Pouch / Dus / Pcs"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Harga Jual (Rp)</label>
              <input
                type="number"
                min={0}
                className="input"
                value={sellingPrice}
                onChange={(e) => setSellingPrice(Number(e.target.value) || 0)}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Harga Modal (Rp)</label>
              <input
                type="number"
                min={0}
                className="input"
                value={costPrice}
                onChange={(e) => setCostPrice(Number(e.target.value) || 0)}
                required
              />
            </div>
          </div>
          <div className="form-row">
            {!editingProduct && (
              <div className="form-group">
                <label className="form-label">Stok Awal</label>
                <input
                  type="number"
                  min={0}
                  className="input"
                  value={initialStock}
                  onChange={(e) => setInitialStock(Math.max(0, Number(e.target.value) || 0))}
                />
              </div>
            )}
            <div className="form-group">
              <label className="form-label">Batas Minimum Stok</label>
              <input
                type="number"
                min={0}
                className="input"
                value={minStock}
                onChange={(e) => setMinStock(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Status Produk</label>
              <select
                className="select"
                value={status}
                onChange={(e) => setStatus(e.target.value as ProductStatus)}
              >
                <option value="active">Aktif</option>
                <option value="inactive">Nonaktif</option>
              </select>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Deskripsi</label>
            <textarea
              className="textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </form>
      </Modal>

      {/* Modal Penyesuaian Stok */}
      <Modal
        open={Boolean(adjustTarget)}
        title={adjustTarget ? `Penyesuaian Stok — ${adjustTarget.name}` : ''}
        subtitle="Sistem mencegah stok fisik atau stok tersedia menjadi negatif."
        onClose={() => setAdjustTarget(null)}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setAdjustTarget(null)}
            >
              Batal
            </button>
            <button type="submit" form="adjust-stock-form" className="btn btn-primary">
              Simpan ke Ledger
            </button>
          </>
        }
      >
        {adjustTarget && (
          <form
            id="adjust-stock-form"
            onSubmit={handleAdjustStock}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            {adjError && <div className="alert alert-danger">{adjError}</div>}
            <div className="alert alert-info">
              Stok saat ini: <strong>{adjustTarget.stock_on_hand}</strong> fisik •{' '}
              <strong>{adjustTarget.stock_reserved}</strong> direservasi •{' '}
              <strong>{calculateAvailableStock(adjustTarget)}</strong> tersedia ({adjustTarget.unit}).
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Jenis Penyesuaian</label>
                <select
                  className="select"
                  value={adjType}
                  onChange={(e) =>
                    setAdjType(
                      e.target.value as 'restock' | 'adjustment_in' | 'adjustment_out'
                    )
                  }
                >
                  <option value="restock">Penambahan Stok (Restok)</option>
                  <option value="adjustment_in">Penyesuaian Masuk (+)</option>
                  <option value="adjustment_out">Penyesuaian Keluar (−)</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Jumlah ({adjustTarget.unit})</label>
                <input
                  type="number"
                  min={1}
                  className="input"
                  value={adjQty}
                  onChange={(e) => setAdjQty(Math.max(1, Number(e.target.value) || 1))}
                  required
                />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Alasan / Catatan Ledger</label>
              <input
                className="input"
                placeholder="Contoh: Restok dari distributor atau stok opname rusak"
                value={adjNote}
                onChange={(e) => setAdjNote(e.target.value)}
                required
              />
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
