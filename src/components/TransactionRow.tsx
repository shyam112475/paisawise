import React from 'react';
import type { Account, Category, DateFormatOption, Transaction } from '../types';
import { formatCurrency, formatDisplayDate } from '../utils/format';
import { AccountIcon, CategoryIcon, TransferIcon } from './Icons';

interface TransactionRowProps {
  transaction: Transaction;
  categories: Category[];
  accounts: Account[];
  currencySymbol: string;
  dateFormat: DateFormatOption;
  showDate?: boolean;
  onSelect: (tx: Transaction) => void;
}

export const TransactionRow: React.FC<TransactionRowProps> = ({
  transaction,
  categories,
  accounts,
  currencySymbol,
  dateFormat,
  showDate = false,
  onSelect,
}) => {
  const category = categories.find((c) => c.id === transaction.categoryId);
  const fromAccount = accounts.find((a) => a.id === transaction.accountId);
  const toAccount = transaction.toAccountId
    ? accounts.find((a) => a.id === transaction.toAccountId)
    : undefined;

  const isTransfer = transaction.type === 'transfer';
  const isIncome = transaction.type === 'income';
  const isExpense = transaction.type === 'expense';

  const primaryTitle = isTransfer
    ? `${fromAccount?.name ?? 'Account'} → ${toAccount?.name ?? 'Account'}`
    : transaction.merchant?.trim() || category?.name || 'Transaction';

  const subtitleParts: string[] = [];
  if (isTransfer) {
    subtitleParts.push('Transfer');
  } else {
    if (category) subtitleParts.push(category.name);
    if (fromAccount) subtitleParts.push(fromAccount.name);
  }
  if (showDate) {
    subtitleParts.push(formatDisplayDate(transaction.date, dateFormat));
  }
  if (transaction.notes?.trim()) {
    subtitleParts.push(transaction.notes.trim());
  }

  return (
    <button
      type="button"
      onClick={() => onSelect(transaction)}
      className="w-full min-h-[64px] flex items-center gap-3.5 px-4 py-3 text-left hover:bg-slate-50/90 dark:hover:bg-slate-800/40 active:scale-[0.995] transition-all border-b border-slate-100 dark:border-slate-800/70 last:border-b-0"
    >
      <div
        className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
          isTransfer
            ? 'bg-slate-100/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            : isIncome
            ? 'bg-emerald-50 dark:bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
            : 'bg-rose-50/70 dark:bg-slate-800/90 text-rose-500 dark:text-slate-200'
        }`}
      >
        {isTransfer ? (
          <TransferIcon className="w-5 h-5" />
        ) : (
          <CategoryIcon icon={category?.icon ?? 'tag'} className="w-5 h-5" />
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
          {primaryTitle}
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
          {!isTransfer && fromAccount && (
            <AccountIcon kind={fromAccount.kind} className="w-3.5 h-3.5 shrink-0 opacity-75" />
          )}
          <span className="truncate">{subtitleParts.join(' · ')}</span>
        </div>
      </div>

      <div className="text-right shrink-0">
        <div
          className={`font-mono-num text-sm font-semibold ${
            isIncome
              ? 'text-emerald-600 dark:text-emerald-400'
              : isExpense
              ? 'text-rose-500 dark:text-rose-400'
              : 'text-slate-700 dark:text-slate-300'
          }`}
        >
          {formatCurrency(transaction.amount, currencySymbol, {
            signed: !isTransfer,
            type: transaction.type,
          })}
        </div>
      </div>
    </button>
  );
};
