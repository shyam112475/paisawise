import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  ChevronRight,
  Edit3,
  FileSpreadsheet,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Account, AppSettings, Category, MonthlyBudget, Transaction } from '../types';
import {
  formatCurrency,
  getMonthPrefix,
  getTodayISO,
  getWeekStartISO,
  isBackupStale,
} from '../utils/format';
import { AccountIcon } from './Icons';
import { TransactionRow } from './TransactionRow';

interface HomeViewProps {
  accounts: Account[];
  balances: Record<string, number>;
  transactions: Transaction[];
  categories: Category[];
  budget: MonthlyBudget;
  settings: AppSettings;
  onAddClick: (mode?: 'expense' | 'income' | 'transfer') => void;
  onEditTransaction: (tx: Transaction) => void;
  onUpdateOpeningBalance: (accountId: string, newOpeningBalance: number) => void;
  onAddAccount: (name: string, kind: Account['kind'], openingBalance: number) => void;
  onViewAllHistory: () => void;
  onOpenPaytmImport: () => void;
  onOpenBudgets: () => void;
  onDismissPrivacyNotice: () => void;
  onBackupNow: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  accounts,
  balances,
  transactions,
  categories,
  budget,
  settings,
  onAddClick,
  onEditTransaction,
  onUpdateOpeningBalance,
  onAddAccount,
  onViewAllHistory,
  onOpenPaytmImport,
  onOpenBudgets,
  onDismissPrivacyNotice,
  onBackupNow,
}) => {
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [openingInput, setOpeningInput] = useState('');
  const [showNewAccountModal, setShowNewAccountModal] = useState(false);
  const [newAccName, setNewAccName] = useState('');
  const [newAccKind, setNewAccKind] = useState<Account['kind']>('bank');
  const [newAccOpening, setNewAccOpening] = useState('');

  const totalBalance = useMemo(
    () => accounts.reduce((sum, acc) => sum + (balances[acc.id] ?? 0), 0),
    [accounts, balances]
  );

  const stats = useMemo(() => {
    const today = getTodayISO();
    const weekStart = getWeekStartISO();
    const monthPrefix = getMonthPrefix();

    let spentToday = 0;
    let spentWeek = 0;
    let spentMonth = 0;
    let incomeMonth = 0;

    for (const tx of transactions) {
      if (tx.type === 'expense') {
        if (tx.date === today) spentToday += tx.amount;
        if (tx.date >= weekStart && tx.date <= today) spentWeek += tx.amount;
        if (tx.date.startsWith(monthPrefix)) spentMonth += tx.amount;
      } else if (tx.type === 'income' && tx.date.startsWith(monthPrefix)) {
        incomeMonth += tx.amount;
      }
    }

    return { spentToday, spentWeek, spentMonth, incomeMonth };
  }, [transactions]);

  const recentFive = useMemo(() => transactions.slice(0, 5), [transactions]);

  const budgetPct =
    budget.overallLimit > 0
      ? Math.round((stats.spentMonth / budget.overallLimit) * 100)
      : 0;

  const openBalanceEditor = (acc: Account) => {
    setEditingAccount(acc);
    setOpeningInput(acc.openingBalance ? String(acc.openingBalance) : '0');
  };

  const handleSaveOpening = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAccount) return;
    const parsed = Number(openingInput);
    onUpdateOpeningBalance(editingAccount.id, Number.isFinite(parsed) ? parsed : 0);
    setEditingAccount(null);
  };

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAccName.trim()) return;
    const opening = Number(newAccOpening);
    onAddAccount(newAccName.trim(), newAccKind, Number.isFinite(opening) ? opening : 0);
    setNewAccName('');
    setNewAccOpening('');
    setShowNewAccountModal(false);
  };

  return (
    <div className="space-y-6">
      {!settings.privacyNoticeDismissed && (
        <div className="rounded-2xl bg-white dark:bg-[#151A24] border border-slate-200/80 dark:border-slate-800 px-4 py-3.5 flex items-center justify-between gap-3 card-surface">
          <div className="flex items-center gap-3 min-w-0">
            <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0" />
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300">
              Your data stays on this phone. Export a backup regularly.
            </p>
          </div>
          <button
            type="button"
            onClick={onDismissPrivacyNotice}
            className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 transition-colors whitespace-nowrap shrink-0"
          >
            Got it
          </button>
        </div>
      )}

      {isBackupStale(settings.lastBackupAt, 7) && (
        <div
          role="alert"
          className="rounded-2xl bg-amber-50 dark:bg-amber-500/12 border border-amber-200 dark:border-amber-500/30 px-4 py-3.5 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
            <p className="text-xs sm:text-sm font-medium text-amber-900 dark:text-amber-200">
              {settings.lastBackupAt
                ? 'No backup taken in the last 7 days. Download a backup to keep your data safe.'
                : 'No backup saved yet. Download a JSON backup to protect your local data.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onBackupNow}
            className="min-h-[40px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            Backup now
          </button>
        </div>
      )}

      {/* Desktop 2-column / Mobile single-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Total Balance + Accounts + Monthly Budget */}
        <div className="lg:col-span-5 space-y-5">
          {/* Total Balance Card */}
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-3xl bg-gradient-to-br from-white via-white to-emerald-50/50 dark:from-[#151A24] dark:via-[#151A24] dark:to-emerald-950/15 border border-slate-200/80 dark:border-slate-800 p-6 card-surface"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total balance across {accounts.length} accounts
              </span>
            </div>

            <div
              className={`mt-2 font-mono-num text-3xl sm:text-4xl font-bold tracking-tight ${
                totalBalance >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-500 dark:text-rose-400'
              }`}
            >
              {formatCurrency(totalBalance, settings.currencySymbol)}
            </div>

            <div className="mt-2 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>This month in:</span>
              <span className="font-mono-num font-semibold text-emerald-600 dark:text-emerald-400">
                {formatCurrency(stats.incomeMonth, settings.currencySymbol)}
              </span>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <motion.button
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => onAddClick('transfer')}
                className="min-h-[44px] flex items-center justify-center gap-2 rounded-2xl bg-slate-100/90 dark:bg-slate-800/80 hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-100 text-xs sm:text-sm font-medium px-3 py-2.5 transition-colors whitespace-nowrap"
              >
                <ArrowLeftRight className="w-4 h-4 shrink-0 text-slate-500 dark:text-slate-300" />
                <span>Transfer</span>
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={onOpenPaytmImport}
                className="min-h-[44px] flex items-center justify-center gap-2 rounded-2xl bg-emerald-50 dark:bg-emerald-500/12 hover:bg-emerald-100/80 dark:hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm font-medium px-3 py-2.5 transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span>Import Statement</span>
              </motion.button>
            </div>
          </motion.section>

          {/* Accounts List */}
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-3"
          >
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Accounts
              </h2>
              <button
                type="button"
                onClick={() => setShowNewAccountModal(true)}
                className="min-h-[40px] inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline px-2"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add account</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3">
              {accounts.map((acc) => {
                const bal = balances[acc.id] ?? 0;
                return (
                  <motion.button
                    key={acc.id}
                    whileTap={{ scale: 0.985 }}
                    type="button"
                    onClick={() => openBalanceEditor(acc)}
                    className="w-full min-h-[72px] rounded-2xl bg-white dark:bg-[#151A24] border border-slate-200/80 dark:border-slate-800 p-4 flex items-center justify-between gap-3 text-left hover:border-emerald-300/70 dark:hover:border-slate-700 transition-colors card-surface"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60 flex items-center justify-center text-slate-600 dark:text-slate-200 shrink-0">
                        <AccountIcon kind={acc.kind} className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {acc.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                          <span>Opening {formatCurrency(acc.openingBalance, settings.currencySymbol, { decimals: 0 })}</span>
                          <Edit3 className="w-3 h-3 opacity-70" />
                        </div>
                      </div>
                    </div>

                    <div
                      className={`font-mono-num text-base font-bold shrink-0 ${
                        bal >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-500 dark:text-rose-400'
                      }`}
                    >
                      {formatCurrency(bal, settings.currencySymbol)}
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </motion.section>

          {/* Compact Monthly Budget Strip */}
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-2xl bg-white dark:bg-[#151A24] border border-slate-200/80 dark:border-slate-800 p-4 card-surface"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Monthly budget
              </span>
              <button
                type="button"
                onClick={onOpenBudgets}
                className="min-h-[36px] inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              >
                <span>{budget.overallLimit > 0 ? 'Manage' : 'Set limit'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {budget.overallLimit > 0 ? (
              <div className="mt-3">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                    {formatCurrency(stats.spentMonth, settings.currencySymbol, { decimals: 0 })}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    of {formatCurrency(budget.overallLimit, settings.currencySymbol, { decimals: 0 })} ({budgetPct}%)
                  </span>
                </div>
                <div className="mt-2 h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: Math.min(1, budgetPct / 100) }}
                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                    style={{ transformOrigin: 'left' }}
                    className={`h-full w-full rounded-full ${
                      budgetPct >= 100
                        ? 'bg-rose-500'
                        : budgetPct >= 80
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                    }`}
                  />
                </div>
                {budgetPct >= 100 ? (
                  <div className="mt-2 flex items-center gap-1.5 text-xs font-medium text-rose-500">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Monthly budget exceeded</span>
                  </div>
                ) : budgetPct >= 80 ? (
                  <div className="mt-2 flex items-center gap-1.5 text-xs font-medium text-amber-500">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Approaching monthly limit ({budgetPct}%)</span>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                No limit set yet. Tap Set limit to track monthly spending.
              </p>
            )}
          </motion.section>
        </div>

        {/* Right Column: Quick Stats + Recent 5 Transactions */}
        <div className="lg:col-span-7 space-y-5">
          {/* Quick Spending Stats */}
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
            className="grid grid-cols-3 gap-3"
          >
            <div className="rounded-2xl bg-white dark:bg-[#151A24] border border-slate-200/80 dark:border-slate-800 p-4 card-surface">
              <div className="text-xs text-slate-500 dark:text-slate-400">Spent today</div>
              <div className="mt-1.5 font-mono-num text-sm sm:text-base font-bold text-rose-500 dark:text-rose-400 truncate">
                {formatCurrency(stats.spentToday, settings.currencySymbol, { decimals: 0 })}
              </div>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#151A24] border border-slate-200/80 dark:border-slate-800 p-4 card-surface">
              <div className="text-xs text-slate-500 dark:text-slate-400">This week</div>
              <div className="mt-1.5 font-mono-num text-sm sm:text-base font-bold text-rose-500 dark:text-rose-400 truncate">
                {formatCurrency(stats.spentWeek, settings.currencySymbol, { decimals: 0 })}
              </div>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#151A24] border border-slate-200/80 dark:border-slate-800 p-4 card-surface">
              <div className="text-xs text-slate-500 dark:text-slate-400">This month</div>
              <div className="mt-1.5 font-mono-num text-sm sm:text-base font-bold text-rose-500 dark:text-rose-400 truncate">
                {formatCurrency(stats.spentMonth, settings.currencySymbol, { decimals: 0 })}
              </div>
            </div>
          </motion.section>

          {/* Last 5 Transactions */}
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-3xl bg-white dark:bg-[#151A24] border border-slate-200/80 dark:border-slate-800 overflow-hidden card-surface"
          >
            <div className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800/70 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Recent activity
              </h2>
              {transactions.length > 0 && (
                <button
                  type="button"
                  onClick={onViewAllHistory}
                  className="min-h-[36px] inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  <span>See all</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {recentFive.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No expenses yet. Tap + to add your first one.
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  You can also tap any account card to set its opening balance.
                </p>
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  onClick={() => onAddClick('expense')}
                  className="mt-5 min-h-[44px] inline-flex items-center gap-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-5 py-2.5 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add first transaction</span>
                </motion.button>
              </div>
            ) : (
              <div>
                {recentFive.map((tx) => (
                  <TransactionRow
                    key={tx.id}
                    transaction={tx}
                    categories={categories}
                    accounts={accounts}
                    currencySymbol={settings.currencySymbol}
                    dateFormat={settings.dateFormat}
                    showDate
                    onSelect={onEditTransaction}
                  />
                ))}
              </div>
            )}
          </motion.section>
        </div>
      </div>

      {/* Opening Balance Modal */}
      <AnimatePresence>
        {editingAccount && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/35 dark:bg-black/60 backdrop-blur-sm p-4"
          >
            <motion.form
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              onSubmit={handleSaveOpening}
              className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#151A24] border border-slate-200/80 dark:border-slate-800 p-6 shadow-xl"
            >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editingAccount.name} opening balance
              </h3>
              <button
                type="button"
                onClick={() => setEditingAccount(null)}
                aria-label="Close"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Set the starting balance before your logged transactions.
            </p>
            <div className="mt-4">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Opening balance ({settings.currencySymbol})
              </label>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                autoFocus
                value={openingInput}
                onChange={(e) => setOpeningInput(e.target.value)}
                className="w-full min-h-[48px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14] px-4 text-lg font-mono-num font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setEditingAccount(null)}
                className="flex-1 min-h-[44px] rounded-2xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
              >
                Save balance
              </button>
            </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Custom Account Modal */}
      <AnimatePresence>
        {showNewAccountModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/35 dark:bg-black/60 backdrop-blur-sm p-4"
          >
            <motion.form
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              onSubmit={handleCreateAccount}
              className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#151A24] border border-slate-200/80 dark:border-slate-800 p-6 shadow-xl"
            >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Add account
              </h3>
              <button
                type="button"
                onClick={() => setShowNewAccountModal(false)}
                aria-label="Close"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Account name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. HDFC Savings, PhonePe"
                  value={newAccName}
                  onChange={(e) => setNewAccName(e.target.value)}
                  className="w-full min-h-[46px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14] px-4 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Account type
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {(['bank', 'wallet', 'cash', 'other'] as Account['kind'][]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setNewAccKind(k)}
                      className={`min-h-[44px] rounded-xl text-xs font-medium capitalize flex flex-col items-center justify-center gap-1 border transition-colors ${
                        newAccKind === k
                          ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <AccountIcon kind={k} className="w-4 h-4" />
                      <span>{k}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Opening balance ({settings.currencySymbol})
                </label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="0"
                  value={newAccOpening}
                  onChange={(e) => setNewAccOpening(e.target.value)}
                  className="w-full min-h-[46px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14] px-4 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setShowNewAccountModal(false)}
                className="flex-1 min-h-[44px] rounded-2xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
              >
                Add account
              </button>
            </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
