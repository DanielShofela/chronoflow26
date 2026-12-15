import type { Activity, NotificationSoundId } from '../types';
import { getUserTimezone } from '../utils';
import {
  DEFAULT_NOTIFICATION_SOUND_ID,
  DEFAULT_NOTIFICATION_SOUND_VOLUME,
  playNotificationChime,
} from './notificationSoundService';

const SENT_REMINDERS_STORAGE_KEY = 'chronoflow_sent_reminders_v1';

export interface NotificationSoundSettings {
  soundEnabled: boolean;
  soundId: NotificationSoundId;
  soundVolume: number;
}

export interface NotificationCapabilities {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  serviceWorkerSupported: boolean;
  pushManagerSupported: boolean;
  isStandalonePwa: boolean;
  isIOS: boolean;
  canFireWhenOpenOrBackground: boolean;
  closedAppPushAvailable: boolean;
  statusLabel: string;
  detailMessage: string;
}

export function getNotificationCapabilities(): NotificationCapabilities {
  if (typeof window === 'undefined') {
    return {
      supported: false,
      permission: 'unsupported',
      serviceWorkerSupported: false,
      pushManagerSupported: false,
      isStandalonePwa: false,
      isIOS: false,
      canFireWhenOpenOrBackground: false,
      closedAppPushAvailable: false,
      statusLabel: 'Non supportées',
      detailMessage: 'Environnement sans fenêtre navigateur.',
    };
  }

  const supported = 'Notification' in window;
  const permission: NotificationPermission | 'unsupported' = supported
    ? Notification.permission
    : 'unsupported';
  const serviceWorkerSupported = 'serviceWorker' in navigator;
  const pushManagerSupported = 'PushManager' in window;
  const isStandalonePwa =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  const ua = window.navigator.userAgent.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua);

  let statusLabel = 'À activer';
  let detailMessage =
    'Autorisez les notifications système pour recevoir des rappels natifs avant vos activités.';

  if (!supported) {
    statusLabel = 'Non supportées';
    detailMessage =
      isIOS && !isStandalonePwa
        ? 'Sur iPhone et iPad, installez d’abord ChronoFlow sur l’écran d’accueil (Partager → Sur l’écran d’accueil) pour activer les notifications PWA.'
        : 'Ce navigateur ou cet appareil ne prend pas en charge l’API de notifications Web.';
  } else if (permission === 'denied') {
    statusLabel = 'Bloquées';
    detailMessage =
      'Les notifications sont actuellement bloquées par votre navigateur. Réautorisez-les dans les paramètres du site pour recevoir les rappels.';
  } else if (permission === 'granted') {
    statusLabel = 'Autorisées';
    detailMessage =
      'Notifications système actives lorsque ChronoFlow est ouvert ou en arrière-plan (via le Service Worker PWA si disponible). Remarque : sans serveur push dédié (FCM / VAPID), aucun rappel ne peut se déclencher lorsque l’application est complètement fermée.';
  }

  return {
    supported,
    permission,
    serviceWorkerSupported,
    pushManagerSupported,
    isStandalonePwa,
    isIOS,
    canFireWhenOpenOrBackground: supported && permission === 'granted',
    closedAppPushAvailable: false,
    statusLabel,
    detailMessage,
  };
}

export async function requestSystemNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function showSystemNotification(params: {
  title: string;
  body: string;
  tag: string;
  silent?: boolean;
  requireInteraction?: boolean;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const baseOptions: NotificationOptions & { renotify?: boolean } = {
    body: params.body,
    icon: '/icon-192x192.png',
    badge: '/icon-192x192.png',
    tag: params.tag,
    renotify: Boolean(params.requireInteraction),
    requireInteraction: Boolean(params.requireInteraction),
    data: { url: '/' },
  };

  const optionsWithSilent: NotificationOptions & { renotify?: boolean } =
    typeof params.silent === 'boolean' ? { ...baseOptions, silent: params.silent } : baseOptions;

  if ('serviceWorker' in navigator) {
    try {
      const registration = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1200)),
      ]);
      if (registration && typeof registration.showNotification === 'function') {
        try {
          await registration.showNotification(params.title, optionsWithSilent);
          return true;
        } catch {
          // Some browsers disallow silent option combinations; retry without silent
          await registration.showNotification(params.title, baseOptions);
          return true;
        }
      }
    } catch {
      // Fallback to Window Notification API below
    }
  }

  try {
    // eslint-disable-next-line no-new
    new Notification(params.title, optionsWithSilent);
    return true;
  } catch {
    try {
      // eslint-disable-next-line no-new
      new Notification(params.title, baseOptions);
      return true;
    } catch {
      return false;
    }
  }
}

export function buildReminderKey(
  dateKey: string,
  activityId: string,
  hour: number,
  reminderMinutes: number
): string {
  const tz = getUserTimezone();
  return `${dateKey}|${tz}|${activityId}|${hour}|${reminderMinutes}`;
}

function readSentRemindersMap(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SENT_REMINDERS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function hasReminderBeenSent(key: string): boolean {
  const map = readSentRemindersMap();
  return Boolean(map[key]);
}

export function markReminderSent(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    const map = readSentRemindersMap();
    const cutoff = Date.now() - 3 * 24 * 60 * 60 * 1000;
    const pruned: Record<string, number> = {};
    Object.entries(map).forEach(([k, ts]) => {
      if (typeof ts === 'number' && ts >= cutoff) {
        pruned[k] = ts;
      }
    });
    pruned[key] = Date.now();
    window.localStorage.setItem(SENT_REMINDERS_STORAGE_KEY, JSON.stringify(pruned));
  } catch {
    // Ignore storage quota errors
  }
}

async function resolveNotificationSoundDelivery(
  soundSettings?: NotificationSoundSettings,
  isPreview = false
): Promise<{ suppressSystemSound: boolean; customChimePlayed: boolean }> {
  const settings: NotificationSoundSettings = soundSettings ?? {
    soundEnabled: true,
    soundId: DEFAULT_NOTIFICATION_SOUND_ID,
    soundVolume: DEFAULT_NOTIFICATION_SOUND_VOLUME,
  };

  if (!settings.soundEnabled || settings.soundVolume <= 0) {
    // User turned off sound: ask OS notification to stay silent
    return { suppressSystemSound: true, customChimePlayed: false };
  }

  const isForeground =
    typeof document !== 'undefined' && document.visibilityState === 'visible';

  if (isForeground) {
    const played = await playNotificationChime({
      soundId: settings.soundId,
      volume: settings.soundVolume,
      isPreview,
    });
    if (played) {
      // Custom ChronoFlow chime already played cleanly -> suppress OS double beep where supported
      return { suppressSystemSound: true, customChimePlayed: true };
    }
  }

  // App is in background or audio requires a user gesture: let OS/PWA handle sound naturally
  return { suppressSystemSound: false, customChimePlayed: false };
}

export async function sendActivityReminderNotification(
  activity: Activity,
  hour: number,
  soundSettings?: NotificationSoundSettings
): Promise<boolean> {
  const startLabel = `${String(hour).padStart(2, '0')}h00`;
  const mins = activity.reminderMinutes ?? 0;
  const title = `${activity.icon} ${activity.name} • ${startLabel}`;
  const body =
    mins > 0
      ? `Votre créneau de ${startLabel} commence dans ${mins} minute${mins > 1 ? 's' : ''}.`
      : `Votre créneau de ${startLabel} commence maintenant.`;

  const { suppressSystemSound } = await resolveNotificationSoundDelivery(soundSettings, false);

  return showSystemNotification({
    title,
    body,
    tag: `chronoflow-${activity.id}-${hour}`,
    silent: suppressSystemSound,
  });
}

export async function sendActivityAlarmNotification(params: {
  activityName: string;
  activityIcon: string;
  activityId: string;
  hour: number;
  reminderMinutes: number;
  suppressSystemSound: boolean;
}): Promise<boolean> {
  const startLabel = `${String(params.hour).padStart(2, '0')}h00`;
  const mins = params.reminderMinutes;
  const title = `⏰ Alarme · ${params.activityIcon} ${params.activityName} (${startLabel})`;
  const body =
    mins > 0
      ? `Votre créneau de ${startLabel} commence dans ${mins} minute${mins > 1 ? 's' : ''}. Touchez pour ouvrir et arrêter l’alarme.`
      : `Votre créneau de ${startLabel} commence maintenant. Touchez pour ouvrir et arrêter l’alarme.`;

  return showSystemNotification({
    title,
    body,
    tag: `chronoflow-alarm-${params.activityId}-${params.hour}`,
    silent: params.suppressSystemSound,
    requireInteraction: true,
  });
}

export async function sendTestNotification(
  soundSettings?: NotificationSoundSettings
): Promise<{ delivered: boolean; customChimePlayed: boolean }> {
  const { suppressSystemSound, customChimePlayed } = await resolveNotificationSoundDelivery(
    soundSettings,
    true
  );

  const delivered = await showSystemNotification({
    title: '✨ ChronoFlow • Test de notification (14h00)',
    body: 'Parfait ! Vos notifications système discrètes sont opérationnelles sur cet appareil.',
    tag: `chronoflow-test-${Date.now()}`,
    silent: suppressSystemSound,
  });

  return { delivered, customChimePlayed };
}
