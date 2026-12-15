import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Plus, Edit, Trash2, Archive, ArchiveRestore, Bell, BookOpen } from 'lucide-react';
import type { Activity, DeviceInfo, SyncStatus, UserRole } from '../types';
import { cn } from '../utils';
import { ConfirmationDialog } from './ConfirmationDialog';
import { AccountSection } from './AccountSection';
import { ActivityFormModal } from './ActivityFormModal';
import { SettingsInstallSection } from './SettingsInstallSection';
import type { usePWAInstall } from '../hooks/usePWAInstall';
import {
  getNotificationCapabilities,
  requestSystemNotificationPermission,
  sendTestNotification,
} from '../services/notificationService';

interface SettingsViewProps {
  activities: Activity[];
  onSaveActivity: (activity: Activity) => Promise<void> | void;
  onArchiveActivity: (activityId: string, archived: boolean) => Promise<void> | void;
  onDeleteActivity: (activityId: string) => Promise<void> | void;
  onBack: () => void;
  showVerse: boolean;
  onShowVerseChange: (show: boolean) => void;
  dailyVerseEnabled?: boolean;
  syncStatus: SyncStatus;
  devices: DeviceInfo[];
  hasLocalLegacyData: boolean;
  onOpenAuth: (mode?: 'login' | 'signup') => void;
  onOpenMigration: () => void;
  onExportBackup: () => void;
  onDisplayNameUpdated: (newName: string) => Promise<void>;
  role?: UserRole;
  isAdmin?: boolean;
  canBootstrapSuperAdmin?: boolean;
  onOpenAdminConsole?: () => void;
  onBootstrapSuperAdmin?: () => Promise<void>;
  pwaInstall?: ReturnType<typeof usePWAInstall>;
  onOpenInstallGuide?: () => void;
}


export function SettingsView({
  activities,
  onSaveActivity,
  onArchiveActivity,
  onDeleteActivity,
  onBack,
  showVerse,
  onShowVerseChange,
  dailyVerseEnabled = true,
  syncStatus,
  devices,
  hasLocalLegacyData,
  onOpenAuth,
  onOpenMigration,
  onExportBackup,
  onDisplayNameUpdated,
  role,
  isAdmin,
  canBootstrapSuperAdmin,
  onOpenAdminConsole,
  onBootstrapSuperAdmin,
  pwaInstall,
  onOpenInstallGuide,
}: SettingsViewProps) {
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);
  const [activityToDelete, setActivityToDelete] = useState<Activity | null>(null);
  const [view, setView] = useState<'active' | 'archived'>('active');
  const [showForm, setShowForm] = useState(activities.length === 0);
  const [notifCapabilities, setNotifCapabilities] = useState(() => getNotificationCapabilities());
  const [testNotifFeedback, setTestNotifFeedback] = useState<string | null>(null);

  const refreshNotifCapabilities = useCallback(() => {
    setNotifCapabilities(getNotificationCapabilities());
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
          status.onchange = () => {
            refreshNotifCapabilities();
          };
        })
        .catch(() => {
          refreshNotifCapabilities();
        });
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshNotifCapabilities();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if (permissionStatus) {
        permissionStatus.onchange = null;
      }
    };
  }, [refreshNotifCapabilities]);

  const requestNotificationPermission = async () => {
    await requestSystemNotificationPermission();
    refreshNotifCapabilities();
  };

  const handleTestNotification = async () => {
    setTestNotifFeedback(null);
    const sent = await sendTestNotification();
    setTestNotifFeedback(
      sent
        ? 'Notification de test envoyée sur cet appareil.'
        : 'Impossible d’afficher la notification sur cet appareil.'
    );
  };

  const handleSaveActivity = async (activityToSave: Activity) => {
    await onSaveActivity(activityToSave);
    setEditingActivity(null);
    setShowForm(false);
  };

  const handleArchive = async (activity: Activity) => {
    await onArchiveActivity(activity.id, true);
  };

  const handleUnarchive = async (activity: Activity) => {
    await onArchiveActivity(activity.id, false);
  };

  const handleDelete = async () => {
    if (!activityToDelete) return;
    await onDeleteActivity(activityToDelete.id);
    setActivityToDelete(null);
  };

  const activeActivities = activities.filter((a) => !a.isArchived);
  const archivedActivities = activities.filter((a) => a.isArchived);

  return (
    <motion.div
      className="space-y-6"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
    >
      <div className="flex items-center gap-4">
        <button onClick={onBack} className="p-2 rounded-lg hover:bg-muted transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-2xl font-bold">Activités et Paramètres</h2>
      </div>

      <AnimatePresence>
        {showForm && (
          <ActivityFormModal
            activity={editingActivity}
            existingActivities={activities}
            onSave={handleSaveActivity}
            onCancel={() => {
              setShowForm(false);
              setEditingActivity(null);
              refreshNotifCapabilities();
            }}
          />
        )}
      </AnimatePresence>

      <div className="p-6 rounded-xl border bg-card">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-semibold">Gérer les activités</h3>
            {notifCapabilities.permission === 'granted' && (
              <span title="Les notifications sont autorisées">
                <Bell className="w-4 h-4 text-emerald-500" />
              </span>
            )}
          </div>
          <motion.button
            onClick={() => {
              setEditingActivity(null);
              setShowForm(true);
            }}
            className="flex items-center gap-2 px-4 h-10 bg-primary text-primary-foreground rounded-lg font-semibold text-sm"
            whileTap={{ scale: 0.95 }}
          >
            <Plus className="w-4 h-4" /> Ajouter
          </motion.button>
        </div>

        <div className="mt-4 border-b">
          <div className="flex space-x-4">
            <button
              onClick={() => setView('active')}
              className={cn(
                'px-3 py-2 font-medium text-sm',
                view === 'active' ? 'border-b-2 border-primary text-primary' : 'text-muted-foreground'
              )}
            >
              Actives ({activeActivities.length})
            </button>
            <button
              onClick={() => setView('archived')}
              className={cn(
                'px-3 py-2 font-medium text-sm',
                view === 'archived' ? 'border-b-2 border-primary text-primary' : 'text-muted-foreground'
              )}
            >
              Archivées ({archivedActivities.length})
            </button>
          </div>
        </div>

        <div className="mt-4 space-y-3 max-h-96 overflow-y-auto pr-2">
          <AnimatePresence mode="wait">
            <motion.div
              key={view}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-2"
            >
              {(view === 'active' ? activeActivities : archivedActivities).map((activity) => (
                <div key={activity.id} className="p-3 flex items-center justify-between rounded-lg bg-muted/50">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{activity.icon}</span>
                    <span className="font-medium">{activity.name}</span>
                    {activity.reminderMinutes && activity.reminderMinutes > 0 && (
                      <span title={`Rappel ${activity.reminderMinutes} minutes avant.`}>
                        <Bell className="w-4 h-4 text-amber-500" />
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {view === 'active' ? (
                      <>
                        <button
                          onClick={() => {
                            setEditingActivity(activity);
                            setShowForm(true);
                          }}
                          className="p-2 hover:bg-background rounded-md"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button onClick={() => handleArchive(activity)} className="p-2 hover:bg-background rounded-md">
                          <Archive className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <>
                        <button onClick={() => handleUnarchive(activity)} className="p-2 hover:bg-background rounded-md">
                          <ArchiveRestore className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setActivityToDelete(activity)}
                          className="p-2 text-destructive hover:bg-destructive/10 rounded-md"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
              {view === 'active' && activeActivities.length === 0 && (
                <p className="text-center text-muted-foreground py-4">Aucune activité active.</p>
              )}
              {view === 'archived' && archivedActivities.length === 0 && (
                <p className="text-center text-muted-foreground py-4">Aucune activité archivée.</p>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <AccountSection
        syncStatus={syncStatus}
        devices={devices}
        hasLocalLegacyData={hasLocalLegacyData}
        onOpenAuth={onOpenAuth}
        onOpenMigration={onOpenMigration}
        onExportBackup={onExportBackup}
        onDisplayNameUpdated={onDisplayNameUpdated}
        role={role}
        isAdmin={isAdmin}
        canBootstrapSuperAdmin={canBootstrapSuperAdmin}
        onOpenAdminConsole={onOpenAdminConsole}
        onBootstrapSuperAdmin={onBootstrapSuperAdmin}
      />

      {pwaInstall && onOpenInstallGuide && (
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

      <div className="p-6 rounded-xl border bg-card">
        <h3 className="text-lg font-semibold mb-4">Préférences</h3>
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-muted/50 border space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Bell className="w-5 h-5 text-muted-foreground flex-shrink-0" />
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium">Notifications de rappel</span>
                    <span
                      className={cn(
                        'text-xs font-semibold',
                        notifCapabilities.permission === 'granted'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : notifCapabilities.permission === 'denied'
                          ? 'text-destructive'
                          : 'text-amber-600 dark:text-amber-400'
                      )}
                    >
                      · {notifCapabilities.statusLabel}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {notifCapabilities.supported && notifCapabilities.permission === 'default' && (
                  <button
                    type="button"
                    onClick={() => void requestNotificationPermission()}
                    className="min-h-[36px] px-3.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors"
                  >
                    Activer
                  </button>
                )}
                {notifCapabilities.permission === 'granted' && (
                  <button
                    type="button"
                    onClick={() => void handleTestNotification()}
                    className="min-h-[36px] px-3.5 rounded-lg border bg-background text-xs font-semibold hover:bg-muted transition-colors"
                  >
                    Tester
                  </button>
                )}
              </div>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed pl-8">
              {notifCapabilities.detailMessage}
            </p>
            {testNotifFeedback && (
              <p className="text-xs font-medium text-primary pl-8">{testNotifFeedback}</p>
            )}
          </div>
          <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
            <div className="flex items-center gap-3">
              <BookOpen className="w-5 h-5 text-muted-foreground" />
              <div>
                <span className="font-medium">Afficher le verset du jour</span>
                {!dailyVerseEnabled && (
                  <p className="text-xs text-muted-foreground">Désactivé globalement par l’administrateur</p>
                )}
              </div>
            </div>
            <button
              onClick={() => dailyVerseEnabled && onShowVerseChange(!showVerse)}
              disabled={!dailyVerseEnabled}
              className={cn(
                'relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out disabled:opacity-50 disabled:cursor-not-allowed',
                showVerse && dailyVerseEnabled ? 'bg-primary' : 'bg-muted-foreground/50'
              )}
            >
              <span
                className={cn(
                  'inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out',
                  showVerse && dailyVerseEnabled ? 'translate-x-5' : 'translate-x-0'
                )}
              />
            </button>
          </div>
        </div>
      </div>

      <ConfirmationDialog
        isOpen={!!activityToDelete}
        onClose={() => setActivityToDelete(null)}
        onConfirm={handleDelete}
        title="Supprimer l'activité"
        message={`Êtes-vous sûr de vouloir supprimer définitivement l'activité "${activityToDelete?.name}" ? Cette action est irréversible.`}
        confirmText="Supprimer"
      />
    </motion.div>
  );
}