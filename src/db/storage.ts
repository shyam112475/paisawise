import type { Account, AppData, Category, PersistentStorageStatus, Transaction } from '../types';

const DB_NAME = 'paisawise_db';
const DB_VERSION = 1;
const STORE_NAME = 'app_state';
const ROOT_KEY = 'root';

// Legacy localStorage keys only checked for one-time migration into IndexedDB, then removed
const LEGACY_LS_KEY = 'paisawise_data_v1';
const LEGACY_LS_THEME_KEY = 'paisawise_theme';

export const DEFAULT_ACCOUNTS: Account[] = [
  {
    id: 'acc_paytm',
    name: 'Paytm Wallet',
    kind: 'wallet',
    openingBalance: 0,
    isDefault: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'acc_bank',
    name: 'Bank',
    kind: 'bank',
    openingBalance: 0,
    isDefault: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'acc_cash',
    name: 'Cash',
    kind: 'cash',
    openingBalance: 0,
    isDefault: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat_food', name: 'Food', type: 'expense', icon: 'utensils', color: '#F59E0B' },
  { id: 'cat_travel', name: 'Travel', type: 'expense', icon: 'car', color: '#3B82F6' },
  { id: 'cat_bills', name: 'Bills', type: 'expense', icon: 'receipt', color: '#8B5CF6' },
  { id: 'cat_shopping', name: 'Shopping', type: 'expense', icon: 'shopping-bag', color: '#EC4899' },
  { id: 'cat_recharge', name: 'Recharge', type: 'expense', icon: 'smartphone', color: '#06B6D4' },
  { id: 'cat_health', name: 'Health', type: 'expense', icon: 'heart-pulse', color: '#EF4444' },
  { id: 'cat_rent', name: 'Rent', type: 'expense', icon: 'home', color: '#6366F1' },
  { id: 'cat_entertainment', name: 'Entertainment', type: 'expense', icon: 'film', color: '#A855F7' },
  { id: 'cat_groceries', name: 'Groceries', type: 'expense', icon: 'shopping-cart', color: '#10B981' },
  { id: 'cat_other', name: 'Other', type: 'both', icon: 'tag', color: '#64748B' },
  { id: 'cat_salary', name: 'Salary', type: 'income', icon: 'briefcase', color: '#10B981' },
  { id: 'cat_refund', name: 'Refund', type: 'income', icon: 'rotate-ccw', color: '#14B8A6' },
  { id: 'cat_cashback', name: 'Cashback', type: 'income', icon: 'sparkles', color: '#22C55E' },
  { id: 'cat_gift', name: 'Gift', type: 'income', icon: 'gift', color: '#84CC16' },
];

export function createInitialAppData(): AppData {
  return {
    version: 1,
    accounts: DEFAULT_ACCOUNTS.map((a) => ({ ...a })),
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    transactions: [],
    budget: {
      overallLimit: 0,
      categoryLimits: {},
    },
    settings: {
      theme: 'light',
      currencySymbol: '₹',
      dateFormat: 'dd-MM-yyyy',
      reminderEnabled: false,
      reminderTime: '21:00',
      privacyNoticeDismissed: false,
      autoBackupEnabled: false,
    },
  };
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'));
  });
}

export async function loadAppData(): Promise<AppData> {
  const db = await openDB();
  try {
    const result = await new Promise<AppData | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(ROOT_KEY);
      req.onsuccess = () => resolve(req.result as AppData | undefined);
      req.onerror = () => reject(req.error);
    });

    if (result && Array.isArray(result.accounts)) {
      // Clean up any legacy localStorage keys if still present
      cleanupLegacyLocalStorage();
      return normalizeAppData(result);
    }

    // One-time migration if user had data in legacy localStorage from an earlier version
    const migrated = readLegacyLocalStorage();
    if (migrated) {
      const normalized = normalizeAppData(migrated);
      await saveAppData(normalized);
      cleanupLegacyLocalStorage();
      return normalized;
    }

    return createInitialAppData();
  } finally {
    db.close();
  }
}

export async function saveAppData(data: AppData): Promise<void> {
  const db = await openDB();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(data, ROOT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? req.error ?? new Error('IndexedDB write failed'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write aborted'));
    });
  } finally {
    db.close();
  }
}

function readLegacyLocalStorage(): Partial<AppData> | null {
  try {
    const raw = window.localStorage.getItem(LEGACY_LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppData>;
    return parsed && Array.isArray(parsed.accounts) ? parsed : null;
  } catch {
    return null;
  }
}

function cleanupLegacyLocalStorage() {
  try {
    window.localStorage.removeItem(LEGACY_LS_KEY);
    window.localStorage.removeItem(LEGACY_LS_THEME_KEY);
  } catch {
    // Ignore
  }
}

export async function requestPersistentStorage(): Promise<PersistentStorageStatus> {
  if (typeof navigator === 'undefined' || !navigator.storage) {
    return 'unsupported';
  }
  try {
    if (typeof navigator.storage.persisted === 'function') {
      const already = await navigator.storage.persisted();
      if (already) return 'granted';
    }
    if (typeof navigator.storage.persist === 'function') {
      const granted = await navigator.storage.persist();
      return granted ? 'granted' : 'not-granted';
    }
    return 'unsupported';
  } catch {
    return 'not-granted';
  }
}

export async function checkPersistentStorage(): Promise<PersistentStorageStatus> {
  if (typeof navigator === 'undefined' || !navigator.storage || typeof navigator.storage.persisted !== 'function') {
    return 'unsupported';
  }
  try {
    const persisted = await navigator.storage.persisted();
    return persisted ? 'granted' : 'not-granted';
  } catch {
    return 'not-granted';
  }
}

export function normalizeAppData(raw: Partial<AppData>): AppData {
  const defaults = createInitialAppData();
  return {
    version: 1,
    accounts: Array.isArray(raw.accounts) && raw.accounts.length > 0 ? raw.accounts : defaults.accounts,
    categories: Array.isArray(raw.categories) && raw.categories.length > 0 ? raw.categories : defaults.categories,
    transactions: Array.isArray(raw.transactions) ? raw.transactions : [],
    budget: {
      overallLimit: typeof raw.budget?.overallLimit === 'number' ? raw.budget.overallLimit : 0,
      categoryLimits: raw.budget?.categoryLimits && typeof raw.budget.categoryLimits === 'object'
        ? raw.budget.categoryLimits
        : {},
    },
    settings: {
      theme: raw.settings?.theme === 'dark' ? 'dark' : 'light',
      currencySymbol: typeof raw.settings?.currencySymbol === 'string' && raw.settings.currencySymbol.trim()
        ? raw.settings.currencySymbol.trim().slice(0, 4)
        : '₹',
      dateFormat:
        raw.settings?.dateFormat === 'dd MMM yyyy' || raw.settings?.dateFormat === 'yyyy-MM-dd'
          ? raw.settings.dateFormat
          : 'dd-MM-yyyy',
      reminderEnabled: Boolean(raw.settings?.reminderEnabled),
      reminderTime: typeof raw.settings?.reminderTime === 'string' && /^\d{2}:\d{2}$/.test(raw.settings.reminderTime)
        ? raw.settings.reminderTime
        : '21:00',
      privacyNoticeDismissed: Boolean(raw.settings?.privacyNoticeDismissed),
      lastReminderDate: raw.settings?.lastReminderDate,
      autoBackupEnabled: Boolean(raw.settings?.autoBackupEnabled),
      lastBackupAt: typeof raw.settings?.lastBackupAt === 'string' ? raw.settings.lastBackupAt : undefined,
    },
  };
}

export function computeAccountBalances(
  accounts: Account[],
  transactions: Transaction[]
): Record<string, number> {
  const balances: Record<string, number> = {};
  for (const acc of accounts) {
    balances[acc.id] = Number(acc.openingBalance) || 0;
  }

  for (const tx of transactions) {
    const amt = Number(tx.amount) || 0;
    if (tx.type === 'expense') {
      if (balances[tx.accountId] !== undefined) {
        balances[tx.accountId] -= amt;
      }
    } else if (tx.type === 'income') {
      if (balances[tx.accountId] !== undefined) {
        balances[tx.accountId] += amt;
      }
    } else if (tx.type === 'transfer') {
      if (balances[tx.accountId] !== undefined) {
        balances[tx.accountId] -= amt;
      }
      if (tx.toAccountId && balances[tx.toAccountId] !== undefined) {
        balances[tx.toAccountId] += amt;
      }
    }
  }

  return balances;
}

export function sortTransactionsDesc(transactions: Transaction[]): Transaction[] {
  return [...transactions].sort((a, b) => {
    if (a.date !== b.date) {
      return a.date < b.date ? 1 : -1;
    }
    return a.createdAt < b.createdAt ? 1 : -1;
  });
}
