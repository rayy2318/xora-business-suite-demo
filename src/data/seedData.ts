import {
  AiProposal,
  AuditLog,
  Customer,
  DemoDatabase,
  DemoUser,
  Expense,
  Order,
  OrderChannel,
  OrderStatus,
  OrderStatusHistory,
  Payment,
  PaymentMethod,
  Product,
  StockMovement,
  TenantInfo,
} from '../types/domain';
import { calculateOrderTotals, calculatePaymentSummary } from '../utils/calculations';

export const DEMO_TENANT_ID = 'tenant_nusa_mart_demo';
export const DEMO_DB_VERSION = 1;

function daysAgoISO(daysAgo: number, hour = 10, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function hoursFromNowISO(hours: number): string {
  const d = new Date();
  d.setHours(d.getHours() + hours);
  return d.toISOString();
}

export function createSeedDatabase(): DemoDatabase {
  const tenant: TenantInfo = {
    id: DEMO_TENANT_ID,
    name: 'Nusa Mart Demo',
    businessType: 'Distribusi & Ritel Kebutuhan Harian (Simulasi)',
    address: 'Jl. Penghibur No. 88 (Fiktif), Makassar, Sulawesi Selatan',
    phone: '0411-000-8899 (Fiktif)',
    email: 'operasional@nusamart-demo.local',
    timezone: 'Asia/Makassar',
    currency: 'IDR',
    isDemo: true,
  };

  const users: DemoUser[] = [
    {
      id: 'usr_owner',
      tenant_id: DEMO_TENANT_ID,
      name: 'Budi Santoso',
      email: 'budi.owner@nusamart-demo.local',
      role: 'owner',
      roleLabel: 'Owner / Admin',
      description: 'Akses penuh ke seluruh modul, pengaturan sensitif, dan persetujuan AI.',
      avatarInitials: 'BS',
    },
    {
      id: 'usr_operator',
      tenant_id: DEMO_TENANT_ID,
      name: 'Siti Rahmawati',
      email: 'siti.ops@nusamart-demo.local',
      role: 'operator',
      roleLabel: 'Operator',
      description: 'Mengelola pesanan dan pelanggan. Tidak dapat mengubah pengaturan sensitif.',
      avatarInitials: 'SR',
    },
    {
      id: 'usr_finance',
      tenant_id: DEMO_TENANT_ID,
      name: 'Dewi Kartika',
      email: 'dewi.fin@nusamart-demo.local',
      role: 'finance',
      roleLabel: 'Finance',
      description: 'Mengelola pembayaran, pengeluaran, dan laporan keuangan.',
      avatarInitials: 'DK',
    },
    {
      id: 'usr_inventory',
      tenant_id: DEMO_TENANT_ID,
      name: 'Rizky Pratama',
      email: 'rizky.inv@nusamart-demo.local',
      role: 'inventory',
      roleLabel: 'Inventory',
      description: 'Mengelola katalog produk, stok, dan riwayat pergerakan stok.',
      avatarInitials: 'RP',
    },
  ];

  const customers: Customer[] = [
    {
      id: 'cust_01',
      tenant_id: DEMO_TENANT_ID,
      name: 'Warung Sumber Rejeki (Fiktif)',
      phone: '0812-0001-1001',
      email: 'sumberrejeki@contoh.local',
      address: 'Jl. Pettarani Blok A No. 12, Makassar',
      segment: 'Grosir',
      notes: 'Pelanggan rutin pengiriman setiap awal pekan (Data Simulasi).',
      created_at: daysAgoISO(45),
      updated_at: daysAgoISO(2),
    },
    {
      id: 'cust_02',
      tenant_id: DEMO_TENANT_ID,
      name: 'Hendra Wijaya',
      phone: '0813-0001-1002',
      email: 'hendra.w@contoh.local',
      address: 'Perum Bukit Baruga Cluster B4, Makassar',
      segment: 'VIP',
      notes: 'Sering memesan paket sembako bulanan.',
      created_at: daysAgoISO(42),
      updated_at: daysAgoISO(3),
    },
    {
      id: 'cust_03',
      tenant_id: DEMO_TENANT_ID,
      name: 'Kedai Kopi Angin Mamiri (Fiktif)',
      phone: '0812-0001-1003',
      email: 'kedai.mamiri@contoh.local',
      address: 'Jl. Somba Opu No. 45, Makassar',
      segment: 'Grosir',
      notes: 'Pemesanan rutin kopi bubuk, gula pasir, dan susu UHT.',
      created_at: daysAgoISO(40),
      updated_at: daysAgoISO(1),
    },
    {
      id: 'cust_04',
      tenant_id: DEMO_TENANT_ID,
      name: 'Nadia Kusuma',
      phone: '0852-0001-1004',
      email: 'nadia.k@contoh.local',
      address: 'Jl. Ratulangi No. 29, Makassar',
      segment: 'Reguler',
      notes: 'Lebih suka pembayaran melalui QRIS.',
      created_at: daysAgoISO(38),
      updated_at: daysAgoISO(4),
    },
    {
      id: 'cust_05',
      tenant_id: DEMO_TENANT_ID,
      name: 'Toko Berkah Mandiri (Fiktif)',
      phone: '0811-0001-1005',
      email: 'berkah.mandiri@contoh.local',
      address: 'Jl. Perintis Kemerdekaan KM 9, Makassar',
      segment: 'VIP',
      notes: 'Pembelian partai sedang untuk stok toko kelontong.',
      created_at: daysAgoISO(36),
      updated_at: daysAgoISO(1),
    },
    {
      id: 'cust_06',
      tenant_id: DEMO_TENANT_ID,
      name: 'Arif Budiman',
      phone: '0821-0001-1006',
      email: 'arif.b@contoh.local',
      address: 'Jl. Hertasning Baru No. 7, Gowa',
      segment: 'Reguler',
      notes: 'Pengiriman sore hari setelah pukul 16.00 WITA.',
      created_at: daysAgoISO(33),
      updated_at: daysAgoISO(5),
    },
    {
      id: 'cust_07',
      tenant_id: DEMO_TENANT_ID,
      name: 'Katering Melati Nusantara (Fiktif)',
      phone: '0812-0001-1007',
      email: 'melati.katering@contoh.local',
      address: 'Jl. Veteran Selatan No. 114, Makassar',
      segment: 'VIP',
      notes: 'Order rutin minyak goreng, beras, dan bumbu dapur.',
      created_at: daysAgoISO(30),
      updated_at: daysAgoISO(2),
    },
    {
      id: 'cust_08',
      tenant_id: DEMO_TENANT_ID,
      name: 'Ratna Sari Dewi',
      phone: '0853-0001-1008',
      email: 'ratna.sd@contoh.local',
      address: 'Jl. Toddopuli Raya Timur No. 19, Makassar',
      segment: 'Reguler',
      notes: 'Pelanggan baru melalui formulir website demo.',
      created_at: daysAgoISO(26),
      updated_at: daysAgoISO(6),
    },
    {
      id: 'cust_09',
      tenant_id: DEMO_TENANT_ID,
      name: 'Fajar Ramadhan',
      phone: '0813-0001-1009',
      email: 'fajar.r@contoh.local',
      address: 'Jl. Alauddin No. 63, Makassar',
      segment: 'Reguler',
      notes: 'Biasa mengambil pesanan di toko atau kirim instan.',
      created_at: daysAgoISO(22),
      updated_at: daysAgoISO(3),
    },
    {
      id: 'cust_10',
      tenant_id: DEMO_TENANT_ID,
      name: 'Minimarket Harapan Jaya (Fiktif)',
      phone: '0811-0001-1010',
      email: 'harapan.jaya@contoh.local',
      address: 'Jl. Poros Maros KM 18, Maros',
      segment: 'Grosir',
      notes: 'Membutuhkan faktur pengiriman lengkap.',
      created_at: daysAgoISO(20),
      updated_at: daysAgoISO(2),
    },
    {
      id: 'cust_11',
      tenant_id: DEMO_TENANT_ID,
      name: 'Lestari Putri',
      phone: '0852-0001-1011',
      email: 'lestari.p@contoh.local',
      address: 'Jl. Boulevard Panakkukang No. 8, Makassar',
      segment: 'Reguler',
      notes: 'Pelanggan rumah tangga.',
      created_at: daysAgoISO(15),
      updated_at: daysAgoISO(7),
    },
    {
      id: 'cust_12',
      tenant_id: DEMO_TENANT_ID,
      name: 'Koperasi Pegawai Sejahtera (Fiktif)',
      phone: '0812-0001-1012',
      email: 'koperasi.sejahtera@contoh.local',
      address: 'Jl. Urip Sumoharjo No. 90, Makassar',
      segment: 'Grosir',
      notes: 'Pemesanan paket bulanan karyawan (Simulasi).',
      created_at: daysAgoISO(12),
      updated_at: daysAgoISO(1),
    },
  ];

  // 15 produk kebutuhan harian dengan variasi stok aman, menipis, dan habis.
  // stock_reserved akan disesuaikan secara otomatis berdasarkan pesanan aktif di bawah.
  const products: Product[] = [
    {
      id: 'prod_01',
      tenant_id: DEMO_TENANT_ID,
      sku: 'NM-BRS-001',
      name: 'Beras Premium 5 kg',
      category: 'Sembako',
      unit: 'Sak',
      selling_price: 78000,
      cost_price: 66000,
      stock_on_hand: 48,
      stock_reserved: 0,
      min_stock: 15,
      status: 'active',
      description: 'Beras pulen kualitas premium kemasan 5 kg (Data Simulasi).',
      created_at: daysAgoISO(60),
      updated_at: daysAgoISO(1),
    },
    {
      id: 'prod_02',
      tenant_id: DEMO_TENANT_ID,
      sku: 'NM-MYK-002',
      name: 'Minyak Goreng 2 L',
      category: 'Sembako',
      unit: 'Pouch',
      selling_price: 36500,
      cost_price: 31000,
      stock_on_hand: 14,
      stock_reserved: 0,
      min_stock: 12,
      status: 'active',
      description: 'Minyak goreng sawit jernih 2 liter (Data Simulasi).',
      created_at: daysAgoISO(60),
      updated_at: daysAgoISO(1),
    },
    {
      id: 'prod_03',
      tenant_id: DEMO_TENANT_ID,
      sku: 'NM-GLA-003',
      name: 'Gula Pasir 1 kg',
      category: 'Sembako',
      unit: 'Bungkus',
      selling_price: 18500,
      cost_price: 15200,
      stock_on_hand: 62,
      stock_reserved: 0,
      min_stock: 20,
      status: 'active',
      description: 'Gula pasir kristal putih 1 kg (Data Simulasi).',
      created_at: daysAgoISO(60),
      updated_at: daysAgoISO(2),
    },
    {
      id: 'prod_04',
      tenant_id: DEMO_TENANT_ID,
      sku: 'NM-KPI-004',
      name: 'Kopi Bubuk 250 gr',
      category: 'Minuman',
      unit: 'Pack',
      selling_price: 34000,
      cost_price: 25500,
      stock_on_hand: 9,
      stock_reserved: 0,
      min_stock: 10,
      status: 'active',
      description: 'Kopi robusta sangrai bubuk halus 250 gr (Data Simulasi).',
      created_at: daysAgoISO(58),
      updated_at: daysAgoISO(1),
    },
    {
      id: 'prod_05',
      tenant_id: DEMO_TENANT_ID,
      sku: 'NM-TEH-005',
      name: 'Teh Celup Isi 25',
      category: 'Minuman',
      unit: 'Kotak',
      selling_price: 11500,
      cost_price: 8500,
      stock_on_hand: 55,
      stock_reserved: 0,
      min_stock: 15,
      status: 'active',
      description: 'Teh celup aroma melati isi 25 kantong (Data Simulasi).',
      created_at: daysAgoISO(58),
      updated_at: daysAgoISO(3),
    },
    {
      id: 'prod_06',
      tenant_id: DEMO_TENANT_ID,
      sku: 'NM-AIR-006',
      name: 'Air Mineral 600 ml (Dus 24)',
      category: 'Minuman',
      unit: 'Dus',
      selling_price: 52000,
      cost_price: 42000,
      stock_on_hand: 34,
      stock_reserved: 0,
      min_stock: 10,
      status: 'active',
      description: 'Air mineral kemasan botol 600 ml isi 24 botol per dus.',
      created_at: daysAgoISO(55),
      updated_at: daysAgoISO(2),
    },
    {
      id: 'prod_07',
      tenant_id: DEMO_TENANT_ID,
      sku: 'NM-TLR-007',
      name: 'Telur Ayam 1 Rak (30 Butir)',
      category: 'Sembako',
      unit: 'Rak',
      selling_price: 59000,
      cost_price: 50000,
      stock_on_hand: 0,
      stock_reserved: 0,
      min_stock: 8,
      status: 'active',
      description: 'Telur ayam negeri segar 1 rak isi 30 butir — Stok sedang habis.',
      created_at: daysAgoISO(55),
      updated_at: daysAgoISO(1),
    },
    {
      id: 'prod_08',
      tenant_id: DEMO_TENANT_ID,
      sku: 'NM-SSU-008',
      name: 'Susu UHT Full Cream 1 L',
      category: 'Minuman',
      unit: 'Kotak',
      selling_price: 21000,
      cost_price: 16800,
      stock_on_hand: 11,
      stock_reserved: 0,
      min_stock: 12,
      status: 'active',
      description: 'Susu cair UHT full cream kemasan 1 liter.',
      created_at: daysAgoISO(54),
      updated_at: daysAgoISO(1),
    },
    {
      id: 'prod_09',
      tenant_id: DEMO_TENANT_ID,
      sku: 'NM-MIE-009',
      name: 'Mie Instan Goreng (Dus 40)',
      category: 'Makanan Instan',
      unit: 'Dus',
      selling_price: 118000,
      cost_price: 102000,
      stock_on_hand: 25,
      stock_reserved: 0,
      min_stock: 8,
      status: 'active',
      description: 'Mie instan rasa goreng isi 40 bungkus per dus.',
      created_at: daysAgoISO(52),
      updated_at: daysAgoISO(4),
    },
    {
      id: 'prod_10',
      tenant_id: DEMO_TENANT_ID,
      sku: 'NM-KCP-010',
      name: 'Kecap Manis 600 ml',
      category: 'Bumbu Dapur',
      unit: 'Pouch',
      selling_price: 24500,
      cost_price: 19500,
      stock_on_hand: 40,
      stock_reserved: 0,
      min_stock: 10,
      status: 'active',
      description: 'Kecap manis kedelai hitam isi ulang 600 ml.',
      created_at: daysAgoISO(50),
      updated_at: daysAgoISO(5),
    },
    {
      id: 'prod_11',
      tenant_id: DEMO_TENANT_ID,
      sku: 'NM-TPG-011',
      name: 'Tepung Terigu Serbaguna 1 kg',
      category: 'Sembako',
      unit: 'Bungkus',
      selling_price: 14500,
      cost_price: 11200,
      stock_on_hand: 7,
      stock_reserved: 0,
      min_stock: 10,
      status: 'active',
      description: 'Tepung terigu protein sedang untuk gorengan dan kue.',
      created_at: daysAgoISO(50),
      updated_at: daysAgoISO(2),
    },
    {
      id: 'prod_12',
      tenant_id: DEMO_TENANT_ID,
      sku: 'NM-GRM-012',
      name: 'Garam Dapur Beryodium 500 gr',
      category: 'Bumbu Dapur',
      unit: 'Bungkus',
      selling_price: 6500,
      cost_price: 4200,
      stock_on_hand: 70,
      stock_reserved: 0,
      min_stock: 15,
      status: 'active',
      description: 'Garam dapur halus beryodium kemasan 500 gram.',
      created_at: daysAgoISO(48),
      updated_at: daysAgoISO(6),
    },
    {
      id: 'prod_13',
      tenant_id: DEMO_TENANT_ID,
      sku: 'NM-SBN-013',
      name: 'Sabun Cuci Piring 750 ml',
      category: 'Rumah Tangga',
      unit: 'Pouch',
      selling_price: 17500,
      cost_price: 13500,
      stock_on_hand: 32,
      stock_reserved: 0,
      min_stock: 10,
      status: 'active',
      description: 'Cairan pencuci piring ekstrak jeruk nipis 750 ml.',
      created_at: daysAgoISO(45),
      updated_at: daysAgoISO(3),
    },
    {
      id: 'prod_14',
      tenant_id: DEMO_TENANT_ID,
      sku: 'NM-DTR-014',
      name: 'Deterjen Bubuk 800 gr',
      category: 'Rumah Tangga',
      unit: 'Bungkus',
      selling_price: 23000,
      cost_price: 18000,
      stock_on_hand: 0,
      stock_reserved: 0,
      min_stock: 10,
      status: 'active',
      description: 'Deterjen bubuk anti noda 800 gram — Stok sedang habis.',
      created_at: daysAgoISO(45),
      updated_at: daysAgoISO(1),
    },
    {
      id: 'prod_15',
      tenant_id: DEMO_TENANT_ID,
      sku: 'NM-BSK-015',
      name: 'Biskuit Kaleng Assorted 650 gr',
      category: 'Makanan Ringan',
      unit: 'Kaleng',
      selling_price: 54000,
      cost_price: 43000,
      stock_on_hand: 19,
      stock_reserved: 0,
      min_stock: 6,
      status: 'active',
      description: 'Biskuit aneka rasa kemasan kaleng 650 gram.',
      created_at: daysAgoISO(40),
      updated_at: daysAgoISO(4),
    },
  ];

  const productMap = new Map(products.map((p) => [p.id, p]));
  const customerMap = new Map(customers.map((c) => [c.id, c]));

  interface SeedOrderSpec {
    id: string;
    order_number: string;
    customer_id: string;
    channel: OrderChannel;
    daysAgo: number;
    items: Array<{ product_id: string; quantity: number }>;
    discount?: number;
    additional_fee?: number;
    status: OrderStatus;
    notes: string;
    payments?: Array<{
      amount: number;
      method: PaymentMethod;
      daysAgo: number;
      ref: string;
      notes?: string;
    }>;
  }

  const orderSpecs: SeedOrderSpec[] = [
    {
      id: 'ord_01',
      order_number: 'NM-2026-0001',
      customer_id: 'cust_01',
      channel: 'Manual',
      daysAgo: 18,
      items: [
        { product_id: 'prod_01', quantity: 6 },
        { product_id: 'prod_02', quantity: 8 },
        { product_id: 'prod_03', quantity: 10 },
      ],
      discount: 25000,
      additional_fee: 15000,
      status: 'completed',
      notes: 'Pengiriman rutin grosir pekan 1 (Simulasi).',
      payments: [
        { amount: 935000, method: 'Transfer Bank', daysAgo: 17, ref: 'TRF-SIM-001' },
      ],
    },
    {
      id: 'ord_02',
      order_number: 'NM-2026-0002',
      customer_id: 'cust_07',
      channel: 'Manual',
      daysAgo: 15,
      items: [
        { product_id: 'prod_01', quantity: 8 },
        { product_id: 'prod_02', quantity: 10 },
        { product_id: 'prod_10', quantity: 6 },
      ],
      discount: 30000,
      additional_fee: 20000,
      status: 'completed',
      notes: 'Pesanan katering akhir pekan.',
      payments: [
        { amount: 1126000, method: 'Transfer Bank', daysAgo: 14, ref: 'TRF-SIM-002' },
      ],
    },
    {
      id: 'ord_03',
      order_number: 'NM-2026-0003',
      customer_id: 'cust_03',
      channel: 'Website',
      daysAgo: 12,
      items: [
        { product_id: 'prod_04', quantity: 6 },
        { product_id: 'prod_08', quantity: 8 },
        { product_id: 'prod_03', quantity: 6 },
      ],
      discount: 0,
      additional_fee: 10000,
      status: 'completed',
      notes: 'Stok operasional kedai kopi.',
      payments: [
        { amount: 493000, method: 'QRIS', daysAgo: 12, ref: 'QRIS-SIM-003' },
      ],
    },
    {
      id: 'ord_04',
      order_number: 'NM-2026-0004',
      customer_id: 'cust_05',
      channel: 'Manual',
      daysAgo: 9,
      items: [
        { product_id: 'prod_09', quantity: 5 },
        { product_id: 'prod_06', quantity: 6 },
        { product_id: 'prod_05', quantity: 10 },
      ],
      discount: 20000,
      additional_fee: 25000,
      status: 'completed',
      notes: 'Kirim pagi ke Toko Berkah Mandiri.',
      payments: [
        { amount: 600000, method: 'Transfer Bank', daysAgo: 9, ref: 'TRF-SIM-004A', notes: 'Pembayaran termin 1' },
        { amount: 422000, method: 'Transfer Bank', daysAgo: 8, ref: 'TRF-SIM-004B', notes: 'Pelunasan' },
      ],
    },
    {
      id: 'ord_05',
      order_number: 'NM-2026-0005',
      customer_id: 'cust_02',
      channel: 'Website',
      daysAgo: 6,
      items: [
        { product_id: 'prod_01', quantity: 3 },
        { product_id: 'prod_04', quantity: 2 },
        { product_id: 'prod_15', quantity: 2 },
      ],
      discount: 10000,
      additional_fee: 10000,
      status: 'completed',
      notes: 'Paket bulanan rumah tangga.',
      payments: [
        { amount: 410000, method: 'E-Wallet', daysAgo: 6, ref: 'EW-SIM-005' },
      ],
    },
    {
      id: 'ord_06',
      order_number: 'NM-2026-0006',
      customer_id: 'cust_10',
      channel: 'Manual',
      daysAgo: 4,
      items: [
        { product_id: 'prod_01', quantity: 5 },
        { product_id: 'prod_06', quantity: 4 },
        { product_id: 'prod_13', quantity: 6 },
      ],
      discount: 15000,
      additional_fee: 20000,
      status: 'ready',
      notes: 'Siap dikirim dengan mobil boks jam 14.00 WITA.',
      payments: [
        { amount: 400000, method: 'Transfer Bank', daysAgo: 3, ref: 'TRF-SIM-006A', notes: 'DP 50%+' },
      ],
    },
    {
      id: 'ord_07',
      order_number: 'NM-2026-0007',
      customer_id: 'cust_12',
      channel: 'Manual',
      daysAgo: 3,
      items: [
        { product_id: 'prod_01', quantity: 4 },
        { product_id: 'prod_02', quantity: 4 },
        { product_id: 'prod_03', quantity: 8 },
        { product_id: 'prod_05', quantity: 6 },
      ],
      discount: 20000,
      additional_fee: 15000,
      status: 'processing',
      notes: 'Sedang dikemas untuk paket koperasi pegawai.',
      payments: [
        { amount: 670000, method: 'Transfer Bank', daysAgo: 2, ref: 'TRF-SIM-007' },
      ],
    },
    {
      id: 'ord_08',
      order_number: 'NM-2026-0008',
      customer_id: 'cust_03',
      channel: 'Website',
      daysAgo: 2,
      items: [
        { product_id: 'prod_04', quantity: 3 },
        { product_id: 'prod_08', quantity: 4 },
      ],
      discount: 0,
      additional_fee: 10000,
      status: 'confirmed',
      notes: 'Sudah dikonfirmasi operator, menunggu proses gudang.',
      payments: [],
    },
    {
      id: 'ord_09',
      order_number: 'NM-2026-0009',
      customer_id: 'cust_04',
      channel: 'Website',
      daysAgo: 1,
      items: [
        { product_id: 'prod_02', quantity: 2 },
        { product_id: 'prod_11', quantity: 3 },
        { product_id: 'prod_10', quantity: 2 },
      ],
      discount: 0,
      additional_fee: 8000,
      status: 'pending',
      notes: 'Pesanan masuk dari Website, menunggu konfirmasi stok.',
      payments: [],
    },
    {
      id: 'ord_10',
      order_number: 'NM-2026-0010',
      customer_id: 'cust_06',
      channel: 'Manual',
      daysAgo: 1,
      items: [
        { product_id: 'prod_09', quantity: 2 },
        { product_id: 'prod_12', quantity: 5 },
      ],
      discount: 0,
      additional_fee: 10000,
      status: 'pending',
      notes: 'Menunggu konfirmasi jadwal pengantaran sore.',
      payments: [],
    },
    {
      id: 'ord_11',
      order_number: 'NM-2026-0011',
      customer_id: 'cust_08',
      channel: 'Website',
      daysAgo: 5,
      items: [
        { product_id: 'prod_15', quantity: 2 },
        { product_id: 'prod_05', quantity: 4 },
      ],
      discount: 0,
      additional_fee: 10000,
      status: 'cancelled',
      notes: 'Dibatalkan atas permintaan pelanggan karena salah alamat.',
      payments: [],
    },
    {
      id: 'ord_12',
      order_number: 'NM-2026-0012',
      customer_id: 'cust_09',
      channel: 'Manual',
      daysAgo: 2,
      items: [
        { product_id: 'prod_06', quantity: 3 },
        { product_id: 'prod_13', quantity: 4 },
      ],
      discount: 5000,
      additional_fee: 0,
      status: 'on_hold',
      notes: 'Ditahan sementara karena pelanggan meminta ubah jadwal kirim.',
      payments: [],
    },
  ];

  const orders: Order[] = [];
  const orderStatusHistory: OrderStatusHistory[] = [];
  const payments: Payment[] = [];
  const stockMovements: StockMovement[] = [];

  // Initial stock movement snapshots for auditability
  products.forEach((p, idx) => {
    stockMovements.push({
      id: `stk_init_${idx + 1}`,
      tenant_id: DEMO_TENANT_ID,
      product_id: p.id,
      product_name: p.name,
      sku: p.sku,
      type: 'initial',
      quantity: p.stock_on_hand,
      on_hand_before: 0,
      on_hand_after: p.stock_on_hand,
      reserved_before: 0,
      reserved_after: 0,
      available_after: p.stock_on_hand,
      reference_type: 'seed',
      note: 'Saldo awal data simulasi Nusa Mart Demo',
      actor_name: 'Sistem Simulasi',
      actor_role: 'owner',
      created_at: daysAgoISO(30, 8, 0),
    });
  });

  // Build orders + payments + status histories + sync reservations on products
  orderSpecs.forEach((spec, idx) => {
    const customer = customerMap.get(spec.customer_id)!;
    const itemInputs = spec.items.map((it) => ({
      product: productMap.get(it.product_id)!,
      quantity: it.quantity,
    }));
    const totals = calculateOrderTotals(
      itemInputs,
      spec.discount ?? 0,
      spec.additional_fee ?? 0
    );

    let paidAmount = 0;
    (spec.payments ?? []).forEach((p, pIdx) => {
      paidAmount += p.amount;
      payments.push({
        id: `pay_${idx + 1}_${pIdx + 1}`,
        tenant_id: DEMO_TENANT_ID,
        order_id: spec.id,
        order_number: spec.order_number,
        customer_name: customer.name,
        amount: p.amount,
        method: p.method,
        payment_date: daysAgoISO(p.daysAgo, 13, 15),
        reference_code: p.ref,
        notes: p.notes ?? 'Pembayaran tercatat (Simulasi)',
        recorded_by: 'Dewi Kartika',
        recorded_by_role: 'finance',
        created_at: daysAgoISO(p.daysAgo, 13, 15),
      });
    });

    const paySummary = calculatePaymentSummary(totals.total_amount, paidAmount, 0);
    const isReservedStatus =
      spec.status === 'confirmed' ||
      spec.status === 'processing' ||
      spec.status === 'ready';
    const isCompleted = spec.status === 'completed';

    const orderDate = daysAgoISO(spec.daysAgo, 9 + (idx % 6), 20);

    const order: Order = {
      id: spec.id,
      tenant_id: DEMO_TENANT_ID,
      order_number: spec.order_number,
      customer_id: customer.id,
      customer_name: customer.name,
      customer_phone: customer.phone,
      shipping_address: customer.address,
      channel: spec.channel,
      order_date: orderDate,
      items: totals.items,
      subtotal: totals.subtotal,
      discount: totals.discount,
      additional_fee: totals.additional_fee,
      total_amount: totals.total_amount,
      paid_amount: paySummary.paid_amount,
      order_status: spec.status,
      payment_status: paySummary.payment_status,
      stock_reserved: isReservedStatus,
      stock_deducted: isCompleted,
      notes: spec.notes,
      created_at: orderDate,
      updated_at: daysAgoISO(Math.max(0, spec.daysAgo - 1), 15, 0),
    };
    orders.push(order);

    // Status history entries
    orderStatusHistory.push({
      id: `osh_${idx + 1}_1`,
      tenant_id: DEMO_TENANT_ID,
      order_id: spec.id,
      from_status: null,
      to_status: 'pending',
      changed_by: spec.channel === 'Website' ? customer.name : 'Siti Rahmawati',
      changed_by_role: 'operator',
      note:
        spec.channel === 'Website'
          ? 'Pesanan dikirim melalui Formulir Website.'
          : 'Pesanan dibuat secara manual.',
      created_at: orderDate,
    });

    if (spec.status !== 'pending') {
      orderStatusHistory.push({
        id: `osh_${idx + 1}_2`,
        tenant_id: DEMO_TENANT_ID,
        order_id: spec.id,
        from_status: 'pending',
        to_status: spec.status,
        changed_by: 'Siti Rahmawati',
        changed_by_role: 'operator',
        note: `Status diperbarui ke ${spec.status}.`,
        created_at: daysAgoISO(Math.max(0, spec.daysAgo - 1), 11, 30),
      });
    }

    // Reserve stock for active confirmed/processing/ready orders so numbers stay 100% consistent
    if (isReservedStatus) {
      totals.items.forEach((item) => {
        const prod = productMap.get(item.product_id)!;
        const resBefore = prod.stock_reserved;
        prod.stock_reserved += item.quantity;
        stockMovements.push({
          id: `stk_res_${spec.id}_${item.product_id}`,
          tenant_id: DEMO_TENANT_ID,
          product_id: prod.id,
          product_name: prod.name,
          sku: prod.sku,
          type: 'reserve',
          quantity: item.quantity,
          on_hand_before: prod.stock_on_hand,
          on_hand_after: prod.stock_on_hand,
          reserved_before: resBefore,
          reserved_after: prod.stock_reserved,
          available_after: Math.max(0, prod.stock_on_hand - prod.stock_reserved),
          reference_type: 'order',
          reference_id: spec.order_number,
          note: `Reservasi stok otomatis untuk pesanan ${spec.order_number}`,
          actor_name: 'Siti Rahmawati',
          actor_role: 'operator',
          created_at: daysAgoISO(Math.max(0, spec.daysAgo - 1), 11, 35),
        });
      });
    } else if (isCompleted) {
      totals.items.forEach((item) => {
        const prod = productMap.get(item.product_id)!;
        stockMovements.push({
          id: `stk_ded_${spec.id}_${item.product_id}`,
          tenant_id: DEMO_TENANT_ID,
          product_id: prod.id,
          product_name: prod.name,
          sku: prod.sku,
          type: 'deduct',
          quantity: item.quantity,
          on_hand_before: prod.stock_on_hand + item.quantity,
          on_hand_after: prod.stock_on_hand,
          reserved_before: 0,
          reserved_after: 0,
          available_after: prod.stock_on_hand,
          reference_type: 'order',
          reference_id: spec.order_number,
          note: `Pengeluaran stok untuk pesanan selesai ${spec.order_number}`,
          actor_name: 'Rizky Pratama',
          actor_role: 'inventory',
          created_at: daysAgoISO(Math.max(0, spec.daysAgo - 1), 16, 0),
        });
      });
    }
  });

  // Expenses
  const expenses: Expense[] = [
    {
      id: 'exp_01',
      tenant_id: DEMO_TENANT_ID,
      expense_date: daysAgoISO(16, 10, 0),
      category: 'Pembelian Stok',
      description: 'Restok beras premium & gula dari distributor lokal (Simulasi)',
      amount: 1450000,
      payment_method: 'Transfer Bank',
      notes: 'Faktur pembelian fiktif #SUP-019',
      recorded_by: 'Dewi Kartika',
      recorded_by_role: 'finance',
      created_at: daysAgoISO(16, 10, 30),
    },
    {
      id: 'exp_02',
      tenant_id: DEMO_TENANT_ID,
      expense_date: daysAgoISO(11, 14, 0),
      category: 'Logistik & Pengiriman',
      description: 'BBM kendaraan pengiriman & biaya kurir dalam kota',
      amount: 325000,
      payment_method: 'Tunai',
      notes: 'Reimbursement pengiriman pekan 2',
      recorded_by: 'Dewi Kartika',
      recorded_by_role: 'finance',
      created_at: daysAgoISO(11, 14, 15),
    },
    {
      id: 'exp_03',
      tenant_id: DEMO_TENANT_ID,
      expense_date: daysAgoISO(7, 9, 0),
      category: 'Utilitas',
      description: 'Tagihan listrik gudang & internet kantor demo',
      amount: 485000,
      payment_method: 'Transfer Bank',
      notes: 'Tagihan bulanan rutin',
      recorded_by: 'Dewi Kartika',
      recorded_by_role: 'finance',
      created_at: daysAgoISO(7, 9, 10),
    },
    {
      id: 'exp_04',
      tenant_id: DEMO_TENANT_ID,
      expense_date: daysAgoISO(4, 16, 0),
      category: 'Operasional',
      description: 'Pembelian kardus pengemasan, lakban, dan label pengiriman',
      amount: 215000,
      payment_method: 'QRIS',
      notes: 'Perlengkapan packing gudang',
      recorded_by: 'Budi Santoso',
      recorded_by_role: 'owner',
      created_at: daysAgoISO(4, 16, 20),
    },
    {
      id: 'exp_05',
      tenant_id: DEMO_TENANT_ID,
      expense_date: daysAgoISO(2, 11, 0),
      category: 'Pemasaran',
      description: 'Cetak brosur promo bulanan Nusa Mart Demo',
      amount: 175000,
      payment_method: 'E-Wallet',
      notes: 'Promosi lingkungan sekitar toko',
      recorded_by: 'Dewi Kartika',
      recorded_by_role: 'finance',
      created_at: daysAgoISO(2, 11, 30),
    },
  ];

  // Sample AI proposals (1 pending approval + 1 executed)
  const prodTelur = productMap.get('prod_07')!;
  const aiProposals: AiProposal[] = [
    {
      id: 'prop_demo_01',
      tenant_id: DEMO_TENANT_ID,
      requester_id: 'usr_owner',
      requester_name: 'Budi Santoso',
      requester_role: 'owner',
      action_type: 'adjust_stock',
      title: 'Penambahan Stok: Telur Ayam 1 Rak (30 Butir)',
      summary:
        'AI Business Manager menyiapkan proposal penambahan stok sebanyak +20 Rak untuk Telur Ayam 1 Rak karena stok saat ini habis (0 Rak).',
      impact_summary: [
        'Stok fisik Telur Ayam 1 Rak akan bertambah dari 0 menjadi 20 Rak.',
        'Status kesehatan stok berubah dari Stok Habis menjadi Stok Aman.',
        'Pergerakan stok akan dicatat di Stock Movement Ledger dan Audit Log.',
      ],
      payload: {
        product_id: prodTelur.id,
        sku: prodTelur.sku,
        product_name: prodTelur.name,
        adjustment_type: 'restock',
        quantity: 20,
        note: 'Restok darurat yang disiapkan oleh Xora AI Business Manager (Simulasi)',
        expected_stock_on_hand: prodTelur.stock_on_hand,
      },
      before_state: {
        produk: prodTelur.name,
        sku: prodTelur.sku,
        stok_fisik: prodTelur.stock_on_hand,
        stok_reservasi: prodTelur.stock_reserved,
        stok_tersedia: prodTelur.stock_on_hand - prodTelur.stock_reserved,
      },
      after_state: {
        produk: prodTelur.name,
        sku: prodTelur.sku,
        stok_fisik: prodTelur.stock_on_hand + 20,
        stok_reservasi: prodTelur.stock_reserved,
        stok_tersedia: prodTelur.stock_on_hand + 20 - prodTelur.stock_reserved,
      },
      status: 'pending_approval',
      created_at: daysAgoISO(0, 9, 15),
      expires_at: hoursFromNowISO(48),
    },
    {
      id: 'prop_demo_02',
      tenant_id: DEMO_TENANT_ID,
      requester_id: 'usr_finance',
      requester_name: 'Dewi Kartika',
      requester_role: 'finance',
      action_type: 'generate_report',
      title: 'Ringkasan Laporan Keuangan Bulanan',
      summary:
        'Proposal pembuatan ringkasan laporan penjualan, pembayaran, dan pengeluaran periode 30 hari terakhir.',
      impact_summary: [
        'Menghasilkan snapshot laporan kinerja 30 hari terakhir dari data lokal.',
        'Tidak mengubah transaksi operasional.',
      ],
      payload: {
        period: '30d',
        report_type: 'financial_summary',
      },
      before_state: {
        status_laporan: 'Belum dibuat',
      },
      after_state: {
        status_laporan: 'Snapshot laporan tersedia',
        periode: '30 Hari Terakhir',
      },
      status: 'executed',
      created_at: daysAgoISO(2, 10, 0),
      expires_at: daysAgoISO(1, 10, 0),
      decided_at: daysAgoISO(2, 10, 12),
      decided_by: 'Dewi Kartika',
      decided_by_role: 'finance',
      decision_note: 'Disetujui untuk rapat evaluasi mingguan.',
      execution_result: {
        success: true,
        message: 'Snapshot laporan keuangan berhasil disusun dari data simulasi.',
        executed_at: daysAgoISO(2, 10, 12),
      },
    },
  ];

  const auditLogs: AuditLog[] = [
    {
      id: 'aud_01',
      tenant_id: DEMO_TENANT_ID,
      actor_name: 'Budi Santoso',
      actor_role: 'owner',
      action_type: 'ai_proposal_created',
      entity_type: 'AiProposal',
      entity_id: 'prop_demo_01',
      summary: 'Membuat proposal AI penambahan stok +20 Rak untuk Telur Ayam 1 Rak (30 Butir).',
      timestamp: daysAgoISO(0, 9, 15),
    },
    {
      id: 'aud_02',
      tenant_id: DEMO_TENANT_ID,
      actor_name: 'Siti Rahmawati',
      actor_role: 'operator',
      action_type: 'order_created',
      entity_type: 'Order',
      entity_id: 'NM-2026-0010',
      summary: 'Membuat pesanan manual NM-2026-0010 untuk Arif Budiman.',
      timestamp: daysAgoISO(1, 14, 20),
    },
    {
      id: 'aud_03',
      tenant_id: DEMO_TENANT_ID,
      actor_name: 'Dewi Kartika',
      actor_role: 'finance',
      action_type: 'payment_recorded',
      entity_type: 'Payment',
      entity_id: 'TRF-SIM-007',
      summary: 'Mencatat pembayaran lunas Rp 670.000 untuk pesanan NM-2026-0007.',
      timestamp: daysAgoISO(2, 13, 15),
    },
    {
      id: 'aud_04',
      tenant_id: DEMO_TENANT_ID,
      actor_name: 'Dewi Kartika',
      actor_role: 'finance',
      action_type: 'expense_recorded',
      entity_type: 'Expense',
      entity_id: 'exp_05',
      summary: 'Mencatat pengeluaran Pemasaran sebesar Rp 175.000.',
      timestamp: daysAgoISO(2, 11, 30),
    },
    {
      id: 'aud_05',
      tenant_id: DEMO_TENANT_ID,
      actor_name: 'Dewi Kartika',
      actor_role: 'finance',
      action_type: 'ai_proposal_executed',
      entity_type: 'AiProposal',
      entity_id: 'prop_demo_02',
      summary: 'Menyetujui & mengeksekusi proposal AI Ringkasan Laporan Keuangan Bulanan.',
      timestamp: daysAgoISO(2, 10, 12),
    },
    {
      id: 'aud_06',
      tenant_id: DEMO_TENANT_ID,
      actor_name: 'Siti Rahmawati',
      actor_role: 'operator',
      action_type: 'order_status_changed',
      entity_type: 'Order',
      entity_id: 'NM-2026-0006',
      summary: 'Mengubah status pesanan NM-2026-0006 menjadi Siap Dikirim (ready).',
      timestamp: daysAgoISO(3, 11, 30),
    },
  ];

  return {
    version: DEMO_DB_VERSION,
    tenant,
    users,
    customers,
    products,
    orders,
    order_status_history: orderStatusHistory,
    stock_movements: stockMovements.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    ),
    payments: payments.sort(
      (a, b) => new Date(b.payment_date).getTime() - new Date(a.payment_date).getTime()
    ),
    expenses: expenses.sort(
      (a, b) => new Date(b.expense_date).getTime() - new Date(a.expense_date).getTime()
    ),
    ai_proposals: aiProposals,
    audit_logs: auditLogs,
  };
}
