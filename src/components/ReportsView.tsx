import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Store,
} from 'lucide-react';
import { motion } from 'motion/react';
import { UNCLEAR_CATEGORY_ID } from '../db/storage';
import type { AppSettings, Category, MonthlyBudget, Transaction } from '../types';
import { formatCurrency, formatMonthLabel, getMonthPrefix } from '../utils/format';
import { CategoryIcon } from './Icons';

interface ReportsViewProps {
  transactions: Transaction[];
  categories: Category[];
  budget: MonthlyBudget;
  settings: AppSettings;
  initialSubTab?: 'overview' | 'budgets';
  onUpdateBudget: (budget: MonthlyBudget) => void;
}

function shiftMonthPrefix(prefix: string, delta: number): string {
  const [y, m] = prefix.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return getMonthPrefix(d);
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  transactions,
  categories,
  budget,
  settings,
  initialSubTab = 'overview',
  onUpdateBudget,
}) => {
  const [subTab, setSubTab] = useState<'overview' | 'budgets'>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const [periodMode, setPeriodMode] = useState<'month' | 'all'>('month');
  const [selectedMonth, setSelectedMonth] = useState(() => getMonthPrefix());
  const [activeSliceId, setActiveSliceId] = useState<string | null>(null);
  const [activeBarMonth, setActiveBarMonth] = useState<string | null>(null);

  // Budget form state
  const [overallInput, setOverallInput] = useState(
    budget.overallLimit > 0 ? String(budget.overallLimit) : ''
  );
  const [catInputs, setCatInputs] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const [k, v] of Object.entries(budget.categoryLimits)) {
      if (v > 0) map[k] = String(v);
    }
    return map;
  });
  const [budgetSavedMsg, setBudgetSavedMsg] = useState(false);

  const periodData = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    let unclearTotal = 0;
    let unclearCount = 0;

    const byCat = new Map<string, { amount: number; count: number }>();
    const byMerchant = new Map<string, { name: string; amount: number; count: number }>();

    const unclearCat = categories.find(
      (c) => c.id === UNCLEAR_CATEGORY_ID || c.name.toLowerCase() === 'unclear'
    );
    const resolvedUnclearId = unclearCat?.id ?? UNCLEAR_CATEGORY_ID;

    for (const tx of transactions) {
      if (periodMode === 'month' && !tx.date.startsWith(selectedMonth)) continue;

      if (tx.type === 'income') {
        totalIn += tx.amount;
      } else if (tx.type === 'expense') {
        const amt = Number(tx.amount) || 0;
        totalOut += amt;

        const catExists = categories.some((c) => c.id === tx.categoryId);
        const catKey = catExists ? tx.categoryId : resolvedUnclearId;

        const prevCat = byCat.get(catKey) ?? { amount: 0, count: 0 };
        byCat.set(catKey, {
          amount: prevCat.amount + amt,
          count: prevCat.count + 1,
        });

        if (catKey === resolvedUnclearId) {
          unclearTotal += amt;
          unclearCount += 1;
        }

        const rawMerchant = tx.merchant?.trim() || 'Unknown merchant';
        const merchantKey = rawMerchant.toLowerCase();
        const prevM = byMerchant.get(merchantKey);
        if (prevM) {
          prevM.amount += amt;
          prevM.count += 1;
        } else {
          byMerchant.set(merchantKey, {
            name: rawMerchant,
            amount: amt,
            count: 1,
          });
        }
      }
    }

    const round2 = (n: number) => Math.round(n * 100) / 100;
    totalIn = round2(totalIn);
    totalOut = round2(totalOut);
    unclearTotal = round2(unclearTotal);

    const breakdown = Array.from(byCat.entries())
      .map(([catId, info]) => {
        const cat = categories.find((c) => c.id === catId);
        const amount = round2(info.amount);
        return {
          catId,
          name: cat?.name ?? 'Unclear',
          icon: cat?.icon ?? 'tag',
          color: cat?.color ?? '#64748B',
          amount,
          count: info.count,
          pct: totalOut > 0 ? (amount / totalOut) * 100 : 0,
        };
      })
      .sort((a, b) => b.amount - a.amount);

    const breakdownSum = round2(breakdown.reduce((sum, item) => sum + item.amount, 0));

    const topMerchants = Array.from(byMerchant.values())
      .map((m) => {
        const amount = round2(m.amount);
        return {
          name: m.name,
          amount,
          count: m.count,
          pct: totalOut > 0 ? (amount / totalOut) * 100 : 0,
        };
      })
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 10);

    return {
      totalIn,
      totalOut,
      savings: round2(totalIn - totalOut),
      breakdown,
      breakdownSum,
      top3: breakdown.slice(0, 3),
      unclearTotal,
      unclearCount,
      unclearPct: totalOut > 0 ? (unclearTotal / totalOut) * 100 : 0,
      topMerchants,
    };
  }, [transactions, periodMode, selectedMonth, categories]);

  // Last 6 months spending bar chart data
  const monthlyBars = useMemo(() => {
    const months: string[] = [];
    for (let i = -5; i <= 0; i++) {
      months.push(shiftMonthPrefix(selectedMonth, i));
    }
    const items = months.map((m) => {
      let spent = 0;
      let income = 0;
      for (const tx of transactions) {
        if (!tx.date.startsWith(m)) continue;
        if (tx.type === 'expense') spent += tx.amount;
        if (tx.type === 'income') income += tx.amount;
      }
      return {
        month: m,
        shortLabel: formatMonthLabel(m).split(' ')[0],
        fullLabel: formatMonthLabel(m),
        spent,
        income,
      };
    });
    const maxVal = Math.max(1, ...items.map((x) => x.spent));
    return { items, maxVal };
  }, [transactions, selectedMonth]);

  // Donut chart segments
  const donutSegments = useMemo(() => {
    const radius = 64;
    const circumference = 2 * Math.PI * radius;
    let cumulative = 0;

    return periodData.breakdown.map((item) => {
      const length =
        periodData.totalOut > 0 ? (item.amount / periodData.totalOut) * circumference : 0;
      const offset = circumference - cumulative;
      cumulative += length;
      return {
        ...item,
        dashArray: `${length} ${circumference - length}`,
        dashOffset: offset,
      };
    });
  }, [periodData]);

  const activeSlice =
    donutSegments.find((s) => s.catId === activeSliceId) ?? donutSegments[0] ?? null;

  // Current month spending for Budgets tab
  const currentMonthPrefix = getMonthPrefix();
  const currentBudgetSpending = useMemo(() => {
    let total = 0;
    const byCat: Record<string, number> = {};
    for (const tx of transactions) {
      if (tx.type === 'expense' && tx.date.startsWith(currentMonthPrefix)) {
        total += tx.amount;
        byCat[tx.categoryId] = (byCat[tx.categoryId] ?? 0) + tx.amount;
      }
    }
    return { total, byCat };
  }, [transactions, currentMonthPrefix]);

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === 'expense' || c.type === 'both'),
    [categories]
  );

  const handleSaveBudgets = (e: React.FormEvent) => {
    e.preventDefault();
    const overall = Math.max(0, Number(overallInput) || 0);
    const catLimits: Record<string, number> = {};
    for (const [id, val] of Object.entries(catInputs)) {
      const num = Number(val);
      if (Number.isFinite(num) && num > 0) {
        catLimits[id] = num;
      }
    }
    onUpdateBudget({ overallLimit: overall, categoryLimits: catLimits });
    setBudgetSavedMsg(true);
    window.setTimeout(() => setBudgetSavedMsg(false), 2000);
  };

  const overallPct =
    budget.overallLimit > 0
      ? Math.round((currentBudgetSpending.total / budget.overallLimit) * 100)
      : 0;

  const periodLabel =
    periodMode === 'all' ? 'all time' : formatMonthLabel(selectedMonth);

  return (
    <div className="space-y-5">
      {/* Top Sub-tab Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
          {subTab === 'overview' ? 'Reports' : 'Monthly budget'}
        </h1>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-[#151A24] border border-slate-200/80 dark:border-slate-800 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setSubTab('overview')}
            className={`min-h-[40px] px-4 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
              subTab === 'overview'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Reports
          </button>
          <button
            type="button"
            onClick={() => setSubTab('budgets')}
            className={`min-h-[40px] px-4 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
              subTab === 'budgets'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Budgets
          </button>
        </div>
      </div>

      {subTab === 'overview' ? (
        <div className="space-y-5">
          {/* Period / Month Picker */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="flex-1 flex items-center justify-between rounded-2xl bg-white dark:bg-[#151A24] border border-slate-200 dark:border-slate-800 px-3 py-1.5 shadow-sm">
              <button
                type="button"
                onClick={() => {
                  setPeriodMode('month');
                  setSelectedMonth((m) => shiftMonthPrefix(m, -1));
                }}
                aria-label="Previous month"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {periodMode === 'all' ? 'All time' : formatMonthLabel(selectedMonth)}
              </span>
              <button
                type="button"
                onClick={() => {
                  setPeriodMode('month');
                  setSelectedMonth((m) => shiftMonthPrefix(m, 1));
                }}
                aria-label="Next month"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-[#151A24] border border-slate-200/80 dark:border-slate-800 shrink-0">
              <button
                type="button"
                onClick={() => setPeriodMode('month')}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                  periodMode === 'month'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setPeriodMode('all')}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                  periodMode === 'all'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                All time
              </button>
            </div>
          </div>

          {/* Month Summary Card */}
          <section className="rounded-3xl bg-white dark:bg-[#151A24] border border-slate-200/80 dark:border-slate-800 p-5 card-surface">
            <div className="grid grid-cols-3 gap-3">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Total in</div>
                <div className="mt-1 font-mono-num text-sm sm:text-lg font-bold text-emerald-600 dark:text-emerald-400 truncate">
                  {formatCurrency(periodData.totalIn, settings.currencySymbol)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Total out (debits)
                </div>
                <div className="mt-1 font-mono-num text-sm sm:text-lg font-bold text-rose-600 dark:text-rose-400 truncate">
                  {formatCurrency(periodData.totalOut, settings.currencySymbol)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Savings</div>
                <div
                  className={`mt-1 font-mono-num text-sm sm:text-lg font-bold truncate ${
                    periodData.savings >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatCurrency(periodData.savings, settings.currencySymbol)}
                </div>
              </div>
            </div>

            {periodData.top3.length > 0 && (
              <div className="mt-5 pt-4 border-t border-slate-200/70 dark:border-slate-800/70">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2.5">
                  Top 3 spending categories
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {periodData.top3.map((item) => (
                    <div
                      key={item.catId}
                      className="flex items-center justify-between rounded-2xl bg-slate-50 dark:bg-slate-800/50 px-3 py-2.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <CategoryIcon
                          icon={item.icon}
                          className="w-4 h-4 shrink-0 text-slate-600 dark:text-slate-300"
                        />
                        <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                          {item.name}
                        </span>
                      </div>
                      <span className="font-mono-num text-xs font-semibold text-slate-900 dark:text-slate-100 shrink-0 ml-2">
                        {item.pct.toFixed(1)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Dedicated Unclear / Person-to-person Total Card */}
          <section
            className={`rounded-3xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              periodData.unclearTotal > 0
                ? 'bg-amber-50/70 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30'
                : 'bg-white dark:bg-[#151A24] border-slate-200/80 dark:border-slate-800 card-surface'
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                  periodData.unclearTotal > 0
                    ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                }`}
              >
                <HelpCircle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Unclear / Person-to-person
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  {periodData.unclearCount === 0
                    ? 'No uncategorized or person-to-person debits in this period.'
                    : `${periodData.unclearCount} transaction${
                        periodData.unclearCount === 1 ? '' : 's'
                      } · ${periodData.unclearPct.toFixed(1)}% of total debits`}
                </p>
              </div>
            </div>

            <div className="text-left sm:text-right shrink-0">
              <div
                className={`font-mono-num text-xl font-bold ${
                  periodData.unclearTotal > 0
                    ? 'text-amber-800 dark:text-amber-300'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {formatCurrency(periodData.unclearTotal, settings.currencySymbol)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Always shown separately
              </div>
            </div>
          </section>

          {/* Category-wise Breakdown (Sorted High to Low, Sum = Total Debits) & Top 10 Merchants */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Category-wise Breakdown Table */}
            <section className="rounded-3xl bg-white dark:bg-[#151A24] border border-slate-200/80 dark:border-slate-800 p-5 card-surface flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Category-wise breakdown
                  </h2>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    High to low
                  </span>
                </div>

                {periodData.breakdown.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    No debits recorded for {periodLabel}.
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    {periodData.breakdown.map((item) => (
                      <div key={item.catId} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: item.color }}
                            />
                            <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                              {item.name}
                            </span>
                            <span className="text-[11px] text-slate-400 shrink-0">
                              ({item.count})
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5 font-mono-num shrink-0">
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              {item.pct.toFixed(1)}%
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {formatCurrency(item.amount, settings.currencySymbol)}
                            </span>
                          </div>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${Math.max(2, Math.min(100, item.pct))}%`,
                              backgroundColor: item.color,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {periodData.breakdown.length > 0 && (
                <div className="mt-5 pt-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs sm:text-sm">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Total debits
                  </span>
                  <div className="flex items-center gap-2.5 font-mono-num">
                    <span className="text-xs text-slate-500 dark:text-slate-400">100.0%</span>
                    <span className="font-bold text-rose-600 dark:text-rose-400">
                      {formatCurrency(periodData.breakdownSum, settings.currencySymbol)}
                    </span>
                  </div>
                </div>
              )}
            </section>

            {/* Merchant-wise Top 10 Spending List */}
            <section className="rounded-3xl bg-white dark:bg-[#151A24] border border-slate-200/80 dark:border-slate-800 p-5 card-surface">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Store className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Top 10 merchants
                  </h2>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  By spend
                </span>
              </div>

              {periodData.topMerchants.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  No merchant spending for {periodLabel}.
                </div>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {periodData.topMerchants.map((merchant, idx) => (
                    <div
                      key={`${merchant.name}-${idx}`}
                      className="rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 px-3.5 py-2.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-5 h-5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-mono-num font-semibold text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                            {merchant.name}
                          </span>
                          <span className="text-[11px] text-slate-400 shrink-0">
                            {merchant.count}x
                          </span>
                        </div>
                        <div className="flex items-center gap-2 font-mono-num shrink-0">
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {merchant.pct.toFixed(1)}%
                          </span>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {formatCurrency(merchant.amount, settings.currencySymbol)}
                          </span>
                        </div>
                      </div>
                      <div className="h-1 w-full rounded-full bg-slate-200/70 dark:bg-slate-700/60 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-rose-500/80"
                          style={{ width: `${Math.max(2, Math.min(100, merchant.pct))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Donut Chart Card */}
            <section className="rounded-3xl bg-white dark:bg-[#151A24] border border-slate-200/80 dark:border-slate-800 p-5 card-surface">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Spending by category
              </h2>

              {periodData.breakdown.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  No expenses recorded for {periodLabel}.
                </div>
              ) : (
                <div className="mt-4 flex flex-col sm:flex-row items-center gap-6">
                  {/* SVG Donut */}
                  <div className="relative w-44 h-44 shrink-0 flex items-center justify-center">
                    <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90">
                      {donutSegments.map((seg) => (
                        <circle
                          key={seg.catId}
                          cx="80"
                          cy="80"
                          r="64"
                          fill="transparent"
                          stroke={seg.color}
                          strokeWidth={activeSlice?.catId === seg.catId ? 22 : 18}
                          strokeDasharray={seg.dashArray}
                          strokeDashoffset={seg.dashOffset}
                          className="cursor-pointer transition-all duration-200"
                          onClick={() => setActiveSliceId(seg.catId)}
                        />
                      ))}
                    </svg>
                    {activeSlice && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-5 pointer-events-none">
                        <span className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-full">
                          {activeSlice.name}
                        </span>
                        <span className="font-mono-num text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                          {Math.round(activeSlice.pct)}%
                        </span>
                        <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                          {formatCurrency(activeSlice.amount, settings.currencySymbol, { decimals: 0 })}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Legend */}
                  <div className="w-full space-y-2 max-h-56 overflow-y-auto pr-1">
                    {periodData.breakdown.map((item) => (
                      <button
                        key={item.catId}
                        type="button"
                        onClick={() => setActiveSliceId(item.catId)}
                        className={`w-full min-h-[38px] flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors ${
                          activeSlice?.catId === item.catId
                            ? 'bg-slate-100 dark:bg-slate-800/80'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                            {item.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 font-mono-num text-xs shrink-0">
                          <span className="text-slate-500 dark:text-slate-400">
                            {item.pct.toFixed(0)}%
                          </span>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {formatCurrency(item.amount, settings.currencySymbol, { decimals: 0 })}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Month-wise Spending Bar Chart */}
            <section className="rounded-3xl bg-white dark:bg-[#151A24] border border-slate-200/80 dark:border-slate-800 p-5 card-surface flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Month-wise spending
                </h2>
                {activeBarMonth && (
                  <span className="text-xs font-mono-num text-slate-600 dark:text-slate-300">
                    {monthlyBars.items.find((b) => b.month === activeBarMonth)?.fullLabel}:{' '}
                    {formatCurrency(
                      monthlyBars.items.find((b) => b.month === activeBarMonth)?.spent ?? 0,
                      settings.currencySymbol,
                      { decimals: 0 }
                    )}
                  </span>
                )}
              </div>

              <div className="mt-6 grid grid-cols-6 gap-2.5 items-end h-44">
                {monthlyBars.items.map((bar, idx) => {
                  const pct = Math.max(4, Math.round((bar.spent / monthlyBars.maxVal) * 100));
                  const isCurrent = bar.month === selectedMonth;
                  return (
                    <button
                      key={bar.month}
                      type="button"
                      onClick={() => setActiveBarMonth(bar.month)}
                      className="h-full flex flex-col items-center justify-end gap-2 group focus:outline-none"
                    >
                      <span className="font-mono-num text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-full">
                        {bar.spent > 0
                          ? formatCurrency(bar.spent, settings.currencySymbol, { decimals: 0 })
                          : '0'}
                      </span>
                      <div className="w-full flex-1 flex items-end">
                        <motion.div
                          initial={{ scaleY: 0 }}
                          animate={{ scaleY: 1 }}
                          transition={{
                            duration: 0.35,
                            delay: idx * 0.04,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                          className={`w-full rounded-t-xl transition-colors ${
                            isCurrent
                              ? 'bg-rose-500'
                              : 'bg-rose-100 dark:bg-slate-700 group-hover:bg-rose-300/80'
                          }`}
                          style={{
                            height: `${bar.spent > 0 ? pct : 4}%`,
                            transformOrigin: 'bottom',
                          }}
                        />
                      </div>
                      <span
                        className={`text-xs ${
                          isCurrent
                            ? 'font-semibold text-slate-900 dark:text-slate-100'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {bar.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      ) : (
        /* Budgets Sub-tab */
        <form onSubmit={handleSaveBudgets} className="space-y-5 max-w-2xl">
          {/* Overall Monthly Budget Card */}
          <section className="rounded-3xl bg-white dark:bg-[#151A24] border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Overall monthly limit
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Spent in {formatMonthLabel(currentMonthPrefix)}:{' '}
                  <span className="font-mono-num font-semibold text-slate-800 dark:text-slate-200">
                    {formatCurrency(currentBudgetSpending.total, settings.currencySymbol, { decimals: 0 })}
                  </span>
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Monthly limit ({settings.currencySymbol})
              </label>
              <input
                type="number"
                min="0"
                step="100"
                inputMode="decimal"
                placeholder="e.g. 25000"
                value={overallInput}
                onChange={(e) => setOverallInput(e.target.value)}
                className="w-full min-h-[48px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14] px-4 text-base font-mono-num font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {budget.overallLimit > 0 && (
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-slate-600 dark:text-slate-400">Progress</span>
                  <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                    {overallPct}%
                  </span>
                </div>
                <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: Math.min(1, overallPct / 100) }}
                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                    style={{ transformOrigin: 'left' }}
                    className={`h-full w-full rounded-full ${
                      overallPct >= 100
                        ? 'bg-rose-500'
                        : overallPct >= 80
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                    }`}
                  />
                </div>
                {overallPct >= 100 ? (
                  <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-rose-500">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>Warning: Monthly limit reached or exceeded ({overallPct}%)</span>
                  </div>
                ) : overallPct >= 80 ? (
                  <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-amber-500">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>Heads up: You have used {overallPct}% of your monthly budget</span>
                  </div>
                ) : null}
              </div>
            )}
          </section>

          {/* Optional Category Limits */}
          <section className="rounded-3xl bg-white dark:bg-[#151A24] border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Category limits (optional)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Leave blank for categories you do not want to cap.
              </p>
            </div>

            <div className="space-y-3">
              {expenseCategories.map((cat) => {
                const spent = currentBudgetSpending.byCat[cat.id] ?? 0;
                const savedLimit = budget.categoryLimits[cat.id] ?? 0;
                const pct = savedLimit > 0 ? Math.round((spent / savedLimit) * 100) : 0;

                return (
                  <div
                    key={cat.id}
                    className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CategoryIcon
                          icon={cat.icon}
                          className="w-4 h-4 shrink-0 text-slate-600 dark:text-slate-300"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {cat.name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                            Spent {formatCurrency(spent, settings.currencySymbol, { decimals: 0 })}
                          </div>
                        </div>
                      </div>

                      <input
                        type="number"
                        min="0"
                        step="100"
                        inputMode="decimal"
                        placeholder="Limit"
                        value={catInputs[cat.id] ?? ''}
                        onChange={(e) =>
                          setCatInputs((prev) => ({ ...prev, [cat.id]: e.target.value }))
                        }
                        className="w-28 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14] px-3 text-right text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>

                    {savedLimit > 0 && (
                      <div>
                        <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <motion.div
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: Math.min(1, pct / 100) }}
                            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                            style={{ transformOrigin: 'left' }}
                            className={`h-full w-full rounded-full ${
                              pct >= 100
                                ? 'bg-rose-500'
                                : pct >= 80
                                ? 'bg-amber-500'
                                : 'bg-emerald-500'
                            }`}
                          />
                        </div>
                        {pct >= 100 ? (
                          <div className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-rose-500">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>Exceeded ({pct}%)</span>
                          </div>
                        ) : pct >= 80 ? (
                          <div className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-amber-500">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>At {pct}% of limit</span>
                          </div>
                        ) : null}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <button
            type="submit"
            className="w-full min-h-[50px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors"
          >
            <Check className="w-4 h-4" />
            <span>{budgetSavedMsg ? 'Budgets saved' : 'Save budgets'}</span>
          </button>
        </form>
      )}
    </div>
  );
};
