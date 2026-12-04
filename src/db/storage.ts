import type { Account, AppData, Category, Transaction } from '../types';

const DB_NAME = 'paisawise_db';
const DB_VERSION = 1;
const STORE_NAME = 'app_state';
const ROOT_KEY = 'root';
const LS_FALLBACK_KEY = 'paisawise_data_v1';
const LS_THEME_KEY = 'paisawise_theme';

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
    },
  };
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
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
  try {
    const db = await openDB();
    const result = await new Promise<AppData | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(ROOT_KEY);
      req.onsuccess = () => resolve(req.result as AppData | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();

    if (result && Array.isArray(result.accounts)) {
      return normalizeAppData(result);
    }
  } catch {
    // Fallback to localStorage below
  }

  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppData;
      if (parsed && Array.isArray(parsed.accounts)) {
        return normalizeAppData(parsed);
      }
    }
  } catch {
    // Ignore parse error
  }

  return createInitialAppData();
}

export async function saveAppData(data: AppData): Promise<void> {
  try {
    localStorage.setItem(LS_THEME_KEY, data.settings.theme);
  } catch {
    // Ignore storage quota error
  }

  try {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota error
  }

  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(data, ROOT_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    // Fallback already saved in localStorage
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
