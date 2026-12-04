import type { DateFormatOption } from '../types';

export function formatCurrency(
  amount: number,
  symbol = '₹',
  options?: {
    signed?: boolean;
    type?: 'expense' | 'income' | 'transfer';
    decimals?: number;
  }
): string {
  const decimals = options?.decimals ?? 2;
  const abs = Math.abs(Number.isFinite(amount) ? amount : 0);
  const locale = symbol === '₹' ? 'en-IN' : 'en-US';
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(abs);

  let prefix = '';
  if (options?.signed) {
    if (options.type === 'expense' || amount < 0) {
      prefix = '-';
    } else if (options.type === 'income' || amount > 0) {
      prefix = '+';
    }
  } else if (amount < 0) {
    prefix = '-';
  }

  return `${prefix}${symbol}${formatted}`;
}

export function getTodayISO(): string {
  const now = new Date();
  return toLocalISODate(now);
}

export function getYesterdayISO(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toLocalISODate(d);
}

export function toLocalISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getWeekStartISO(): string {
  const d = new Date();
  const day = d.getDay(); // 0=Sun, 1=Mon
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return toLocalISODate(d);
}

export function getMonthPrefix(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export function formatDisplayDate(isoDate: string, format: DateFormatOption = 'dd-MM-yyyy'): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const [, yyyy, mm, dd] = match;
  if (format === 'yyyy-MM-dd') {
    return `${yyyy}-${mm}-${dd}`;
  }
  if (format === 'dd MMM yyyy') {
    const monthName = SHORT_MONTHS[parseInt(mm, 10) - 1] ?? mm;
    return `${dd} ${monthName} ${yyyy}`;
  }
  return `${dd}-${mm}-${yyyy}`;
}

export function formatGroupDateLabel(isoDate: string, format: DateFormatOption = 'dd-MM-yyyy'): string {
  if (isoDate === getTodayISO()) return 'Today';
  if (isoDate === getYesterdayISO()) return 'Yesterday';
  return formatDisplayDate(isoDate, format);
}

export function formatMonthLabel(monthPrefix: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthPrefix);
  if (!match) return monthPrefix;
  const [, yyyy, mm] = match;
  const monthName = SHORT_MONTHS[parseInt(mm, 10) - 1] ?? mm;
  return `${monthName} ${yyyy}`;
}

export function formatBackupDateTime(iso?: string): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Never';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}-${mm}-${yyyy} ${hh}:${min}`;
}

export function isBackupStale(lastBackupAt?: string, days = 7): boolean {
  if (!lastBackupAt) return true;
  const ts = new Date(lastBackupAt).getTime();
  if (Number.isNaN(ts)) return true;
  return Date.now() - ts > days * 24 * 60 * 60 * 1000;
}

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
