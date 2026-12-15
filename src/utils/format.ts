import {
  AiProposalStatus,
  OrderStatus,
  PaymentStatus,
  StockHealth,
  StockMovementType,
  UserRole,
} from '../types/domain';

export const DEMO_TIMEZONE = 'Asia/Makassar';

export function formatIDR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatNumber(num: number): string {
  return new Intl.NumberFormat('id-ID').format(Number.isFinite(num) ? num : 0);
}

export function formatDateID(isoString: string): string {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: DEMO_TIMEZONE,
  }).format(date);
}

export function formatDateTimeID(isoString: string): string {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return (
    new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: DEMO_TIMEZONE,
    }).format(date) + ' WITA'
  );
}

export function getTodayISODate(): string {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: DEMO_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(now);
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  draft: 'Draf',
  pending: 'Menunggu Konfirmasi',
  confirmed: 'Dikonfirmasi',
  processing: 'Diproses',
  ready: 'Siap Dikirim',
  completed: 'Selesai',
  cancelled: 'Dibatalkan',
  on_hold: 'Ditahan',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: 'Belum Dibayar',
  partially_paid: 'Dibayar Sebagian',
  paid: 'Lunas',
  refunded: 'Dikembalikan',
};

export const PROPOSAL_STATUS_LABELS: Record<AiProposalStatus, string> = {
  pending_approval: 'Menunggu Persetujuan',
  approved: 'Disetujui',
  rejected: 'Ditolak',
  executed: 'Dieksekusi',
  expired: 'Kedaluwarsa',
};

export const STOCK_HEALTH_LABELS: Record<StockHealth, string> = {
  safe: 'Stok Aman',
  low: 'Stok Menipis',
  out: 'Stok Habis',
};

export const STOCK_MOVEMENT_LABELS: Record<StockMovementType, string> = {
  initial: 'Stok Awal',
  restock: 'Penambahan Stok',
  adjustment_in: 'Penyesuaian Masuk',
  adjustment_out: 'Penyesuaian Keluar',
  reserve: 'Reservasi Pesanan',
  release: 'Pelepasan Reservasi',
  deduct: 'Pengeluaran Pesanan',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  owner: 'Owner / Admin',
  operator: 'Operator',
  finance: 'Finance',
  inventory: 'Inventory',
};

export function exportToCSV(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number>>
): void {
  const escapeCell = (value: string | number): string => {
    const str = String(value ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\n');

  const blob = new Blob(['\uFEFF' + csvContent], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36).slice(-4);
  return `${prefix}_${ts}${rand}`;
}
