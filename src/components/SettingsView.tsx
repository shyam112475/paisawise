import React, { useRef, useState } from 'react';
import {
  Bell,
  Download,
  FileSpreadsheet,
  Moon,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  Account,
  AppData,
  AppSettings,
  Category,
  DateFormatOption,
  PersistentStorageStatus,
  Transaction,
} from '../types';
import { normalizeAppData } from '../db/storage';
import { downloadFile } from '../utils/backup';
import { formatBackupDateTime, formatCurrency, getTodayISO } from '../utils/format';
import { ConfirmDialog } from './ConfirmDialog';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  data: AppData;
  persistentStatus: PersistentStorageStatus;
  onRequestPersistentStorage: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onDeleteAccount: (accountId: string) => void;
  onExportJSON: () => void;
  onRestoreBackup: (restored: AppData) => void;
  onClearAllData: () => void;
  onOpenPaytmImport: () => void;
}

function escapeCSV(val: string | number): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  data,
  persistentStatus,
  onRequestPersistentStorage,
  onUpdateSettings,
  onDeleteAccount,
  onExportJSON,
  onRestoreBackup,
  onClearAllData,
  onOpenPaytmImport,
}) => {
  const { settings, accounts, categories, transactions } = data;
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const [pendingRestore, setPendingRestore] = useState<AppData | null>(null);
  const [accountToDelete, setAccountToDelete] = useState<Account | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const handleToggleTheme = (theme: 'dark' | 'light') => {
    onUpdateSettings({ theme });
  };

  const handleReminderToggle = async () => {
    const next = !settings.reminderEnabled;
    if (next && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {
        // Fallback in-app reminder will still work
      }
    }
    onUpdateSettings({ reminderEnabled: next });
  };

  const handleExportCSV = () => {
    const header = [
      'Date',
      'Type',
      'Amount',
      'Category',
      'Account',
      'To Account',
      'Merchant',
      'Notes',
      'Source',
    ];

    const catMap = new Map<string, Category>(categories.map((c) => [c.id, c]));
    const accMap = new Map<string, Account>(accounts.map((a) => [a.id, a]));

    const rows = transactions.map((tx: Transaction) => [
      tx.date,
      tx.type,
      tx.amount.toFixed(2),
      tx.type === 'transfer' ? 'Transfer' : catMap.get(tx.categoryId)?.name ?? 'Other',
      accMap.get(tx.accountId)?.name ?? tx.accountId,
      tx.toAccountId ? accMap.get(tx.toAccountId)?.name ?? tx.toAccountId : '',
      tx.merchant,
      tx.notes,
      tx.source ?? 'manual',
    ]);

    const csv = [header, ...rows]
      .map((row) => row.map(escapeCSV).join(','))
      .join('\n');

    downloadFile(`paisawise-expenses-${getTodayISO()}.csv`, csv, 'text/csv;charset=utf-8');
    setStatusMessage('CSV exported to downloads.');
  };

  const handleExportJSON = () => {
    onExportJSON();
    setStatusMessage('JSON backup exported to downloads.');
  };

  const handleSelectBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = JSON.parse(await file.text()) as Partial<AppData>;
      if (!raw || !Array.isArray(raw.accounts) || !Array.isArray(raw.transactions)) {
        setStatusMessage('Invalid backup file format.');
        return;
      }
      setPendingRestore(normalizeAppData(raw));
    } catch {
      setStatusMessage('Could not read JSON backup file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-5 max-w-2xl">
      <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
        Settings
      </h1>

      {statusMessage && (
        <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 px-4 py-3 text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center justify-between">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage('')}
            className="text-xs underline ml-3"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Privacy Notice Card */}
      <section className="rounded-3xl bg-white dark:bg-[#151A24] border border-slate-200/80 dark:border-slate-800 p-5 card-surface">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Private & offline by design
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              All your balances, transactions, and budgets are stored in IndexedDB strictly on this device. There is no account, no login, and no server.
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <span>
                Persistent storage:{' '}
                <strong
                  className={
                    persistentStatus === 'granted'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-800 dark:text-slate-200'
                  }
                >
                  {persistentStatus === 'granted'
                    ? 'Granted'
                    : persistentStatus === 'not-granted'
                    ? 'Not granted'
                    : persistentStatus === 'unsupported'
                    ? 'Not supported'
                    : 'Checking...'}
                </strong>
              </span>
              {persistentStatus === 'not-granted' && (
                <button
                  type="button"
                  onClick={onRequestPersistentStorage}
                  className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  Request again
                </button>
              )}
            </div>
            <div className="mt-3">
              <PWAInstallButton compact />
            </div>
          </div>
        </div>
      </section>

      {/* Appearance & Formatting */}
      <section className="rounded-3xl bg-white dark:bg-[#151A24] border border-slate-200/80 dark:border-slate-800 p-5 space-y-4 card-surface">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Preferences
        </h2>

        {/* Theme */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Theme
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Light mode is default
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0E14] border border-slate-200/80 dark:border-slate-800">
            <button
              type="button"
              onClick={() => handleToggleTheme('light')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                settings.theme === 'light'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>Light</span>
            </button>
            <button
              type="button"
              onClick={() => handleToggleTheme('dark')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                settings.theme === 'dark'
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>Dark</span>
            </button>
          </div>
        </div>

        {/* Currency Symbol */}
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
          <div>
            <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Currency symbol
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Shown with all balances and amounts
            </div>
          </div>
          <select
            value={settings.currencySymbol}
            onChange={(e) => onUpdateSettings({ currencySymbol: e.target.value })}
            className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14] px-3 text-sm font-semibold text-slate-900 dark:text-slate-100"
          >
            <option value="₹">₹ (INR)</option>
            <option value="$">$ (USD)</option>
            <option value="€">€ (EUR)</option>
            <option value="£">£ (GBP)</option>
          </select>
        </div>

        {/* Date Format */}
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
          <div>
            <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Date format
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              How dates appear in lists
            </div>
          </div>
          <select
            value={settings.dateFormat}
            onChange={(e) =>
              onUpdateSettings({ dateFormat: e.target.value as DateFormatOption })
            }
            className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14] px-3 text-sm font-medium text-slate-900 dark:text-slate-100"
          >
            <option value="dd-MM-yyyy">dd-MM-yyyy</option>
            <option value="dd MMM yyyy">dd MMM yyyy</option>
            <option value="yyyy-MM-dd">yyyy-MM-dd</option>
          </select>
        </div>
      </section>

      {/* Daily Reminder */}
      <section className="rounded-3xl bg-white dark:bg-[#151A24] border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Bell className="w-5 h-5 text-slate-500 dark:text-slate-400 shrink-0" />
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Daily reminder
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Prompt to log today&apos;s expenses
              </div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={settings.reminderEnabled}
            onClick={handleReminderToggle}
            className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
              settings.reminderEnabled
                ? 'bg-emerald-600'
                : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                settings.reminderEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {settings.reminderEnabled && (
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Reminder time
            </span>
            <input
              type="time"
              value={settings.reminderTime}
              onChange={(e) =>
                onUpdateSettings({ reminderTime: e.target.value || '21:00' })
              }
              className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14] px-3 text-sm font-mono-num text-slate-900 dark:text-slate-100"
            />
          </div>
        )}
      </section>

      {/* Paytm Import & Backup */}
      <section className="rounded-3xl bg-white dark:bg-[#151A24] border border-slate-200/80 dark:border-slate-800 p-5 space-y-3.5 card-surface">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Import & Backup
          </h2>
          <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
            Last backup: {formatBackupDateTime(settings.lastBackupAt)}
          </span>
        </div>

        {/* Auto backup toggle */}
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200/70 dark:border-slate-800 px-4 py-3">
          <div>
            <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Auto backup
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Download JSON backup after every save, or daily on open
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.autoBackupEnabled}
            onClick={() =>
              onUpdateSettings({ autoBackupEnabled: !settings.autoBackupEnabled })
            }
            className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
              settings.autoBackupEnabled
                ? 'bg-emerald-600'
                : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                settings.autoBackupEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenPaytmImport}
          className="w-full min-h-[48px] rounded-2xl border border-slate-200 dark:border-slate-700 px-4 flex items-center justify-between text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
        >
          <span className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
            <span>Import Paytm CSV, PDF, or SMS</span>
          </span>
        </button>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleExportCSV}
            className="min-h-[48px] rounded-2xl border border-slate-200 dark:border-slate-700 px-4 flex items-center justify-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportJSON}
            className="min-h-[48px] rounded-2xl border border-slate-200 dark:border-slate-700 px-4 flex items-center justify-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>Export JSON backup</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => jsonInputRef.current?.click()}
          className="w-full min-h-[48px] rounded-2xl bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200/70 dark:hover:bg-slate-800 px-4 flex items-center justify-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100 transition-colors"
        >
          <Upload className="w-4 h-4" />
          <span>Restore JSON backup</span>
        </button>
        <input
          ref={jsonInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleSelectBackupFile}
          className="hidden"
        />
      </section>

      {/* Custom Accounts Cleanup */}
      {accounts.some((a) => !a.isDefault) && (
        <section className="rounded-3xl bg-white dark:bg-[#151A24] border border-slate-200 dark:border-slate-800 p-5 space-y-3 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Custom accounts
          </h2>
          <div className="space-y-2">
            {accounts
              .filter((a) => !a.isDefault)
              .map((acc) => (
                <div
                  key={acc.id}
                  className="flex items-center justify-between rounded-2xl border border-slate-200/70 dark:border-slate-800 px-3.5 py-2.5"
                >
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {acc.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Opening {formatCurrency(acc.openingBalance, settings.currencySymbol, { decimals: 0 })}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAccountToDelete(acc)}
                    aria-label={`Delete ${acc.name}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-rose-500 hover:bg-rose-500/10"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
          </div>
        </section>
      )}

      {/* Danger Zone */}
      <section className="rounded-3xl bg-white dark:bg-[#151A24] border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
        <button
          type="button"
          onClick={() => setConfirmClearOpen(true)}
          className="w-full min-h-[48px] rounded-2xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/15 text-rose-500 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
        >
          <Trash2 className="w-4 h-4" />
          <span>Delete all data on this device</span>
        </button>
      </section>

      <ConfirmDialog
        open={!!pendingRestore}
        title="Restore backup?"
        message="This will replace your current accounts, transactions, and budgets with the backup file."
        confirmLabel="Restore"
        destructive={false}
        onConfirm={() => {
          if (pendingRestore) {
            onRestoreBackup(pendingRestore);
            setPendingRestore(null);
            setStatusMessage('Backup restored successfully.');
          }
        }}
        onCancel={() => setPendingRestore(null)}
      />

      <ConfirmDialog
        open={!!accountToDelete}
        title={`Delete ${accountToDelete?.name ?? 'account'}?`}
        message="Transactions linked to this account will remain in history, but the account card will be removed."
        confirmLabel="Delete"
        onConfirm={() => {
          if (accountToDelete) {
            onDeleteAccount(accountToDelete.id);
            setAccountToDelete(null);
          }
        }}
        onCancel={() => setAccountToDelete(null)}
      />

      <ConfirmDialog
        open={confirmClearOpen}
        title="Delete all local data?"
        message="This permanently erases all transactions, opening balances, and budgets stored on this device."
        confirmLabel="Delete everything"
        onConfirm={() => {
          setConfirmClearOpen(false);
          onClearAllData();
          setStatusMessage('All local data erased.');
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
};
