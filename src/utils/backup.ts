import type { AppData } from '../types';
import { getTodayISO } from './format';

export function downloadFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function triggerJsonBackupDownload(data: AppData): string {
  const timestamp = new Date().toISOString();
  const payload: AppData = {
    ...data,
    settings: {
      ...data.settings,
      lastBackupAt: timestamp,
    },
  };
  const json = JSON.stringify(payload, null, 2);
  downloadFile(`paisawise-backup-${getTodayISO()}.json`, json, 'application/json');
  return timestamp;
}
