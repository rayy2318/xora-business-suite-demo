import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { demoRepository } from '../repositories/storageAdapter';
import { appendAuditLog } from '../services/auditService';
import { refreshExpiredProposals } from '../services/aiProposalService';
import { DemoDatabase, DemoUser, UserRole } from '../types/domain';
import { generateId } from '../utils/format';
import { assertPermission } from '../utils/permissions';

export interface ToastItem {
  id: string;
  type: 'info' | 'success' | 'error';
  message: string;
}

interface AppContextValue {
  db: DemoDatabase;
  activeRole: UserRole;
  activeUser: DemoUser;
  toasts: ToastItem[];
  setActiveRole: (role: UserRole) => void;
  commitDb: (nextDb: DemoDatabase) => void;
  resetDemoData: () => void;
  notify: (message: string, type?: 'info' | 'success' | 'error') => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<DemoDatabase>(() => {
    const loaded = demoRepository.load();
    const checked = refreshExpiredProposals(loaded);
    if (checked !== loaded) {
      demoRepository.save(checked);
    }
    return checked;
  });

  const [activeRole, setActiveRoleState] = useState<UserRole>(() =>
    demoRepository.getActiveRole()
  );

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const activeUser = useMemo(() => {
    return (
      db.users.find((u) => u.role === activeRole) ?? db.users[0]
    );
  }, [db.users, activeRole]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (message: string, type: 'info' | 'success' | 'error' = 'info') => {
      const id = generateId('toast');
      setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const commitDb = useCallback((nextDb: DemoDatabase) => {
    demoRepository.save(nextDb);
    setDb(nextDb);
  }, []);

  const setActiveRole = useCallback(
    (role: UserRole) => {
      demoRepository.setActiveRole(role);
      setActiveRoleState(role);
      const user = db.users.find((u) => u.role === role);
      if (user) {
        notify(`Beralih ke role demo: ${user.roleLabel} (${user.name})`, 'info');
      }
    },
    [db.users, notify]
  );

  const resetDemoData = useCallback(() => {
    assertPermission(
      activeUser.role,
      'reset_demo',
      'mereset seluruh data simulasi'
    );
    const fresh = demoRepository.reset();
    appendAuditLog(fresh, activeUser, {
      action_type: 'demo_reset',
      entity_type: 'Tenant',
      entity_id: fresh.tenant.id,
      summary: 'Mereset seluruh data simulasi Nusa Mart Demo ke kondisi awal.',
    });
    demoRepository.save(fresh);
    setDb(fresh);
    notify('Data demo berhasil dikembalikan ke kondisi awal.', 'success');
  }, [activeUser, notify]);

  // Sinkronkan perubahan jika /order dibuka di tab lain
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'xora_business_suite_demo_v1_db') {
        setDb(demoRepository.load());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      db,
      activeRole,
      activeUser,
      toasts,
      setActiveRole,
      commitDb,
      resetDemoData,
      notify,
      dismissToast,
    }),
    [
      db,
      activeRole,
      activeUser,
      toasts,
      setActiveRole,
      commitDb,
      resetDemoData,
      notify,
      dismissToast,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp harus digunakan di dalam AppProvider.');
  return ctx;
}
