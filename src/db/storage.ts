import type {
  Account,
  AppData,
  Category,
  MerchantRule,
  PersistentStorageStatus,
  Transaction,
} from '../types';

const DB_NAME = 'paisawise_db';
const DB_VERSION = 2;
const STORE_NAME = 'app_state';
const MERCHANT_RULES_STORE = 'merchant_rules';
const ROOT_KEY = 'root';

// Legacy localStorage keys only checked for one-time migration into IndexedDB, then removed
const LEGACY_LS_KEY = 'paisawise_data_v1';
const LEGACY_LS_THEME_KEY = 'paisawise_theme';

export const UNCLEAR_CATEGORY_ID = 'cat_unclear';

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
  { id: 'cat_digital', name: 'Digital', type: 'expense', icon: 'globe', color: '#0EA5E9' },
  { id: 'cat_health', name: 'Health', type: 'expense', icon: 'heart-pulse', color: '#EF4444' },
  { id: 'cat_rent', name: 'Rent', type: 'expense', icon: 'home', color: '#6366F1' },
  { id: 'cat_entertainment', name: 'Entertainment', type: 'expense', icon: 'film', color: '#A855F7' },
  { id: 'cat_groceries', name: 'Groceries', type: 'expense', icon: 'shopping-cart', color: '#10B981' },
  { id: UNCLEAR_CATEGORY_ID, name: 'Unclear', type: 'both', icon: 'help-circle', color: '#94A3B8' },
  { id: 'cat_other', name: 'Other', type: 'both', icon: 'tag', color: '#64748B' },
  { id: 'cat_salary', name: 'Salary', type: 'income', icon: 'briefcase', color: '#10B981' },
  { id: 'cat_refund', name: 'Refund', type: 'income', icon: 'rotate-ccw', color: '#14B8A6' },
  { id: 'cat_cashback', name: 'Cashback', type: 'income', icon: 'sparkles', color: '#22C55E' },
  { id: 'cat_gift', name: 'Gift', type: 'income', icon: 'gift', color: '#84CC16' },
];

const DEFAULT_RULE_GROUPS: { categoryId: string; keywords: string[] }[] = [
  {
    categoryId: 'cat_shopping',
    keywords: ['Flipkart', 'Ekart', 'Shadowfax', 'Zudio', 'Amazon', 'Myntra'],
  },
  {
    categoryId: 'cat_food',
    keywords: [
      'Idly',
      'Tea',
      'Tea Stall',
      'Cafe',
      'Chowrasta',
      'Janatha',
      'Pan',
      'Restaurant',
      'Swiggy',
      'Zomato',
    ],
  },
  {
    categoryId: 'cat_groceries',
    keywords: ['Blinkit', 'Zepto', 'Instamart', 'BigBasket', 'DMart'],
  },
  {
    categoryId: 'cat_rent',
    keywords: ['PG', 'Rent', 'Accommodation'],
  },
  {
    categoryId: 'cat_recharge',
    keywords: ['Recharge', 'Jio', 'Airtel', 'Vi'],
  },
  {
    categoryId: 'cat_digital',
    keywords: ['Google', 'Apple', 'Netflix', 'Spotify', 'YouTube'],
  },
  {
    categoryId: 'cat_health',
    keywords: ['Medical', 'Pharmacy', 'Apollo', 'Medplus'],
  },
];

export function createDefaultMerchantRules(): MerchantRule[] {
  const rules: MerchantRule[] = [];
  let order = 0;
  for (const group of DEFAULT_RULE_GROUPS) {
    for (const keyword of group.keywords) {
      rules.push({
        id: `rule_default_${order + 1}`,
        keyword,
        categoryId: group.categoryId,
        order,
        createdAt: '2026-01-01T00:00:00.000Z',
      });
      order++;
    }
  }
  return rules;
}

export function createInitialAppData(): AppData {
  return {
    version: 2,
    accounts: DEFAULT_ACCOUNTS.map((a) => ({ ...a })),
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    transactions: [],
    merchantRules: createDefaultMerchantRules(),
    merchantRulesInitialized: true,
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
      if (!db.objectStoreNames.contains(MERCHANT_RULES_STORE)) {
        db.createObjectStore(MERCHANT_RULES_STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'));
  });
}

export async function loadAppData(): Promise<AppData> {
  const db = await openDB();
  try {
    const [result, storedRules] = await Promise.all([
      new Promise<AppData | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(ROOT_KEY);
        req.onsuccess = () => resolve(req.result as AppData | undefined);
        req.onerror = () => reject(req.error);
      }),
      new Promise<MerchantRule[]>((resolve, reject) => {
        if (!db.objectStoreNames.contains(MERCHANT_RULES_STORE)) {
          resolve([]);
          return;
        }
        const tx = db.transaction(MERCHANT_RULES_STORE, 'readonly');
        const store = tx.objectStore(MERCHANT_RULES_STORE);
        const req = store.getAll();
        req.onsuccess = () => {
          const rows = Array.isArray(req.result) ? (req.result as MerchantRule[]) : [];
          rows.sort((a, b) => (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER));
          resolve(rows);
        };
        req.onerror = () => reject(req.error);
      }),
    ]);

    if (result && Array.isArray(result.accounts)) {
      cleanupLegacyLocalStorage();
      const shouldSeedRules = !result.merchantRulesInitialized && storedRules.length === 0;
      const mergedRaw: Partial<AppData> = {
        ...result,
        merchantRules:
          storedRules.length > 0
            ? storedRules
            : shouldSeedRules
            ? createDefaultMerchantRules()
            : Array.isArray(result.merchantRules)
            ? result.merchantRules
            : [],
        merchantRulesInitialized: true,
      };
      const normalized = normalizeAppData(mergedRaw);
      if (shouldSeedRules) {
        await saveAppData(normalized);
      }
      return normalized;
    }

    // One-time migration if user had data in legacy localStorage from an earlier version
    const migrated = readLegacyLocalStorage();
    if (migrated) {
      const normalized = normalizeAppData({
        ...migrated,
        merchantRules:
          storedRules.length > 0 ? storedRules : createDefaultMerchantRules(),
        merchantRulesInitialized: true,
      });
      await saveAppData(normalized);
      cleanupLegacyLocalStorage();
      return normalized;
    }

    const initial = createInitialAppData();
    if (storedRules.length > 0) {
      initial.merchantRules = storedRules;
    } else {
      await saveAppData(initial);
    }
    return initial;
  } finally {
    db.close();
  }
}

export async function saveAppData(data: AppData): Promise<void> {
  const db = await openDB();
  try {
    const stateToStore: AppData = {
      ...data,
      version: 2,
      merchantRulesInitialized: true,
    };
    const orderedRules = (data.merchantRules ?? []).map((rule, idx) => ({
      ...rule,
      order: idx,
    }));

    await new Promise<void>((resolve, reject) => {
      const storeNames = db.objectStoreNames.contains(MERCHANT_RULES_STORE)
        ? [STORE_NAME, MERCHANT_RULES_STORE]
        : [STORE_NAME];
      const tx = db.transaction(storeNames, 'readwrite');
      const stateStore = tx.objectStore(STORE_NAME);
      stateStore.put(stateToStore, ROOT_KEY);

      if (db.objectStoreNames.contains(MERCHANT_RULES_STORE)) {
        const rulesStore = tx.objectStore(MERCHANT_RULES_STORE);
        rulesStore.clear();
        for (const rule of orderedRules) {
          rulesStore.put(rule);
        }
      }

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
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

function mergeRequiredCategories(existing: Category[]): Category[] {
  const result = [...existing];
  const required = DEFAULT_CATEGORIES.filter(
    (c) => c.id === 'cat_digital' || c.id === UNCLEAR_CATEGORY_ID
  );
  for (const reqCat of required) {
    const exists = result.some(
      (c) => c.id === reqCat.id || c.name.toLowerCase() === reqCat.name.toLowerCase()
    );
    if (!exists) {
      if (reqCat.id === UNCLEAR_CATEGORY_ID) {
        result.push({ ...reqCat });
      } else {
        const otherIdx = result.findIndex((c) => c.id === 'cat_other');
        if (otherIdx >= 0) {
          result.splice(otherIdx, 0, { ...reqCat });
        } else {
          result.push({ ...reqCat });
        }
      }
    }
  }
  return result;
}

export function normalizeAppData(raw: Partial<AppData>): AppData {
  const defaults = createInitialAppData();
  const baseCategories =
    Array.isArray(raw.categories) && raw.categories.length > 0
      ? raw.categories
      : defaults.categories;
  const categories = mergeRequiredCategories(baseCategories);

  const hasRulesArray = Array.isArray(raw.merchantRules);
  const merchantRules = hasRulesArray
    ? raw.merchantRules!
        .filter(
          (r): r is MerchantRule =>
            Boolean(r && typeof r.id === 'string' && typeof r.keyword === 'string' && r.keyword.trim() && typeof r.categoryId === 'string')
        )
        .map((r, idx) => ({
          id: r.id,
          keyword: r.keyword.trim(),
          categoryId: r.categoryId,
          order: typeof r.order === 'number' ? r.order : idx,
          createdAt: r.createdAt,
        }))
    : raw.merchantRulesInitialized
    ? []
    : defaults.merchantRules;

  return {
    version: 2,
    accounts: Array.isArray(raw.accounts) && raw.accounts.length > 0 ? raw.accounts : defaults.accounts,
    categories,
    transactions: Array.isArray(raw.transactions) ? raw.transactions : [],
    merchantRules,
    merchantRulesInitialized: true,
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
