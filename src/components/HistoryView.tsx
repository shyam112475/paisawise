import React, { useMemo, useState } from 'react';
import { Filter, Plus, Search, X } from 'lucide-react';
import type { Account, AppSettings, Category, Transaction } from '../types';
import {
  formatCurrency,
  formatGroupDateLabel,
  getMonthPrefix,
  toLocalISODate,
} from '../utils/format';
import { TransactionRow } from './TransactionRow';

interface HistoryViewProps {
  transactions: Transaction[];
  accounts: Account[];
  categories: Category[];
  settings: AppSettings;
  onEditTransaction: (tx: Transaction) => void;
  onAddFirst: () => void;
}

type DateRangePreset = 'all' | 'this_month' | 'last_month' | 'custom';

export const HistoryView: React.FC<HistoryViewProps> = ({
  transactions,
  accounts,
  categories,
  settings,
  onEditTransaction,
  onAddFirst,
}) => {
  const [search, setSearch] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [accountFilter, setAccountFilter] = useState('all');
  const [datePreset, setDatePreset] = useState<DateRangePreset>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const activeFilterCount =
    (categoryFilter !== 'all' ? 1 : 0) +
    (accountFilter !== 'all' ? 1 : 0) +
    (datePreset !== 'all' ? 1 : 0);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const thisMonth = getMonthPrefix();
    const now = new Date();
    const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonth = toLocalISODate(lastMonthDate).slice(0, 7);

    return transactions.filter((tx) => {
      if (categoryFilter !== 'all') {
        if (categoryFilter === 'transfer') {
          if (tx.type !== 'transfer') return false;
        } else if (tx.categoryId !== categoryFilter) {
          return false;
        }
      }

      if (accountFilter !== 'all') {
        if (tx.accountId !== accountFilter && tx.toAccountId !== accountFilter) {
          return false;
        }
      }

      if (datePreset === 'this_month' && !tx.date.startsWith(thisMonth)) {
        return false;
      }
      if (datePreset === 'last_month' && !tx.date.startsWith(lastMonth)) {
        return false;
      }
      if (datePreset === 'custom') {
        if (customFrom && tx.date < customFrom) return false;
        if (customTo && tx.date > customTo) return false;
      }

      if (q) {
        const catName =
          categories.find((c) => c.id === tx.categoryId)?.name.toLowerCase() ?? '';
        const accName =
          accounts.find((a) => a.id === tx.accountId)?.name.toLowerCase() ?? '';
        const toAccName = tx.toAccountId
          ? accounts.find((a) => a.id === tx.toAccountId)?.name.toLowerCase() ?? ''
          : '';
        const hay = `${tx.merchant} ${tx.notes} ${catName} ${accName} ${toAccName} ${tx.amount}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [
    transactions,
    search,
    categoryFilter,
    accountFilter,
    datePreset,
    customFrom,
    customTo,
    categories,
    accounts,
  ]);

  const grouped = useMemo(() => {
    const map = new Map<string, { items: Transaction[]; daySpent: number; dayIncome: number }>();
    for (const tx of filtered) {
      let group = map.get(tx.date);
      if (!group) {
        group = { items: [], daySpent: 0, dayIncome: 0 };
        map.set(tx.date, group);
      }
      group.items.push(tx);
      if (tx.type === 'expense') group.daySpent += tx.amount;
      if (tx.type === 'income') group.dayIncome += tx.amount;
    }
    return Array.from(map.entries());
  }, [filtered]);

  const clearFilters = () => {
    setCategoryFilter('all');
    setAccountFilter('all');
    setDatePreset('all');
    setCustomFrom('');
    setCustomTo('');
    setSearch('');
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
          History
        </h1>
        <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
          {filtered.length} {filtered.length === 1 ? 'entry' : 'entries'}
        </span>
      </div>

      {/* Search + Filter Toggle */}
      <div className="flex items-center gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search merchant, notes, amount..."
            className="w-full min-h-[46px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151A24] pl-10 pr-9 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowFilters((s) => !s)}
          className={`min-h-[46px] px-4 rounded-2xl border flex items-center gap-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
            showFilters || activeFilterCount > 0
              ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151A24] text-slate-700 dark:text-slate-300'
          }`}
        >
          <Filter className="w-4 h-4" />
          <span>Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
        </button>
      </div>

      {/* Filter Panel */}
      {showFilters && (
        <div className="rounded-2xl bg-white dark:bg-[#151A24] border border-slate-200 dark:border-slate-800 p-4 space-y-4 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Category
              </label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14] px-3 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="all">All categories</option>
                <option value="transfer">Transfers</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Account
              </label>
              <select
                value={accountFilter}
                onChange={(e) => setAccountFilter(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14] px-3 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="all">All accounts</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Date range
              </label>
              <select
                value={datePreset}
                onChange={(e) => setDatePreset(e.target.value as DateRangePreset)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14] px-3 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="all">All time</option>
                <option value="this_month">This month</option>
                <option value="last_month">Last month</option>
                <option value="custom">Custom range</option>
              </select>
            </div>
          </div>

          {datePreset === 'custom' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  From
                </label>
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14] px-3 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  To
                </label>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14] px-3 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          )}

          {activeFilterCount > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={clearFilters}
                className="min-h-[36px] px-3 text-xs font-medium text-rose-500 hover:underline"
              >
                Reset filters
              </button>
            </div>
          )}
        </div>
      )}

      {/* Grouped Transactions List */}
      {transactions.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#151A24] border border-slate-200 dark:border-slate-800 px-6 py-14 text-center shadow-sm">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No transactions yet. Tap + to add your first one.
          </p>
          <button
            type="button"
            onClick={onAddFirst}
            className="mt-5 min-h-[44px] inline-flex items-center gap-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-5 py-2.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add transaction</span>
          </button>
        </div>
      ) : grouped.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#151A24] border border-slate-200 dark:border-slate-800 px-6 py-12 text-center shadow-sm">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No matching transactions found.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-3 min-h-[40px] px-4 rounded-xl text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
          >
            Clear search & filters
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map(([dateKey, group]) => (
            <section
              key={dateKey}
              className="rounded-3xl bg-white dark:bg-[#151A24] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm"
            >
              <div className="px-4 py-2.5 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-200/70 dark:border-slate-800/70 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {formatGroupDateLabel(dateKey, settings.dateFormat)}
                </span>
                <div className="flex items-center gap-3 font-mono-num">
                  {group.dayIncome > 0 && (
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                      +{formatCurrency(group.dayIncome, settings.currencySymbol, { decimals: 0 })}
                    </span>
                  )}
                  {group.daySpent > 0 && (
                    <span className="text-rose-600 dark:text-rose-400 font-medium">
                      -{formatCurrency(group.daySpent, settings.currencySymbol, { decimals: 0 })}
                    </span>
                  )}
                </div>
              </div>

              <div>
                {group.items.map((tx) => (
                  <TransactionRow
                    key={tx.id}
                    transaction={tx}
                    categories={categories}
                    accounts={accounts}
                    currencySymbol={settings.currencySymbol}
                    dateFormat={settings.dateFormat}
                    onSelect={onEditTransaction}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
