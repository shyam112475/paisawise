import { useEffect } from 'react';
import type { AppSettings } from '../types';
import { getTodayISO } from '../utils/format';

export function useReminder(
  settings: AppSettings,
  onTriggerInApp: () => void,
  onMarkSent: (today: string) => void
) {
  useEffect(() => {
    if (!settings.reminderEnabled) return;

    const checkReminder = () => {
      const today = getTodayISO();
      if (settings.lastReminderDate === today) return;

      const [targetHour, targetMin] = settings.reminderTime.split(':').map(Number);
      if (Number.isNaN(targetHour) || Number.isNaN(targetMin)) return;

      const now = new Date();
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      const targetMinutes = targetHour * 60 + targetMin;

      if (currentMinutes >= targetMinutes) {
        onMarkSent(today);
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
            new Notification('Paisawise Daily Check-in', {
              body: "Don't forget to log today's expenses.",
              icon: '/pwa-192x192.png',
            });
          } catch {
            onTriggerInApp();
          }
        } else {
          onTriggerInApp();
        }
      }
    };

    checkReminder();
    const timer = window.setInterval(checkReminder, 30000);
    return () => window.clearInterval(timer);
  }, [
    settings.reminderEnabled,
    settings.reminderTime,
    settings.lastReminderDate,
    onTriggerInApp,
    onMarkSent,
  ]);
}
