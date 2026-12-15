import React, { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale/fr';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlarmClock,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Bell,
  CalendarDays,
  Edit,
  History,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { Activity, DeletedActivityEntry } from '../types';
import { cn, formatHourLabel, parseLocalDateKey } from '../utils';
import { useAppPreferences } from '../contexts/AppPreferencesContext';
import { ActivityFormModal } from './ActivityFormModal';
import { ConfirmationDialog } from './ConfirmationDialog';

interface ActivitiesViewProps {
  activities: Activity[];
  deletedActivities: DeletedActivityEntry[];
  onSaveActivity: (activity: Activity) => Promise<void> | void;
  onArchiveActivity: (activityId: string, archived: boolean) => Promise<void> | void;
  onMoveToTrash: (activityId: string) => Promise<void> | void;
  onRestoreFromTrash: (activityId: string) => Promise<void> | void;
  onPermanentDeleteFromTrash: (activityId: string) => void;
  onEmptyTrash: () => void;
  onBack: () => void;
}

type StatusTab = 'active' | 'archived' | 'deleted';
type QuickFilter = 'all' | 'recurring' | 'single' | 'with_reminder';

const DAY_SHORT_NAMES: Record<number, string> = {
  0: 'Dim',
  1: 'Lun',
  2: 'Mar',
  3: 'Mer',
  4: 'Jeu',
  5: 'Ven',
  6: 'Sam',
};

function formatScheduleDays(activity: Activity, firstDayOfWeek: 1 | 0): string {
  const isRecurring = activity.isRecurring ?? true;
  if (!isRecurring) {
    if (!activity.specificDate) return 'Date unique';
    const d = parseLocalDateKey(activity.specificDate);
    return `Le ${format(d, 'd MMM yyyy', { locale: fr })}`;
  }
  const days = Array.isArray(activity.days) ? activity.days : [];
  if (days.length === 7) return 'Tous les jours';
  if (days.length === 0) return 'Aucun jour sélectionné';
  if (
    days.length === 5 &&
    [1, 2, 3, 4, 5].every((d) => days.includes(d))
  ) {
    return 'Lun – Ven';
  }
  if (days.length === 2 && days.includes(0) && days.includes(6)) {
    return 'Week-end';
  }
  const order = firstDayOfWeek === 1 ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];
  return order
    .filter((d) => days.includes(d))
    .map((d) => DAY_SHORT_NAMES[d])
    .join(', ');
}

function formatSlotsSummary(slots: number[], timeFormat: '24h' | '12h'): string {
  if (!slots || slots.length === 0) return 'Aucun créneau';
  const sorted = [...slots].sort((a, b) => a - b);
  if (sorted.length <= 4) {
    return sorted.map((h) => formatHourLabel(h, timeFormat)).join(', ');
  }
  return `${sorted.slice(0, 3).map((h) => formatHourLabel(h, timeFormat)).join(', ')} (+${sorted.length - 3})`;
}

export function ActivitiesView({
  activities,
  deletedActivities,
  onSaveActivity,
  onArchiveActivity,
  onMoveToTrash,
  onRestoreFromTrash,
  onPermanentDeleteFromTrash,
  onEmptyTrash,
  onBack,
}: ActivitiesViewProps) {
  const { timeFormat, firstDayOfWeek, density, defaultReminderMode, alarmsEnabled } = useAppPreferences();

  const [tab, setTab] = useState<StatusTab>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [trashDeleteCandidate, setTrashDeleteCandidate] = useState<DeletedActivityEntry | null>(null);
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);

  const activeActivities = useMemo(
    () => activities.filter((a) => !a.isArchived),
    [activities]
  );
  const archivedActivities = useMemo(
    () => activities.filter((a) => a.isArchived),
    [activities]
  );

  const matchesFilters = (activity: Activity): boolean => {
    const q = searchQuery.trim().toLowerCase();
    if (q && !activity.name.toLowerCase().includes(q)) {
      return false;
    }
    const isRecurring = activity.isRecurring ?? true;
    if (quickFilter === 'recurring' && !isRecurring) return false;
    if (quickFilter === 'single' && isRecurring) return false;
    if (quickFilter === 'with_reminder' && !(activity.reminderMinutes && activity.reminderMinutes > 0)) {
      return false;
    }
    return true;
  };

  const filteredActive = useMemo(
    () => activeActivities.filter(matchesFilters),
    [activeActivities, searchQuery, quickFilter]
  );
  const filteredArchived = useMemo(
    () => archivedActivities.filter(matchesFilters),
    [archivedActivities, searchQuery, quickFilter]
  );
  const filteredDeleted = useMemo(
    () => deletedActivities.filter((entry) => matchesFilters(entry.activity)),
    [deletedActivities, searchQuery, quickFilter]
  );

  const handleSave = async (activityToSave: Activity) => {
    await onSaveActivity(activityToSave);
    setEditingActivity(null);
    setShowForm(false);
  };

  const handleOpenCreate = () => {
    setEditingActivity(null);
    setShowForm(true);
  };

  const handleOpenEdit = (activity: Activity) => {
    setEditingActivity(activity);
    setShowForm(true);
  };

  const currentCatalogList = tab === 'active' ? filteredActive : filteredArchived;

  return (
    <motion.div
      className="space-y-4 sm:space-y-6 max-w-5xl mx-auto"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.18 }}
    >
      {/* Top Title & Primary Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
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
            <h2 className="text-xl sm:text-2xl font-bold truncate">Activités</h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Gérez votre programme quotidien, vos créneaux et vos archives
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Nouvelle activité
        </button>
      </div>

      {/* Catalogue vs History Principle */}
      <div className="p-3 sm:p-3.5 rounded-xl border bg-card/70 text-xs text-muted-foreground flex items-start gap-2.5">
        <History className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          La modification, l’archivage ou la suppression d’une activité met à jour votre programme futur sans jamais altérer vos journées passées déjà enregistrées.
        </p>
      </div>

      {/* Main Catalogue Card */}
      <section className="p-3.5 sm:p-6 rounded-2xl border bg-card space-y-4 sm:space-y-5">
        {/* Status Tabs + Trash Empty Action */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b pb-3">
          <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 rounded-xl bg-muted w-full sm:w-auto">
            {(
              [
                { id: 'active', label: `Actives (${activeActivities.length})` },
                { id: 'archived', label: `Archivées (${archivedActivities.length})` },
                { id: 'deleted', label: `Corbeille (${deletedActivities.length})` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  'min-h-[38px] px-2 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap truncate',
                  tab === item.id
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          {tab === 'deleted' && deletedActivities.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmEmptyTrash(true)}
              className="w-full sm:w-auto min-h-[38px] px-3.5 rounded-xl border text-destructive hover:bg-destructive/10 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Vider la corbeille
            </button>
          )}
        </div>

        {/* Search & Quick Filters */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher une activité par nom..."
              className="w-full h-11 pl-10 pr-9 rounded-xl border bg-background text-sm"
              aria-label="Rechercher une activité"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md hover:bg-muted text-muted-foreground"
                aria-label="Effacer la recherche"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap sm:overflow-visible pb-0.5 sm:pb-0">
            {(
              [
                { id: 'all', label: 'Toutes' },
                { id: 'recurring', label: 'Récurrentes' },
                { id: 'single', label: 'Date unique' },
                { id: 'with_reminder', label: 'Avec rappel' },
              ] as const
            ).map((filter) => (
              <button
                key={filter.id}
                type="button"
                onClick={() => setQuickFilter(filter.id)}
                className={cn(
                  'min-h-[38px] px-3 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0',
                  quickFilter === filter.id
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-background hover:bg-muted text-muted-foreground hover:text-foreground'
                )}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>

        {/* Activity Rows */}
        {tab !== 'deleted' ? (
          currentCatalogList.length > 0 ? (
            <div className="divide-y">
              {currentCatalogList.map((activity) => (
                <div
                  key={activity.id}
                  className={cn(
                    'flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors',
                    density === 'compact' ? 'py-2.5' : 'py-3.5'
                  )}
                >
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                    <div
                      className="w-11 h-11 rounded-xl flex items-center justify-center text-2xl shrink-0 border"
                      style={{
                        backgroundColor: `${activity.color}1F`,
                        borderColor: `${activity.color}55`,
                      }}
                      aria-hidden="true"
                    >
                      {activity.icon}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: activity.color }}
                          aria-hidden="true"
                        />
                        <h3 className="font-semibold text-foreground truncate">{activity.name}</h3>
                      </div>
                      <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                        <span>{formatSlotsSummary(activity.slots, timeFormat)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays className="w-3.5 h-3.5" />
                          {formatScheduleDays(activity, firstDayOfWeek)}
                        </span>
                        {activity.reminderMinutes && activity.reminderMinutes > 0 && (() => {
                          const effectiveMode = activity.reminderMode ?? defaultReminderMode;
                          const isAlarm = effectiveMode === 'alarm' && alarmsEnabled;
                          return (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1 font-medium',
                                  isAlarm
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-amber-600 dark:text-amber-400'
                                )}
                              >
                                {isAlarm ? (
                                  <AlarmClock className="w-3.5 h-3.5" />
                                ) : (
                                  <Bell className="w-3.5 h-3.5" />
                                )}
                                {isAlarm ? 'Alarme' : 'Notification'} {activity.reminderMinutes} min
                              </span>
                            </>
                          );
                        })()}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-1.5 w-full sm:w-auto border-t sm:border-t-0 pt-2.5 sm:pt-0 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(activity)}
                      className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl border sm:border-0 bg-muted/40 sm:bg-transparent hover:bg-muted text-foreground inline-flex items-center gap-1.5 text-xs font-medium transition-colors"
                      aria-label={`Modifier ${activity.name}`}
                      title="Modifier"
                    >
                      <Edit className="w-4 h-4" />
                      <span className="sm:hidden lg:inline">Modifier</span>
                    </button>

                    {tab === 'active' ? (
                      <button
                        type="button"
                        onClick={() => void onArchiveActivity(activity.id, true)}
                        className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl border sm:border-0 bg-muted/40 sm:bg-transparent hover:bg-muted text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-xs font-medium transition-colors"
                        aria-label={`Archiver ${activity.name}`}
                        title="Archiver"
                      >
                        <Archive className="w-4 h-4" />
                        <span className="sm:hidden lg:inline">Archiver</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void onArchiveActivity(activity.id, false)}
                        className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl border sm:border-0 bg-muted/40 sm:bg-transparent hover:bg-muted text-primary inline-flex items-center gap-1.5 text-xs font-medium transition-colors"
                        aria-label={`Désarchiver ${activity.name}`}
                        title="Restaurer dans les actives"
                      >
                        <ArchiveRestore className="w-4 h-4" />
                        <span className="sm:hidden lg:inline">Restaurer</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void onMoveToTrash(activity.id)}
                      className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl border sm:border-0 bg-muted/40 sm:bg-transparent hover:bg-destructive/10 text-destructive inline-flex items-center gap-1.5 text-xs font-medium transition-colors"
                      aria-label={`Supprimer ${activity.name}`}
                      title="Déplacer vers la corbeille"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-muted-foreground">
                {searchQuery || quickFilter !== 'all'
                  ? 'Aucune activité ne correspond aux critères de recherche.'
                  : tab === 'active'
                  ? 'Aucune activité active pour le moment.'
                  : 'Aucune activité archivée.'}
              </p>
              {tab === 'active' && !searchQuery && quickFilter === 'all' && (
                <button
                  type="button"
                  onClick={handleOpenCreate}
                  className="min-h-[42px] px-5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold inline-flex items-center gap-2 hover:bg-primary/90"
                >
                  <Plus className="w-4 h-4" />
                  Créer une activité
                </button>
              )}
            </div>
          )
        ) : filteredDeleted.length > 0 ? (
          <div className="divide-y">
            {filteredDeleted.map((entry) => {
              const { activity, deletedAt } = entry;
              return (
                <div
                  key={`${activity.id}-${deletedAt}`}
                  className={cn(
                    'flex flex-col sm:flex-row sm:items-center justify-between gap-3',
                    density === 'compact' ? 'py-2.5' : 'py-3.5'
                  )}
                >
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                    <div
                      className="w-11 h-11 rounded-xl flex items-center justify-center text-2xl shrink-0 border opacity-80"
                      style={{
                        backgroundColor: `${activity.color}18`,
                        borderColor: `${activity.color}44`,
                      }}
                      aria-hidden="true"
                    >
                      {activity.icon}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h3 className="font-semibold text-foreground truncate">{activity.name}</h3>
                      <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                        <span>{formatSlotsSummary(activity.slots, timeFormat)}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Supprimée le {format(new Date(deletedAt), 'd MMM yyyy à HH:mm', { locale: fr })}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 w-full sm:w-auto border-t sm:border-t-0 pt-2.5 sm:pt-0 shrink-0">
                    <button
                      type="button"
                      onClick={() => void onRestoreFromTrash(activity.id)}
                      className="min-h-[40px] px-3.5 rounded-xl border bg-background hover:bg-muted text-primary text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restaurer
                    </button>
                    <button
                      type="button"
                      onClick={() => setTrashDeleteCandidate(entry)}
                      className="min-h-[40px] px-3.5 rounded-xl hover:bg-destructive/10 text-destructive text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Effacer
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-10 text-center space-y-1">
            <p className="text-sm text-muted-foreground">
              {searchQuery || quickFilter !== 'all'
                ? 'Aucune activité supprimée ne correspond à ce filtre.'
                : 'La corbeille locale est vide.'}
            </p>
            <p className="text-xs text-muted-foreground">
              Les activités supprimées depuis cet appareil apparaissent ici avant suppression définitive.
            </p>
          </div>
        )}
      </section>

      <AnimatePresence>
        {showForm && (
          <ActivityFormModal
            activity={editingActivity}
            existingActivities={activities}
            onSave={handleSave}
            onCancel={() => {
              setShowForm(false);
              setEditingActivity(null);
            }}
          />
        )}
      </AnimatePresence>

      <ConfirmationDialog
        isOpen={Boolean(trashDeleteCandidate)}
        onClose={() => setTrashDeleteCandidate(null)}
        onConfirm={() => {
          if (trashDeleteCandidate) {
            onPermanentDeleteFromTrash(trashDeleteCandidate.activity.id);
          }
          setTrashDeleteCandidate(null);
        }}
        title="Supprimer définitivement l’activité"
        message={`Êtes-vous sûr de vouloir effacer définitivement "${trashDeleteCandidate?.activity.name}" de la corbeille ? Vos historiques passés restent conservés.`}
        confirmText="Supprimer définitivement"
      />

      <ConfirmationDialog
        isOpen={confirmEmptyTrash}
        onClose={() => setConfirmEmptyTrash(false)}
        onConfirm={() => {
          onEmptyTrash();
          setConfirmEmptyTrash(false);
        }}
        title="Vider la corbeille"
        message="Toutes les activités placées dans la corbeille sur cet appareil seront effacées définitivement. Les journées passées enregistrées restent intactes."
        confirmText="Vider la corbeille"
      />
    </motion.div>
  );
}
