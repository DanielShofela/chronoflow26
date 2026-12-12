import { format, getDay } from 'date-fns';
import type { Activity, PlannedActivitySnapshot } from './types';

export function cn(...inputs: (string | undefined | null | false)[]): string {
  return inputs.filter(Boolean).join(' ');
}

export function isColorLight(hex: string): boolean {
  if (!hex) return true;
  let color = hex.startsWith('#') ? hex.substring(1) : hex;
  if (color.length === 3) {
    color = color[0] + color[0] + color[1] + color[1] + color[2] + color[2];
  }
  if (color.length !== 6) {
    return true;
  }
  const r = parseInt(color.substring(0, 2), 16);
  const g = parseInt(color.substring(2, 4), 16);
  const b = parseInt(color.substring(4, 6), 16);
  const yiq = ((r * 299) + (g * 587) + (b * 114)) / 1000;
  return yiq >= 128;
}

export function getLocalDateKey(date: Date = new Date()): string {
  return format(date, 'yyyy-MM-dd');
}

export function parseLocalDateKey(dateKey: string): Date {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    const fallback = new Date();
    fallback.setHours(0, 0, 0, 0);
    return fallback;
  }
  return new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
}

export function getUserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function isActivityScheduledOnDate(activity: Pick<Activity, 'isArchived' | 'isRecurring' | 'days' | 'specificDate'>, date: Date): boolean {
  if (activity.isArchived) return false;
  const isRecurring = activity.isRecurring ?? true;
  if (isRecurring) {
    const dayOfWeek = getDay(date);
    return Array.isArray(activity.days) && activity.days.includes(dayOfWeek);
  }
  return activity.specificDate === getLocalDateKey(date);
}

export function toPlannedSnapshot(activity: Activity): PlannedActivitySnapshot {
  return {
    id: activity.id,
    name: activity.name,
    icon: activity.icon,
    color: activity.color,
    slots: [...activity.slots],
    ...(typeof activity.reminderMinutes === 'number' ? { reminderMinutes: activity.reminderMinutes } : {}),
  };
}

export function resolveActivityForSlot(
  activities: Activity[],
  date: Date,
  hour: number
): Activity | undefined {
  const scheduledMatch = activities.find(
    (a) => isActivityScheduledOnDate(a, date) && a.slots.includes(hour)
  );
  if (scheduledMatch) return scheduledMatch;
  return activities.find((a) => !a.isArchived && a.slots.includes(hour));
}

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'server-device';
  const key = 'chronoflow_device_id';
  let existing = window.localStorage.getItem(key);
  if (!existing || !/^[a-zA-Z0-9_-]{1,128}$/.test(existing)) {
    existing = `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(key, existing);
  }
  return existing;
}

export function getDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Navigateur Web';
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua)) return 'Appareil iOS';
  if (/Android/i.test(ua)) return 'Appareil Android';
  if (/Mac/i.test(ua)) return 'Mac';
  if (/Windows/i.test(ua)) return 'Windows PC';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Navigateur Web';
}