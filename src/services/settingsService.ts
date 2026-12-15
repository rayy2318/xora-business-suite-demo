import { DemoDatabase, DemoUser, TenantInfo } from '../types/domain';
import { assertPermission } from '../utils/permissions';
import { appendAuditLog } from './auditService';

export function updateTenantSettings(
  currentDb: DemoDatabase,
  actor: DemoUser,
  updates: Partial<Pick<TenantInfo, 'name' | 'businessType' | 'address' | 'phone' | 'email'>>
): { db: DemoDatabase; tenant: TenantInfo } {
  assertPermission(
    actor.role,
    'manage_settings',
    'mengubah pengaturan profil bisnis'
  );

  const db = structuredClone(currentDb);
  if (updates.name !== undefined && updates.name.trim()) {
    db.tenant.name = updates.name.trim();
  }
  if (updates.businessType !== undefined) {
    db.tenant.businessType = updates.businessType.trim();
  }
  if (updates.address !== undefined) {
    db.tenant.address = updates.address.trim();
  }
  if (updates.phone !== undefined) {
    db.tenant.phone = updates.phone.trim();
  }
  if (updates.email !== undefined) {
    db.tenant.email = updates.email.trim();
  }

  appendAuditLog(db, actor, {
    action_type: 'settings_updated',
    entity_type: 'Tenant',
    entity_id: db.tenant.id,
    summary: `Memperbarui informasi bisnis "${db.tenant.name}".`,
  });

  return { db, tenant: db.tenant };
}
