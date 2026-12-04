import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Clock,
  Home,
  Plus,
  PlusCircle,
  Settings as SettingsIcon,
  WifiOff,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  computeAccountBalances,
  createDefaultMerchantRules,
  createInitialAppData,
  loadAppData,
  requestPersistentStorage,
  saveAppData,
  sortTransactionsDesc,
} from './db/storage';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useReminder } from './hooks/useReminder';
import type {
  Account,
  AppData,
  AppSettings,
  Category,
  MerchantRule,
  MonthlyBudget,
  ParsedImportEntry,
  ParsedSMSResult,
  PersistentStorageStatus,
  TabId,
  Transaction,
  TransactionSource,
  TransactionType,
} from './types';
import { triggerJsonBackupDownload } from './utils/backup';
import { generateId, getTodayISO, toLocalISODate } from './utils/format';
import { AddTransactionView } from './components/AddTransactionView';
import { HistoryView } from './components/HistoryView';
import { HomeView } from './components/HomeView';
import { PaytmImportModal } from './components/PaytmImportModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';

const NAV_ITEMS: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'add', label: 'Add', icon: PlusCircle },
  { id: 'history', label: 'History', icon: Clock },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

export default function App() {
  const [data, setData] = useState<AppData>(() => createInitialAppData());
  const [loaded, setLoaded] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [reportsSubTab, setReportsSubTab] = useState<'overview' | 'budgets'>('overview');
  const [addInitialMode, setAddInitialMode] = useState<TransactionType>('expense');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [prefilledSMS, setPrefilledSMS] = useState<ParsedSMSResult | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [inAppReminderVisible, setInAppReminderVisible] = useState(false);
  const [persistentStatus, setPersistentStatus] =
    useState<PersistentStorageStatus>('checking');
  const pendingAutoBackupRef = useRef(false);

  const isOnline = useOnlineStatus();

  useEffect(() => {
    let active = true;

    requestPersistentStorage().then((status) => {
      if (active) setPersistentStatus(status);
    });

    loadAppData().then((stored) => {
      if (!active) return;
      let nextData: AppData = {
        ...stored,
        transactions: sortTransactionsDesc(stored.transactions),
      };

      // Auto backup at least once per day on app open when enabled
      if (nextData.settings.autoBackupEnabled) {
        const lastDate = nextData.settings.lastBackupAt
          ? toLocalISODate(new Date(nextData.settings.lastBackupAt))
          : null;
        if (lastDate !== getTodayISO()) {
          const backupTs = triggerJsonBackupDownload(nextData);
          nextData = {
            ...nextData,
            settings: {
              ...nextData.settings,
              lastBackupAt: backupTs,
            },
          };
        }
      }

      setData(nextData);
      setLoaded(true);
    });

    return () => {
      active = false;
    };
  }, []);

  // Sync theme class & theme-color meta tag
  useEffect(() => {
    const isDark = data.settings.theme === 'dark';
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#0B0E14' : '#F8FAFC');
    }
  }, [data.settings.theme]);

  // Persist changes to IndexedDB once initial load finishes
  useEffect(() => {
    if (!loaded) return;
    let cancelled = false;

    saveAppData(data).then(() => {
      if (cancelled) return;
      if (pendingAutoBackupRef.current) {
        pendingAutoBackupRef.current = false;
        if (data.settings.autoBackupEnabled) {
          const ts = triggerJsonBackupDownload(data);
          setData((prev) => ({
            ...prev,
            settings: { ...prev.settings, lastBackupAt: ts },
          }));
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [data, loaded]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 2400);
    return () => window.clearTimeout(t);
  }, [toast]);

  const handleMarkReminderSent = useCallback((today: string) => {
    setData((prev) => ({
      ...prev,
      settings: { ...prev.settings, lastReminderDate: today },
    }));
  }, []);

  const handleTriggerInAppReminder = useCallback(() => {
    setInAppReminderVisible(true);
  }, []);

  useReminder(data.settings, handleTriggerInAppReminder, handleMarkReminderSent);

  const balances = useMemo(
    () => computeAccountBalances(data.accounts, data.transactions),
    [data.accounts, data.transactions]
  );

  const openAddTab = (mode: TransactionType = 'expense') => {
    setEditingTx(null);
    setAddInitialMode(mode);
    setActiveTab('add');
  };

  const handleEditTransaction = (tx: Transaction) => {
    setEditingTx(tx);
    setActiveTab('add');
  };

  const handleSaveTransaction = (
    txInput: Omit<Transaction, 'id' | 'createdAt'>,
    existingId?: string
  ) => {
    if (data.settings.autoBackupEnabled) {
      pendingAutoBackupRef.current = true;
    }
    setData((prev) => {
      let nextTransactions: Transaction[];
      if (existingId) {
        nextTransactions = prev.transactions.map((t) =>
          t.id === existingId ? { ...t, ...txInput } : t
        );
      } else {
        const created: Transaction = {
          ...txInput,
          id: generateId('tx'),
          createdAt: new Date().toISOString(),
        };
        nextTransactions = [created, ...prev.transactions];
      }
      return {
        ...prev,
        transactions: sortTransactionsDesc(nextTransactions),
      };
    });

    const wasEdit = Boolean(existingId);
    setEditingTx(null);
    setActiveTab('home');
    showToast(wasEdit ? 'Transaction updated.' : 'Transaction saved.');
  };

  const handleDeleteTransaction = (id: string) => {
    if (data.settings.autoBackupEnabled) {
      pendingAutoBackupRef.current = true;
    }
    setData((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== id),
    }));
    setEditingTx(null);
    setActiveTab('history');
    showToast('Transaction deleted.');
  };

  const handleUpdateOpeningBalance = (accountId: string, newOpeningBalance: number) => {
    if (data.settings.autoBackupEnabled) {
      pendingAutoBackupRef.current = true;
    }
    setData((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) =>
        a.id === accountId ? { ...a, openingBalance: newOpeningBalance } : a
      ),
    }));
    showToast('Opening balance updated.');
  };

  const handleAddAccount = (
    name: string,
    kind: Account['kind'],
    openingBalance: number
  ) => {
    if (data.settings.autoBackupEnabled) {
      pendingAutoBackupRef.current = true;
    }
    const newAcc: Account = {
      id: generateId('acc'),
      name,
      kind,
      openingBalance,
      createdAt: new Date().toISOString(),
    };
    setData((prev) => ({
      ...prev,
      accounts: [...prev.accounts, newAcc],
    }));
    showToast(`${name} added.`);
  };

  const handleDeleteAccount = (accountId: string) => {
    if (data.settings.autoBackupEnabled) {
      pendingAutoBackupRef.current = true;
    }
    setData((prev) => ({
      ...prev,
      accounts: prev.accounts.filter((a) => a.id !== accountId),
    }));
    showToast('Account removed.');
  };

  const handleAddCategory = (name: string, type: 'expense' | 'income'): Category => {
    if (data.settings.autoBackupEnabled) {
      pendingAutoBackupRef.current = true;
    }
    const palette = ['#F59E0B', '#3B82F6', '#8B5CF6', '#EC4899', '#10B981', '#06B6D4'];
    const color = palette[data.categories.length % palette.length];
    const created: Category = {
      id: generateId('cat'),
      name,
      type,
      icon: 'tag',
      color,
      isCustom: true,
    };
    setData((prev) => ({
      ...prev,
      categories: [...prev.categories, created],
    }));
    return created;
  };

  const handleUpdateBudget = (budget: MonthlyBudget) => {
    if (data.settings.autoBackupEnabled) {
      pendingAutoBackupRef.current = true;
    }
    setData((prev) => ({ ...prev, budget }));
    showToast('Monthly budget saved.');
  };

  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    setData((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const handleManualJsonBackup = () => {
    const ts = triggerJsonBackupDownload(data);
    setData((prev) => ({
      ...prev,
      settings: { ...prev.settings, lastBackupAt: ts },
    }));
    showToast('JSON backup downloaded.');
  };

  const handleRequestPersist = async () => {
    const status = await requestPersistentStorage();
    setPersistentStatus(status);
    showToast(
      status === 'granted'
        ? 'Persistent storage granted.'
        : 'Browser did not grant persistent storage.'
    );
  };

  const handleAddMerchantRule = (keyword: string, categoryId: string) => {
    const cleanKw = keyword.trim();
    if (!cleanKw) return;
    if (data.settings.autoBackupEnabled) {
      pendingAutoBackupRef.current = true;
    }
    setData((prev) => {
      const existing = prev.merchantRules.find(
        (r) => r.keyword.toLowerCase() === cleanKw.toLowerCase()
      );
      if (existing) {
        return {
          ...prev,
          merchantRules: prev.merchantRules.map((r) =>
            r.id === existing.id ? { ...r, keyword: cleanKw, categoryId } : r
          ),
        };
      }
      const created: MerchantRule = {
        id: generateId('rule'),
        keyword: cleanKw,
        categoryId,
        order: prev.merchantRules.length,
        createdAt: new Date().toISOString(),
      };
      return {
        ...prev,
        merchantRules: [...prev.merchantRules, created],
      };
    });
    showToast(`Rule saved for "${cleanKw}".`);
  };

  const handleUpdateMerchantRule = (
    id: string,
    keyword: string,
    categoryId: string
  ) => {
    const cleanKw = keyword.trim();
    if (!cleanKw) return;
    if (data.settings.autoBackupEnabled) {
      pendingAutoBackupRef.current = true;
    }
    setData((prev) => ({
      ...prev,
      merchantRules: prev.merchantRules.map((r) =>
        r.id === id ? { ...r, keyword: cleanKw, categoryId } : r
      ),
    }));
    showToast('Merchant rule updated.');
  };

  const handleDeleteMerchantRule = (id: string) => {
    if (data.settings.autoBackupEnabled) {
      pendingAutoBackupRef.current = true;
    }
    setData((prev) => ({
      ...prev,
      merchantRules: prev.merchantRules.filter((r) => r.id !== id),
    }));
    showToast('Merchant rule deleted.');
  };

  const handleResetMerchantRules = () => {
    if (data.settings.autoBackupEnabled) {
      pendingAutoBackupRef.current = true;
    }
    setData((prev) => ({
      ...prev,
      merchantRules: createDefaultMerchantRules(),
      merchantRulesInitialized: true,
    }));
    showToast('Default merchant rules restored.');
  };

  const handleConfirmImport = (
    entries: ParsedImportEntry[],
    source: TransactionSource
  ) => {
    if (data.settings.autoBackupEnabled) {
      pendingAutoBackupRef.current = true;
    }
    const now = new Date().toISOString();
    const newTx: Transaction[] = entries.map((e) => ({
      id: generateId('tx'),
      type: e.type,
      amount: e.amount,
      categoryId: e.categoryId,
      accountId: e.accountId,
      date: e.date,
      merchant: e.description,
      notes: 'Imported from statement',
      source,
      importFingerprint: e.fingerprint,
      createdAt: now,
    }));

    setData((prev) => ({
      ...prev,
      transactions: sortTransactionsDesc([...newTx, ...prev.transactions]),
    }));
    setImportModalOpen(false);
    setActiveTab('history');
    showToast(`Imported ${newTx.length} transaction${newTx.length === 1 ? '' : 's'}.`);
  };

  const handleUseSMS = (parsed: ParsedSMSResult) => {
    setImportModalOpen(false);
    setEditingTx(null);
    setPrefilledSMS(parsed);
    setActiveTab('add');
  };

  const handleRestoreBackup = (restored: AppData) => {
    setData({
      ...restored,
      transactions: sortTransactionsDesc(restored.transactions),
    });
    setActiveTab('home');
    showToast('Backup restored.');
  };

  const handleClearAllData = () => {
    const fresh = createInitialAppData();
    setData({
      ...fresh,
      settings: {
        ...fresh.settings,
        theme: data.settings.theme,
      },
    });
    setActiveTab('home');
    showToast('All data cleared.');
  };

  if (!loaded) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B0E14] flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500 dark:text-slate-400">
          Loading Paisawise...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Bar: Clean desktop 3-zone header + compact mobile top bar */}
      <header className="border-b border-slate-200/70 dark:border-slate-800/80 bg-white/85 dark:bg-[#0B0E14]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            Paisawise
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'add') {
                      openAddTab('expense');
                    } else {
                      if (item.id === 'reports') setReportsSubTab('overview');
                      setEditingTx(null);
                      setActiveTab(item.id);
                    }
                  }}
                  className={`relative py-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                  {active && (
                    <motion.span
                      layoutId="desktop-nav-underline"
                      transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                      className="absolute left-0 right-0 -bottom-[1px] h-0.5 rounded-full bg-emerald-500"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton compact />
            </div>
            <button
              type="button"
              onClick={() => openAddTab('expense')}
              className="hidden md:inline-flex items-center gap-1.5 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-4 py-2 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add</span>
            </button>
            <div className="sm:hidden">
              <PWAInstallButton compact />
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 pb-28 md:pb-12">
        {/* Offline indicator */}
        {!isOnline && (
          <div className="mb-4 rounded-2xl bg-amber-500/12 border border-amber-500/30 px-4 py-2.5 flex items-center gap-2 text-xs font-medium text-amber-600 dark:text-amber-300">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>You are offline. All changes are saved on this device.</span>
          </div>
        )}

        {/* In-app daily reminder */}
        {inAppReminderVisible && (
          <div className="mb-4 rounded-2xl bg-emerald-500/12 border border-emerald-500/25 px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-xs sm:text-sm font-medium text-emerald-700 dark:text-emerald-300">
              Daily reminder: Take a moment to log today&apos;s expenses.
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setInAppReminderVisible(false);
                  openAddTab('expense');
                }}
                className="min-h-[36px] px-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
              >
                Log now
              </button>
              <button
                type="button"
                onClick={() => setInAppReminderVisible(false)}
                aria-label="Dismiss reminder"
                className="p-1.5 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeTab === 'home' && (
              <HomeView
                accounts={data.accounts}
                balances={balances}
                transactions={data.transactions}
                categories={data.categories}
                budget={data.budget}
                settings={data.settings}
                onAddClick={(mode) => openAddTab(mode ?? 'expense')}
                onEditTransaction={handleEditTransaction}
                onUpdateOpeningBalance={handleUpdateOpeningBalance}
                onAddAccount={handleAddAccount}
                onViewAllHistory={() => setActiveTab('history')}
                onOpenPaytmImport={() => setImportModalOpen(true)}
                onOpenBudgets={() => {
                  setReportsSubTab('budgets');
                  setActiveTab('reports');
                }}
                onDismissPrivacyNotice={() =>
                  handleUpdateSettings({ privacyNoticeDismissed: true })
                }
                onBackupNow={handleManualJsonBackup}
              />
            )}

            {activeTab === 'add' && (
              <AddTransactionView
                accounts={data.accounts}
                categories={data.categories}
                merchantRules={data.merchantRules}
                settings={data.settings}
                editingTransaction={editingTx}
                initialMode={addInitialMode}
                prefilledSMS={prefilledSMS}
                onClearPrefilledSMS={() => setPrefilledSMS(null)}
                onSave={handleSaveTransaction}
                onDelete={handleDeleteTransaction}
                onAddCategory={handleAddCategory}
                onCancelEdit={() => {
                  setEditingTx(null);
                  setActiveTab('history');
                }}
              />
            )}

            {activeTab === 'history' && (
              <HistoryView
                transactions={data.transactions}
                accounts={data.accounts}
                categories={data.categories}
                settings={data.settings}
                onEditTransaction={handleEditTransaction}
                onAddFirst={() => openAddTab('expense')}
              />
            )}

            {activeTab === 'reports' && (
              <ReportsView
                transactions={data.transactions}
                categories={data.categories}
                budget={data.budget}
                settings={data.settings}
                initialSubTab={reportsSubTab}
                onUpdateBudget={handleUpdateBudget}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsView
                data={data}
                persistentStatus={persistentStatus}
                onRequestPersistentStorage={handleRequestPersist}
                onUpdateSettings={handleUpdateSettings}
                onDeleteAccount={handleDeleteAccount}
                onAddMerchantRule={handleAddMerchantRule}
                onUpdateMerchantRule={handleUpdateMerchantRule}
                onDeleteMerchantRule={handleDeleteMerchantRule}
                onResetMerchantRules={handleResetMerchantRules}
                onExportJSON={handleManualJsonBackup}
                onRestoreBackup={handleRestoreBackup}
                onClearAllData={handleClearAllData}
                onOpenPaytmImport={() => setImportModalOpen(true)}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Mobile Floating "+" Action Button (shown on Home & History) */}
      <AnimatePresence>
        {(activeTab === 'home' || activeTab === 'history') && (
          <motion.button
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.85 }}
            whileTap={{ scale: 0.92 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            type="button"
            onClick={() => openAddTab('expense')}
            aria-label="Add transaction"
            className="md:hidden fixed right-4 bottom-20 z-30 w-14 h-14 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-500/25 flex items-center justify-center"
          >
            <Plus className="w-7 h-7" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Mobile Fixed Bottom Navigation Bar (5 items, <= 15% sticky cap) */}
      <nav
        aria-label="Primary navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0E121A]/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'add') {
                    openAddTab('expense');
                  } else {
                    if (item.id === 'reports') setReportsSubTab('overview');
                    setEditingTx(null);
                    setActiveTab(item.id);
                  }
                }}
                className={`relative min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  active
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-nav-pill"
                    transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    className="absolute top-1.5 w-10 h-7 rounded-xl bg-emerald-50 dark:bg-emerald-500/12 -z-10"
                  />
                )}
                <Icon className="w-5 h-5 shrink-0" />
                <span className="text-[11px] font-medium leading-none whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="fixed top-16 left-1/2 -translate-x-1/2 z-50 rounded-2xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-2.5 text-xs font-semibold shadow-lg whitespace-nowrap"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Paytm & PhonePe Import Modal */}
      <PaytmImportModal
        open={importModalOpen}
        accounts={data.accounts}
        categories={data.categories}
        merchantRules={data.merchantRules}
        existingTransactions={data.transactions}
        settings={data.settings}
        onClose={() => setImportModalOpen(false)}
        onConfirmImport={handleConfirmImport}
        onAddMerchantRule={handleAddMerchantRule}
        onUseSMS={handleUseSMS}
      />
    </div>
  );
}
