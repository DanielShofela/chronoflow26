import React, { createContext, useContext, useEffect, useMemo, useState, useCallback, type ReactNode } from 'react';
import type {
  AlarmSoundId,
  AppLocalPreferences,
  FirstDayOfWeek,
  LocalProfileExtras,
  NotificationSoundId,
  ReminderMode,
  TextScale,
  TimeFormat,
  UiDensity,
} from '../types';
import { getUserTimezone } from '../utils';
import {
  clampSoundVolume,
  DEFAULT_NOTIFICATION_SOUND_ID,
  DEFAULT_NOTIFICATION_SOUND_VOLUME,
  isValidNotificationSoundId,
} from '../services/notificationSoundService';
import {
  DEFAULT_ALARM_MAX_DURATION_SECONDS,
  DEFAULT_ALARM_SNOOZE_MINUTES,
  DEFAULT_ALARM_SOUND_ID,
  DEFAULT_ALARM_SOUND_VOLUME,
  isValidAlarmSoundId,
  sanitizeAlarmDuration,
  sanitizeAlarmSnoozeMinutes,
} from '../services/alarmService';
import { useAuth } from './AuthContext';

const DEFAULT_PREFERENCES: AppLocalPreferences = {
  timeFormat: '24h',
  firstDayOfWeek: 1,
  timezone: getUserTimezone(),
  textScale: 'normal',
  reducedMotion: false,
  density: 'comfortable',
  defaultReminderMode: 'alarm',
  notificationSoundEnabled: true,
  notificationSoundId: DEFAULT_NOTIFICATION_SOUND_ID,
  notificationSoundVolume: DEFAULT_NOTIFICATION_SOUND_VOLUME,
  alarmsEnabled: true,
  alarmSoundId: DEFAULT_ALARM_SOUND_ID,
  alarmSoundVolume: DEFAULT_ALARM_SOUND_VOLUME,
  alarmMaxDurationSeconds: DEFAULT_ALARM_MAX_DURATION_SECONDS,
  alarmSnoozeEnabled: true,
  alarmSnoozeMinutes: DEFAULT_ALARM_SNOOZE_MINUTES,
};

function sanitizePreferences(saved: Partial<AppLocalPreferences>): AppLocalPreferences {
  return {
    timeFormat: saved.timeFormat === '12h' ? '12h' : '24h',
    firstDayOfWeek: saved.firstDayOfWeek === 0 ? 0 : 1,
    timezone:
      typeof saved.timezone === 'string' && saved.timezone.trim()
        ? saved.timezone
        : getUserTimezone(),
    textScale: saved.textScale === 'large' ? 'large' : 'normal',
    reducedMotion: Boolean(saved.reducedMotion),
    density: saved.density === 'compact' ? 'compact' : 'comfortable',
    // Keep explicit 'notification' choice if saved; default to 'alarm' when never chosen
    defaultReminderMode: saved.defaultReminderMode === 'notification' ? 'notification' : 'alarm',
    notificationSoundEnabled:
      typeof saved.notificationSoundEnabled === 'boolean'
        ? saved.notificationSoundEnabled
        : true,
    notificationSoundId: isValidNotificationSoundId(saved.notificationSoundId)
      ? saved.notificationSoundId
      : DEFAULT_NOTIFICATION_SOUND_ID,
    notificationSoundVolume: clampSoundVolume(saved.notificationSoundVolume),
    alarmsEnabled: typeof saved.alarmsEnabled === 'boolean' ? saved.alarmsEnabled : true,
    alarmSoundId: isValidAlarmSoundId(saved.alarmSoundId)
      ? saved.alarmSoundId
      : DEFAULT_ALARM_SOUND_ID,
    alarmSoundVolume:
      typeof saved.alarmSoundVolume === 'number'
        ? clampSoundVolume(saved.alarmSoundVolume)
        : DEFAULT_ALARM_SOUND_VOLUME,
    alarmMaxDurationSeconds: sanitizeAlarmDuration(saved.alarmMaxDurationSeconds),
    alarmSnoozeEnabled:
      typeof saved.alarmSnoozeEnabled === 'boolean' ? saved.alarmSnoozeEnabled : true,
    alarmSnoozeMinutes: sanitizeAlarmSnoozeMinutes(saved.alarmSnoozeMinutes),
  };
}

const AVATAR_COLORS = ['#0A74EC', '#08D3EF', '#6366f1', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'];

function pickDefaultAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors
  }
}

interface AppPreferencesContextValue {
  preferences: AppLocalPreferences;
  timeFormat: TimeFormat;
  firstDayOfWeek: FirstDayOfWeek;
  timezone: string;
  textScale: TextScale;
  reducedMotion: boolean;
  density: UiDensity;
  defaultReminderMode: ReminderMode;
  notificationSoundEnabled: boolean;
  notificationSoundId: NotificationSoundId;
  notificationSoundVolume: number;
  alarmsEnabled: boolean;
  alarmSoundId: AlarmSoundId;
  alarmSoundVolume: number;
  alarmMaxDurationSeconds: number;
  alarmSnoozeEnabled: boolean;
  alarmSnoozeMinutes: number;
  setTimeFormat: (format: TimeFormat) => void;
  setFirstDayOfWeek: (day: FirstDayOfWeek) => void;
  setTimezone: (timezone: string) => void;
  setTextScale: (scale: TextScale) => void;
  setReducedMotion: (reduced: boolean) => void;
  setDensity: (density: UiDensity) => void;
  setDefaultReminderMode: (mode: ReminderMode) => void;
  setNotificationSoundEnabled: (enabled: boolean) => void;
  setNotificationSoundId: (soundId: NotificationSoundId) => void;
  setNotificationSoundVolume: (volume: number) => void;
  setAlarmsEnabled: (enabled: boolean) => void;
  setAlarmSoundId: (soundId: AlarmSoundId) => void;
  setAlarmSoundVolume: (volume: number) => void;
  setAlarmMaxDurationSeconds: (seconds: number) => void;
  setAlarmSnoozeEnabled: (enabled: boolean) => void;
  setAlarmSnoozeMinutes: (minutes: number) => void;
  profileExtras: LocalProfileExtras;
  updateProfileExtras: (patch: Partial<LocalProfileExtras>) => void;
}

const AppPreferencesContext = createContext<AppPreferencesContextValue | null>(null);

export function AppPreferencesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const scope = user?.uid || 'guest';

  const prefsStorageKey = `chronoflow_app_prefs_${scope}`;
  const profileStorageKey = `chronoflow_profile_extras_${scope}`;

  const [preferences, setPreferences] = useState<AppLocalPreferences>(() => {
    const saved = readJson<Partial<AppLocalPreferences>>(prefsStorageKey, {});
    return sanitizePreferences(saved);
  });

  const [profileExtras, setProfileExtras] = useState<LocalProfileExtras>(() => {
    const defaultUsername = user?.email?.split('@')[0]?.replace(/[^a-zA-Z0-9._-]/g, '').toLowerCase() || '';
    const saved = readJson<Partial<LocalProfileExtras>>(profileStorageKey, {});
    return {
      username: typeof saved.username === 'string' ? saved.username : defaultUsername,
      avatarMode:
        saved.avatarMode === 'google' || saved.avatarMode === 'custom_url' || saved.avatarMode === 'initials'
          ? saved.avatarMode
          : user?.photoURL
          ? 'google'
          : 'initials',
      customPhotoUrl: typeof saved.customPhotoUrl === 'string' ? saved.customPhotoUrl : '',
      avatarColor: typeof saved.avatarColor === 'string' ? saved.avatarColor : pickDefaultAvatarColor(scope),
    };
  });

  // Reload scoped state when auth user changes
  useEffect(() => {
    const savedPrefs = readJson<Partial<AppLocalPreferences>>(prefsStorageKey, {});
    setPreferences(sanitizePreferences(savedPrefs));

    const defaultUsername = user?.email?.split('@')[0]?.replace(/[^a-zA-Z0-9._-]/g, '').toLowerCase() || '';
    const savedProfile = readJson<Partial<LocalProfileExtras>>(profileStorageKey, {});
    setProfileExtras({
      username: typeof savedProfile.username === 'string' ? savedProfile.username : defaultUsername,
      avatarMode:
        savedProfile.avatarMode === 'google' ||
        savedProfile.avatarMode === 'custom_url' ||
        savedProfile.avatarMode === 'initials'
          ? savedProfile.avatarMode
          : user?.photoURL
          ? 'google'
          : 'initials',
      customPhotoUrl: typeof savedProfile.customPhotoUrl === 'string' ? savedProfile.customPhotoUrl : '',
      avatarColor:
        typeof savedProfile.avatarColor === 'string'
          ? savedProfile.avatarColor
          : pickDefaultAvatarColor(scope),
    });
  }, [prefsStorageKey, profileStorageKey, scope, user?.email, user?.photoURL]);

  // Apply real DOM attributes for accessibility & density
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.setAttribute('data-text-scale', preferences.textScale);
    root.setAttribute('data-density', preferences.density);
    const systemReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    root.setAttribute('data-reduced-motion', String(preferences.reducedMotion || systemReduced));
  }, [preferences.textScale, preferences.density, preferences.reducedMotion]);

  const updatePreferences = useCallback(
    (patch: Partial<AppLocalPreferences>) => {
      setPreferences((prev) => {
        const hasChange = (Object.keys(patch) as Array<keyof AppLocalPreferences>).some(
          (key) => prev[key] !== patch[key]
        );
        if (!hasChange) return prev;
        const next = { ...prev, ...patch };
        writeJson(prefsStorageKey, next);
        return next;
      });
    },
    [prefsStorageKey]
  );

  const updateProfileExtras = useCallback(
    (patch: Partial<LocalProfileExtras>) => {
      setProfileExtras((prev) => {
        const hasChange = (Object.keys(patch) as Array<keyof LocalProfileExtras>).some(
          (key) => prev[key] !== patch[key]
        );
        if (!hasChange) return prev;
        const next = { ...prev, ...patch };
        writeJson(profileStorageKey, next);
        return next;
      });
    },
    [profileStorageKey]
  );

  const setTimeFormat = useCallback(
    (timeFormat: TimeFormat) => updatePreferences({ timeFormat }),
    [updatePreferences]
  );
  const setFirstDayOfWeek = useCallback(
    (firstDayOfWeek: FirstDayOfWeek) => updatePreferences({ firstDayOfWeek }),
    [updatePreferences]
  );
  const setTimezone = useCallback(
    (timezone: string) => updatePreferences({ timezone }),
    [updatePreferences]
  );
  const setTextScale = useCallback(
    (textScale: TextScale) => updatePreferences({ textScale }),
    [updatePreferences]
  );
  const setReducedMotion = useCallback(
    (reducedMotion: boolean) => updatePreferences({ reducedMotion }),
    [updatePreferences]
  );
  const setDensity = useCallback(
    (density: UiDensity) => updatePreferences({ density }),
    [updatePreferences]
  );
  const setDefaultReminderMode = useCallback(
    (defaultReminderMode: ReminderMode) => updatePreferences({ defaultReminderMode }),
    [updatePreferences]
  );
  const setNotificationSoundEnabled = useCallback(
    (notificationSoundEnabled: boolean) => updatePreferences({ notificationSoundEnabled }),
    [updatePreferences]
  );
  const setNotificationSoundId = useCallback(
    (notificationSoundId: NotificationSoundId) => updatePreferences({ notificationSoundId }),
    [updatePreferences]
  );
  const setNotificationSoundVolume = useCallback(
    (volume: number) =>
      updatePreferences({ notificationSoundVolume: clampSoundVolume(volume) }),
    [updatePreferences]
  );
  const setAlarmsEnabled = useCallback(
    (alarmsEnabled: boolean) => updatePreferences({ alarmsEnabled }),
    [updatePreferences]
  );
  const setAlarmSoundId = useCallback(
    (alarmSoundId: AlarmSoundId) => updatePreferences({ alarmSoundId }),
    [updatePreferences]
  );
  const setAlarmSoundVolume = useCallback(
    (volume: number) =>
      updatePreferences({ alarmSoundVolume: clampSoundVolume(volume) }),
    [updatePreferences]
  );
  const setAlarmMaxDurationSeconds = useCallback(
    (seconds: number) =>
      updatePreferences({ alarmMaxDurationSeconds: sanitizeAlarmDuration(seconds) }),
    [updatePreferences]
  );
  const setAlarmSnoozeEnabled = useCallback(
    (alarmSnoozeEnabled: boolean) => updatePreferences({ alarmSnoozeEnabled }),
    [updatePreferences]
  );
  const setAlarmSnoozeMinutes = useCallback(
    (minutes: number) =>
      updatePreferences({ alarmSnoozeMinutes: sanitizeAlarmSnoozeMinutes(minutes) }),
    [updatePreferences]
  );

  const value = useMemo<AppPreferencesContextValue>(
    () => ({
      preferences,
      timeFormat: preferences.timeFormat,
      firstDayOfWeek: preferences.firstDayOfWeek,
      timezone: preferences.timezone,
      textScale: preferences.textScale,
      reducedMotion: preferences.reducedMotion,
      density: preferences.density,
      defaultReminderMode: preferences.defaultReminderMode,
      notificationSoundEnabled: preferences.notificationSoundEnabled,
      notificationSoundId: preferences.notificationSoundId,
      notificationSoundVolume: preferences.notificationSoundVolume,
      alarmsEnabled: preferences.alarmsEnabled,
      alarmSoundId: preferences.alarmSoundId,
      alarmSoundVolume: preferences.alarmSoundVolume,
      alarmMaxDurationSeconds: preferences.alarmMaxDurationSeconds,
      alarmSnoozeEnabled: preferences.alarmSnoozeEnabled,
      alarmSnoozeMinutes: preferences.alarmSnoozeMinutes,
      setTimeFormat,
      setFirstDayOfWeek,
      setTimezone,
      setTextScale,
      setReducedMotion,
      setDensity,
      setDefaultReminderMode,
      setNotificationSoundEnabled,
      setNotificationSoundId,
      setNotificationSoundVolume,
      setAlarmsEnabled,
      setAlarmSoundId,
      setAlarmSoundVolume,
      setAlarmMaxDurationSeconds,
      setAlarmSnoozeEnabled,
      setAlarmSnoozeMinutes,
      profileExtras,
      updateProfileExtras,
    }),
    [
      preferences,
      profileExtras,
      setTimeFormat,
      setFirstDayOfWeek,
      setTimezone,
      setTextScale,
      setReducedMotion,
      setDensity,
      setDefaultReminderMode,
      setNotificationSoundEnabled,
      setNotificationSoundId,
      setNotificationSoundVolume,
      setAlarmsEnabled,
      setAlarmSoundId,
      setAlarmSoundVolume,
      setAlarmMaxDurationSeconds,
      setAlarmSnoozeEnabled,
      setAlarmSnoozeMinutes,
      updateProfileExtras,
    ]
  );

  return (
    <AppPreferencesContext.Provider value={value}>
      {children}
    </AppPreferencesContext.Provider>
  );
}

export function useAppPreferences(): AppPreferencesContextValue {
  const ctx = useContext(AppPreferencesContext);
  if (!ctx) {
    return {
      preferences: DEFAULT_PREFERENCES,
      ...DEFAULT_PREFERENCES,
      setTimeFormat: () => {},
      setFirstDayOfWeek: () => {},
      setTimezone: () => {},
      setTextScale: () => {},
      setReducedMotion: () => {},
      setDensity: () => {},
      setDefaultReminderMode: () => {},
      setNotificationSoundEnabled: () => {},
      setNotificationSoundId: () => {},
      setNotificationSoundVolume: () => {},
      setAlarmsEnabled: () => {},
      setAlarmSoundId: () => {},
      setAlarmSoundVolume: () => {},
      setAlarmMaxDurationSeconds: () => {},
      setAlarmSnoozeEnabled: () => {},
      setAlarmSnoozeMinutes: () => {},
      profileExtras: {
        username: '',
        avatarMode: 'initials',
        customPhotoUrl: '',
        avatarColor: '#0A74EC',
      },
      updateProfileExtras: () => {},
    };
  }
  return ctx;
}
