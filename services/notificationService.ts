import type { Activity } from '../types';
import { getUserTimezone } from '../utils';

const SENT_REMINDERS_STORAGE_KEY = 'chronoflow_sent_reminders_v1';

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
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions & { renotify?: boolean } = {
    body: params.body,
    icon: '/icon-192x192.png',
    badge: '/icon-192x192.png',
    tag: params.tag,
    renotify: false,
    data: { url: '/' },
  };

  if ('serviceWorker' in navigator) {
    try {
      const registration = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1200)),
      ]);
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(params.title, options);
        return true;
      }
    } catch {
      // Fallback to Window Notification API below
    }
  }

  try {
    // eslint-disable-next-line no-new
    new Notification(params.title, options);
    return true;
  } catch {
    return false;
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

export async function sendActivityReminderNotification(
  activity: Activity,
  hour: number
): Promise<boolean> {
  const startLabel = `${String(hour).padStart(2, '0')}h00`;
  const mins = activity.reminderMinutes ?? 0;
  const title = `${activity.icon} ${activity.name} • ${startLabel}`;
  const body =
    mins > 0
      ? `Votre créneau de ${startLabel} commence dans ${mins} minute${mins > 1 ? 's' : ''}.`
      : `Votre créneau de ${startLabel} commence maintenant.`;

  return showSystemNotification({
    title,
    body,
    tag: `chronoflow-${activity.id}-${hour}`,
  });
}

export async function sendTestNotification(): Promise<boolean> {
  return showSystemNotification({
    title: '✨ ChronoFlow • Test de rappel (14h00)',
    body: 'Parfait ! Vos notifications système fonctionnent sur cet appareil.',
    tag: `chronoflow-test-${Date.now()}`,
  });
}
