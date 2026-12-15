import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Accessibility,
  AlarmClock,
  ArrowLeft,
  Bell,
  BookOpen,
  Calendar,
  Check,
  Clock,
  Database,
  Download,
  Globe,
  HelpCircle,
  Info,
  Languages,
  Monitor,
  Moon,
  Palette,
  Pin,
  Play,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sun,
  Timer,
  Trash2,
  UploadCloud,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AlarmSoundId, NotificationSoundId, SyncStatus, ThemeMode } from '../types';
import { cn, getUserTimezone } from '../utils';
import { useTheme } from '../hooks/useTheme';
import { useAppPreferences } from '../contexts/AppPreferencesContext';
import { useAuth } from '../contexts/AuthContext';
import type { usePWAInstall } from '../hooks/usePWAInstall';
import {
  getNotificationCapabilities,
  requestSystemNotificationPermission,
  sendTestNotification,
} from '../services/notificationService';
import {
  getAudioSoundCapabilities,
  NOTIFICATION_SOUND_PRESETS,
  playNotificationChime,
  unlockAudioContext,
} from '../services/notificationSoundService';
import {
  ALARM_DURATION_OPTIONS,
  ALARM_SNOOZE_OPTIONS,
  ALARM_SOUND_PRESETS,
  getAlarmCapabilities,
  previewAlarmSound,
  stopAlarmRingtone,
} from '../services/alarmService';
import { SettingsInstallSection } from './SettingsInstallSection';
import { FaqView } from './FaqView';
import { ConfirmationDialog } from './ConfirmationDialog';
import { BrandLogo } from './BrandLogo';

export type SettingsCategoryId =
  | 'appearance'
  | 'notifications'
  | 'calendar'
  | 'installation'
  | 'accessibility'
  | 'privacy'
  | 'support';

interface SettingsViewProps {
  onBack: () => void;
  onNavigateToActivities: () => void;
  onNavigateToAccount: () => void;
  showVerse: boolean;
  onShowVerseChange: (show: boolean) => void;
  dailyVerseEnabled?: boolean;
  notificationsEnabled: boolean;
  onNotificationsEnabledChange: (enabled: boolean) => Promise<void> | void;
  isPipSupported: boolean;
  isPipEnabled: boolean;
  pipFeatureEnabled?: boolean;
  onTogglePip: () => void;
  syncStatus: SyncStatus;
  hasLocalLegacyData: boolean;
  deletedCount: number;
  onOpenMigration: () => void;
  onExportBackup: () => void;
  onEmptyTrash: () => void;
  onResetGuestData: () => void;
  onTimezoneSync: (tz: string) => Promise<void> | void;
  onThemeResolvedSync: (theme: 'light' | 'dark') => Promise<void> | void;
  pwaInstall?: ReturnType<typeof usePWAInstall>;
  onOpenInstallGuide?: () => void;
  onTestAlarm?: () => Promise<void> | void;
  initialCategory?: SettingsCategoryId;
}

const CATEGORIES: Array<{
  id: SettingsCategoryId;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'appearance', label: 'Apparence', description: 'Thème, affichage et horloge', icon: Palette },
  { id: 'notifications', label: 'Notifications', description: 'Rappels et alertes système', icon: Bell },
  { id: 'calendar', label: 'Temps et calendrier', description: 'Format horaire, semaine et fuseau', icon: Calendar },
  { id: 'installation', label: 'Installation', description: 'Application multiplateforme', icon: Smartphone },
  { id: 'accessibility', label: 'Langue et accessibilité', description: 'Lisibilité et animations', icon: Accessibility },
  { id: 'privacy', label: 'Confidentialité et données', description: 'Stockage, export et corbeille', icon: Database },
  { id: 'support', label: 'Assistance et informations', description: 'FAQ, avis et à propos', icon: HelpCircle },
];

const COMMON_TIMEZONES = [
  'Europe/Paris',
  'Europe/Brussels',
  'Europe/Zurich',
  'Europe/London',
  'America/Toronto',
  'America/Montreal',
  'America/New_York',
  'America/Los_Angeles',
  'Africa/Casablanca',
  'Africa/Dakar',
  'Africa/Abidjan',
  'Indian/Reunion',
  'Asia/Tokyo',
  'UTC',
];

export function SettingsView({
  onBack,
  onNavigateToActivities,
  onNavigateToAccount,
  showVerse,
  onShowVerseChange,
  dailyVerseEnabled = true,
  notificationsEnabled,
  onNotificationsEnabledChange,
  isPipSupported,
  isPipEnabled,
  pipFeatureEnabled = true,
  onTogglePip,
  syncStatus,
  hasLocalLegacyData,
  deletedCount,
  onOpenMigration,
  onExportBackup,
  onEmptyTrash,
  onResetGuestData,
  onTimezoneSync,
  onThemeResolvedSync,
  pwaInstall,
  onOpenInstallGuide,
  onTestAlarm,
  initialCategory = 'appearance',
}: SettingsViewProps) {
  const { user, isCloudReady } = useAuth();
  const { themeMode, setThemeMode } = useTheme();
  const {
    timeFormat,
    firstDayOfWeek,
    timezone,
    textScale,
    reducedMotion,
    density,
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
  } = useAppPreferences();

  const [activeCategory, setActiveCategory] = useState<SettingsCategoryId>(initialCategory);
  const [notifCapabilities, setNotifCapabilities] = useState(() => getNotificationCapabilities());
  const [audioCapabilities, setAudioCapabilities] = useState(() => getAudioSoundCapabilities());
  const [alarmCapabilities, setAlarmCapabilities] = useState(() => getAlarmCapabilities());
  const [playingSoundId, setPlayingSoundId] = useState<NotificationSoundId | null>(null);
  const [playingAlarmSoundId, setPlayingAlarmSoundId] = useState<AlarmSoundId | null>(null);
  const [soundFeedback, setSoundFeedback] = useState<string | null>(null);
  const [alarmPreviewFeedback, setAlarmPreviewFeedback] = useState<string | null>(null);
  const [testNotifFeedback, setTestNotifFeedback] = useState<string | null>(null);
  const [confirmEmptyTrashOpen, setConfirmEmptyTrashOpen] = useState(false);
  const [confirmResetGuestOpen, setConfirmResetGuestOpen] = useState(false);

  useEffect(() => {
    setActiveCategory(initialCategory);
  }, [initialCategory]);

  const refreshNotifCapabilities = useCallback(() => {
    setNotifCapabilities(getNotificationCapabilities());
    setAudioCapabilities(getAudioSoundCapabilities());
    setAlarmCapabilities(getAlarmCapabilities());
  }, []);

  useEffect(() => {
    refreshNotifCapabilities();
    let permissionStatus: PermissionStatus | null = null;
    if ('permissions' in navigator) {
      navigator.permissions
        .query({ name: 'notifications' })
        .then((status) => {
          permissionStatus = status;
          refreshNotifCapabilities();
          status.onchange = () => refreshNotifCapabilities();
        })
        .catch(() => refreshNotifCapabilities());
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refreshNotifCapabilities();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if (permissionStatus) permissionStatus.onchange = null;
    };
  }, [refreshNotifCapabilities]);

  const timezoneOptions = useMemo(() => {
    const detected = getUserTimezone();
    const set = new Set<string>([detected, timezone, ...COMMON_TIMEZONES]);
    return Array.from(set).filter(Boolean);
  }, [timezone]);

  const handleSelectThemeMode = (nextMode: ThemeMode) => {
    setThemeMode(nextMode);
    const resolved: 'light' | 'dark' =
      nextMode === 'system'
        ? window.matchMedia?.('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light'
        : nextMode;
    void onThemeResolvedSync(resolved);
  };

  const handleRequestNotifPermission = async () => {
    const result = await requestSystemNotificationPermission();
    refreshNotifCapabilities();
    if (result === 'granted' && !notificationsEnabled) {
      void onNotificationsEnabledChange(true);
    }
  };

  const handleTestNotification = async () => {
    setTestNotifFeedback(null);
    await unlockAudioContext();
    const { delivered, customChimePlayed } = await sendTestNotification({
      soundEnabled: notificationSoundEnabled,
      soundId: notificationSoundId,
      soundVolume: notificationSoundVolume,
    });
    refreshNotifCapabilities();
    if (!delivered) {
      setTestNotifFeedback('Impossible d’afficher la notification sur cet appareil.');
    } else if (!notificationSoundEnabled || notificationSoundVolume <= 0) {
      setTestNotifFeedback('Notification de test envoyée (son désactivé).');
    } else if (customChimePlayed) {
      setTestNotifFeedback('Notification de test envoyée avec votre sonorité CHRONOFLOW.');
    } else {
      setTestNotifFeedback(
        'Notification système envoyée. Activez le volume ou autorisez l’audio Web pour entendre la sonorité personnalisée.'
      );
    }
  };

  const handlePreviewSound = async (soundId: NotificationSoundId) => {
    setSoundFeedback(null);
    const previewVolume = notificationSoundVolume > 0 ? notificationSoundVolume : 0.7;
    const status = await unlockAudioContext();
    if (status === 'unsupported') {
      setSoundFeedback('L’audio Web n’est pas supporté sur ce navigateur.');
      refreshNotifCapabilities();
      return;
    }
    setPlayingSoundId(soundId);
    const played = await playNotificationChime({
      soundId,
      volume: previewVolume,
      isPreview: true,
    });
    refreshNotifCapabilities();
    setTimeout(() => {
      setPlayingSoundId((prev) => (prev === soundId ? null : prev));
    }, 900);

    if (!played) {
      setSoundFeedback(
        'Lecture bloquée par le navigateur. Touchez à nouveau « Écouter » ou « Activer l’audio ».'
      );
    } else if (notificationSoundVolume <= 0) {
      setSoundFeedback('Aperçu joué à 70 % car le volume configuré est actuellement à 0 %.');
    }
  };

  const handleUnlockAudio = async () => {
    setSoundFeedback(null);
    setAlarmPreviewFeedback(null);
    const status = await unlockAudioContext();
    refreshNotifCapabilities();
    if (status === 'running') {
      setSoundFeedback('Audio Web activé sur cet appareil.');
    } else if (status === 'unsupported') {
      setSoundFeedback('L’audio Web n’est pas pris en charge par ce navigateur.');
    } else {
      setSoundFeedback(
        'Le navigateur attend une interaction directe ou bloque la lecture audio.'
      );
    }
  };

  const handlePreviewAlarmSound = async (soundId: AlarmSoundId) => {
    setAlarmPreviewFeedback(null);
    const status = await unlockAudioContext();
    if (status === 'unsupported') {
      setAlarmPreviewFeedback('L’audio Web n’est pas supporté sur ce navigateur.');
      refreshNotifCapabilities();
      return;
    }

    setPlayingAlarmSoundId(soundId);
    const played = await previewAlarmSound({
      soundId,
      volume: alarmSoundVolume > 0 ? alarmSoundVolume : 0.75,
    });
    refreshNotifCapabilities();

    window.setTimeout(() => {
      setPlayingAlarmSoundId((prev) => (prev === soundId ? null : prev));
    }, 3800);

    if (!played) {
      setAlarmPreviewFeedback(
        'Lecture bloquée par le navigateur. Touchez à nouveau « Écouter ».'
      );
    } else if (alarmSoundVolume <= 0) {
      setAlarmPreviewFeedback(
        'Aperçu joué à 75 % car le volume d’alarme configuré est actuellement à 0 %.'
      );
    }
  };

  const handleLaunchTestAlarm = async () => {
    setAlarmPreviewFeedback(null);
    stopAlarmRingtone();
    setPlayingAlarmSoundId(null);
    await unlockAudioContext();
    refreshNotifCapabilities();
    if (onTestAlarm) {
      await onTestAlarm();
    }
  };

  const handleTimezoneChange = (nextTz: string) => {
    setTimezone(nextTz);
    void onTimezoneSync(nextTz);
  };

  const storageDescription = isCloudReady
    ? `Synchronisation cloud active (${user?.email || 'compte connecté'})`
    : user
    ? 'Compte connecté en attente de vérification e-mail · Stockage local actif'
    : 'Mode invité · Données enregistrées localement dans ce navigateur';

  return (
    <motion.div
      className="space-y-4 sm:space-y-6 max-w-6xl mx-auto"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.18 }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-muted transition-colors shrink-0 -ml-1.5 sm:ml-0"
            aria-label="Retour à l'horloge"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold truncate">Paramètres</h2>
            <p className="text-xs sm:text-sm text-muted-foreground truncate">
              Configuration générale et préférences de CHRONOFLOW
            </p>
          </div>
        </div>
      </div>

      {/* Responsive Category Rail (Horizontal on mobile, Sidebar on desktop) */}
      <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-4 sm:gap-6 items-start">
        <nav
          aria-label="Catégories des paramètres"
          className="flex md:flex-col gap-1.5 overflow-x-auto no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0 pb-1.5 md:pb-0 md:sticky md:top-20"
        >
          {CATEGORIES.map((cat) => {
            const active = activeCategory === cat.id;
            const Icon = cat.icon;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={cn(
                  'min-h-[42px] px-3 sm:px-3.5 py-2 rounded-xl text-left flex items-center gap-2.5 sm:gap-3 transition-colors whitespace-nowrap md:whitespace-normal shrink-0',
                  active
                    ? 'bg-primary text-primary-foreground font-semibold'
                    : 'bg-card md:bg-transparent border md:border-transparent hover:bg-muted text-foreground'
                )}
                aria-current={active ? 'page' : undefined}
              >
                <Icon className={cn('w-4 h-4 shrink-0', active ? 'text-primary-foreground' : 'text-muted-foreground')} />
                <span className="text-xs sm:text-sm">{cat.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="min-w-0 space-y-5 sm:space-y-6">
          {/* A. Apparence */}
          {activeCategory === 'appearance' && (
            <section className="p-4 sm:p-6 rounded-2xl border bg-card space-y-5 sm:space-y-6">
              <div>
                <h3 className="text-lg font-semibold">Apparence</h3>
                <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                  Personnalisez le thème visuel et les éléments affichés autour de l’horloge.
                </p>
              </div>

              <div className="space-y-3">
                <label className="text-sm font-medium block">Thème de l’application</label>
                <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                  {(
                    [
                      { id: 'light', label: 'Clair', icon: Sun },
                      { id: 'dark', label: 'Sombre', icon: Moon },
                      { id: 'system', label: 'Système', icon: Monitor },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const selected = themeMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleSelectThemeMode(opt.id)}
                        className={cn(
                          'min-h-[48px] px-2 sm:px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 transition-colors',
                          selected
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-background hover:bg-muted text-foreground'
                        )}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-muted-foreground">
                  {themeMode === 'system'
                    ? 'Suit automatiquement l’apparence claire ou sombre (#031B50) de votre appareil.'
                    : themeMode === 'dark'
                    ? 'Thème sombre officiel CHRONOFLOW (#031B50) actif.'
                    : 'Thème clair lumineux actif.'}
                </p>
              </div>

              <div className="pt-4 border-t space-y-3">
                <label className="text-sm font-medium block">Densité d’affichage des listes</label>
                <div className="grid grid-cols-2 gap-2.5">
                  {(
                    [
                      { id: 'comfortable', label: 'Confortable' },
                      { id: 'compact', label: 'Compacte' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDensity(opt.id)}
                      className={cn(
                        'min-h-[44px] px-3 rounded-xl border text-sm font-semibold transition-colors',
                        density === opt.id
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-background hover:bg-muted text-foreground'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t flex items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <BookOpen className="w-5 h-5 text-muted-foreground mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-medium">Afficher la citation du jour</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {dailyVerseEnabled
                        ? 'Affiche une pensée quotidienne sous votre résumé de journée.'
                        : 'Désactivé globalement par l’administrateur.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showVerse && dailyVerseEnabled}
                  onClick={() => dailyVerseEnabled && onShowVerseChange(!showVerse)}
                  disabled={!dailyVerseEnabled}
                  className={cn(
                    'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed',
                    showVerse && dailyVerseEnabled ? 'bg-primary' : 'bg-muted-foreground/40'
                  )}
                >
                  <span
                    className={cn(
                      'inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200',
                      showVerse && dailyVerseEnabled ? 'translate-x-5' : 'translate-x-0'
                    )}
                  />
                </button>
              </div>

              {isPipSupported && pipFeatureEnabled && (
                <div className="pt-4 border-t flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <Pin className="w-5 h-5 text-muted-foreground mt-0.5 shrink-0" />
                    <div>
                      <p className="text-sm font-medium">Horloge flottante (Picture-in-Picture)</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Affiche une mini-horloge 24h par-dessus vos autres fenêtres.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onTogglePip}
                    className={cn(
                      'min-h-[40px] px-4 rounded-xl text-xs font-semibold border transition-colors shrink-0',
                      isPipEnabled
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background hover:bg-muted text-foreground'
                    )}
                  >
                    {isPipEnabled ? 'Masquer' : 'Afficher'}
                  </button>
                </div>
              )}
            </section>
          )}

          {/* B. Notifications & Alarmes */}
          {activeCategory === 'notifications' && (
            <section className="p-4 sm:p-6 rounded-2xl border bg-card space-y-5 sm:space-y-6">
              <div>
                <h3 className="text-lg font-semibold">Notifications et alarmes</h3>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Choisissez entre rappels discrets et alarmes insistantes avant vos créneaux planifiés.
                </p>
              </div>

              <div className="flex items-center justify-between gap-4 pb-5 border-b">
                <div className="flex items-start gap-3">
                  <Bell className="w-5 h-5 text-primary mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-medium">Rappels d’activités CHRONOFLOW</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {notificationsEnabled
                        ? 'Les rappels configurés sur vos activités sont actifs.'
                        : 'Tous les rappels d’activités sont temporairement suspendus.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={notificationsEnabled}
                  onClick={() => void onNotificationsEnabledChange(!notificationsEnabled)}
                  className={cn(
                    'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200',
                    notificationsEnabled ? 'bg-primary' : 'bg-muted-foreground/40'
                  )}
                >
                  <span
                    className={cn(
                      'inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200',
                      notificationsEnabled ? 'translate-x-5' : 'translate-x-0'
                    )}
                  />
                </button>
              </div>

              {/* Choix du mode de rappel par défaut */}
              <div className="space-y-3 pb-5 border-b">
                <div>
                  <h4 className="text-sm font-semibold">Mode de rappel par défaut</h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Appliqué automatiquement aux nouvelles activités et aux rappels réglés sur « Par défaut ».
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setDefaultReminderMode('alarm')}
                    aria-pressed={defaultReminderMode === 'alarm'}
                    className={cn(
                      'p-3.5 rounded-xl border text-left transition-colors flex items-start gap-3 min-h-[76px]',
                      defaultReminderMode === 'alarm'
                        ? 'border-primary bg-primary/8'
                        : 'bg-background hover:bg-muted/50'
                    )}
                  >
                    <span
                      className={cn(
                        'mt-0.5 w-8 h-8 rounded-lg border flex items-center justify-center shrink-0',
                        defaultReminderMode === 'alarm'
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'bg-muted/50 text-muted-foreground'
                      )}
                    >
                      <AlarmClock className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-foreground">
                          Alarme
                        </span>
                        <span className="text-[11px] font-medium text-primary">
                          Par défaut
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1 leading-snug">
                        Sonnerie insistante répétée et interface dédiée avec « Arrêter » et « Reporter ».
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDefaultReminderMode('notification')}
                    aria-pressed={defaultReminderMode === 'notification'}
                    className={cn(
                      'p-3.5 rounded-xl border text-left transition-colors flex items-start gap-3 min-h-[76px]',
                      defaultReminderMode === 'notification'
                        ? 'border-primary bg-primary/8'
                        : 'bg-background hover:bg-muted/50'
                    )}
                  >
                    <span
                      className={cn(
                        'mt-0.5 w-8 h-8 rounded-lg border flex items-center justify-center shrink-0',
                        defaultReminderMode === 'notification'
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'bg-muted/50 text-muted-foreground'
                      )}
                    >
                      <Bell className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-foreground">
                          Notification
                        </span>
                        {defaultReminderMode === 'notification' && (
                          <span className="text-[11px] font-medium text-primary">
                            Actif
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1 leading-snug">
                        Notification système discrète avec un son court optionnel, sans sonnerie prolongée.
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">
                      Autorisation système ·{' '}
                      <span
                        className={cn(
                          notifCapabilities.permission === 'granted'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : notifCapabilities.permission === 'denied'
                            ? 'text-destructive'
                            : 'text-amber-600 dark:text-amber-400'
                        )}
                      >
                        {notifCapabilities.statusLabel}
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                      {notifCapabilities.detailMessage}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {notifCapabilities.supported && notifCapabilities.permission === 'default' && (
                      <button
                        type="button"
                        onClick={() => void handleRequestNotifPermission()}
                        className="min-h-[42px] px-4 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90"
                      >
                        Autoriser sur cet appareil
                      </button>
                    )}
                    {notifCapabilities.permission === 'granted' && (
                      <button
                        type="button"
                        onClick={() => void handleTestNotification()}
                        className="min-h-[42px] px-4 rounded-xl border bg-background text-xs font-semibold hover:bg-muted"
                      >
                        Tester la notification
                      </button>
                    )}
                  </div>
                </div>
                {testNotifFeedback && (
                  <p className="text-xs font-medium text-primary">{testNotifFeedback}</p>
                )}
              </div>

              {/* Sous-section Son des notifications (Mode Notification) */}
              <div className="pt-5 border-t space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    {notificationSoundEnabled ? (
                      <Volume2 className="w-5 h-5 text-primary mt-0.5 shrink-0" />
                    ) : (
                      <VolumeX className="w-5 h-5 text-muted-foreground mt-0.5 shrink-0" />
                    )}
                    <div>
                      <h4 className="text-sm font-semibold">Son des notifications (Mode Notification)</h4>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {notificationSoundEnabled
                          ? notificationsEnabled
                            ? 'Chaque rappel en mode Notification déclenche un son court et doux.'
                            : 'Sonorité configurée (les rappels généraux sont actuellement coupés).'
                          : 'Les notifications restent silencieuses (aucun son court demandé).'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-label="Activer le son des notifications"
                    aria-checked={notificationSoundEnabled}
                    onClick={() => setNotificationSoundEnabled(!notificationSoundEnabled)}
                    className={cn(
                      'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200',
                      notificationSoundEnabled ? 'bg-primary' : 'bg-muted-foreground/40'
                    )}
                  >
                    <span
                      className={cn(
                        'inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200',
                        notificationSoundEnabled ? 'translate-x-5' : 'translate-x-0'
                      )}
                    />
                  </button>
                </div>

                {/* Choix de la sonorité + aperçu */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs sm:text-sm font-medium">
                      Choisir une sonorité
                    </label>
                    <button
                      type="button"
                      onClick={() => void handlePreviewSound(notificationSoundId)}
                      disabled={!audioCapabilities.audioApiSupported}
                      className="min-h-[38px] px-3 rounded-xl border bg-background hover:bg-muted text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Play className="w-3.5 h-3.5 text-primary" />
                      Tester le son
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {NOTIFICATION_SOUND_PRESETS.map((preset) => {
                      const selected = notificationSoundId === preset.id;
                      const isPlaying = playingSoundId === preset.id;
                      return (
                        <div
                          key={preset.id}
                          className={cn(
                            'rounded-xl border p-3 transition-colors flex items-center justify-between gap-2.5',
                            selected
                              ? 'border-primary bg-primary/8'
                              : 'bg-background hover:bg-muted/50',
                            !notificationSoundEnabled && 'opacity-70'
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => setNotificationSoundId(preset.id)}
                            className="flex-1 min-w-0 text-left flex items-start gap-2.5 min-h-[40px]"
                            aria-pressed={selected}
                          >
                            <span
                              className={cn(
                                'mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0',
                                selected
                                  ? 'border-primary bg-primary text-primary-foreground'
                                  : 'border-muted-foreground/40'
                              )}
                            >
                              {selected && <Check className="w-2.5 h-2.5" />}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs sm:text-sm font-semibold text-foreground">
                                  {preset.name}
                                </span>
                                {preset.isDefault && (
                                  <span className="text-[10px] font-medium text-primary">
                                    · Par défaut
                                  </span>
                                )}
                                <span className="text-[11px] text-muted-foreground tabular-nums">
                                  ({preset.durationLabel})
                                </span>
                              </div>
                              <p className="text-xs text-muted-foreground mt-0.5 leading-snug">
                                {preset.description}
                              </p>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handlePreviewSound(preset.id)}
                            disabled={!audioCapabilities.audioApiSupported}
                            aria-label={`Écouter ${preset.name}`}
                            className={cn(
                              'min-h-[38px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors disabled:opacity-50',
                              isPlaying
                                ? 'border-primary bg-primary text-primary-foreground'
                                : 'bg-card hover:bg-muted text-foreground'
                            )}
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>{isPlaying ? 'Lecture...' : 'Écouter'}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Volume */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="notification-sound-volume" className="text-xs sm:text-sm font-medium">
                      Volume de la sonorité
                    </label>
                    <span className="text-xs font-semibold tabular-nums text-foreground">
                      {Math.round(notificationSoundVolume * 100)} %
                    </span>
                  </div>
                  <input
                    id="notification-sound-volume"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={Math.round(notificationSoundVolume * 100)}
                    onChange={(e) => setNotificationSoundVolume(Number(e.target.value) / 100)}
                    disabled={!notificationSoundEnabled}
                    className="w-full h-2 rounded-lg accent-primary cursor-pointer disabled:opacity-50"
                  />
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {audioCapabilities.volumeControlNote}
                  </p>
                </div>

                {soundFeedback && (
                  <p className="text-xs font-medium text-primary">{soundFeedback}</p>
                )}

                {/* Capacités audio réelles selon l'appareil */}
                <div className="p-3.5 sm:p-4 rounded-xl bg-muted/40 border space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                      <p className="text-xs font-semibold text-foreground leading-snug">
                        {audioCapabilities.platformSummary} ·{' '}
                        <span
                          className={cn(
                            audioCapabilities.audioState === 'running'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : audioCapabilities.audioState === 'unsupported'
                              ? 'text-destructive'
                              : 'text-amber-600 dark:text-amber-400'
                          )}
                        >
                          {audioCapabilities.audioState === 'running'
                            ? 'Audio Web autorisé et prêt'
                            : audioCapabilities.audioState === 'unsupported'
                            ? 'Audio Web non supporté'
                            : 'Interaction requise pour l’audio Web'}
                        </span>
                      </p>
                    </div>
                    {audioCapabilities.audioState === 'suspended' && (
                      <button
                        type="button"
                        onClick={() => void handleUnlockAudio()}
                        className="min-h-[36px] px-3 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 shrink-0"
                      >
                        Activer l’audio
                      </button>
                    )}
                  </div>

                  <ul className="space-y-1.5 text-xs text-muted-foreground leading-relaxed">
                    <li>
                      <strong className="text-foreground">Application ouverte :</strong>{' '}
                      {audioCapabilities.openAppNote}
                    </li>
                    <li>
                      <strong className="text-foreground">En arrière-plan / PWA :</strong>{' '}
                      {audioCapabilities.backgroundNote}
                    </li>
                    <li>
                      <strong className="text-foreground">Application fermée :</strong>{' '}
                      {audioCapabilities.closedAppNote}
                    </li>
                  </ul>
                </div>
              </div>

              {/* Sous-section dédiée : Alarmes (Mode Alarme) */}
              <div className="pt-5 border-t space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <AlarmClock
                      className={cn(
                        'w-5 h-5 mt-0.5 shrink-0',
                        alarmsEnabled ? 'text-primary' : 'text-muted-foreground'
                      )}
                    />
                    <div>
                      <h4 className="text-sm font-semibold">Alarmes (Mode Alarme)</h4>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {alarmsEnabled
                          ? 'Déclenche une sonnerie insistante répétée et une fenêtre d’alarme jusqu’à votre action ou la durée maximale.'
                          : 'Alarmes désactivées : les rappels configurés en Alarme basculeront vers une notification discrète.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-label="Activer les alarmes"
                    aria-checked={alarmsEnabled}
                    onClick={() => setAlarmsEnabled(!alarmsEnabled)}
                    className={cn(
                      'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200',
                      alarmsEnabled ? 'bg-primary' : 'bg-muted-foreground/40'
                    )}
                  >
                    <span
                      className={cn(
                        'inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200',
                        alarmsEnabled ? 'translate-x-5' : 'translate-x-0'
                      )}
                    />
                  </button>
                </div>

                {/* Test complet de l'alarme */}
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border bg-muted/30">
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-medium text-foreground">
                      Tester l’interface et la sonnerie d’alarme
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Ouvre l’alerte d’alarme complète avec les boutons « Arrêter » et « Reporter ».
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleLaunchTestAlarm()}
                    className="min-h-[40px] px-4 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 inline-flex items-center gap-2 shrink-0"
                  >
                    <AlarmClock className="w-3.5 h-3.5" />
                    Tester l’alarme
                  </button>
                </div>

                {/* Choix de la sonnerie d'alarme */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs sm:text-sm font-medium">
                      Sonnerie de l’alarme
                    </label>
                    <button
                      type="button"
                      onClick={() => void handlePreviewAlarmSound(alarmSoundId)}
                      disabled={!audioCapabilities.audioApiSupported}
                      className="min-h-[38px] px-3 rounded-xl border bg-background hover:bg-muted text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Play className="w-3.5 h-3.5 text-primary" />
                      Tester la sonnerie
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {ALARM_SOUND_PRESETS.map((preset) => {
                      const selected = alarmSoundId === preset.id;
                      const isPlaying = playingAlarmSoundId === preset.id;
                      return (
                        <div
                          key={preset.id}
                          className={cn(
                            'rounded-xl border p-3 transition-colors flex items-center justify-between gap-2.5',
                            selected
                              ? 'border-primary bg-primary/8'
                              : 'bg-background hover:bg-muted/50',
                            !alarmsEnabled && 'opacity-70'
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => setAlarmSoundId(preset.id)}
                            className="flex-1 min-w-0 text-left flex items-start gap-2.5 min-h-[40px]"
                            aria-pressed={selected}
                          >
                            <span
                              className={cn(
                                'mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0',
                                selected
                                  ? 'border-primary bg-primary text-primary-foreground'
                                  : 'border-muted-foreground/40'
                              )}
                            >
                              {selected && <Check className="w-2.5 h-2.5" />}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs sm:text-sm font-semibold text-foreground">
                                  {preset.name}
                                </span>
                                {preset.isDefault && (
                                  <span className="text-[10px] font-medium text-primary">
                                    · Par défaut
                                  </span>
                                )}
                                <span className="text-[11px] text-muted-foreground tabular-nums">
                                  ({preset.cadenceLabel})
                                </span>
                              </div>
                              <p className="text-xs text-muted-foreground mt-0.5 leading-snug">
                                {preset.description}
                              </p>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handlePreviewAlarmSound(preset.id)}
                            disabled={!audioCapabilities.audioApiSupported}
                            aria-label={`Écouter ${preset.name}`}
                            className={cn(
                              'min-h-[38px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors disabled:opacity-50',
                              isPlaying
                                ? 'border-primary bg-primary text-primary-foreground'
                                : 'bg-card hover:bg-muted text-foreground'
                            )}
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>{isPlaying ? 'Lecture...' : 'Écouter'}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  {alarmPreviewFeedback && (
                    <p className="text-xs font-medium text-primary">{alarmPreviewFeedback}</p>
                  )}
                </div>

                {/* Volume de l'alarme */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="alarm-sound-volume" className="text-xs sm:text-sm font-medium">
                      Volume de l’alarme
                    </label>
                    <span className="text-xs font-semibold tabular-nums text-foreground">
                      {Math.round(alarmSoundVolume * 100)} %
                    </span>
                  </div>
                  <input
                    id="alarm-sound-volume"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={Math.round(alarmSoundVolume * 100)}
                    onChange={(e) => setAlarmSoundVolume(Number(e.target.value) / 100)}
                    disabled={!alarmsEnabled}
                    className="w-full h-2 rounded-lg accent-primary cursor-pointer disabled:opacity-50"
                  />
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {audioCapabilities.volumeControlNote}
                  </p>
                </div>

                {/* Durée maximale de sonnerie */}
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Timer className="w-4 h-4 text-primary shrink-0" />
                    <label className="text-xs sm:text-sm font-medium">
                      Durée maximale de sonnerie
                    </label>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {ALARM_DURATION_OPTIONS.map((opt) => {
                      const active = alarmMaxDurationSeconds === opt.seconds;
                      return (
                        <button
                          key={opt.seconds}
                          type="button"
                          onClick={() => setAlarmMaxDurationSeconds(opt.seconds)}
                          disabled={!alarmsEnabled}
                          className={cn(
                            'min-h-[42px] px-3 rounded-xl border text-xs sm:text-sm font-semibold tabular-nums transition-colors disabled:opacity-50',
                            active
                              ? 'bg-primary text-primary-foreground border-primary'
                              : 'bg-background hover:bg-muted text-foreground'
                          )}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    L’alarme s’arrête automatiquement après cette durée si vous ne l’avez pas arrêtée ou reportée.
                  </p>
                </div>

                {/* Option Reporter (Snooze) */}
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs sm:text-sm font-medium">Autoriser le report (« Reporter »)</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Permet de suspendre temporairement l’alarme et de la relancer quelques minutes plus tard.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-label="Autoriser le report d'alarme"
                      aria-checked={alarmSnoozeEnabled}
                      onClick={() => setAlarmSnoozeEnabled(!alarmSnoozeEnabled)}
                      disabled={!alarmsEnabled}
                      className={cn(
                        'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 disabled:opacity-50',
                        alarmSnoozeEnabled ? 'bg-primary' : 'bg-muted-foreground/40'
                      )}
                    >
                      <span
                        className={cn(
                          'inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200',
                          alarmSnoozeEnabled ? 'translate-x-5' : 'translate-x-0'
                        )}
                      />
                    </button>
                  </div>

                  {alarmSnoozeEnabled && (
                    <div className="grid grid-cols-2 gap-2.5">
                      {ALARM_SNOOZE_OPTIONS.map((opt) => {
                        const active = alarmSnoozeMinutes === opt.minutes;
                        return (
                          <button
                            key={opt.minutes}
                            type="button"
                            onClick={() => setAlarmSnoozeMinutes(opt.minutes)}
                            disabled={!alarmsEnabled}
                            className={cn(
                              'min-h-[42px] px-3 rounded-xl border text-xs sm:text-sm font-semibold tabular-nums transition-colors disabled:opacity-50',
                              active
                                ? 'bg-primary text-primary-foreground border-primary'
                                : 'bg-background hover:bg-muted text-foreground'
                            )}
                          >
                            Reporter de {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Capacités réelles d'alarme selon l'appareil */}
                <div className="p-3.5 sm:p-4 rounded-xl bg-muted/40 border space-y-2.5">
                  <div className="flex items-start gap-2">
                    <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                    <p className="text-xs font-semibold text-foreground leading-snug">
                      Fonctionnement de l’alarme selon l’état de l’application
                      {alarmCapabilities.vibrationSupported && ' · Vibration prise en charge'}
                    </p>
                  </div>
                  <ul className="space-y-1.5 text-xs text-muted-foreground leading-relaxed">
                    <li>
                      <strong className="text-foreground">Application ouverte :</strong>{' '}
                      {alarmCapabilities.openAppBehavior}
                    </li>
                    <li>
                      <strong className="text-foreground">En arrière-plan / PWA :</strong>{' '}
                      {alarmCapabilities.backgroundBehavior}
                    </li>
                    <li>
                      <strong className="text-foreground">Application fermée :</strong>{' '}
                      {alarmCapabilities.closedAppBehavior}
                    </li>
                  </ul>
                </div>
              </div>

              <div className="pt-4 border-t flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">
                  Le délai (5 min à 1 h avant) et le mode (Par défaut, Alarme ou Notification) se règlent aussi sur chaque activité.
                </p>
                <button
                  type="button"
                  onClick={onNavigateToActivities}
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Gérer mes activités
                </button>
              </div>
            </section>
          )}

          {/* C. Temps et calendrier */}
          {activeCategory === 'calendar' && (
            <section className="p-4 sm:p-6 rounded-2xl border bg-card space-y-5 sm:space-y-6">
              <div>
                <h3 className="text-lg font-semibold">Temps et calendrier</h3>
                <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                  Définissez vos repères horaires pour l’horloge, la planification et les statistiques.
                </p>
              </div>

              <div className="space-y-3">
                <label className="text-sm font-medium flex items-center gap-2">
                  <Clock className="w-4 h-4 text-primary" />
                  Format d’affichage de l’heure
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setTimeFormat('24h')}
                    className={cn(
                      'min-h-[46px] px-4 rounded-xl border text-sm font-semibold tabular-nums transition-colors',
                      timeFormat === '24h'
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background hover:bg-muted'
                    )}
                  >
                    24 heures (14h00)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimeFormat('12h')}
                    className={cn(
                      'min-h-[46px] px-4 rounded-xl border text-sm font-semibold tabular-nums transition-colors',
                      timeFormat === '12h'
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background hover:bg-muted'
                    )}
                  >
                    12 heures (2:00 PM)
                  </button>
                </div>
              </div>

              <div className="pt-4 border-t space-y-3">
                <label className="text-sm font-medium block">Premier jour de la semaine</label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setFirstDayOfWeek(1)}
                    className={cn(
                      'min-h-[46px] px-4 rounded-xl border text-sm font-semibold transition-colors',
                      firstDayOfWeek === 1
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background hover:bg-muted'
                    )}
                  >
                    Lundi
                  </button>
                  <button
                    type="button"
                    onClick={() => setFirstDayOfWeek(0)}
                    className={cn(
                      'min-h-[46px] px-4 rounded-xl border text-sm font-semibold transition-colors',
                      firstDayOfWeek === 0
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background hover:bg-muted'
                    )}
                  >
                    Dimanche
                  </button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Appliqué à l’ordre des jours lors de la création d’activité et aux calculs hebdomadaires des statistiques.
                </p>
              </div>

              <div className="pt-4 border-t space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="settings-timezone" className="text-sm font-medium flex items-center gap-2">
                    <Globe className="w-4 h-4 text-primary" />
                    Fuseau horaire
                  </label>
                  <button
                    type="button"
                    onClick={() => handleTimezoneChange(getUserTimezone())}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Détecter automatiquement ({getUserTimezone()})
                  </button>
                </div>
                <select
                  id="settings-timezone"
                  value={timezone}
                  onChange={(e) => handleTimezoneChange(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border bg-background text-sm"
                >
                  {timezoneOptions.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
            </section>
          )}

          {/* D. Installation */}
          {activeCategory === 'installation' && pwaInstall && onOpenInstallGuide && (
            <SettingsInstallSection
              isInstalled={pwaInstall.isInstalled}
              canDirectInstall={pwaInstall.canDirectInstall}
              isManualPlatform={pwaInstall.isManualPlatform}
              platform={pwaInstall.platform}
              browser={pwaInstall.browser}
              platformLabel={pwaInstall.platformLabel}
              browserLabel={pwaInstall.browserLabel}
              installMethodLabel={pwaInstall.installMethodLabel}
              onTriggerNativeInstall={pwaInstall.triggerNativeInstall}
              onOpenGuide={onOpenInstallGuide}
            />
          )}

          {/* E. Langue et accessibilité */}
          {activeCategory === 'accessibility' && (
            <section className="p-4 sm:p-6 rounded-2xl border bg-card space-y-5 sm:space-y-6">
              <div>
                <h3 className="text-lg font-semibold">Langue et accessibilité</h3>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Adaptez la lisibilité et le confort de navigation selon vos besoins.
                </p>
              </div>

              <div className="flex items-center justify-between gap-4 pb-5 border-b">
                <div className="flex items-start gap-3">
                  <Languages className="w-5 h-5 text-primary mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-medium">Langue de l’interface</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      CHRONOFLOW est actuellement disponible intégralement en français.
                    </p>
                  </div>
                </div>
                <span className="text-sm font-semibold text-foreground shrink-0">Français</span>
              </div>

              <div className="space-y-3">
                <label className="text-sm font-medium block">Taille du texte</label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setTextScale('normal')}
                    className={cn(
                      'min-h-[44px] px-4 rounded-xl border text-sm font-semibold transition-colors',
                      textScale === 'normal'
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background hover:bg-muted'
                    )}
                  >
                    Standard
                  </button>
                  <button
                    type="button"
                    onClick={() => setTextScale('large')}
                    className={cn(
                      'min-h-[44px] px-4 rounded-xl border text-sm font-semibold transition-colors',
                      textScale === 'large'
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background hover:bg-muted'
                    )}
                  >
                    Agrandie
                  </button>
                </div>
              </div>

              <div className="pt-4 border-t flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium">Réduire les animations</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Supprime les transitions animées pour une interface plus calme et immédiate.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={reducedMotion}
                  onClick={() => setReducedMotion(!reducedMotion)}
                  className={cn(
                    'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200',
                    reducedMotion ? 'bg-primary' : 'bg-muted-foreground/40'
                  )}
                >
                  <span
                    className={cn(
                      'inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200',
                      reducedMotion ? 'translate-x-5' : 'translate-x-0'
                    )}
                  />
                </button>
              </div>
            </section>
          )}

          {/* F. Confidentialité et données */}
          {activeCategory === 'privacy' && (
            <section className="p-4 sm:p-6 rounded-2xl border bg-card space-y-5 sm:space-y-6">
              <div>
                <h3 className="text-lg font-semibold">Confidentialité et données</h3>
                <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                  Contrôlez vos sauvegardes, l’importation locale et la conservation de vos données.
                </p>
              </div>

              <div className="p-3.5 sm:p-4 rounded-xl bg-muted/40 border space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
                  <span>Emplacement et état des données</span>
                </div>
                <p className="text-xs text-muted-foreground">{storageDescription}</p>
                <p className="text-xs text-muted-foreground">
                  État actuel de synchronisation :{' '}
                  <strong className="text-foreground">
                    {syncStatus === 'synced'
                      ? 'Synchronisé'
                      : syncStatus === 'pending'
                      ? 'Modifications en attente'
                      : syncStatus === 'offline'
                      ? 'Hors ligne'
                      : syncStatus === 'syncing'
                      ? 'Synchronisation en cours'
                      : syncStatus === 'error'
                      ? 'Erreur réseau'
                      : 'Local uniquement'}
                  </strong>
                </p>
              </div>

              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 border-b">
                  <div>
                    <p className="text-sm font-medium">Exporter une sauvegarde complète</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Télécharge vos activités, historiques quotidiens et préférences au format JSON.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onExportBackup}
                    className="w-full sm:w-auto min-h-[42px] px-4 rounded-xl border bg-background hover:bg-muted text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0"
                  >
                    <Download className="w-4 h-4 text-primary" />
                    Exporter JSON
                  </button>
                </div>

                {isCloudReady && hasLocalLegacyData && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 border-b">
                    <div>
                      <p className="text-sm font-medium">Importer les données locales de cet appareil</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Fusionne sans perte vos anciennes données locales avec votre espace cloud.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenMigration}
                      className="w-full sm:w-auto min-h-[42px] px-4 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0"
                    >
                      <UploadCloud className="w-4 h-4" />
                      Ouvrir l’assistant
                    </button>
                  </div>
                )}

                {deletedCount > 0 && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 border-b">
                    <div>
                      <p className="text-sm font-medium">
                        Corbeille locale ({deletedCount} activité{deletedCount > 1 ? 's' : ''})
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Supprime définitivement les éléments restaurables conservés sur cet appareil.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmEmptyTrashOpen(true)}
                      className="w-full sm:w-auto min-h-[42px] px-4 rounded-xl border text-destructive hover:bg-destructive/10 text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                      Vider la corbeille
                    </button>
                  </div>
                )}

                {!isCloudReady && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 border-b">
                    <div>
                      <p className="text-sm font-medium">Réinitialiser l’espace invité local</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Efface les activités et complétions locales de ce navigateur et restaure l’exemple initial.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmResetGuestOpen(true)}
                      className="w-full sm:w-auto min-h-[42px] px-4 rounded-xl border text-destructive hover:bg-destructive/10 text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Réinitialiser
                    </button>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                  <div>
                    <p className="text-sm font-medium">Gestion du compte et sécurité</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Sessions connectées, mot de passe ou suppression définitive du compte.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onNavigateToAccount}
                    className="w-full sm:w-auto min-h-[42px] px-4 rounded-xl border hover:bg-muted text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0"
                  >
                    <UserCheck className="w-4 h-4 text-primary" />
                    Ouvrir Mon compte
                  </button>
                </div>
              </div>

              <ConfirmationDialog
                isOpen={confirmEmptyTrashOpen}
                onClose={() => setConfirmEmptyTrashOpen(false)}
                onConfirm={() => {
                  onEmptyTrash();
                  setConfirmEmptyTrashOpen(false);
                }}
                title="Vider la corbeille locale"
                message="Les activités présentes dans la corbeille seront définitivement effacées de cet appareil. Votre historique passé reste intact."
                confirmText="Vider définitivement"
              />

              <ConfirmationDialog
                isOpen={confirmResetGuestOpen}
                onClose={() => setConfirmResetGuestOpen(false)}
                onConfirm={() => {
                  onResetGuestData();
                  setConfirmResetGuestOpen(false);
                }}
                title="Réinitialiser les données locales"
                message="Toutes vos activités et statistiques enregistrées localement sur cet appareil seront remplacées par les exemples initiaux. Pensez à exporter une sauvegarde JSON avant si besoin."
                confirmText="Réinitialiser"
              />
            </section>
          )}

          {/* G. Assistance et informations */}
          {activeCategory === 'support' && (
            <div className="space-y-5 sm:space-y-6">
              <section className="p-4 sm:p-6 rounded-2xl border bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <BrandLogo size="sm" />
                  <p className="text-xs text-muted-foreground pt-1 tabular-nums">
                    CHRONOFLOW · Planification quotidienne sur horloge 24 heures ·{' '}
                    {pwaInstall?.isInstalled ? 'Mode application installée (PWA)' : 'Mode navigateur web'}
                  </p>
                </div>
                <span className="text-xs text-muted-foreground">
                  Historiques quotidiens préservés indépendamment du catalogue
                </span>
              </section>

              <FaqView embedded />
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}