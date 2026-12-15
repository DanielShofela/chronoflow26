import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { format, addDays, getDayOfYear, isBefore, getDay, isToday } from 'date-fns';
import { fr } from 'date-fns/locale/fr';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  Pin,
  Lock,
  LogIn,
  Shield,
  Megaphone,
  Wrench,
  Ban,
  LogOut,
  Sparkles,
  Calendar,
} from 'lucide-react';
import type { ActiveAlarmInstance, Activity, ViewType } from './types';
import { verses } from './data/verses';
import { useAuth } from './contexts/AuthContext';
import { useAppPreferences } from './contexts/AppPreferencesContext';
import { useChronoData } from './hooks/useChronoData';
import { useAdminRole } from './hooks/useAdminRole';
import { usePlatformConfig } from './hooks/usePlatformConfig';
import { bootstrapFirstSuperAdmin } from './services/adminService';
import {
  detectLegacyLocalData,
  downloadBackupJson,
  hasLegacyLocalData,
} from './services/migrationService';
import { cn, getLocalDateKey, isActivityScheduledOnDate } from './utils';
import {
  buildReminderKey,
  hasReminderBeenSent,
  markReminderSent,
  sendActivityAlarmNotification,
  sendActivityReminderNotification,
  type NotificationSoundSettings,
} from './services/notificationService';
import { attachGlobalAudioUnlock, unlockAudioContext } from './services/notificationSoundService';
import {
  consumeDueSnoozedAlarms,
  scheduleSnoozedAlarm,
  startAlarmRingtone,
  stopAlarmRingtone,
} from './services/alarmService';
import { registerSW } from 'virtual:pwa-register';
import { Clock24h } from './components/Clock24h';
import { ActivityList } from './components/ActivityList';
import { ActivitiesView } from './components/ActivitiesView';
import { SettingsView } from './components/SettingsView';
import { AccountView } from './components/AccountView';
import { StatsView } from './components/StatsView';
import { FaqView } from './components/FaqView';
import { DailyVerse } from './components/DailyVerse';
import { PictureInPictureClock } from './components/PictureInPictureClock';
import { UpdateToast } from './components/UpdateToast';
import { ConnectionStatusToast } from './components/ConnectionStatusToast';
import { InstallPrompt } from './components/InstallPrompt';
import { InstallGuideModal } from './components/InstallGuideModal';
import { OnboardingGuide } from './components/OnboardingGuide';
import { BottomNavBar } from './components/BottomNavBar';
import { AuthModal } from './components/AuthModal';
import { MigrationModal } from './components/MigrationModal';
import { AdminConsole } from './components/admin/AdminConsole';
import { AlarmOverlayModal } from './components/AlarmOverlayModal';
import { BrandLogo, BrandAppIcon } from './components/BrandLogo';
import { UserAvatar } from './components/UserAvatar';
import { usePWAInstall } from './hooks/usePWAInstall';

export default function App() {
  const { user, isCloudReady, signOut } = useAuth();
  const {
    profileExtras,
    timeFormat,
    setTimezone,
    defaultReminderMode,
    notificationSoundEnabled,
    notificationSoundId,
    notificationSoundVolume,
    alarmsEnabled,
    alarmSoundId,
    alarmSoundVolume,
    alarmMaxDurationSeconds,
    alarmSnoozeEnabled,
    alarmSnoozeMinutes,
  } = useAppPreferences();
  const {
    role,
    isAdmin,
    isSuperAdmin,
    hasPermission,
    isSuspended,
    canBootstrapSuperAdmin,
  } = useAdminRole();
  const platformConfig = usePlatformConfig();
  const {
    activities,
    deletedActivities,
    completedSlots,
    dailyPlans,
    showVerse,
    showOnboarding,
    notificationsEnabled,
    cloudTimezone,
    syncStatus,
    devices,
    currentDeviceId,
    saveActivity,
    archiveActivity,
    moveActivityToTrash,
    restoreActivityFromTrash,
    permanentlyDeleteFromTrash,
    emptyTrash,
    resetGuestLocalData,
    toggleSlot,
    ensurePastDaySnapshot,
    syncTodayPlanSnapshot,
    setShowVerse,
    setShowOnboarding,
    setNotificationsEnabled,
    updateCloudProfileName,
    updateCloudTimezone,
    syncThemePreference,
  } = useChronoData();

  const [selectedDate, setSelectedDate] = useState(new Date());
  const [currentView, setCurrentView] = useState<ViewType>('main');
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isPipEnabled, setPipEnabled] = useState(false);
  const [isPipSupported, setIsPipSupported] = useState(false);
  const [showUpdateToast, setShowUpdateToast] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [connectionStatusToast, setConnectionStatusToast] = useState<'online' | 'offline' | null>(null);
  const [onboardingSessionHidden, setOnboardingSessionHidden] = useState(false);
  const pwaInstall = usePWAInstall();

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup'>('login');
  const [migrationModalOpen, setMigrationModalOpen] = useState(false);
  const [legacyDataFlag, setLegacyDataFlag] = useState(() => hasLegacyLocalData());
  const [bootstrapLoading, setBootstrapLoading] = useState(false);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);

  const [alarmQueue, setAlarmQueue] = useState<ActiveAlarmInstance[]>([]);
  const [alarmAudioPlaying, setAlarmAudioPlaying] = useState(false);
  const [alarmAutoTimedOut, setAlarmAutoTimedOut] = useState(false);

  const activeAlarm = alarmQueue[0] ?? null;

  const inFlightRemindersRef = useRef<Set<string>>(new Set());
  const lastCloudTzRef = useRef<string | null>(null);
  const soundSettingsRef = useRef<NotificationSoundSettings>({
    soundEnabled: notificationSoundEnabled,
    soundId: notificationSoundId,
    soundVolume: notificationSoundVolume,
  });
  const alarmConfigRef = useRef({
    defaultReminderMode,
    alarmsEnabled,
    alarmSoundId,
    alarmSoundVolume,
    alarmMaxDurationSeconds,
    alarmSnoozeEnabled,
    alarmSnoozeMinutes,
  });

  useEffect(() => {
    soundSettingsRef.current = {
      soundEnabled: notificationSoundEnabled,
      soundId: notificationSoundId,
      soundVolume: notificationSoundVolume,
    };
  }, [notificationSoundEnabled, notificationSoundId, notificationSoundVolume]);

  useEffect(() => {
    alarmConfigRef.current = {
      defaultReminderMode,
      alarmsEnabled,
      alarmSoundId,
      alarmSoundVolume,
      alarmMaxDurationSeconds,
      alarmSnoozeEnabled,
      alarmSnoozeMinutes,
    };
  }, [
    defaultReminderMode,
    alarmsEnabled,
    alarmSoundId,
    alarmSoundVolume,
    alarmMaxDurationSeconds,
    alarmSnoozeEnabled,
    alarmSnoozeMinutes,
  ]);

  useEffect(() => {
    return attachGlobalAudioUnlock();
  }, []);

  const enqueueAlarm = useCallback((instance: ActiveAlarmInstance) => {
    setAlarmQueue((prev) => {
      if (prev.some((item) => item.reminderKey === instance.reminderKey)) {
        return prev;
      }
      return [...prev, instance];
    });
  }, []);

  useEffect(() => {
    if (!activeAlarm) {
      stopAlarmRingtone();
      setAlarmAudioPlaying(false);
      setAlarmAutoTimedOut(false);
      return;
    }

    let cancelled = false;
    setAlarmAutoTimedOut(false);
    const cfg = alarmConfigRef.current;

    void startAlarmRingtone({
      soundId: cfg.alarmSoundId,
      volume: cfg.alarmSoundVolume,
      maxDurationSeconds: activeAlarm.maxDurationSeconds,
      onAutoStop: () => {
        if (!cancelled) {
          setAlarmAudioPlaying(false);
          setAlarmAutoTimedOut(true);
        }
      },
    }).then((playing) => {
      if (cancelled) return;
      setAlarmAudioPlaying(playing);
      if (
        !activeAlarm.isTest &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        const isForeground = document.visibilityState === 'visible';
        void sendActivityAlarmNotification({
          activityName: activeAlarm.activityName,
          activityIcon: activeAlarm.activityIcon,
          activityId: activeAlarm.activityId,
          hour: activeAlarm.hour,
          reminderMinutes: activeAlarm.reminderMinutes,
          suppressSystemSound: isForeground && playing,
        });
      }
    });

    return () => {
      cancelled = true;
      stopAlarmRingtone();
    };
  }, [activeAlarm?.instanceId]);

  const handleStopAlarm = useCallback(() => {
    stopAlarmRingtone();
    setAlarmQueue((prev) => prev.slice(1));
  }, []);

  const handleSnoozeAlarm = useCallback(() => {
    stopAlarmRingtone();
    setAlarmQueue((prev) => {
      const current = prev[0];
      if (current && !current.isTest) {
        scheduleSnoozedAlarm(current);
      } else if (current?.isTest) {
        scheduleSnoozedAlarm(current);
      }
      return prev.slice(1);
    });
  }, []);

  const handleUnlockAlarmAudio = useCallback(async () => {
    if (!activeAlarm) return;
    const status = await unlockAudioContext();
    if (status !== 'running') return;
    const cfg = alarmConfigRef.current;
    setAlarmAutoTimedOut(false);
    const playing = await startAlarmRingtone({
      soundId: cfg.alarmSoundId,
      volume: cfg.alarmSoundVolume,
      maxDurationSeconds: activeAlarm.maxDurationSeconds,
      onAutoStop: () => {
        setAlarmAudioPlaying(false);
        setAlarmAutoTimedOut(true);
      },
    });
    setAlarmAudioPlaying(playing);
  }, [activeAlarm]);

  const handleTriggerTestAlarm = useCallback(async () => {
    await unlockAudioContext();
    const cfg = alarmConfigRef.current;
    const sample = activities.find((a) => !a.isArchived) || {
      id: 'test-alarm',
      name: 'Session concentrée',
      icon: '⏰',
      color: '#0A74EC',
    };
    const now = new Date();
    enqueueAlarm({
      instanceId: `test-alarm-${Date.now()}`,
      reminderKey: `test-alarm-${Date.now()}`,
      activityId: sample.id,
      activityName: sample.name,
      activityIcon: sample.icon,
      activityColor: sample.color,
      hour: now.getHours(),
      reminderMinutes: 5,
      triggeredAtMs: Date.now(),
      maxDurationSeconds: cfg.alarmMaxDurationSeconds,
      snoozeEnabled: cfg.alarmSnoozeEnabled,
      snoozeMinutes: cfg.alarmSnoozeMinutes,
      isTest: true,
    });
  }, [activities, enqueueAlarm]);

  useEffect(() => {
    if (cloudTimezone && cloudTimezone !== lastCloudTzRef.current) {
      lastCloudTzRef.current = cloudTimezone;
      setTimezone(cloudTimezone);
    }
  }, [cloudTimezone, setTimezone]);

  const startOfToday = () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return today;
  };

  const isPastDate = useMemo(() => {
    return isBefore(selectedDate, startOfToday());
  }, [selectedDate]);

  const completedSlotsSet = useMemo(() => {
    return new Set(completedSlots.map((slot) => `${slot.date}-${slot.hour}`));
  }, [completedSlots]);

  const activitiesForSelectedDate = useMemo(() => {
    const dateKey = getLocalDateKey(selectedDate);

    const sortActivities = (activitiesToSort: Activity[]): Activity[] => {
      if (!activitiesToSort) return [];
      return [...activitiesToSort].sort((a, b) => {
        const isACompleted =
          a.slots.length > 0 && a.slots.every((slot) => completedSlotsSet.has(`${dateKey}-${slot}`));
        const isBCompleted =
          b.slots.length > 0 && b.slots.every((slot) => completedSlotsSet.has(`${dateKey}-${slot}`));
        return Number(isACompleted) - Number(isBCompleted);
      });
    };

    if (isPastDate && dailyPlans[dateKey] !== undefined) {
      return sortActivities(dailyPlans[dateKey]);
    }

    const filteredActivities = activities.filter((a) => isActivityScheduledOnDate(a, selectedDate));
    return sortActivities(filteredActivities);
  }, [activities, selectedDate, dailyPlans, isPastDate, completedSlotsSet]);

  // Freeze past day snapshot on first visit if not yet locked
  useEffect(() => {
    if (isPastDate) {
      void ensurePastDaySnapshot(selectedDate);
    }
  }, [selectedDate, isPastDate, ensurePastDaySnapshot]);

  // Proactively keep today's snapshot synced in cloud mode so tomorrow's history is exact
  useEffect(() => {
    if (isCloudReady) {
      void syncTodayPlanSnapshot(new Date());
    }
  }, [isCloudReady, activities, syncTodayPlanSnapshot]);

  // Prompt migration automatically once after signing in if local legacy data exists
  useEffect(() => {
    const hasLegacy = hasLegacyLocalData();
    setLegacyDataFlag(hasLegacy);
    if (isCloudReady && user && hasLegacy) {
      const promptKey = `chronoflow_migration_prompted_${user.uid}`;
      if (!window.sessionStorage.getItem(promptKey)) {
        window.sessionStorage.setItem(promptKey, '1');
        setMigrationModalOpen(true);
      }
    }
  }, [isCloudReady, user]);

  useEffect(() => {
    if (currentView === 'admin' && !isAdmin) {
      setCurrentView('main');
    }
  }, [currentView, isAdmin]);

  const isActivityCompletedOnDate = (
    activity: Activity,
    date: Date,
    slotsSet: Set<string>
  ): boolean => {
    const dateKey = getLocalDateKey(date);
    if (activity.slots.length === 0) return false;
    return activity.slots.every((slot) => slotsSet.has(`${dateKey}-${slot}`));
  };

  const activityStreaks = useMemo(() => {
    const streaks: { [key: string]: number } = {};

    activities.forEach((activity) => {
      if (activity.isArchived) {
        streaks[activity.id] = 0;
        return;
      }

      let currentStreak = 0;
      let dateToCheck = new Date(selectedDate);

      for (let i = 0; i < 365; i++) {
        const dayOfWeek = getDay(dateToCheck);
        const dateKey = getLocalDateKey(dateToCheck);
        const isRecurring = activity.isRecurring ?? true;
        const isPlanned = isRecurring
          ? activity.days?.includes(dayOfWeek)
          : activity.specificDate === dateKey;

        if (isPlanned) {
          if (isActivityCompletedOnDate(activity, dateToCheck, completedSlotsSet)) {
            currentStreak++;
          } else {
            break;
          }
        }
        dateToCheck = addDays(dateToCheck, -1);
      }
      streaks[activity.id] = currentStreak;
    });

    return streaks;
  }, [activities, selectedDate, completedSlotsSet]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      if ('pictureInPictureEnabled' in document && document.pictureInPictureEnabled) {
        setIsPipSupported(true);
      }
    }

    let swRegistration: ServiceWorkerRegistration | undefined;
    let hadController = Boolean(navigator.serviceWorker?.controller);

    try {
      registerSW({
        immediate: true,
        onRegisteredSW(_swUrl, registration) {
          swRegistration = registration;
        },
      });
    } catch {
      // Ignore registration error in unsupported contexts
    }

    const handleControllerChange = () => {
      if (hadController) {
        setShowUpdateToast(true);
        setTimeout(() => setShowUpdateToast(false), 5000);
      }
      hadController = true;
    };

    const handleVisibilityUpdateCheck = () => {
      if (document.visibilityState === 'visible' && swRegistration) {
        void swRegistration.update();
      }
    };

    navigator.serviceWorker?.addEventListener?.('controllerchange', handleControllerChange);
    document.addEventListener('visibilitychange', handleVisibilityUpdateCheck);

    const handleOffline = () => setConnectionStatusToast('offline');
    const handleOnline = () => setConnectionStatusToast('online');
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      navigator.serviceWorker?.removeEventListener?.('controllerchange', handleControllerChange);
      document.removeEventListener('visibilitychange', handleVisibilityUpdateCheck);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  useEffect(() => {
    if (connectionStatusToast) {
      const timer = setTimeout(() => {
        setConnectionStatusToast(null);
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [connectionStatusToast]);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Native system & PWA reminders + Alarm scheduler (honors Notification & Alarm modes)
  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const checkReminders = () => {
      if (!notificationsEnabled) return;

      const cfg = alarmConfigRef.current;
      const now = new Date();
      const nowMs = now.getTime();
      const hasSystemNotifPermission =
        'Notification' in window && Notification.permission === 'granted';

      // 1. Check due snoozed alarms first
      if (cfg.alarmsEnabled) {
        const dueSnoozes = consumeDueSnoozedAlarms(nowMs);
        dueSnoozes.forEach((snoozed) => {
          enqueueAlarm({
            instanceId: snoozed.instanceId,
            reminderKey: snoozed.reminderKey,
            activityId: snoozed.activityId,
            activityName: snoozed.activityName,
            activityIcon: snoozed.activityIcon,
            activityColor: snoozed.activityColor,
            hour: snoozed.hour,
            reminderMinutes: snoozed.reminderMinutes,
            triggeredAtMs: nowMs,
            maxDurationSeconds: cfg.alarmMaxDurationSeconds,
            snoozeEnabled: cfg.alarmSnoozeEnabled,
            snoozeMinutes: cfg.alarmSnoozeMinutes,
          });
        });
      }

      // 2. Check upcoming scheduled activity reminders
      const candidateDays = [now, addDays(now, 1)];

      candidateDays.forEach((targetDay) => {
        const targetDateKey = getLocalDateKey(targetDay);
        const dayActivities = activities.filter(
          (a) =>
            !a.isArchived &&
            a.reminderMinutes &&
            a.reminderMinutes > 0 &&
            isActivityScheduledOnDate(a, targetDay)
        );

        dayActivities.forEach((activity) => {
          const reminderMins = activity.reminderMinutes as number;
          const preferredMode = activity.reminderMode ?? cfg.defaultReminderMode;
          const effectiveMode =
            preferredMode === 'alarm' && cfg.alarmsEnabled ? 'alarm' : 'notification';

          activity.slots.forEach((hour) => {
            if (completedSlotsSet.has(`${targetDateKey}-${hour}`)) return;

            const reminderKey = buildReminderKey(targetDateKey, activity.id, hour, reminderMins);
            if (inFlightRemindersRef.current.has(reminderKey) || hasReminderBeenSent(reminderKey)) {
              return;
            }

            const slotTime = new Date(targetDay);
            slotTime.setHours(hour, 0, 0, 0);
            const reminderTimeMs = slotTime.getTime() - reminderMins * 60000;

            if (nowMs >= reminderTimeMs && nowMs < slotTime.getTime() + 60000) {
              if (effectiveMode === 'alarm') {
                markReminderSent(reminderKey);
                enqueueAlarm({
                  instanceId: reminderKey,
                  reminderKey,
                  activityId: activity.id,
                  activityName: activity.name,
                  activityIcon: activity.icon,
                  activityColor: activity.color,
                  hour,
                  reminderMinutes: reminderMins,
                  triggeredAtMs: nowMs,
                  maxDurationSeconds: cfg.alarmMaxDurationSeconds,
                  snoozeEnabled: cfg.alarmSnoozeEnabled,
                  snoozeMinutes: cfg.alarmSnoozeMinutes,
                });
              } else if (hasSystemNotifPermission) {
                inFlightRemindersRef.current.add(reminderKey);
                void sendActivityReminderNotification(activity, hour, soundSettingsRef.current)
                  .then((delivered) => {
                    if (delivered) {
                      markReminderSent(reminderKey);
                    }
                  })
                  .finally(() => {
                    inFlightRemindersRef.current.delete(reminderKey);
                  });
              }
            }
          });
        });
      });
    };

    checkReminders();
    const intervalId = setInterval(checkReminders, 10000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkReminders();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [activities, completedSlotsSet, notificationsEnabled, enqueueAlarm]);

  const handleSlotToggle = (hour: number) => {
    if (isPastDate) return;
    void toggleSlot(selectedDate, hour);
  };

  const handlePreviousDay = () => setSelectedDate(addDays(selectedDate, -1));
  const handleNextDay = () => setSelectedDate(addDays(selectedDate, 1));
  const handleResetToday = () => setSelectedDate(new Date());

  const todayStats = useMemo(() => {
    const dateKey = getLocalDateKey(selectedDate);
    const totalPlanned = activitiesForSelectedDate.reduce(
      (sum, activity) => sum + activity.slots.length,
      0
    );
    const totalCompleted = activitiesForSelectedDate.reduce(
      (sum, activity) =>
        sum + activity.slots.filter((hour) => completedSlotsSet.has(`${dateKey}-${hour}`)).length,
      0
    );
    return { totalPlanned, totalCompleted };
  }, [activitiesForSelectedDate, completedSlotsSet, selectedDate]);

  const verseOfTheDay = useMemo(() => {
    const dayOfYear = getDayOfYear(new Date());
    return verses[dayOfYear % verses.length];
  }, []);

  const handleOnboardingClose = (dontShowAgain: boolean) => {
    setOnboardingSessionHidden(true);
    setShowOnboarding(dontShowAgain);
  };

  const openAuth = (mode: 'login' | 'signup' = 'login') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const handleExportBackup = () => {
    if (isCloudReady) {
      downloadBackupJson({
        activities,
        completedSlots,
        dailyPlans,
        preferences: {
          theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
          showVerse,
          showOnboarding: false,
        },
        exportedAt: new Date().toISOString(),
      });
    } else {
      downloadBackupJson(detectLegacyLocalData());
    }
  };

  const handleBootstrapSuperAdmin = async () => {
    if (!user?.email) return;
    setBootstrapLoading(true);
    setBootstrapError(null);
    try {
      await bootstrapFirstSuperAdmin(
        user.uid,
        user.email,
        user.displayName || user.email.split('@')[0] || 'Super Admin'
      );
      setCurrentView('admin');
    } catch (err) {
      setBootstrapError(err instanceof Error ? err.message : "Impossible d'initialiser le Super Admin.");
    } finally {
      setBootstrapLoading(false);
    }
  };

  if (user && isSuspended && !isSuperAdmin) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
        <div className="max-w-md w-full p-8 rounded-2xl bg-card border shadow-lg text-center space-y-5">
          <div className="flex justify-center">
            <BrandLogo size="md" />
          </div>
          <div className="w-14 h-14 rounded-full bg-destructive/15 text-destructive flex items-center justify-center mx-auto">
            <Ban className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-bold">Compte suspendu</h1>
            <p className="text-sm text-muted-foreground">
              L’accès cloud du compte <strong>{user.email}</strong> a été suspendu par un administrateur CHRONOFLOW.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full h-11 rounded-lg bg-primary text-primary-foreground font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-primary/90"
          >
            <LogOut className="w-4 h-4" />
            Se déconnecter
          </button>
        </div>
      </div>
    );
  }

  if (platformConfig.maintenanceMode && !isAdmin) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
        <div className="max-w-md w-full p-8 rounded-2xl bg-card border shadow-lg text-center space-y-5">
          <div className="flex justify-center">
            <BrandLogo size="md" />
          </div>
          <div className="w-14 h-14 rounded-full bg-amber-500/15 text-amber-500 flex items-center justify-center mx-auto">
            <Wrench className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-bold">Maintenance en cours</h1>
            <p className="text-sm text-muted-foreground">{platformConfig.maintenanceMessage}</p>
          </div>
          <div className="flex flex-col gap-2">
            {!user ? (
              <button
                type="button"
                onClick={() => openAuth('login')}
                className="w-full h-10 rounded-lg border hover:bg-muted text-sm font-medium inline-flex items-center justify-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                Connexion administrateur
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signOut()}
                className="w-full h-10 rounded-lg border hover:bg-muted text-sm font-medium inline-flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                Déconnexion ({user.email})
              </button>
            )}
          </div>
        </div>
        <AuthModal
          isOpen={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          initialMode={authModalMode}
          registrationsEnabled={platformConfig.features.registrationsEnabled}
        />
      </div>
    );
  }

  const desktopNavLinks: Array<{ view: ViewType; label: string }> = [
    { view: 'main', label: 'Accueil' },
    { view: 'activities', label: 'Activités' },
    ...(platformConfig.features.statsEnabled ? [{ view: 'stats' as ViewType, label: 'Statistiques' }] : []),
    { view: 'settings', label: 'Paramètres' },
    ...(isAdmin ? [{ view: 'admin' as ViewType, label: 'Admin' }] : []),
  ];

  const userFirstName = user?.displayName?.trim().split(/\s+/)[0] || user?.email?.split('@')[0] || 'Compte';

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-background text-foreground transition-colors">
      {showOnboarding && !onboardingSessionHidden && (
        <OnboardingGuide onClose={handleOnboardingClose} />
      )}

      {/* Clean Single-Row Top Header (Mobile compact sticky <= 56px, Desktop 3-zone) */}
      <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur-md">
        <div className="container mx-auto max-w-7xl px-3 sm:px-4 h-14 md:h-16 flex items-center justify-between gap-2 sm:gap-4 md:gap-8">
          {/* Zone 1: Brand Mark (Single Logo) */}
          <button
            type="button"
            onClick={() => setCurrentView('main')}
            className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-opacity hover:opacity-90 shrink-0 flex items-center"
            aria-label="CHRONOFLOW — Retour à l'accueil"
          >
            <BrandLogo size="sm" />
          </button>

          {/* Zone 2: Desktop Primary Tabs */}
          <nav aria-label="Navigation principale" className="hidden md:flex items-center gap-6">
            {desktopNavLinks.map((link) => {
              const active =
                currentView === link.view || (link.view === 'settings' && currentView === 'faq');
              return (
                <button
                  key={link.view}
                  type="button"
                  onClick={() => setCurrentView(link.view)}
                  className={cn(
                    'relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0',
                    active
                      ? 'text-nav-active font-semibold'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                  aria-current={active ? 'page' : undefined}
                >
                  {link.label}
                  {active && (
                    <span
                      className="absolute left-0 right-0 -bottom-[1px] h-0.5 bg-nav-active rounded-full"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Account / Auth Primary Action */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setCurrentView('admin')}
                className={cn(
                  'md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors',
                  currentView === 'admin'
                    ? 'bg-primary/15 text-primary'
                    : 'hover:bg-muted text-primary'
                )}
                aria-label="Console d'administration"
              >
                <Shield className="w-5 h-5" />
              </button>
            )}

            {user ? (
              <button
                type="button"
                onClick={() => setCurrentView('account')}
                className={cn(
                  'min-h-[40px] sm:min-h-[44px] px-2 sm:px-3.5 rounded-xl border text-sm font-medium inline-flex items-center gap-2 sm:gap-2.5 transition-colors whitespace-nowrap shrink-0',
                  currentView === 'account'
                    ? 'border-primary bg-primary/10 text-foreground'
                    : 'bg-background hover:bg-muted text-foreground'
                )}
                aria-label="Mon compte"
              >
                <UserAvatar user={user} profileExtras={profileExtras} size="sm" />
                <span className="hidden sm:inline max-w-[120px] truncate">{userFirstName}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setCurrentView('account')}
                className={cn(
                  'min-h-[40px] sm:min-h-[44px] px-3 sm:px-3.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0',
                  currentView === 'account'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-primary/10 text-primary hover:bg-primary/20'
                )}
                aria-label="Compte ou connexion"
              >
                <LogIn className="w-4 h-4" />
                <span>Compte</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="container mx-auto px-3 sm:px-4 pt-3.5 sm:pt-5 pb-[calc(4.75rem+env(safe-area-inset-bottom))] md:pb-8 max-w-7xl">
        <main>
          {platformConfig.maintenanceMode && isAdmin && (
            <div className="mb-4 p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-800 dark:text-amber-300 text-sm flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wrench className="w-4 h-4 flex-shrink-0" />
                <span>Mode maintenance actif : seuls les administrateurs accèdent à CHRONOFLOW.</span>
              </div>
              {currentView !== 'admin' && (
                <button
                  type="button"
                  onClick={() => setCurrentView('admin')}
                  className="px-3 py-1 rounded-lg bg-amber-500 text-white text-xs font-semibold hover:bg-amber-600"
                >
                  Gérer
                </button>
              )}
            </div>
          )}

          {canBootstrapSuperAdmin && user && currentView !== 'admin' && (
            <div className="mb-4 p-4 rounded-xl bg-violet-500/10 border border-violet-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Sparkles className="w-5 h-5 text-violet-600 dark:text-violet-400 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-sm font-semibold">Initialisation du premier Super Administrateur</p>
                  <p className="text-xs text-muted-foreground">
                    Compte propriétaire vérifié détecté ({user.email}). Activez votre rôle SUPER_ADMIN pour accéder à la console.
                  </p>
                  {bootstrapError && (
                    <p className="text-xs text-destructive mt-1">{bootstrapError}</p>
                  )}
                </div>
              </div>
              <button
                type="button"
                disabled={bootstrapLoading}
                onClick={() => void handleBootstrapSuperAdmin()}
                className="h-9 px-4 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold inline-flex items-center gap-2 flex-shrink-0 disabled:opacity-50"
              >
                <Shield className="w-4 h-4" />
                {bootstrapLoading ? 'Initialisation...' : 'Initialiser Super Admin'}
              </button>
            </div>
          )}

          {platformConfig.announcement.enabled && platformConfig.announcement.message.trim() && (
            <div
              className={`mb-4 p-3 rounded-xl border text-sm flex items-start gap-2.5 ${
                platformConfig.announcement.level === 'warning'
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300'
                  : 'bg-blue-500/10 border-blue-500/30 text-blue-800 dark:text-blue-300'
              }`}
            >
              <Megaphone className="w-4 h-4 mt-0.5 flex-shrink-0" />
              <span>{platformConfig.announcement.message}</span>
            </div>
          )}

          {user && !platformConfig.features.cloudSyncEnabled && !isAdmin && (
            <div className="mb-4 p-3 rounded-xl bg-muted border text-muted-foreground text-xs">
              La synchronisation cloud est temporairement en pause par l’administrateur. Vos données restent disponibles localement.
            </div>
          )}

          <AnimatePresence mode="wait">
            {currentView === 'main' && (
              <motion.div
                key="main"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
              >
                {/* Contextual Date & Quick Tools Strip for the Clock */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 mb-4 sm:mb-6">
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <div className="flex-1 sm:flex-initial inline-flex items-center justify-between sm:justify-start gap-1 bg-card border rounded-xl p-1 min-w-0">
                      <button
                        type="button"
                        onClick={handlePreviousDay}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center hover:bg-muted rounded-lg transition-colors shrink-0"
                        aria-label="Jour précédent"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <span className="px-2 sm:px-3 text-xs sm:text-sm font-semibold whitespace-nowrap tabular-nums truncate">
                        {format(selectedDate, 'dd MMMM yyyy', { locale: fr })}
                      </span>
                      <button
                        type="button"
                        onClick={handleNextDay}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center hover:bg-muted rounded-lg transition-colors shrink-0"
                        aria-label="Jour suivant"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </div>
                    {!isToday(selectedDate) && (
                      <button
                        type="button"
                        onClick={handleResetToday}
                        className="min-h-[42px] px-2.5 sm:px-3 rounded-xl border bg-card hover:bg-muted text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0 whitespace-nowrap"
                      >
                        <Calendar className="w-3.5 h-3.5 text-primary" />
                        Aujourd’hui
                      </button>
                    )}
                  </div>

                  {isPipSupported && platformConfig.features.pipEnabled && (
                    <button
                      type="button"
                      onClick={() => setPipEnabled((p) => !p)}
                      className={cn(
                        'hidden md:inline-flex min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold items-center gap-2 transition-colors',
                        isPipEnabled
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-card hover:bg-muted text-foreground'
                      )}
                      aria-label="Afficher/Cacher l'horloge flottante"
                    >
                      <Pin className="w-3.5 h-3.5" />
                      {isPipEnabled ? 'Masquer horloge flottante' : 'Horloge flottante'}
                    </button>
                  )}
                </div>

                {isPastDate && (
                  <motion.div
                    className="flex items-center gap-3 p-3 mb-4 sm:mb-6 text-xs sm:text-sm rounded-xl bg-muted text-muted-foreground border"
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                  >
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>Mode lecture seule : les jours passés ne peuvent pas être modifiés.</span>
                  </motion.div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 lg:gap-8">
                  <motion.div className="lg:col-span-3 flex flex-col items-center justify-center p-3.5 sm:p-6 rounded-2xl border bg-card">
                    <h2 className="text-base sm:text-xl font-semibold mb-2 sm:mb-4 text-foreground">Horloge 24h</h2>
                    <Clock24h
                      activities={activitiesForSelectedDate}
                      completedSlots={completedSlotsSet}
                      selectedDate={selectedDate}
                      onSlotToggle={handleSlotToggle}
                      currentTime={currentTime}
                      isPastDate={isPastDate}
                    />
                  </motion.div>
                  <div className="lg:col-span-2 min-w-0">
                    <ActivityList
                      activities={activitiesForSelectedDate}
                      completedSlots={completedSlotsSet}
                      selectedDate={selectedDate}
                      onSlotToggle={handleSlotToggle}
                      onGoToSettings={() => setCurrentView('activities')}
                      isPastDate={isPastDate}
                      streaks={activityStreaks}
                      totalActivitiesCount={activities.length}
                    />
                  </div>
                </div>

                <motion.div
                  className="grid grid-cols-2 gap-3 sm:gap-4 mt-5 sm:mt-8"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  <div className="p-3.5 sm:p-4 rounded-xl border bg-card text-center">
                    <p className="text-xs sm:text-sm text-muted-foreground">Temps prévu</p>
                    <p className="text-xl sm:text-2xl font-bold tabular-nums">{todayStats.totalPlanned}h</p>
                  </div>
                  <div className="p-3.5 sm:p-4 rounded-xl border bg-card text-center">
                    <p className="text-xs sm:text-sm text-muted-foreground">Temps réalisé</p>
                    <p className="text-xl sm:text-2xl font-bold tabular-nums">{todayStats.totalCompleted}h</p>
                  </div>
                </motion.div>

                {showVerse && platformConfig.features.dailyVerseEnabled && (
                  <DailyVerse verse={verseOfTheDay} />
                )}
              </motion.div>
            )}

            {currentView === 'activities' && (
              <ActivitiesView
                key="activities"
                activities={activities}
                deletedActivities={deletedActivities}
                onSaveActivity={saveActivity}
                onArchiveActivity={archiveActivity}
                onMoveToTrash={moveActivityToTrash}
                onRestoreFromTrash={restoreActivityFromTrash}
                onPermanentDeleteFromTrash={permanentlyDeleteFromTrash}
                onEmptyTrash={emptyTrash}
                onBack={() => setCurrentView('main')}
              />
            )}

            {currentView === 'settings' && (
              <SettingsView
                key="settings"
                onBack={() => setCurrentView('main')}
                onNavigateToActivities={() => setCurrentView('activities')}
                onNavigateToAccount={() => setCurrentView('account')}
                showVerse={showVerse}
                onShowVerseChange={setShowVerse}
                dailyVerseEnabled={platformConfig.features.dailyVerseEnabled}
                notificationsEnabled={notificationsEnabled}
                onNotificationsEnabledChange={setNotificationsEnabled}
                isPipSupported={isPipSupported}
                isPipEnabled={isPipEnabled}
                pipFeatureEnabled={platformConfig.features.pipEnabled}
                onTogglePip={() => setPipEnabled((p) => !p)}
                syncStatus={syncStatus}
                hasLocalLegacyData={legacyDataFlag}
                deletedCount={deletedActivities.length}
                onOpenMigration={() => setMigrationModalOpen(true)}
                onExportBackup={handleExportBackup}
                onEmptyTrash={emptyTrash}
                onResetGuestData={resetGuestLocalData}
                onTimezoneSync={updateCloudTimezone}
                onThemeResolvedSync={syncThemePreference}
                pwaInstall={pwaInstall}
                onOpenInstallGuide={() => setInstallGuideOpen(true)}
                onTestAlarm={() => void handleTriggerTestAlarm()}
              />
            )}

            {currentView === 'account' && (
              <AccountView
                key="account"
                syncStatus={syncStatus}
                devices={devices}
                currentDeviceId={currentDeviceId}
                onBack={() => setCurrentView('main')}
                onOpenAuth={openAuth}
                onDisplayNameUpdated={updateCloudProfileName}
                role={role}
                isAdmin={isAdmin}
                canBootstrapSuperAdmin={canBootstrapSuperAdmin}
                onOpenAdminConsole={() => setCurrentView('admin')}
                onBootstrapSuperAdmin={handleBootstrapSuperAdmin}
              />
            )}

            {currentView === 'stats' && (
              platformConfig.features.statsEnabled ? (
                <StatsView
                  key="stats"
                  activities={activities}
                  completedSlots={completedSlots}
                  dailyPlans={dailyPlans}
                  selectedDate={selectedDate}
                  onBack={() => setCurrentView('main')}
                />
              ) : (
                <div className="p-8 rounded-2xl border bg-card text-center space-y-3">
                  <p className="font-semibold">Statistiques temporairement désactivées</p>
                  <p className="text-sm text-muted-foreground">
                    Cette section a été désactivée temporairement par un administrateur.
                  </p>
                  <button
                    type="button"
                    onClick={() => setCurrentView('main')}
                    className="h-9 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-semibold"
                  >
                    Retour à l’horloge
                  </button>
                </div>
              )
            )}

            {currentView === 'faq' && <FaqView key="faq" onBack={() => setCurrentView('main')} />}

            {currentView === 'admin' && isAdmin && user && (
              <AdminConsole
                key="admin"
                currentUserUid={user.uid}
                currentUserEmail={user.email || ''}
                role={role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'ADMIN'}
                hasPermission={hasPermission}
                platformConfig={platformConfig}
                onBack={() => setCurrentView('main')}
              />
            )}
          </AnimatePresence>
        </main>
      </div>

      {isPipSupported && platformConfig.features.pipEnabled && (
        <PictureInPictureClock
          isEnabled={isPipEnabled}
          onToggle={setPipEnabled}
          activities={activitiesForSelectedDate}
          currentTime={currentTime}
        />
      )}

      <AnimatePresence>
        {connectionStatusToast && <ConnectionStatusToast type={connectionStatusToast} />}
      </AnimatePresence>
      <AnimatePresence>
        {showUpdateToast && <UpdateToast onClose={() => setShowUpdateToast(false)} />}
      </AnimatePresence>
      <AnimatePresence>
        {pwaInstall.justInstalled && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-20 md:bottom-5 left-3 right-3 md:left-auto md:right-5 md:w-[380px] z-[90] rounded-2xl bg-card border shadow-xl p-3.5 sm:p-4 flex items-center gap-3"
          >
            <BrandAppIcon size="md" className="rounded-xl" />
            <div className="text-xs flex-1">
              <p className="font-semibold text-foreground text-sm">CHRONOFLOW installé</p>
              <p className="text-muted-foreground">
                L’application est prête depuis votre écran d’accueil ou votre menu d’applications.
              </p>
            </div>
            <button
              type="button"
              onClick={pwaInstall.dismissJustInstalled}
              className="text-xs text-muted-foreground hover:text-foreground px-1.5 py-1"
              aria-label="Fermer"
            >
              ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {pwaInstall.shouldShowAutoPrompt &&
          (!showOnboarding || onboardingSessionHidden) &&
          !installGuideOpen && (
            <InstallPrompt
              canDirectInstall={pwaInstall.canDirectInstall}
              platformLabel={pwaInstall.platformLabel}
              onInstall={pwaInstall.triggerNativeInstall}
              onOpenGuide={() => setInstallGuideOpen(true)}
              onDismiss={pwaInstall.dismissPromptForLater}
            />
          )}
      </AnimatePresence>
      <InstallGuideModal
        isOpen={installGuideOpen}
        onClose={() => setInstallGuideOpen(false)}
        detectedPlatform={pwaInstall.platform}
        detectedBrowser={pwaInstall.browser}
        canDirectInstall={pwaInstall.canDirectInstall}
        onTriggerNativeInstall={pwaInstall.triggerNativeInstall}
      />
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        initialMode={authModalMode}
        registrationsEnabled={platformConfig.features.registrationsEnabled}
      />
      {user && (
        <MigrationModal
          isOpen={migrationModalOpen}
          uid={user.uid}
          onClose={() => setMigrationModalOpen(false)}
          onSuccess={() => setLegacyDataFlag(hasLegacyLocalData())}
        />
      )}
      <BottomNavBar
        currentView={currentView}
        onNavigate={setCurrentView}
        statsEnabled={platformConfig.features.statsEnabled}
      />

      <AnimatePresence>
        {activeAlarm && (
          <AlarmOverlayModal
            key={activeAlarm.instanceId}
            alarm={activeAlarm}
            timeFormat={timeFormat}
            audioPlaying={alarmAudioPlaying}
            autoTimedOut={alarmAutoTimedOut}
            queuedCount={Math.max(0, alarmQueue.length - 1)}
            onStop={handleStopAlarm}
            onSnooze={handleSnoozeAlarm}
            onUnlockAudio={() => void handleUnlockAlarmAudio()}
          />
        )}
      </AnimatePresence>
    </div>
  );
}