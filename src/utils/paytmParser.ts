import * as pdfjsLib from 'pdfjs-dist';
import { UNCLEAR_CATEGORY_ID } from '../db/storage';
import type {
  Category,
  MerchantRule,
  ParsedImportEntry,
  ParsedSMSResult,
  Transaction,
} from '../types';
import { generateId, getTodayISO, toLocalISODate } from './format';

// Use locally bundled PDF.js worker so PDF parsing works 100% offline
pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

const MONTHS_MAP: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

export function makeImportFingerprint(date: string, amount: number, description: string): string {
  const normDesc = description.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 48);
  return `${date}|${amount.toFixed(2)}|${normDesc}`;
}

export function buildExistingFingerprints(transactions: Transaction[]): Set<string> {
  const set = new Set<string>();
  for (const tx of transactions) {
    if (tx.importFingerprint) {
      set.add(tx.importFingerprint);
    }
    const label = tx.merchant || tx.notes || '';
    if (label) {
      set.add(makeImportFingerprint(tx.date, tx.amount, label));
    }
  }
  return set;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function doesKeywordMatch(description: string, keyword: string): boolean {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return false;
  const desc = description.toLowerCase();
  // Short 1-2 char keywords (e.g. "Vi", "PG") require token boundaries to avoid false positives in names like "Ravi" or "LPG"
  if (kw.length <= 2) {
    const pattern = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(kw)}(?:$|[^a-z0-9])`, 'i');
    return pattern.test(desc);
  }
  return desc.includes(kw);
}

export function getUnclearCategoryId(categories: Category[]): string {
  return (
    categories.find(
      (c) => c.id === UNCLEAR_CATEGORY_ID || c.name.toLowerCase() === 'unclear'
    )?.id ?? UNCLEAR_CATEGORY_ID
  );
}

export function matchMerchantRule(
  description: string,
  merchantRules: MerchantRule[],
  categories: Category[]
): { categoryId: string; matchedKeyword?: string; needsReview: boolean } {
  const unclearId = getUnclearCategoryId(categories);

  for (const rule of merchantRules) {
    if (!rule.keyword.trim()) continue;
    if (doesKeywordMatch(description, rule.keyword)) {
      const catExists = categories.some((c) => c.id === rule.categoryId);
      if (catExists) {
        return {
          categoryId: rule.categoryId,
          matchedKeyword: rule.keyword,
          needsReview: rule.categoryId === unclearId,
        };
      }
    }
  }

  return {
    categoryId: unclearId,
    needsReview: true,
  };
}

export function extractMerchantKeyword(description: string): string {
  let s = description.trim();
  s = s.replace(
    /^(?:paid\s+to|sent\s+to|money\s+sent\s+to|transfer\s+to|payment\s+to|received\s+from|credited\s+from|upi[-\s/]+)\s*/i,
    ''
  );
  s = s.replace(/\s+(?:via|on|ref|utr|upi|avl|bal)\b.*$/i, '');
  s = s.replace(/\s*[a-z0-9._-]+@[a-z0-9.-]+\s*/gi, ' ');
  s = s.replace(/\s+/g, ' ').replace(/^[-,:;\s]+|[-,:;\s]+$/g, '').trim();
  return s || description.trim();
}

export function sortParsedEntriesForReview(
  entries: ParsedImportEntry[]
): ParsedImportEntry[] {
  return [...entries].sort((a, b) => {
    const rank = (item: ParsedImportEntry) => {
      if (item.isDuplicate) return 2;
      if (item.needsReview) return 0;
      return 1;
    };
    return rank(a) - rank(b);
  });
}

export function guessCategoryId(
  description: string,
  type: 'expense' | 'income',
  categories: Category[]
): string {
  const text = description.toLowerCase();
  const findByName = (name: string) =>
    categories.find((c) => c.name.toLowerCase() === name.toLowerCase())?.id;

  if (type === 'income') {
    if (/salary|payroll|stipend|wages/.test(text)) return findByName('Salary') ?? 'cat_other';
    if (/cashback|reward|scratch/.test(text)) return findByName('Cashback') ?? 'cat_other';
    if (/refund|reversal|return/.test(text)) return findByName('Refund') ?? 'cat_other';
    if (/gift|birthday|bonus/.test(text)) return findByName('Gift') ?? 'cat_other';
    return findByName('Other') ?? 'cat_other';
  }

  if (/swiggy|zomato|food|cafe|coffee|tea|chai|restaurant|dhaba|bakery|pizza|burger|biryani|kfc|mcdonald|dominos|starbucks/.test(text)) {
    return findByName('Food') ?? 'cat_other';
  }
  if (/uber|ola|rapido|metro|irctc|train|flight|indigo|bus|petrol|diesel|fuel|hpcl|bpcl|iocl|fastag|parking|auto|cab/.test(text)) {
    return findByName('Travel') ?? 'cat_other';
  }
  if (/jio|airtel|vodafone|vi |bsnl|recharge|prepaid|postpaid|dth|tatasky|tata play/.test(text)) {
    return findByName('Recharge') ?? 'cat_other';
  }
  if (/electricity|power|bescom|msedcl|tata power|water|gas|indane|bharatgas|hp gas|broadband|wifi|act fibernet|bill/.test(text)) {
    return findByName('Bills') ?? 'cat_other';
  }
  if (/bigbasket|blinkit|zepto|instamart|dmart|grocery|supermarket|mart|dairy|milk|fruit|veg|kirana|reliance fresh|jiomart/.test(text)) {
    return findByName('Groceries') ?? 'cat_other';
  }
  if (/amazon|flipkart|myntra|ajio|meesho|nykaa|decathlon|mall|store|shopping|croma|reliance digital/.test(text)) {
    return findByName('Shopping') ?? 'cat_other';
  }
  if (/pharmacy|apollo|medplus|1mg|pharmeasy|hospital|clinic|doctor|lab|health|medical|dental/.test(text)) {
    return findByName('Health') ?? 'cat_other';
  }
  if (/rent|landlord|nobroker|maintenance|society/.test(text)) {
    return findByName('Rent') ?? 'cat_other';
  }
  if (/netflix|spotify|prime|hotstar|bookmyshow|pvr|inox|cinema|movie|game|youtube|playstation/.test(text)) {
    return findByName('Entertainment') ?? 'cat_other';
  }

  return findByName('Other') ?? 'cat_other';
}

export function parseFlexibleDate(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(s);
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (!Number.isNaN(d.getTime())) return toLocalISODate(d);
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY (with optional time)
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(s);
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    let year = Number(m[3]);
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const d = new Date(year, month - 1, day);
      if (!Number.isNaN(d.getTime())) return toLocalISODate(d);
    }
  }

  // DD MMM YYYY or DD-MMM-YYYY or DD MMM, YYYY (e.g. "04 Dec 2026" or "04-Dec-26")
  m = /(\d{1,2})[\s-]+([A-Za-z]{3,9})[\s,-]+(\d{2,4})/.exec(s);
  if (m) {
    const day = Number(m[1]);
    const monIdx = MONTHS_MAP[m[2].toLowerCase()];
    let year = Number(m[3]);
    if (year < 100) year += 2000;
    if (monIdx !== undefined && day >= 1 && day <= 31) {
      const d = new Date(year, monIdx, day);
      if (!Number.isNaN(d.getTime())) return toLocalISODate(d);
    }
  }

  // MMM DD, YYYY
  m = /([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})/.exec(s);
  if (m) {
    const monIdx = MONTHS_MAP[m[1].toLowerCase()];
    const day = Number(m[2]);
    const year = Number(m[3]);
    if (monIdx !== undefined && day >= 1 && day <= 31) {
      const d = new Date(year, monIdx, day);
      if (!Number.isNaN(d.getTime())) return toLocalISODate(d);
    }
  }

  return null;
}

function parseAmountNumber(raw: string): number | null {
  const cleaned = raw
    .replace(/[₹$,\s]/g, '')
    .replace(/(rs\.?|inr)/gi, '')
    .trim();
  if (!cleaned) return null;
  const num = Number(cleaned.replace(/^[+-]/, '').replace(/^\((.*)\)$/, '$1'));
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 100) / 100;
}

function parseCSVRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field.trim());
        if (row.some((c) => c !== '')) rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field.trim());
        if (row.some((c) => c !== '')) rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  row.push(field.trim());
  if (row.some((c) => c !== '')) rows.push(row);
  return rows;
}

export function parsePaytmCSV(
  csvText: string,
  categories: Category[],
  existingTransactions: Transaction[],
  merchantRules: MerchantRule[] = [],
  defaultAccountId = 'acc_paytm'
): ParsedImportEntry[] {
  const rows = parseCSVRows(csvText);
  if (rows.length < 2) {
    return parsePaytmText(
      csvText,
      categories,
      existingTransactions,
      merchantRules,
      defaultAccountId
    );
  }

  // Locate header row (first row containing date/amount/debit/credit/details)
  let headerIdx = 0;
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const joined = rows[i].join(' ').toLowerCase();
    if (
      (joined.includes('date') || joined.includes('time')) &&
      (joined.includes('amount') ||
        joined.includes('debit') ||
        joined.includes('credit') ||
        joined.includes('details') ||
        joined.includes('activity') ||
        joined.includes('particulars'))
    ) {
      headerIdx = i;
      break;
    }
  }

  const headers = rows[headerIdx].map((h) => h.toLowerCase().trim());
  const colIdx = (patterns: RegExp[]) =>
    headers.findIndex((h) => patterns.some((p) => p.test(h)));

  const dateCol = colIdx([/^date$/, /transaction\s*date/, /date/]);
  const descCol = colIdx([
    /transaction\s*details/,
    /particulars/,
    /activity/,
    /narration/,
    /description/,
    /merchant/,
    /details/,
  ]);
  const extraDescCol = colIdx([/other\s*transaction/, /remark/, /notes/, /comment/]);
  const debitCol = colIdx([/^debit$/, /withdrawal/, /debit\s*amount/, /dr/]);
  const creditCol = colIdx([/^credit$/, /deposit/, /credit\s*amount/, /cr/]);
  const amountCol = colIdx([/^amount$/, /txn\s*amount/, /transaction\s*amount/]);
  const typeCol = colIdx([/^type$/, /dr\/cr/, /transaction\s*type/]);
  const statusCol = colIdx([/^status$/, /state/]);

  if (dateCol === -1 && amountCol === -1 && debitCol === -1 && creditCol === -1) {
    return parsePaytmText(
      csvText,
      categories,
      existingTransactions,
      merchantRules,
      defaultAccountId
    );
  }

  const existingSet = buildExistingFingerprints(existingTransactions);
  const results: ParsedImportEntry[] = [];

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    if (r.length < 2) continue;

    if (statusCol !== -1) {
      const status = (r[statusCol] ?? '').toLowerCase();
      if (/fail|cancel|declined|pending/.test(status)) continue;
    }

    const rawDate = dateCol !== -1 ? r[dateCol] ?? '' : r[0] ?? '';
    const date = parseFlexibleDate(rawDate);
    if (!date) continue;

    let amount: number | null = null;
    let type: 'expense' | 'income' = 'expense';

    const debitVal = debitCol !== -1 ? parseAmountNumber(r[debitCol] ?? '') : null;
    const creditVal = creditCol !== -1 ? parseAmountNumber(r[creditCol] ?? '') : null;

    if (debitVal !== null && debitVal > 0) {
      amount = debitVal;
      type = 'expense';
    } else if (creditVal !== null && creditVal > 0) {
      amount = creditVal;
      type = 'income';
    } else if (amountCol !== -1) {
      const rawAmt = r[amountCol] ?? '';
      amount = parseAmountNumber(rawAmt);
      if (amount !== null) {
        const typeStr = typeCol !== -1 ? (r[typeCol] ?? '').toLowerCase() : '';
        if (
          rawAmt.trim().startsWith('+') ||
          /credit|cr|received|refund|cashback|deposit/.test(typeStr)
        ) {
          type = 'income';
        } else if (
          rawAmt.trim().startsWith('-') ||
          /debit|dr|paid|sent|withdraw/.test(typeStr)
        ) {
          type = 'expense';
        }
      }
    }

    if (amount === null || amount <= 0) continue;

    let description = descCol !== -1 ? r[descCol] ?? '' : '';
    const extra =
      extraDescCol !== -1 && extraDescCol !== descCol ? r[extraDescCol] ?? '' : '';
    if (extra && !description.toLowerCase().includes(extra.toLowerCase())) {
      description = description ? `${description} — ${extra}` : extra;
    }
    description = description.replace(/\s+/g, ' ').trim() || 'Statement transaction';

    if (amountCol !== -1 && typeCol === -1) {
      const rawAmt = (r[amountCol] ?? '').trim();
      if (!rawAmt.startsWith('+') && !rawAmt.startsWith('-')) {
        if (/received\s*from|refund|cashback|added\s*to|credited/i.test(description)) {
          type = 'income';
        }
      }
    }

    const fingerprint = makeImportFingerprint(date, amount, description);
    const isDuplicate = existingSet.has(fingerprint);
    const ruleMatch = matchMerchantRule(description, merchantRules, categories);

    results.push({
      tempId: generateId('imp'),
      date,
      amount,
      type,
      description,
      categoryId: ruleMatch.categoryId,
      needsReview: ruleMatch.needsReview,
      matchedKeyword: ruleMatch.matchedKeyword,
      accountId: defaultAccountId,
      include: !isDuplicate,
      isDuplicate,
      fingerprint,
    });
  }

  return sortParsedEntriesForReview(results);
}

export function parsePaytmText(
  rawText: string,
  categories: Category[],
  existingTransactions: Transaction[],
  merchantRules: MerchantRule[] = [],
  defaultAccountId = 'acc_paytm'
): ParsedImportEntry[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const existingSet = buildExistingFingerprints(existingTransactions);
  const results: ParsedImportEntry[] = [];

  const datePattern =
    /(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2}[\s-]+[A-Za-z]{3,9}[\s,-]+\d{2,4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})/;
  const amountPattern =
    /([+-])?\s*(?:₹|Rs\.?|INR)?\s*(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*(DR|CR)?/gi;

  // Group multi-line blocks when a line starts with a date
  const blocks: string[] = [];
  for (const line of lines) {
    if (datePattern.test(line)) {
      blocks.push(line);
    } else if (blocks.length > 0 && blocks[blocks.length - 1].length < 220) {
      blocks[blocks.length - 1] += ' ' + line;
    } else {
      blocks.push(line);
    }
  }

  for (const block of blocks) {
    // Skip obvious header / footer noise
    if (
      /^(date|page\s+\d|opening\s+balance|closing\s+balance|statement\s+summary|total\s+)/i.test(
        block
      )
    ) {
      continue;
    }

    const dMatch = datePattern.exec(block);
    if (!dMatch) continue;
    const date = parseFlexibleDate(dMatch[1]);
    if (!date) continue;

    // Strip the matched date before extracting amounts so date numbers aren't parsed as amounts
    const withoutDate = (
      block.slice(0, dMatch.index) +
      ' ' +
      block.slice(dMatch.index + dMatch[0].length)
    ).replace(/\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?\b/gi, ' ');

    const matches = Array.from(withoutDate.matchAll(amountPattern))
      .map((m) => ({
        raw: m[0],
        sign: m[1] ?? '',
        value: parseAmountNumber(m[2] ?? ''),
        drcr: (m[3] ?? '').toUpperCase(),
        hasCurrencyOrDecimal: /₹|Rs|INR|\.\d{2}|[+-]/i.test(m[0]),
      }))
      .filter(
        (m) =>
          m.value !== null &&
          m.value > 0 &&
          (m.hasCurrencyOrDecimal || m.value < 10000000)
      );

    if (matches.length === 0) continue;

    // Prefer a match with currency/decimal/sign, otherwise take the last reasonable amount on the line
    const preferred =
      matches.filter((m) => m.hasCurrencyOrDecimal).pop() ?? matches[matches.length - 1];

    if (!preferred || preferred.value === null) continue;

    let type: 'expense' | 'income' = 'expense';
    if (
      preferred.sign === '+' ||
      preferred.drcr === 'CR' ||
      /\b(received|credited|credit|refund|cashback|added|deposit)\b/i.test(withoutDate)
    ) {
      type = 'income';
    }
    if (
      preferred.sign === '-' ||
      preferred.drcr === 'DR' ||
      /\b(paid\s+to|sent\s+to|debited|debit|withdrawn)\b/i.test(withoutDate)
    ) {
      type = 'expense';
    }

    const description =
      withoutDate
        .replace(preferred.raw, ' ')
        .replace(/\b(UPI|IMPS|NEFT|DEBIT|CREDIT|DR|CR|Ref\s*No\.?:?\s*\w+|UTR\s*:?\s*\w+)\b/gi, ' ')
        .replace(/[|•,]+/g, ' ')
        .replace(/\s+/g, ' ')
        .replace(/^[-:;\s]+|[-:;\s]+$/g, '')
        .trim() || 'Statement transaction';

    const fingerprint = makeImportFingerprint(date, preferred.value, description);
    const isDuplicate = existingSet.has(fingerprint);
    const cleanDesc = description.slice(0, 100);
    const ruleMatch = matchMerchantRule(cleanDesc, merchantRules, categories);

    results.push({
      tempId: generateId('imp'),
      date,
      amount: preferred.value,
      type,
      description: cleanDesc,
      categoryId: ruleMatch.categoryId,
      needsReview: ruleMatch.needsReview,
      matchedKeyword: ruleMatch.matchedKeyword,
      accountId: defaultAccountId,
      include: !isDuplicate,
      isDuplicate,
      fingerprint,
    });
  }

  return sortParsedEntriesForReview(results);
}

export async function extractTextFromPDF(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: buffer });
  const pdf = await loadingTask.promise;
  const pageTexts: string[] = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    type Item = { str: string; x: number; y: number };
    const items: Item[] = [];

    for (const raw of content.items) {
      if ('str' in raw && raw.str.trim()) {
        const transform = raw.transform as number[];
        items.push({
          str: raw.str,
          x: transform[4] ?? 0,
          y: transform[5] ?? 0,
        });
      }
    }

    // Sort top-to-bottom (descending Y), then left-to-right (ascending X)
    items.sort((a, b) => {
      if (Math.abs(a.y - b.y) > 4) return b.y - a.y;
      return a.x - b.x;
    });

    const lines: string[] = [];
    let currentLine: Item[] = [];
    let currentY: number | null = null;

    for (const item of items) {
      if (currentY === null || Math.abs(item.y - currentY) <= 4) {
        currentLine.push(item);
        if (currentY === null) currentY = item.y;
      } else {
        currentLine.sort((a, b) => a.x - b.x);
        lines.push(currentLine.map((i) => i.str).join(' '));
        currentLine = [item];
        currentY = item.y;
      }
    }
    if (currentLine.length > 0) {
      currentLine.sort((a, b) => a.x - b.x);
      lines.push(currentLine.map((i) => i.str).join(' '));
    }

    pageTexts.push(lines.join('\n'));
  }

  return pageTexts.join('\n');
}

export function parsePaytmSMS(
  smsText: string,
  categories: Category[],
  merchantRules: MerchantRule[] = []
): ParsedSMSResult {
  const clean = smsText.replace(/\s+/g, ' ').trim();

  // Extract amount: Rs. 245.00, INR 1,250, ₹499
  const amtMatch = /(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d{1,2})?)/i.exec(clean);
  const amount = amtMatch ? parseAmountNumber(amtMatch[1]) : null;

  // Determine debit vs credit
  let type: 'expense' | 'income' = 'expense';
  if (/\b(received|credited|credit|refund|cashback|deposited|added)\b/i.test(clean)) {
    type = 'income';
  }
  if (/\b(paid|debited|debit|sent|spent|withdrawn|purchase)\b/i.test(clean)) {
    // Watch for "debited ... Swiggy credited" bank alerts where user is debited
    if (!/\byou\s+received\b|\bmoney\s+received\b|\bcredited\s+to\s+your\b/i.test(clean)) {
      type = 'expense';
    }
  }

  // Extract date if present
  const dateMatch = /(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2}[\s-]+[A-Za-z]{3,9}[\s,-]+\d{2,4})/.exec(clean);
  const date = (dateMatch && parseFlexibleDate(dateMatch[1])) || getTodayISO();

  // Extract merchant / counterparty
  let merchant = '';
  const merchantPatterns = [
    /(?:paid|sent)\s+(?:rs\.?|inr|₹)?[\d,.\s]*\s+to\s+([A-Za-z0-9\s.&'-]{2,40}?)(?:\s+(?:on|via|from|using|for|at|ref|upi)\b|[.,;]|$)/i,
    /received\s+(?:rs\.?|inr|₹)?[\d,.\s]*\s+from\s+([A-Za-z0-9\s.&'-]{2,40}?)(?:\s+(?:on|via|in|into|ref|upi)\b|[.,;]|$)/i,
    /(?:at|to|info[:\s]+)\s*([A-Za-z0-9\s.&'-]{2,35}?)(?:\s+(?:on|via|ref|upi|avl|bal)\b|[.,;]|$)/i,
  ];

  for (const pat of merchantPatterns) {
    const m = pat.exec(clean);
    if (m && m[1]) {
      merchant = m[1].trim();
      break;
    }
  }

  // Account hint
  let accountId: string | undefined;
  if (/paytm\s*wallet/i.test(clean)) {
    accountId = 'acc_paytm';
  } else if (/a\/c|acct|account|bank|hdfc|sbi|icici|axis|kotak|upi/i.test(clean)) {
    accountId = /paytm/i.test(clean) && !/a\/c/i.test(clean) ? 'acc_paytm' : 'acc_bank';
  }

  const ruleMatch = matchMerchantRule(merchant || clean, merchantRules, categories);
  const categoryId = !ruleMatch.needsReview
    ? ruleMatch.categoryId
    : guessCategoryId(merchant || clean, type, categories);

  return {
    amount,
    type,
    merchant,
    date,
    accountId,
    categoryId,
    rawText: smsText,
  };
}
