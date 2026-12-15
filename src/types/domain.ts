export type TenantId = string;

export type UserRole = 'owner' | 'operator' | 'finance' | 'inventory';

export interface DemoUser {
  id: string;
  tenant_id: TenantId;
  name: string;
  email: string;
  role: UserRole;
  roleLabel: string;
  description: string;
  avatarInitials: string;
}

export interface TenantInfo {
  id: TenantId;
  name: string;
  businessType: string;
  address: string;
  phone: string;
  email: string;
  timezone: 'Asia/Makassar';
  currency: 'IDR';
  isDemo: boolean;
}

export type OrderStatus =
  | 'draft'
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'ready'
  | 'completed'
  | 'cancelled'
  | 'on_hold';

export type PaymentStatus = 'unpaid' | 'partially_paid' | 'paid' | 'refunded';

export type OrderChannel = 'Manual' | 'Website' | 'WhatsApp' | 'Marketplace';

export interface OrderItem {
  id: string;
  product_id: string;
  sku: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  cost_price: number;
  subtotal: number;
}

export interface OrderStatusHistory {
  id: string;
  tenant_id: TenantId;
  order_id: string;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  changed_by: string;
  changed_by_role: UserRole;
  note?: string;
  created_at: string;
}

export interface Order {
  id: string;
  tenant_id: TenantId;
  order_number: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  shipping_address: string;
  channel: OrderChannel;
  order_date: string;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  additional_fee: number;
  total_amount: number;
  paid_amount: number;
  order_status: OrderStatus;
  payment_status: PaymentStatus;
  stock_reserved: boolean;
  stock_deducted: boolean;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface Customer {
  id: string;
  tenant_id: TenantId;
  name: string;
  phone: string;
  email: string;
  address: string;
  segment: 'Reguler' | 'Grosir' | 'VIP';
  notes: string;
  created_at: string;
  updated_at: string;
}

export type ProductStatus = 'active' | 'inactive';

export type StockHealth = 'safe' | 'low' | 'out';

export interface Product {
  id: string;
  tenant_id: TenantId;
  sku: string;
  name: string;
  category: string;
  unit: string;
  selling_price: number;
  cost_price: number;
  stock_on_hand: number;
  stock_reserved: number;
  min_stock: number;
  status: ProductStatus;
  description: string;
  created_at: string;
  updated_at: string;
}

export type StockMovementType =
  | 'initial'
  | 'restock'
  | 'adjustment_in'
  | 'adjustment_out'
  | 'reserve'
  | 'release'
  | 'deduct';

export interface StockMovement {
  id: string;
  tenant_id: TenantId;
  product_id: string;
  product_name: string;
  sku: string;
  type: StockMovementType;
  quantity: number;
  on_hand_before: number;
  on_hand_after: number;
  reserved_before: number;
  reserved_after: number;
  available_after: number;
  reference_type: 'order' | 'manual' | 'ai_proposal' | 'seed';
  reference_id?: string;
  note: string;
  actor_name: string;
  actor_role: UserRole;
  created_at: string;
}

export type PaymentMethod =
  | 'Transfer Bank'
  | 'QRIS'
  | 'Tunai'
  | 'E-Wallet';

export interface Payment {
  id: string;
  tenant_id: TenantId;
  order_id: string;
  order_number: string;
  customer_name: string;
  amount: number;
  method: PaymentMethod;
  payment_date: string;
  reference_code: string;
  notes: string;
  recorded_by: string;
  recorded_by_role: UserRole;
  created_at: string;
}

export type ExpenseCategory =
  | 'Pembelian Stok'
  | 'Operasional'
  | 'Logistik & Pengiriman'
  | 'Utilitas'
  | 'Gaji & Upah'
  | 'Pemasaran'
  | 'Lainnya';

export interface Expense {
  id: string;
  tenant_id: TenantId;
  expense_date: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  payment_method: PaymentMethod;
  notes: string;
  recorded_by: string;
  recorded_by_role: UserRole;
  created_at: string;
}

export type AiProposalActionType =
  | 'create_order'
  | 'update_order_status'
  | 'adjust_stock'
  | 'record_payment'
  | 'generate_report';

export type AiProposalStatus =
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'executed'
  | 'expired';

export interface AiProposal {
  id: string;
  tenant_id: TenantId;
  requester_id: string;
  requester_name: string;
  requester_role: UserRole;
  action_type: AiProposalActionType;
  title: string;
  summary: string;
  impact_summary: string[];
  payload: Record<string, unknown>;
  before_state: Record<string, unknown>;
  after_state: Record<string, unknown>;
  status: AiProposalStatus;
  created_at: string;
  expires_at: string;
  decided_at?: string;
  decided_by?: string;
  decided_by_role?: UserRole;
  decision_note?: string;
  execution_result?: {
    success: boolean;
    message: string;
    executed_at: string;
    entity_id?: string;
    report_snapshot?: Record<string, unknown>;
  };
}

export interface AiChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  content: string;
  timestamp: string;
  relatedProposalId?: string;
  dataPoints?: Array<{ label: string; value: string }>;
}

export type AuditActionType =
  | 'order_created'
  | 'order_updated'
  | 'order_status_changed'
  | 'customer_created'
  | 'customer_updated'
  | 'product_created'
  | 'product_updated'
  | 'stock_adjusted'
  | 'payment_recorded'
  | 'expense_recorded'
  | 'ai_proposal_created'
  | 'ai_proposal_approved'
  | 'ai_proposal_rejected'
  | 'ai_proposal_executed'
  | 'settings_updated'
  | 'demo_reset';

export interface AuditLog {
  id: string;
  tenant_id: TenantId;
  actor_name: string;
  actor_role: UserRole;
  action_type: AuditActionType;
  entity_type: string;
  entity_id: string;
  summary: string;
  timestamp: string;
}

export interface DemoDatabase {
  version: number;
  tenant: TenantInfo;
  users: DemoUser[];
  customers: Customer[];
  products: Product[];
  orders: Order[];
  order_status_history: OrderStatusHistory[];
  stock_movements: StockMovement[];
  payments: Payment[];
  expenses: Expense[];
  ai_proposals: AiProposal[];
  audit_logs: AuditLog[];
}

export type PeriodFilter = '7d' | '30d' | 'this_month' | 'all';
