import React, { useState, useMemo, useEffect } from 'react';
import { format, addDays, getDayOfYear, isBefore, getDay } from 'date-fns';
import { fr } from 'date-fns/locale/fr';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Settings,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Pin,
  HelpCircle,
  Lock,
  UserCheck,
  LogIn,
  Shield,
  Megaphone,
  Wrench,
  Ban,
  LogOut,
  Sparkles,
} from 'lucide-react';
import type { Activity, ViewType } from './types';
import { verses } from './data/verses';
import { useAuth } from './contexts/AuthContext';
import { useChronoData } from './hooks/useChronoData';
import { useAdminRole } from './hooks/useAdminRole';
import { usePlatformConfig } from './hooks/usePlatformConfig';
import { bootstrapFirstSuperAdmin } from './services/adminService';
import {
  detectLegacyLocalData,
  downloadBackupJson,
  hasLegacyLocalData,
} from './services/migrationService';
import { getLocalDateKey, isActivityScheduledOnDate } from './utils';
import { Clock24h } from './components/Clock24h';
import { ActivityList } from './components/ActivityList';
import { SettingsView } from './components/SettingsView';
import { StatsView } from './components/StatsView';
import { FaqView } from './components/FaqView';
import { ThemeToggle } from './components/ThemeToggle';
import { DailyVerse } from './components/DailyVerse';
import { PictureInPictureClock } from './components/PictureInPictureClock';
import { UpdateToast } from './components/UpdateToast';
import { ConnectionStatusToast } from './components/ConnectionStatusToast';
import { InstallPrompt } from './components/InstallPrompt';
import { OnboardingGuide } from './components/OnboardingGuide';
import { BottomNavBar } from './components/BottomNavBar';
import { AuthModal } from './components/AuthModal';
import { MigrationModal } from './components/MigrationModal';
import { SyncStatusBadge } from './components/SyncStatusBadge';
import { AdminConsole } from './components/admin/AdminConsole';

export default function App() {
  const { user, isCloudReady, signOut } = useAuth();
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
    completedSlots,
    dailyPlans,
    showVerse,
    showOnboarding,
    syncStatus,
    devices,
    saveActivity,
    archiveActivity,
    deleteActivity,
    toggleSlot,
    ensurePastDaySnapshot,
    syncTodayPlanSnapshot,
    setShowVerse,
    setShowOnboarding,
    updateCloudProfileName,
    syncThemePreference,
  } = useChronoData();

  const [selectedDate, setSelectedDate] = useState(new Date());
  const [currentView, setCurrentView] = useState<ViewType>('main');
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isPipEnabled, setPipEnabled] = useState(false);
  const [isPipSupported, setIsPipSupported] = useState(false);
  const [showUpdateToast, setShowUpdateToast] = useState(false);
  const [installPromptEvent, setInstallPromptEvent] = useState<any>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [connectionStatusToast, setConnectionStatusToast] = useState<'online' | 'offline' | null>(null);
  const [onboardingSessionHidden, setOnboardingSessionHidden] = useState(false);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup'>('login');
  const [migrationModalOpen, setMigrationModalOpen] = useState(false);
  const [legacyDataFlag, setLegacyDataFlag] = useState(() => hasLegacyLocalData());
  const [bootstrapLoading, setBootstrapLoading] = useState(false);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);

  const [sentReminders, setSentReminders] = useState(new Set<string>());
  const [todayString, setTodayString] = useState(() => getLocalDateKey());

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
      setIsStandalone(window.matchMedia('(display-mode: standalone)').matches);
    }

    const handleSWUpdate = () => {
      if (sessionStorage.getItem('swUpdate')) {
        setShowUpdateToast(true);
        sessionStorage.removeItem('swUpdate');
        setTimeout(() => setShowUpdateToast(false), 5000);
      }
    };
    handleSWUpdate();
    window.addEventListener('load', handleSWUpdate);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    const handleAppInstalled = () => {
      setInstallPromptEvent(null);
    };
    window.addEventListener('appinstalled', handleAppInstalled);

    const handleOffline = () => setConnectionStatusToast('offline');
    const handleOnline = () => setConnectionStatusToast('online');
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener('load', handleSWUpdate);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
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

  useEffect(() => {
    const timer = setInterval(() => {
      const newTodayString = getLocalDateKey();
      if (newTodayString !== todayString) {
        setTodayString(newTodayString);
        setSentReminders(new Set());
      }
    }, 60000);
    return () => clearInterval(timer);
  }, [todayString]);

  // Reminders check (supports today and midnight-crossing reminders for tomorrow 00h)
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      Notification.permission !== 'granted'
    ) {
      return;
    }

    const checkReminders = () => {
      const now = new Date();
      const candidateDays = [now, addDays(now, 1)];

      candidateDays.forEach((targetDay) => {
        const targetDateKey = getLocalDateKey(targetDay);
        const dayActivities = activities.filter(
          (a) => a.reminderMinutes && a.reminderMinutes > 0 && isActivityScheduledOnDate(a, targetDay)
        );

        dayActivities.forEach((activity) => {
          activity.slots.forEach((hour) => {
            if (completedSlotsSet.has(`${targetDateKey}-${hour}`)) return;

            const reminderKey = `${targetDateKey}-${activity.id}-${hour}`;
            if (sentReminders.has(reminderKey)) return;

            const slotTime = new Date(targetDay);
            slotTime.setHours(hour, 0, 0, 0);
            const reminderTime = new Date(
              slotTime.getTime() - (activity.reminderMinutes as number) * 60000
            );

            const diffMs = now.getTime() - reminderTime.getTime();
            // Trigger within a 90s window so sleeping tabs don't miss the exact minute
            if (diffMs >= 0 && diffMs < 90000) {
              // eslint-disable-next-line no-new
              new Notification('ChronoFlow Rappel', {
                body: `L'activité "${activity.name}" commence dans ${activity.reminderMinutes} minutes.`,
                icon: '/icon-192x192.png',
                tag: reminderKey,
              });
              setSentReminders((prev) => new Set(prev).add(reminderKey));
            }
          });
        });
      });
    };

    const intervalId = setInterval(checkReminders, 30000);
    return () => clearInterval(intervalId);
  }, [activities, sentReminders, completedSlotsSet]);

  const handleSlotToggle = (hour: number) => {
    if (isPastDate) return;
    void toggleSlot(selectedDate, hour);
  };

  const handlePreviousDay = () => setSelectedDate(addDays(selectedDate, -1));
  const handleNextDay = () => setSelectedDate(addDays(selectedDate, 1));

  const handleInstallClick = async () => {
    if (!installPromptEvent) return;
    installPromptEvent.prompt();
    const { outcome } = await installPromptEvent.userChoice;
    if (outcome === 'accepted') {
      setInstallPromptEvent(null);
    }
  };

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

  return (
    <div className="min-h-screen bg-background text-foreground transition-colors">
      {showOnboarding && !onboardingSessionHidden && (
        <OnboardingGuide onClose={handleOnboardingClose} />
      )}
      <div className="container mx-auto p-4 max-w-7xl pb-24 md:pb-4">
        <motion.header
          className="flex flex-col sm:flex-row items-center justify-between mb-8 p-4 rounded-2xl bg-card border shadow-sm"
          {...{
            initial: { opacity: 0, y: -20 },
            animate: { opacity: 1, y: 0 },
          }}
        >
          <div className="flex items-center gap-3 mb-4 sm:mb-0">
            <h1 className="text-2xl font-bold">
              <button
                onClick={() => setCurrentView('main')}
                className="transition-colors hover:text-primary focus:outline-none"
                aria-label="Retour à l'accueil"
              >
                ChronoFlow
              </button>
            </h1>
            <SyncStatusBadge
              status={syncStatus}
              onClick={() => (user ? setCurrentView('settings') : openAuth('login'))}
            />
          </div>
          <div className="flex items-center gap-2 md:gap-4 flex-wrap justify-center">
            <div className="flex items-center gap-2 bg-muted rounded-lg p-1">
              <button
                onClick={handlePreviousDay}
                className="p-2 hover:bg-background rounded-md transition-colors"
                aria-label="Jour précédent"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <span className="px-3 py-1 text-sm font-medium whitespace-nowrap">
                {format(selectedDate, 'dd MMMM yyyy', { locale: fr })}
              </span>
              <button
                onClick={handleNextDay}
                className="p-2 hover:bg-background rounded-md transition-colors"
                aria-label="Jour suivant"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
            {/* Desktop Navigation */}
            <div className="hidden md:flex items-center gap-2">
              <button
                onClick={() => setCurrentView('settings')}
                className="p-2 hover:bg-muted rounded-md transition-colors"
                aria-label="Activités et Paramètres"
              >
                <Settings className="w-5 h-5" />
              </button>
              {platformConfig.features.statsEnabled && (
                <button
                  onClick={() => setCurrentView('stats')}
                  className="p-2 hover:bg-muted rounded-md transition-colors"
                  aria-label="Statistiques"
                >
                  <BarChart3 className="w-5 h-5" />
                </button>
              )}
              <button
                onClick={() => setCurrentView('faq')}
                className="p-2 hover:bg-muted rounded-md transition-colors"
                aria-label="Aide"
              >
                <HelpCircle className="w-5 h-5" />
              </button>
              {isAdmin && (
                <button
                  onClick={() => setCurrentView('admin')}
                  className={`p-2 rounded-md transition-colors ${
                    currentView === 'admin'
                      ? 'bg-violet-500/20 text-violet-600 dark:text-violet-400'
                      : 'hover:bg-muted text-violet-600 dark:text-violet-400'
                  }`}
                  aria-label="Console d'administration"
                  title="Console d’administration"
                >
                  <Shield className="w-5 h-5" />
                </button>
              )}
              {isPipSupported && platformConfig.features.pipEnabled && (
                <button
                  onClick={() => setPipEnabled((p) => !p)}
                  className={`p-2 rounded-md transition-colors ${
                    isPipEnabled ? 'bg-primary/20 text-primary' : 'hover:bg-muted'
                  }`}
                  aria-label="Afficher/Cacher l'horloge flottante"
                  title="Afficher/Cacher l'horloge flottante"
                >
                  <Pin className="w-5 h-5" />
                </button>
              )}
              <button
                onClick={() => (user ? setCurrentView('settings') : openAuth('login'))}
                className="p-2 hover:bg-muted rounded-md transition-colors"
                aria-label={user ? 'Mon compte' : 'Se connecter'}
                title={user ? user.email || 'Mon compte' : 'Se connecter'}
              >
                {user ? <UserCheck className="w-5 h-5 text-primary" /> : <LogIn className="w-5 h-5" />}
              </button>
              <ThemeToggle onThemeChange={(t) => void syncThemePreference(t)} />
            </div>
            {/* Mobile quick actions */}
            <div className="flex md:hidden items-center gap-2">
              {isAdmin && (
                <button
                  onClick={() => setCurrentView('admin')}
                  className={`p-2 rounded-md transition-colors ${
                    currentView === 'admin'
                      ? 'bg-violet-500/20 text-violet-600 dark:text-violet-400'
                      : 'hover:bg-muted text-violet-600 dark:text-violet-400'
                  }`}
                  aria-label="Console d'administration"
                  title="Console d’administration"
                >
                  <Shield className="w-5 h-5" />
                </button>
              )}
              {isPipSupported && platformConfig.features.pipEnabled && (
                <button
                  onClick={() => setPipEnabled((p) => !p)}
                  className={`p-2 rounded-md transition-colors ${
                    isPipEnabled ? 'bg-primary/20 text-primary' : 'hover:bg-muted'
                  }`}
                  aria-label="Afficher/Cacher l'horloge flottante"
                  title="Afficher/Cacher l'horloge flottante"
                >
                  <Pin className="w-5 h-5" />
                </button>
              )}
              <button
                onClick={() => (user ? setCurrentView('settings') : openAuth('login'))}
                className="p-2 hover:bg-muted rounded-md transition-colors"
                aria-label={user ? 'Mon compte' : 'Se connecter'}
              >
                {user ? <UserCheck className="w-5 h-5 text-primary" /> : <LogIn className="w-5 h-5" />}
              </button>
              <ThemeToggle onThemeChange={(t) => void syncThemePreference(t)} />
            </div>
          </div>
        </motion.header>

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
                {...{
                  initial: { opacity: 0 },
                  animate: { opacity: 1 },
                  exit: { opacity: 0 },
                }}
              >
                {isPastDate && (
                  <motion.div
                    className="flex items-center gap-3 p-3 mb-6 text-sm rounded-lg bg-muted text-muted-foreground border"
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                  >
                    <Lock className="w-4 h-4" />
                    <span>Mode lecture seule : les jours passés ne peuvent pas être modifiés.</span>
                  </motion.div>
                )}
                <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
                  <motion.div className="lg:col-span-3 flex flex-col items-center justify-center p-6 rounded-2xl border bg-card shadow-sm">
                    <h2 className="text-xl font-semibold mb-4 text-foreground">Horloge 24h</h2>
                    <Clock24h
                      activities={activitiesForSelectedDate}
                      completedSlots={completedSlotsSet}
                      selectedDate={selectedDate}
                      onSlotToggle={handleSlotToggle}
                      currentTime={currentTime}
                      isPastDate={isPastDate}
                    />
                  </motion.div>
                  <div className="lg:col-span-2">
                    <ActivityList
                      activities={activitiesForSelectedDate}
                      completedSlots={completedSlotsSet}
                      selectedDate={selectedDate}
                      onSlotToggle={handleSlotToggle}
                      onGoToSettings={() => setCurrentView('settings')}
                      isPastDate={isPastDate}
                      streaks={activityStreaks}
                      totalActivitiesCount={activities.length}
                    />
                  </div>
                </div>
                <motion.div
                  className="grid grid-cols-2 gap-4 mt-8"
                  {...{
                    initial: { opacity: 0, y: 20 },
                    animate: { opacity: 1, y: 0 },
                    transition: { duration: 0.5, delay: 0.2 },
                  }}
                >
                  <div className="p-4 rounded-xl border bg-card text-center">
                    <p className="text-sm text-muted-foreground">Temps prévu</p>
                    <p className="text-2xl font-bold">{todayStats.totalPlanned}h</p>
                  </div>
                  <div className="p-4 rounded-xl border bg-card text-center">
                    <p className="text-sm text-muted-foreground">Temps réalisé</p>
                    <p className="text-2xl font-bold">{todayStats.totalCompleted}h</p>
                  </div>
                </motion.div>
                {showVerse && platformConfig.features.dailyVerseEnabled && (
                  <DailyVerse verse={verseOfTheDay} />
                )}
              </motion.div>
            )}

            {currentView === 'settings' && (
              <SettingsView
                activities={activities}
                onSaveActivity={saveActivity}
                onArchiveActivity={archiveActivity}
                onDeleteActivity={deleteActivity}
                onBack={() => setCurrentView('main')}
                showVerse={showVerse}
                onShowVerseChange={setShowVerse}
                dailyVerseEnabled={platformConfig.features.dailyVerseEnabled}
                syncStatus={syncStatus}
                devices={devices}
                hasLocalLegacyData={legacyDataFlag}
                onOpenAuth={openAuth}
                onOpenMigration={() => setMigrationModalOpen(true)}
                onExportBackup={handleExportBackup}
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

            {currentView === 'faq' && <FaqView onBack={() => setCurrentView('main')} />}

            {currentView === 'admin' && isAdmin && user && (
              <AdminConsole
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
        {!isStandalone && installPromptEvent && <InstallPrompt onInstall={handleInstallClick} />}
      </AnimatePresence>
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
    </div>
  );
}