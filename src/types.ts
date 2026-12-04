export type TransactionType = 'expense' | 'income' | 'transfer';

export type AccountKind = 'wallet' | 'bank' | 'cash' | 'other';

export interface Account {
  id: string;
  name: string;
  kind: AccountKind;
  openingBalance: number;
  isDefault?: boolean;
  createdAt: string;
}

export type CategoryIconKey =
  | 'utensils'
  | 'car'
  | 'receipt'
  | 'shopping-bag'
  | 'smartphone'
  | 'heart-pulse'
  | 'home'
  | 'film'
  | 'shopping-cart'
  | 'briefcase'
  | 'gift'
  | 'rotate-ccw'
  | 'sparkles'
  | 'globe'
  | 'help-circle'
  | 'tag';

export interface Category {
  id: string;
  name: string;
  type: 'expense' | 'income' | 'both';
  icon: CategoryIconKey;
  color: string;
  isCustom?: boolean;
}

export interface MerchantRule {
  id: string;
  keyword: string;
  categoryId: string;
  order?: number;
  createdAt?: string;
}

export type TransactionSource =
  | 'manual'
  | 'paytm_csv'
  | 'paytm_pdf'
  | 'paytm_text'
  | 'paytm_sms';

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  categoryId: string;
  accountId: string;
  toAccountId?: string;
  date: string; // YYYY-MM-DD
  merchant: string;
  notes: string;
  source?: TransactionSource;
  importFingerprint?: string;
  createdAt: string;
}

export interface MonthlyBudget {
  overallLimit: number;
  categoryLimits: Record<string, number>;
}

export type DateFormatOption = 'dd-MM-yyyy' | 'dd MMM yyyy' | 'yyyy-MM-dd';

export type PersistentStorageStatus = 'checking' | 'granted' | 'not-granted' | 'unsupported';

export interface AppSettings {
  theme: 'dark' | 'light';
  currencySymbol: string;
  dateFormat: DateFormatOption;
  reminderEnabled: boolean;
  reminderTime: string;
  privacyNoticeDismissed: boolean;
  lastReminderDate?: string;
  autoBackupEnabled: boolean;
  lastBackupAt?: string;
}

export interface AppData {
  version: number;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  merchantRules: MerchantRule[];
  merchantRulesInitialized?: boolean;
  budget: MonthlyBudget;
  settings: AppSettings;
}

export type TabId = 'home' | 'add' | 'history' | 'reports' | 'settings';

export interface ParsedImportEntry {
  tempId: string;
  date: string;
  amount: number;
  type: 'expense' | 'income';
  description: string;
  categoryId: string;
  needsReview: boolean;
  matchedKeyword?: string;
  accountId: string;
  include: boolean;
  isDuplicate: boolean;
  fingerprint: string;
}

export interface ParsedSMSResult {
  amount: number | null;
  type: 'expense' | 'income';
  merchant: string;
  date: string;
  accountId?: string;
  categoryId?: string;
  rawText: string;
}
