import { AiProposalActionType, UserRole } from '../types/domain';

export type Permission =
  | 'view_dashboard'
  | 'manage_orders'
  | 'cancel_orders'
  | 'manage_customers'
  | 'manage_products'
  | 'adjust_stock'
  | 'record_payments'
  | 'manage_expenses'
  | 'view_reports'
  | 'export_reports'
  | 'use_ai_assistant'
  | 'approve_ai_proposals'
  | 'manage_settings'
  | 'reset_demo';

const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  owner: [
    'view_dashboard',
    'manage_orders',
    'cancel_orders',
    'manage_customers',
    'manage_products',
    'adjust_stock',
    'record_payments',
    'manage_expenses',
    'view_reports',
    'export_reports',
    'use_ai_assistant',
    'approve_ai_proposals',
    'manage_settings',
    'reset_demo',
  ],
  operator: [
    'view_dashboard',
    'manage_orders',
    'cancel_orders',
    'manage_customers',
    'view_reports',
    'use_ai_assistant',
    'approve_ai_proposals',
  ],
  finance: [
    'view_dashboard',
    'record_payments',
    'manage_expenses',
    'view_reports',
    'export_reports',
    'use_ai_assistant',
    'approve_ai_proposals',
  ],
  inventory: [
    'view_dashboard',
    'manage_products',
    'adjust_stock',
    'view_reports',
    'use_ai_assistant',
    'approve_ai_proposals',
  ],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function assertPermission(
  role: UserRole,
  permission: Permission,
  actionDescription?: string
): void {
  if (!hasPermission(role, permission)) {
    const label = actionDescription || permission;
    throw new Error(
      `Akses ditolak: Role "${role}" tidak memiliki izin untuk ${label}.`
    );
  }
}

export function requiredPermissionForProposal(
  actionType: AiProposalActionType
): Permission {
  switch (actionType) {
    case 'create_order':
    case 'update_order_status':
      return 'manage_orders';
    case 'adjust_stock':
      return 'adjust_stock';
    case 'record_payment':
      return 'record_payments';
    case 'generate_report':
      return 'view_reports';
  }
}

export function canApproveProposalAction(
  role: UserRole,
  actionType: AiProposalActionType
): boolean {
  if (!hasPermission(role, 'approve_ai_proposals')) return false;
  const actionPerm = requiredPermissionForProposal(actionType);
  return hasPermission(role, actionPerm);
}
