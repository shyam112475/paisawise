import React, { useMemo, useState } from 'react';
import { Check, ClipboardPaste, FileText, Upload, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  Account,
  AppSettings,
  Category,
  ParsedImportEntry,
  ParsedSMSResult,
  TransactionSource,
} from '../types';
import { formatCurrency, formatDisplayDate } from '../utils/format';
import {
  extractTextFromPDF,
  parsePaytmCSV,
  parsePaytmSMS,
  parsePaytmText,
} from '../utils/paytmParser';
import type { Transaction } from '../types';

interface PaytmImportModalProps {
  open: boolean;
  accounts: Account[];
  categories: Category[];
  existingTransactions: Transaction[];
  settings: AppSettings;
  onClose: () => void;
  onConfirmImport: (
    entries: ParsedImportEntry[],
    source: TransactionSource
  ) => void;
  onUseSMS: (parsed: ParsedSMSResult) => void;
}

export const PaytmImportModal: React.FC<PaytmImportModalProps> = ({
  open,
  accounts,
  categories,
  existingTransactions,
  settings,
  onClose,
  onConfirmImport,
  onUseSMS,
}) => {
  const [mode, setMode] = useState<'statement' | 'sms'>('statement');
  const [pasteText, setPasteText] = useState('');
  const [smsText, setSmsText] = useState('');
  const [defaultAccountId, setDefaultAccountId] = useState(
    accounts.find((a) => a.id === 'acc_paytm')?.id ?? accounts[0]?.id ?? 'acc_paytm'
  );
  const [entries, setEntries] = useState<ParsedImportEntry[] | null>(null);
  const [importSource, setImportSource] = useState<TransactionSource>('paytm_text');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const selectedCount = useMemo(
    () => (entries ? entries.filter((e) => e.include).length : 0),
    [entries]
  );

  const duplicateCount = useMemo(
    () => (entries ? entries.filter((e) => e.isDuplicate).length : 0),
    [entries]
  );

  const resetPreview = () => {
    setEntries(null);
    setErrorMsg('');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setLoading(true);
    try {
      const lowerName = file.name.toLowerCase();
      if (lowerName.endsWith('.pdf') || file.type === 'application/pdf') {
        const text = await extractTextFromPDF(file);
        const parsed = parsePaytmText(
          text,
          categories,
          existingTransactions,
          defaultAccountId
        );
        setImportSource('paytm_pdf');
        if (parsed.length === 0) {
          setErrorMsg('No transaction rows detected in this PDF. Try pasting the statement text directly.');
        } else {
          setEntries(parsed);
        }
      } else {
        const text = await file.text();
        const parsed = parsePaytmCSV(
          text,
          categories,
          existingTransactions,
          defaultAccountId
        );
        setImportSource('paytm_csv');
        if (parsed.length === 0) {
          setErrorMsg('No valid transactions found in this file.');
        } else {
          setEntries(parsed);
        }
      }
    } catch {
      setErrorMsg('Could not read this file. Please try CSV or paste text.');
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  const handleParseText = () => {
    setErrorMsg('');
    if (!pasteText.trim()) return;
    const isLikelyCsv = pasteText.includes(',') && pasteText.split('\n').length >= 2;
    const parsed = isLikelyCsv
      ? parsePaytmCSV(pasteText, categories, existingTransactions, defaultAccountId)
      : parsePaytmText(pasteText, categories, existingTransactions, defaultAccountId);
    setImportSource('paytm_text');
    if (parsed.length === 0) {
      setErrorMsg('Could not find dates and amounts in the pasted text.');
    } else {
      setEntries(parsed);
    }
  };

  const handleParseSMS = () => {
    if (!smsText.trim()) return;
    const result = parsePaytmSMS(smsText, categories);
    setSmsText('');
    onUseSMS(result);
  };

  const updateEntry = (tempId: string, patch: Partial<ParsedImportEntry>) => {
    setEntries((prev) =>
      prev ? prev.map((item) => (item.tempId === tempId ? { ...item, ...patch } : item)) : prev
    );
  };

  const handleConfirm = () => {
    if (!entries) return;
    const chosen = entries.filter((e) => e.include);
    if (chosen.length === 0) return;
    onConfirmImport(chosen, importSource);
    setEntries(null);
    setPasteText('');
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/35 dark:bg-black/60 backdrop-blur-sm sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#151A24] border border-slate-200/80 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Paytm statement & SMS import
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Review entries before saving. Duplicates are skipped automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switch */}
        {!entries && (
          <div className="px-5 pt-4 shrink-0">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setMode('statement');
                  setErrorMsg('');
                }}
                className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
                  mode === 'statement'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                CSV / PDF / Text
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('sms');
                  setErrorMsg('');
                }}
                className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
                  mode === 'sms'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Paste SMS
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {entries ? (
            /* Preview List */
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="text-slate-600 dark:text-slate-300">
                  Found <strong>{entries.length}</strong> entries
                  {duplicateCount > 0 && ` · ${duplicateCount} duplicate(s) skipped`}
                </div>
                <button
                  type="button"
                  onClick={resetPreview}
                  className="text-emerald-600 dark:text-emerald-400 font-medium hover:underline"
                >
                  Choose another file
                </button>
              </div>

              <div className="space-y-2.5">
                {entries.map((item) => {
                  const relevantCats = categories.filter(
                    (c) => c.type === item.type || c.type === 'both'
                  );
                  return (
                    <div
                      key={item.tempId}
                      className={`rounded-2xl border p-3.5 transition-opacity ${
                        item.include
                          ? 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#0B0E14]/70'
                          : 'border-slate-200/50 dark:border-slate-800/50 opacity-55'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={item.include}
                          onChange={(e) =>
                            updateEntry(item.tempId, { include: e.target.checked })
                          }
                          className="mt-1 w-5 h-5 accent-emerald-600 rounded cursor-pointer shrink-0"
                          aria-label={`Include ${item.description}`}
                        />

                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {item.description}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400">
                                {formatDisplayDate(item.date, settings.dateFormat)}
                                {item.isDuplicate ? ' · Duplicate skipped' : ''}
                              </div>
                            </div>

                            <div
                              className={`font-mono-num text-sm font-bold shrink-0 ${
                                item.type === 'income'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {formatCurrency(item.amount, settings.currencySymbol, {
                                signed: true,
                                type: item.type,
                              })}
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2">
                            <select
                              value={item.type}
                              onChange={(e) =>
                                updateEntry(item.tempId, {
                                  type: e.target.value as 'expense' | 'income',
                                })
                              }
                              className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151A24] px-2 text-xs text-slate-800 dark:text-slate-200"
                            >
                              <option value="expense">Expense</option>
                              <option value="income">Income</option>
                            </select>

                            <select
                              value={item.categoryId}
                              onChange={(e) =>
                                updateEntry(item.tempId, { categoryId: e.target.value })
                              }
                              className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151A24] px-2 text-xs text-slate-800 dark:text-slate-200"
                            >
                              {relevantCats.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </select>

                            <select
                              value={item.accountId}
                              onChange={(e) =>
                                updateEntry(item.tempId, { accountId: e.target.value })
                              }
                              className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151A24] px-2 text-xs text-slate-800 dark:text-slate-200"
                            >
                              {accounts.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : mode === 'statement' ? (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  Import into account
                </label>
                <select
                  value={defaultAccountId}
                  onChange={(e) => setDefaultAccountId(e.target.value)}
                  className="w-full min-h-[44px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14] px-3.5 text-sm text-slate-900 dark:text-slate-100"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>

              <label className="block rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 p-6 text-center cursor-pointer transition-colors">
                <Upload className="w-6 h-6 mx-auto text-emerald-500" />
                <div className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {loading ? 'Reading file...' : 'Upload Paytm CSV or PDF statement'}
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Processed locally on your device. Nothing is uploaded.
                </div>
                <input
                  type="file"
                  accept=".csv,.pdf,.txt,text/csv,application/pdf"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              <div className="space-y-2">
                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                  <FileText className="w-3.5 h-3.5" />
                  <span>Or paste copied statement lines</span>
                </label>
                <textarea
                  rows={5}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={'04/12/2026 Paid to Swiggy -Rs.245.00\n03/12/2026 Received from Rahul +Rs.1,200.00'}
                  className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14] p-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  onClick={handleParseText}
                  disabled={!pasteText.trim() || loading}
                  className="w-full min-h-[46px] rounded-2xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-40 text-sm font-semibold transition-colors"
                >
                  Preview pasted entries
                </button>
              </div>
            </div>
          ) : (
            /* Paste SMS Mode */
            <div className="space-y-4">
              <div className="rounded-2xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Paste a single Paytm payment SMS below. We will extract the amount, merchant, date, and type, then open the Add screen for you to confirm.
              </div>
              <textarea
                rows={4}
                value={smsText}
                onChange={(e) => setSmsText(e.target.value)}
                placeholder="Example: Paid Rs.350.00 to Zomato from Paytm Wallet on 04-12-2026. Ref 432198..."
                className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14] p-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="button"
                onClick={handleParseSMS}
                disabled={!smsText.trim()}
                className="w-full min-h-[48px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <ClipboardPaste className="w-4 h-4" />
                <span>Fill Add transaction form</span>
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-2xl bg-rose-500/10 border border-rose-500/20 px-4 py-3 text-xs font-medium text-rose-500">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer for Preview Confirm */}
        {entries && (
          <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-3 shrink-0 bg-white dark:bg-[#151A24]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-5 rounded-2xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={selectedCount === 0}
              className="flex-1 min-h-[48px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>Confirm import ({selectedCount})</span>
            </button>
          </div>
        )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
