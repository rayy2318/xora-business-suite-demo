import React from 'react';
import { X } from 'lucide-react';
import {
  AiProposalStatus,
  OrderStatus,
  PaymentStatus,
  StockHealth,
} from '../../types/domain';
import {
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  PROPOSAL_STATUS_LABELS,
  STOCK_HEALTH_LABELS,
} from '../../utils/format';

export type BadgeVariant = 'green' | 'yellow' | 'red' | 'blue' | 'neutral';

export function Badge({
  variant = 'neutral',
  children,
}: {
  variant?: BadgeVariant;
  children: React.ReactNode;
}) {
  return <span className={`badge badge-${variant}`}>{children}</span>;
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const map: Record<OrderStatus, BadgeVariant> = {
    draft: 'neutral',
    pending: 'yellow',
    confirmed: 'blue',
    processing: 'blue',
    ready: 'blue',
    completed: 'green',
    cancelled: 'red',
    on_hold: 'yellow',
  };
  return <Badge variant={map[status]}>{ORDER_STATUS_LABELS[status]}</Badge>;
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const map: Record<PaymentStatus, BadgeVariant> = {
    unpaid: 'red',
    partially_paid: 'yellow',
    paid: 'green',
    refunded: 'neutral',
  };
  return <Badge variant={map[status]}>{PAYMENT_STATUS_LABELS[status]}</Badge>;
}

export function StockHealthBadge({ health }: { health: StockHealth }) {
  const map: Record<StockHealth, BadgeVariant> = {
    safe: 'green',
    low: 'yellow',
    out: 'red',
  };
  return <Badge variant={map[health]}>{STOCK_HEALTH_LABELS[health]}</Badge>;
}

export function ProposalStatusBadge({ status }: { status: AiProposalStatus }) {
  const map: Record<AiProposalStatus, BadgeVariant> = {
    pending_approval: 'yellow',
    approved: 'blue',
    executed: 'green',
    rejected: 'red',
    expired: 'neutral',
  };
  return <Badge variant={map[status]}>{PROPOSAL_STATUS_LABELS[status]}</Badge>;
}

export function StatCard({
  label,
  value,
  meta,
  icon,
  highlight,
}: {
  label: string;
  value: string;
  meta?: string;
  icon: React.ReactNode;
  highlight?: 'normal' | 'warning' | 'danger' | 'success';
}) {
  const iconStyle: React.CSSProperties | undefined =
    highlight === 'warning'
      ? { background: 'var(--status-yellow-bg)', color: 'var(--status-yellow)' }
      : highlight === 'danger'
      ? { background: 'var(--status-red-bg)', color: 'var(--status-red)' }
      : highlight === 'success'
      ? { background: 'var(--status-green-bg)', color: 'var(--status-green)' }
      : undefined;

  return (
    <div className="stat-card">
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        <div className="stat-icon" style={iconStyle}>
          {icon}
        </div>
      </div>
      <div className="stat-value">{value}</div>
      {meta && <div className="stat-meta">{meta}</div>}
    </div>
  );
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
  large,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  large?: boolean;
}) {
  if (!open) return null;
  return (
    <div
      className="backdrop"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`modal ${large ? 'modal-lg' : ''}`}>
        <div className="modal-header">
          <div>
            <h3 className="card-title">{title}</h3>
            {subtitle && <p className="card-subtitle">{subtitle}</p>}
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Tutup modal"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

export function Drawer({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer">
        <div className="modal-header">
          <div>
            <h3 className="card-title">{title}</h3>
            {subtitle && <p className="card-subtitle">{subtitle}</p>}
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Tutup panel"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>
        <div className="modal-body" style={{ flex: 1 }}>
          {children}
        </div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty-state">
      <div style={{ color: '#94a3b8' }}>{icon}</div>
      <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{title}</div>
      <div style={{ fontSize: 13, maxWidth: 360 }}>{description}</div>
      {action && <div style={{ marginTop: 6 }}>{action}</div>}
    </div>
  );
}
