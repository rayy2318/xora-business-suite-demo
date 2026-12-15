import { createSeedDatabase, DEMO_DB_VERSION } from '../data/seedData';
import { DemoDatabase, UserRole } from '../types/domain';

const STORAGE_KEY = 'xora_business_suite_demo_v1_db';
const ROLE_STORAGE_KEY = 'xora_business_suite_demo_v1_role';

export interface DataRepository {
  load(): DemoDatabase;
  save(db: DemoDatabase): void;
  reset(): DemoDatabase;
  getActiveRole(): UserRole;
  setActiveRole(role: UserRole): void;
}

class LocalStorageRepository implements DataRepository {
  private memoryFallback: DemoDatabase | null = null;
  private roleFallback: UserRole = 'owner';

  private hasLocalStorage(): boolean {
    try {
      return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
    } catch {
      return false;
    }
  }

  load(): DemoDatabase {
    if (!this.hasLocalStorage()) {
      if (!this.memoryFallback) {
        this.memoryFallback = createSeedDatabase();
      }
      return structuredClone(this.memoryFallback);
    }

    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seed = createSeedDatabase();
        this.save(seed);
        return seed;
      }
      const parsed = JSON.parse(raw) as DemoDatabase;
      if (!parsed || parsed.version !== DEMO_DB_VERSION || !parsed.tenant) {
        const seed = createSeedDatabase();
        this.save(seed);
        return seed;
      }
      return parsed;
    } catch {
      const seed = createSeedDatabase();
      this.save(seed);
      return seed;
    }
  }

  save(db: DemoDatabase): void {
    if (!this.hasLocalStorage()) {
      this.memoryFallback = structuredClone(db);
      return;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  }

  reset(): DemoDatabase {
    const seed = createSeedDatabase();
    this.save(seed);
    return seed;
  }

  getActiveRole(): UserRole {
    if (!this.hasLocalStorage()) {
      return this.roleFallback;
    }
    const stored = window.localStorage.getItem(ROLE_STORAGE_KEY) as UserRole | null;
    if (stored && ['owner', 'operator', 'finance', 'inventory'].includes(stored)) {
      return stored;
    }
    return 'owner';
  }

  setActiveRole(role: UserRole): void {
    this.roleFallback = role;
    if (this.hasLocalStorage()) {
      window.localStorage.setItem(ROLE_STORAGE_KEY, role);
    }
  }
}

export const demoRepository: DataRepository = new LocalStorageRepository();
