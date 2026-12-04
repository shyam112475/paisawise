import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Check, ClipboardPaste, Plus, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  Account,
  AppSettings,
  Category,
  MerchantRule,
  ParsedSMSResult,
  Transaction,
  TransactionType,
} from '../types';
import { formatCurrency, getTodayISO, getYesterdayISO } from '../utils/format';
import { parsePaytmSMS } from '../utils/paytmParser';
import { AccountIcon, CategoryIcon } from './Icons';
import { ConfirmDialog } from './ConfirmDialog';

interface AddTransactionViewProps {
  accounts: Account[];
  categories: Category[];
  merchantRules: MerchantRule[];
  settings: AppSettings;
  editingTransaction: Transaction | null;
  initialMode?: TransactionType;
  prefilledSMS?: ParsedSMSResult | null;
  onClearPrefilledSMS?: () => void;
  onSave: (txData: Omit<Transaction, 'id' | 'createdAt'>, existingId?: string) => void;
  onDelete?: (id: string) => void;
  onAddCategory: (name: string, type: 'expense' | 'income') => Category;
  onCancelEdit?: () => void;
}

export const AddTransactionView: React.FC<AddTransactionViewProps> = ({
  accounts,
  categories,
  merchantRules,
  settings,
  editingTransaction,
  initialMode = 'expense',
  prefilledSMS,
  onClearPrefilledSMS,
  onSave,
  onDelete,
  onAddCategory,
  onCancelEdit,
}) => {
  const [type, setType] = useState<TransactionType>(editingTransaction?.type ?? initialMode);
  const [amountStr, setAmountStr] = useState(
    editingTransaction ? String(editingTransaction.amount) : ''
  );
  const [categoryId, setCategoryId] = useState(
    editingTransaction?.categoryId ?? 'cat_food'
  );
  const [accountId, setAccountId] = useState(
    editingTransaction?.accountId ?? accounts[0]?.id ?? 'acc_paytm'
  );
  const [toAccountId, setToAccountId] = useState(
    editingTransaction?.toAccountId ?? accounts[1]?.id ?? accounts[0]?.id ?? 'acc_bank'
  );
  const [date, setDate] = useState(editingTransaction?.date ?? getTodayISO());
  const [merchant, setMerchant] = useState(editingTransaction?.merchant ?? '');
  const [notes, setNotes] = useState(editingTransaction?.notes ?? '');
  const [source, setSource] = useState<Transaction['source']>(
    editingTransaction?.source ?? 'manual'
  );

  const [showSmsBox, setShowSmsBox] = useState(false);
  const [smsText, setSmsText] = useState('');
  const [smsNotice, setSmsNotice] = useState('');

  const [showNewCatModal, setShowNewCatModal] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmountStr(String(editingTransaction.amount));
      setCategoryId(editingTransaction.categoryId);
      setAccountId(editingTransaction.accountId);
      setToAccountId(
        editingTransaction.toAccountId ??
          accounts.find((a) => a.id !== editingTransaction.accountId)?.id ??
          accounts[0]?.id ??
          ''
      );
      setDate(editingTransaction.date);
      setMerchant(editingTransaction.merchant);
      setNotes(editingTransaction.notes);
      setSource(editingTransaction.source ?? 'manual');
    } else {
      setType(initialMode);
    }
  }, [editingTransaction, initialMode, accounts]);

  useEffect(() => {
    if (prefilledSMS) {
      setType(prefilledSMS.type);
      if (prefilledSMS.amount !== null) {
        setAmountStr(String(prefilledSMS.amount));
      }
      if (prefilledSMS.merchant) {
        setMerchant(prefilledSMS.merchant);
      }
      if (prefilledSMS.date) {
        setDate(prefilledSMS.date);
      }
      if (prefilledSMS.accountId && accounts.some((a) => a.id === prefilledSMS.accountId)) {
        setAccountId(prefilledSMS.accountId);
      }
      if (prefilledSMS.categoryId) {
        setCategoryId(prefilledSMS.categoryId);
      }
      setSource('paytm_sms');
      setSmsNotice('Filled from SMS. Check details and tap Save.');
      onClearPrefilledSMS?.();
    }
  }, [prefilledSMS, accounts, onClearPrefilledSMS]);

  const filteredCategories = useMemo(() => {
    if (type === 'transfer') return [];
    return categories.filter((c) => c.type === type || c.type === 'both');
  }, [categories, type]);

  // Keep categoryId valid when switching Expense <-> Income
  useEffect(() => {
    if (type === 'transfer') return;
    if (!filteredCategories.some((c) => c.id === categoryId)) {
      setCategoryId(filteredCategories[0]?.id ?? 'cat_other');
    }
  }, [type, filteredCategories, categoryId]);

  const numericAmount = useMemo(() => {
    const n = Number(amountStr);
    return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
  }, [amountStr]);

  const today = getTodayISO();
  const yesterday = getYesterdayISO();

  const handleParseSMS = () => {
    if (!smsText.trim()) return;
    const parsed = parsePaytmSMS(smsText, categories, merchantRules);
    setType(parsed.type);
    if (parsed.amount !== null) {
      setAmountStr(String(parsed.amount));
    }
    if (parsed.merchant) {
      setMerchant(parsed.merchant);
    }
    setDate(parsed.date);
    if (parsed.accountId && accounts.some((a) => a.id === parsed.accountId)) {
      setAccountId(parsed.accountId);
    }
    if (parsed.categoryId) {
      setCategoryId(parsed.categoryId);
    }
    setSource('paytm_sms');
    setShowSmsBox(false);
    setSmsText('');
    setSmsNotice(
      parsed.amount
        ? 'SMS details filled. Review and tap Save.'
        : 'Could not read amount from SMS — please enter amount.'
    );
  };

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim() || type === 'transfer') return;
    const created = onAddCategory(newCatName.trim(), type);
    setCategoryId(created.id);
    setNewCatName('');
    setShowNewCatModal(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (numericAmount <= 0) {
      setErrorMsg('Please enter an amount greater than 0.');
      return;
    }

    if (type === 'transfer' && accountId === toAccountId) {
      setErrorMsg('Choose two different accounts for a transfer.');
      return;
    }

    onSave(
      {
        type,
        amount: numericAmount,
        categoryId: type === 'transfer' ? 'transfer' : categoryId,
        accountId,
        toAccountId: type === 'transfer' ? toAccountId : undefined,
        date,
        merchant: merchant.trim(),
        notes: notes.trim(),
        source,
      },
      editingTransaction?.id
    );

    if (!editingTransaction) {
      setAmountStr('');
      setMerchant('');
      setNotes('');
      setSmsNotice('');
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <form onSubmit={handleSubmit} className="space-y-5 pb-24 sm:pb-6">
        {/* Header / Mode Switcher */}
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {editingTransaction ? 'Edit transaction' : 'Add transaction'}
          </h1>
          <div className="flex items-center gap-2">
            {!editingTransaction && (
              <button
                type="button"
                onClick={() => setShowSmsBox((s) => !s)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151A24] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>Paste SMS</span>
              </button>
            )}
            {editingTransaction && onCancelEdit && (
              <button
                type="button"
                onClick={onCancelEdit}
                className="min-h-[40px] px-3 rounded-xl text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              >
                Cancel
              </button>
            )}
          </div>
        </div>

        {/* Paste SMS Box */}
        <AnimatePresence>
          {showSmsBox && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="rounded-2xl bg-white dark:bg-[#151A24] border border-slate-200/80 dark:border-slate-800 p-4 space-y-3 card-surface"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Paste a Paytm / UPI payment SMS
                </span>
                <button
                  type="button"
                  onClick={() => setShowSmsBox(false)}
                  aria-label="Close SMS box"
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <textarea
                rows={3}
                value={smsText}
                onChange={(e) => setSmsText(e.target.value)}
                placeholder="Example: Paid Rs.245.00 to Swiggy from Paytm Wallet on 04-12-2026..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14] p-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <motion.button
                whileTap={{ scale: 0.985 }}
                type="button"
                onClick={handleParseSMS}
                disabled={!smsText.trim()}
                className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-sm font-semibold transition-colors"
              >
                Fill form from SMS
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>

        {smsNotice && (
          <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center justify-between">
            <span>{smsNotice}</span>
            <button type="button" onClick={() => setSmsNotice('')} className="p-1">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Type Toggle */}
        <div className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl bg-slate-100 dark:bg-[#151A24] border border-slate-200/80 dark:border-slate-800">
          {(['expense', 'income', 'transfer'] as TransactionType[]).map((t) => {
            const active = type === t;
            return (
              <motion.button
                key={t}
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => setType(t)}
                className={`min-h-[44px] rounded-xl text-sm font-semibold capitalize transition-all whitespace-nowrap ${
                  active
                    ? t === 'expense'
                      ? 'bg-rose-500 text-white shadow-sm'
                      : t === 'income'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-slate-800 dark:bg-slate-100 text-white dark:text-slate-900 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {t}
              </motion.button>
            );
          })}
        </div>

        {/* Large Amount Input */}
        <div className="rounded-3xl bg-white dark:bg-[#151A24] border border-slate-200/80 dark:border-slate-800 p-5 card-surface">
          <label
            htmlFor="tx-amount-input"
            className="block text-xs font-medium text-slate-500 dark:text-slate-400"
          >
            Amount
          </label>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-300 dark:text-slate-500 select-none">
              {settings.currencySymbol}
            </span>
            <input
              id="tx-amount-input"
              type="number"
              step="0.01"
              min="0"
              inputMode="decimal"
              autoFocus={!editingTransaction}
              placeholder="0.00"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              className="w-full bg-transparent font-mono-num text-4xl font-bold text-slate-900 dark:text-slate-100 placeholder:text-slate-300 dark:placeholder:text-slate-700 focus:outline-none"
            />
          </div>
          {numericAmount > 0 && (
            <div className="mt-2 text-xs font-mono-num text-slate-500 dark:text-slate-400">
              {formatCurrency(numericAmount, settings.currencySymbol)}
            </div>
          )}
        </div>

        {/* Category Chips (Expense / Income) */}
        {type !== 'transfer' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Category
              </span>
              <button
                type="button"
                onClick={() => setShowNewCatModal(true)}
                className="min-h-[36px] inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline px-2"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New category</span>
              </button>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {filteredCategories.map((cat) => {
                const selected = categoryId === cat.id;
                return (
                  <motion.button
                    key={cat.id}
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`min-h-[56px] rounded-2xl px-2.5 py-2 flex flex-col items-center justify-center gap-1.5 border transition-colors text-center ${
                      selected
                        ? type === 'income'
                          ? 'border-emerald-300 dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-semibold'
                          : 'border-rose-300 dark:border-rose-500 bg-rose-50 dark:bg-rose-500/12 text-rose-600 dark:text-rose-300 font-semibold'
                        : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#151A24] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700 card-surface'
                    }`}
                  >
                    <CategoryIcon icon={cat.icon} className="w-4 h-4 shrink-0" />
                    <span className="text-xs truncate max-w-full">{cat.name}</span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        )}

        {/* Account Selector */}
        <div className="space-y-2.5">
          <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 px-1">
            {type === 'transfer' ? 'From account' : 'Account'}
          </span>
          <div className="grid grid-cols-3 gap-2">
            {accounts.map((acc) => {
              const selected = accountId === acc.id;
              return (
                <motion.button
                  key={acc.id}
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  onClick={() => setAccountId(acc.id)}
                  className={`min-h-[52px] rounded-2xl px-3 py-2 flex items-center justify-center gap-2 border transition-colors ${
                    selected
                      ? 'border-emerald-300 dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-semibold'
                      : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#151A24] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700 card-surface'
                  }`}
                >
                  <AccountIcon kind={acc.kind} className="w-4 h-4 shrink-0" />
                  <span className="text-xs sm:text-sm truncate">{acc.name}</span>
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* To Account Selector (Transfers only) */}
        {type === 'transfer' && (
          <div className="space-y-2.5">
            <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 px-1">
              To account
            </span>
            <div className="grid grid-cols-3 gap-2">
              {accounts.map((acc) => {
                const selected = toAccountId === acc.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setToAccountId(acc.id)}
                    className={`min-h-[52px] rounded-2xl px-3 py-2 flex items-center justify-center gap-2 border transition-all ${
                      selected
                        ? 'border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-semibold'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151A24] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <AccountIcon kind={acc.kind} className="w-4 h-4 shrink-0" />
                    <span className="text-xs sm:text-sm truncate">{acc.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Date Selector */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 px-1">
            Date
          </span>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setDate(today)}
              className={`min-h-[44px] rounded-2xl border text-xs sm:text-sm font-medium transition-colors ${
                date === today
                  ? 'border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-semibold'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151A24] text-slate-700 dark:text-slate-300'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setDate(yesterday)}
              className={`min-h-[44px] rounded-2xl border text-xs sm:text-sm font-medium transition-colors ${
                date === yesterday
                  ? 'border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-semibold'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151A24] text-slate-700 dark:text-slate-300'
              }`}
            >
              Yesterday
            </button>
            <label className="relative min-h-[44px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151A24] px-3 flex items-center justify-center gap-1.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              <Calendar className="w-4 h-4 shrink-0 opacity-70" />
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value || today)}
                className="w-full bg-transparent text-xs font-medium focus:outline-none cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* Optional Merchant & Notes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {type !== 'transfer' && (
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5 px-1">
                Merchant / place (optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Swiggy, Metro, BigBasket"
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                className="w-full min-h-[46px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151A24] px-4 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          )}
          <div className={type === 'transfer' ? 'sm:col-span-2' : ''}>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5 px-1">
              Notes (optional)
            </label>
            <input
              type="text"
              placeholder="Add a short note"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full min-h-[46px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151A24] px-4 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        {errorMsg && (
          <p className="text-xs font-medium text-rose-500 px-1">{errorMsg}</p>
        )}

        {/* Always-visible Save / Delete bar */}
        <div className="sticky bottom-20 sm:bottom-4 z-20 pt-2 flex items-center gap-3">
          {editingTransaction && onDelete && (
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              aria-label="Delete transaction"
              className="min-h-[52px] min-w-[52px] rounded-2xl bg-rose-500/12 border border-rose-500/30 text-rose-500 hover:bg-rose-500/20 flex items-center justify-center transition-colors shrink-0"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          )}
          <button
            type="submit"
            className={`w-full min-h-[52px] rounded-2xl font-semibold text-base text-white flex items-center justify-center gap-2 shadow-lg transition-all active:scale-[0.99] ${
              type === 'expense'
                ? 'bg-rose-500 hover:bg-rose-600 shadow-rose-500/20'
                : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
            }`}
          >
            <Check className="w-5 h-5" />
            <span>{editingTransaction ? 'Save changes' : 'Save transaction'}</span>
          </button>
        </div>
      </form>

      {/* Add Custom Category Modal */}
      {showNewCatModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleCreateCategory}
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#151A24] border border-slate-200 dark:border-slate-800 p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                New {type} category
              </h3>
              <button
                type="button"
                onClick={() => setShowNewCatModal(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              required
              placeholder="e.g. Fuel, Tuition, Freelance"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              className="mt-4 w-full min-h-[48px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14] px-4 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setShowNewCatModal(false)}
                className="flex-1 min-h-[44px] rounded-2xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
              >
                Add
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete transaction?"
        message="This will remove the transaction and update your account balance."
        confirmLabel="Delete"
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          if (editingTransaction && onDelete) {
            onDelete(editingTransaction.id);
          }
        }}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
};
