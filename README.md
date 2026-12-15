# Xora Business Suite — Demo V1 (by Xora Lab)

**Xora Business Suite Demo V1** adalah aplikasi simulasi sistem manajemen operasional bisnis berbasis AI (*AI-Powered Business Management System*) untuk bisnis contoh **Nusa Mart Demo**.

> **Status Tahap Demo (Simulasi Lokal):**
> Aplikasi ini berjalan 100% di sisi klien menggunakan `localStorage` melalui lapisan repository (`src/repositories/storageAdapter.ts`). Tidak ada API AI berbayar, layanan cloud berbayar, payment gateway sungguhan, maupun WhatsApp/Marketplace API yang terhubung.

---

## Cara Menjalankan Aplikasi

### Prasyarat
- Node.js (v20+ direkomendasikan)
- npm

### Langkah Menjalankan
```bash
# 1. Install dependencies
npm install

# 2. Jalankan development server
npm run dev
```
Buka browser pada URL lokal yang tampil di terminal (umumnya `http://localhost:5173`).

- Halaman Dashboard Admin: `http://localhost:5173/`
- Halaman Formulir Pemesanan Pelanggan: `http://localhost:5173/order`

### Menjalankan Unit Test & Build Produksi
```bash
# Menjalankan unit test (Vitest)
npm test

# Type-check & production build
npm run build

# Pratinjau hasil build
npm run preview
```

*(Catatan Windows PowerShell: jika `npm` diblokir oleh ExecutionPolicy, gunakan `npm.cmd install`, `npm.cmd run dev`, `npm.cmd test`, dan `npm.cmd run build`.)*

---

## Struktur Proyek

```text
src/
  app/            # App routing (App.tsx) dan state provider (AppContext.tsx)
  components/
    ui/           # Komponen UI konsisten (Badge, StatCard, Modal, Drawer, EmptyState)
    charts/       # Grafik SVG responsif (SalesChart)
  data/           # Dataset simulasi awal Nusa Mart Demo (seedData.ts)
  layouts/        # MainLayout (sidebar navy, header, search, role switcher, notifikasi)
  modules/
    dashboard/    # Ringkasan operasional & grafik penjualan
    orders/       # Manajemen pesanan, alur status, detail drawer, pembayaran
    customers/    # Manajemen pelanggan & riwayat transaksi
    products/     # Katalog produk, penyesuaian stok, & Stock Movement Ledger
    finance/      # Daftar pembayaran, piutang pesanan, & pengeluaran
    reports/      # Laporan dinamis & ekspor CSV
    integrations/ # Status kanal integrasi (Manual, Website, WhatsApp, Marketplace)
    ai-center/    # Chat Assistant lokal, Ringkasan, Rekomendasi, Action Approval Center, Riwayat AI
    settings/     # Profil bisnis, matriks role demo, Audit Log, Reset Data Demo
  pages/          # Halaman publik simulasi /order (CustomerOrderFormPage.tsx)
  repositories/   # Abstraksi localStorage (siap diganti backend/DB)
  services/       # Logika domain (order, customer, product/inventory, finance, report, AI, audit)
  styles/         # Desain CSS responsif
  types/          # Definisi tipe TypeScript (termasuk tenant_id di entitas bisnis)
  utils/          # Format Rupiah/WITA/CSV, fungsi kalkulasi murni, & permission matrix
tests/
  domain.test.ts  # Unit test Vitest untuk kalkulasi, stok, status, izin, dan proposal AI
```

---

## Daftar Fitur yang Sudah Berfungsi (Demo V1)

1. **Ringkasan (Dashboard)**
   - Filter periode (`7 Hari Terakhir`, `30 Hari Terakhir`, `Bulan Ini`, `Semua Periode`).
   - Seluruh KPI dihitung dinamis dari data lokal: Total Penjualan, Jumlah Pesanan, Pesanan Belum Selesai, Pembayaran Belum Lunas, Total Pengeluaran, Estimasi Laba, Produk Stok Menipis/Habis.
   - Grafik Penjualan & Pengeluaran interaktif, Pesanan Terbaru, dan Aktivitas Audit Log terbaru.
2. **Manajemen Pesanan (`/orders`)**
   - Pencarian, filter status (`draft`, `pending`, `confirmed`, `processing`, `ready`, `completed`, `cancelled`, `on_hold`), dan filter kanal.
   - Pembuatan pesanan manual dengan kalkulasi harga & total otomatis dari katalog produk (tidak mempercayai total dari input klien).
   - Drawer detail pesanan: ubah status sesuai alur valid, edit detail yang masih diizinkan, tambah catatan, catat pembayaran, dan riwayat status.
3. **Formulir Pemesanan Pelanggan (`/order`)**
   - Pelanggan memilih produk dengan stok tersedia real-time, mengisi kontak & alamat, melihat ringkasan belanja, dan mengirim pesanan.
   - Menggunakan service pesanan yang sama persis (`createOrder`) sehingga langsung muncul di modul Pesanan dengan kanal **Website**.
4. **Manajemen Pelanggan (`/customers`)**
   - Daftar pelanggan, pencarian, filter segmen, tambah & edit pelanggan, drawer detail beserta total transaksi, sisa piutang, dan riwayat pesanan.
5. **Produk & Inventori (`/products`)**
   - Daftar produk, tambah & edit produk, kondisi stok (`Stok Aman`, `Stok Menipis`, `Stok Habis`).
   - **Stock Movement Ledger** permanen: reservasi otomatis saat pesanan dikonfirmasi, pengeluaran stok saat pesanan selesai, pelepasan reservasi saat dibatalkan, serta validasi ketat pencegahan stok negatif.
6. **Keuangan (`/finance`)**
   - Pencatatan pembayaran terhubung ke pesanan (mendukung pembayaran sebagian / DP hingga lunas) tanpa menghapus riwayat pembayaran.
   - Pencatatan pengeluaran per kategori dan ringkasan pemasukan, pengeluaran, arus kas bersih, serta piutang.
7. **Laporan (`/reports`)**
   - Laporan penjualan, jumlah pesanan, produk terlaris, stok menipis, pembayaran, pengeluaran, dan ringkasan laba sederhana berdasarkan filter periode, dilengkapi tombol **Ekspor CSV**.
8. **Integrasi (`/integrations`)**
   - Menampilkan kanal aktif di demo (`Input Manual` & `Website Order Form /order`) dan status transparan `Belum Terhubung (Simulasi)` untuk WhatsApp & Marketplace.
9. **Xora AI Center (`/ai-center`)**
   - **Chat Assistant (Simulasi Lokal berbasis aturan):** menjawab pertanyaan bisnis dari kalkulasi data lokal akurat dan mengenali permintaan pembuatan proposal.
   - **Ringkasan Bisnis & Rekomendasi:** menyoroti stok habis/menipis, pesanan pending, dan piutang terbesar dengan tombol siapkan proposal cepat.
   - **Action Approval Center (Kebijakan Mutlak):** AI tidak pernah mengubah data secara langsung. Semua usulan (ubah status pesanan, penyesuaian stok, catat pembayaran, buat pesanan, buat laporan) dibuat sebagai proposal dengan diff Sebelum/Sesudah, dampak, batas waktu kedaluwarsa, validasi ulang data & role, pencegahan eksekusi ganda, tombol **Setujui & Eksekusi** serta **Tolak** yang benar-benar mengubah data/status, dan tercatat di Audit Log.
10. **Role Demo, Audit Log & Reset Data (`/settings`)**
    - Switch 4 role demo di header (`Owner / Admin`, `Operator`, `Finance`, `Inventory`) dengan validasi izin di UI sekaligus di lapisan service.
    - Halaman Audit Log dengan filter kategori dan tombol **Reset Data Demo**.

---

## Batasan Simulasi V1

- **Penyimpanan lokal (`localStorage`):** data hanya tersimpan di browser pengguna dan tidak disinkronkan antar perangkat atau server.
- **Role Switch bukan autentikasi produksi:** pergantian role di header adalah simulasi UI untuk pengujian izin, tanpa login, password hashing, JWT/session, atau kontrol akses sisi server.
- **Single-Tenant Demo:** `tenant_id` sudah disiapkan pada setiap entitas sebagai fondasi arsitektur, tetapi demo ini dibatasi pada satu tenant contoh (`Nusa Mart Demo`).
- **AI Lokal Berbasis Aturan (Rule-Based):** Xora AI Center tidak terhubung ke LLM eksternal (Gemini/OpenAI/dll.) dan tidak menggunakan API berbayar.
- **Integrasi Eksternal Belum Terhubung:** WhatsApp Business API, Marketplace API, dan Payment Gateway tidak terhubung secara nyata.
- **Keputusan Komersial & Teknis Terbuka:** model deployment, database final, kepemilikan source code, dan model lisensi pelanggan belum ditetapkan.

---

## Pekerjaan yang Diperlukan Sebelum Production

1. **Backend API & Database Relasional:** mengganti `LocalStorageRepository` dengan backend terstruktur (mis. PostgreSQL dengan transaksi ACID untuk reservasi stok dan pembayaran) serta isolasi multi-tenant (Row-Level Security / tenant scoping di sisi server).
2. **Autentikasi & Otorisasi Server-Side:** implementasi autentikasi aman (session/JWT, RBAC sisi server, proteksi CSRF/rate limiting, manajemen undangan pengguna).
3. **Audit Trail & Ledger Immutable di Server:** memindahkan pencatatan audit log, stock movement ledger, dan payment ledger ke database append-only dengan validasi integritas di server.
4. **Integrasi AI Produksi yang Terkendali:** menghubungkan LLM di sisi server dengan *tool-calling* tervalidasi, guardrails, dan tetap mempertahankan mekanisme *human-in-the-loop approval* untuk setiap mutasi data.
5. **Integrasi Pihak Ketiga Nyata:** webhook & API resmi untuk Payment Gateway, WhatsApp Business Cloud API, Marketplace, dan logistik dengan retry queue & rekonsiliasi.
6. **Observabilitas, Backup & Keamanan:** automated backup, logging terpusat, error monitoring, enkripsi data sensitif, dan pengujian beban (load testing) serta penetration testing.
