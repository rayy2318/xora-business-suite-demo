import { AuditActionType, AuditLog, DemoDatabase, DemoUser } from '../types/domain';
import { generateId } from '../utils/format';

export function appendAuditLog(
  db: DemoDatabase,
  actor: Pick<DemoUser, 'name' | 'role'>,
  params: {
    action_type: AuditActionType;
    entity_type: string;
    entity_id: string;
    summary: string;
  }
): AuditLog {
  const entry: AuditLog = {
    id: generateId('aud'),
    tenant_id: db.tenant.id,
    actor_name: actor.name,
    actor_role: actor.role,
    action_type: params.action_type,
    entity_type: params.entity_type,
    entity_id: params.entity_id,
    summary: params.summary,
    timestamp: new Date().toISOString(),
  };
  db.audit_logs.unshift(entry);
  return entry;
}
