import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, X, ChevronDown, Bell, AlarmClock, Sparkles, RotateCcw, Info } from 'lucide-react';
import EmojiPicker, { Theme } from 'emoji-picker-react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale/fr';
import type { Activity, ReminderMode } from '../types';
import { cn, formatHourLabel, getLocalDateKey, isColorLight } from '../utils';
import { predefinedColors } from '../constants';
import { useTheme } from '../hooks/useTheme';
import { useAppPreferences } from '../contexts/AppPreferencesContext';
import {
  QUICK_EMOJIS,
  analyzeScheduleAvailability,
  formatHourRange,
  getColorUsageMap,
  pickDistinctColor,
  suggestActivityAppearance,
} from '../services/activityIntelligence';
import {
  getNotificationCapabilities,
  requestSystemNotificationPermission,
} from '../services/notificationService';
import { ActivityConflictAlert } from './ActivityConflictAlert';

interface ActivityFormModalProps {
  activity: Activity | null;
  existingActivities: Activity[];
  onSave: (activity: Activity) => void;
  onCancel: () => void;
}

const reminderOptions = [
  { value: 'none', label: 'Aucun rappel' },
  { value: '5', label: '5 minutes avant' },
  { value: '10', label: '10 minutes avant' },
  { value: '15', label: '15 minutes avant' },
  { value: '30', label: '30 minutes avant' },
  { value: '60', label: '1 heure avant' },
];

const dayDefs = [
  { dayIndex: 0, short: 'D', full: 'Dimanche' },
  { dayIndex: 1, short: 'L', full: 'Lundi' },
  { dayIndex: 2, short: 'M', full: 'Mardi' },
  { dayIndex: 3, short: 'M', full: 'Mercredi' },
  { dayIndex: 4, short: 'J', full: 'Jeudi' },
  { dayIndex: 5, short: 'V', full: 'Vendredi' },
  { dayIndex: 6, short: 'S', full: 'Samedi' },
];

export function ActivityFormModal({
  activity,
  existingActivities,
  onSave,
  onCancel,
}: ActivityFormModalProps) {
  const isEditing = Boolean(activity);

  const [formData, setFormData] = useState<Omit<Activity, 'id'>>(() => {
    const initialColor = pickDistinctColor('', predefinedColors, existingActivities, activity?.id);
    if (activity) {
      return {
        name: activity.name,
        icon: activity.icon,
        color: activity.color,
        slots: [...activity.slots],
        days: Array.isArray(activity.days) ? [...activity.days] : [1, 2, 3, 4, 5],
        isRecurring: activity.isRecurring ?? true,
        isArchived: Boolean(activity.isArchived),
        reminderMinutes: activity.reminderMinutes,
        reminderMode: activity.reminderMode ?? undefined,
        specificDate: activity.specificDate || getLocalDateKey(),
      };
    }
    return {
      name: '',
      icon: '💡',
      color: initialColor,
      slots: [],
      days: [1, 2, 3, 4, 5],
      isRecurring: true,
      isArchived: false,
      reminderMinutes: undefined,
      reminderMode: undefined,
      specificDate: getLocalDateKey(),
    };
  });

  const [manualIconOverride, setManualIconOverride] = useState<boolean>(isEditing);
  const [manualColorOverride, setManualColorOverride] = useState<boolean>(isEditing);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [inspectedHour, setInspectedHour] = useState<number | null>(null);
  const [notifCapabilities, setNotifCapabilities] = useState(() => getNotificationCapabilities());

  const { theme } = useTheme();
  const { timeFormat, firstDayOfWeek, defaultReminderMode, alarmsEnabled } = useAppPreferences();
  const emojiPickerRef = useRef<HTMLDivElement>(null);
  const colorInputRef = useRef<HTMLInputElement>(null);

  const orderedDays = useMemo(() => {
    if (firstDayOfWeek === 1) {
      return [...dayDefs.slice(1), dayDefs[0]];
    }
    return dayDefs;
  }, [firstDayOfWeek]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (emojiPickerRef.current && !emojiPickerRef.current.contains(event.target as Node)) {
        setShowEmojiPicker(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const currentSuggestion = useMemo(
    () => suggestActivityAppearance(formData.name, existingActivities, activity?.id),
    [formData.name, existingActivities, activity?.id]
  );

  const colorUsageMap = useMemo(
    () => getColorUsageMap(existingActivities, activity?.id),
    [existingActivities, activity?.id]
  );

  const conflictAnalysis = useMemo(
    () =>
      analyzeScheduleAvailability({
        activities: existingActivities,
        currentActivityId: activity?.id,
        isRecurring: formData.isRecurring ?? true,
        days: formData.days,
        specificDate: formData.specificDate || getLocalDateKey(),
        selectedSlots: formData.slots,
        timeFormat,
      }),
    [
      existingActivities,
      activity?.id,
      formData.isRecurring,
      formData.days,
      formData.specificDate,
      formData.slots,
      timeFormat,
    ]
  );

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newName = e.target.value;
    const suggestion = suggestActivityAppearance(newName, existingActivities, activity?.id);

    setFormData((prev) => ({
      ...prev,
      name: newName,
      icon: manualIconOverride ? prev.icon : suggestion.emoji,
      color: manualColorOverride ? prev.color : suggestion.color,
    }));
  };

  const handleResetAutoSuggestion = () => {
    setManualIconOverride(false);
    setManualColorOverride(false);
    setFormData((prev) => ({
      ...prev,
      icon: currentSuggestion.emoji,
      color: currentSuggestion.color,
    }));
  };

  const handleManualEmoji = (emoji: string) => {
    setManualIconOverride(true);
    setFormData((prev) => ({ ...prev, icon: emoji }));
    setShowEmojiPicker(false);
  };

  const handleManualColor = (color: string) => {
    setManualColorOverride(true);
    setFormData((prev) => ({ ...prev, color }));
  };

  const toggleSlot = (hour: number) => {
    setInspectedHour(hour);
    setFormData((prev) => ({
      ...prev,
      slots: prev.slots.includes(hour)
        ? prev.slots.filter((s) => s !== hour)
        : [...prev.slots, hour].sort((a, b) => a - b),
    }));
  };

  const toggleDay = (day: number) => {
    setFormData((prev) => ({
      ...prev,
      days: prev.days.includes(day)
        ? prev.days.filter((d) => d !== day)
        : [...prev.days, day].sort((a, b) => a - b),
    }));
  };

  const selectDayPreset = (preset: 'week' | 'weekend' | 'all') => {
    if (preset === 'week') {
      setFormData((prev) => ({ ...prev, days: [1, 2, 3, 4, 5] }));
    } else if (preset === 'weekend') {
      setFormData((prev) => ({ ...prev, days: [0, 6] }));
    } else {
      setFormData((prev) => ({ ...prev, days: [0, 1, 2, 3, 4, 5, 6] }));
    }
  };

  const handleReminderChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    setFormData((prev) => ({
      ...prev,
      reminderMinutes: val === 'none' ? undefined : Number(val),
    }));
    setNotifCapabilities(getNotificationCapabilities());
  };

  const handleRequestNotifPermission = async () => {
    await requestSystemNotificationPermission();
    setNotifCapabilities(getNotificationCapabilities());
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    const activityToSave: Activity = {
      ...formData,
      name: formData.name.trim(),
      id: activity ? activity.id : `user-${Date.now()}`,
      clientUpdatedAt: Date.now(),
    };
    onSave(activityToSave);
  };

  const isRecurring = formData.isRecurring ?? true;
  const isCustomColor = !predefinedColors.includes(formData.color);
  const quickEmojiChoices = useMemo(() => {
    const set = new Set<string>([currentSuggestion.emoji, ...QUICK_EMOJIS]);
    return Array.from(set).slice(0, 10);
  }, [currentSuggestion.emoji]);

  const inspectedOccupancy =
    inspectedHour !== null ? conflictAnalysis.hourMap[inspectedHour] : null;

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onCancel} />
      <motion.div
        className="relative z-10 w-full max-w-2xl max-h-[92dvh] overflow-y-auto p-4 sm:p-6 rounded-t-2xl sm:rounded-2xl bg-card border shadow-xl pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="activity-modal-title"
        initial={{ scale: 0.96, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.96, opacity: 0 }}
        transition={{ duration: 0.18 }}
      >
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="flex justify-between items-center gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="w-11 h-11 rounded-xl flex items-center justify-center text-2xl flex-shrink-0 border shadow-xs transition-colors"
                style={{ backgroundColor: `${formData.color}20`, borderColor: `${formData.color}55` }}
                aria-hidden="true"
              >
                {formData.icon}
              </span>
              <div className="min-w-0">
                <h3 id="activity-modal-title" className="text-xl font-bold truncate">
                  {activity ? 'Modifier l’activité' : 'Nouvelle activité'}
                </h3>
                <p className="text-xs text-muted-foreground truncate">
                  Planifiez vos horaires avec détection automatique des disponibilités
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-muted transition-colors flex-shrink-0"
              aria-label="Fermer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Activity Name & Smart Auto-Suggestion */}
          <div className="space-y-1.5">
            <label htmlFor="activity-name" className="text-sm font-medium">
              Nom de l’activité
            </label>
            <input
              id="activity-name"
              name="name"
              type="text"
              maxLength={100}
              value={formData.name}
              onChange={handleNameChange}
              placeholder="Ex : Prière, Travail, Sport, Lecture, Sommeil..."
              className="w-full h-11 px-3.5 border rounded-xl bg-background text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              required
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                {formData.name.trim() ? (
                  manualIconOverride && manualColorOverride ? (
                    'Apparence personnalisée manuellement'
                  ) : currentSuggestion.matchedCategory ? (
                    `Suggestion auto : ${currentSuggestion.matchedCategory}`
                  ) : (
                    'Couleur distincte et icône proposées automatiquement'
                  )
                ) : (
                  'Saisissez un nom pour suggérer un emoji et une couleur distincte'
                )}
              </span>
              {formData.name.trim() && (manualIconOverride || manualColorOverride) && (
                <button
                  type="button"
                  onClick={handleResetAutoSuggestion}
                  className="inline-flex items-center gap-1 text-primary hover:underline font-medium"
                >
                  <RotateCcw className="w-3 h-3" />
                  Réinitialiser auto
                </button>
              )}
            </div>
          </div>

          {/* Emoji & Distinct Color Picker */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">Icône (emoji)</label>
                <span className="text-xs text-muted-foreground">
                  {manualIconOverride ? 'Personnalisée' : 'Auto'}
                </span>
              </div>
              <div className="relative flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowEmojiPicker((p) => !p)}
                  className="h-11 px-3.5 border rounded-xl bg-background flex items-center gap-2 hover:bg-muted/50 transition-colors flex-shrink-0"
                  aria-haspopup="dialog"
                  aria-label="Choisir un emoji dans la bibliothèque"
                >
                  <span className="text-2xl leading-none">{formData.icon}</span>
                  <span className="text-xs text-muted-foreground">Choisir</span>
                </button>
                <div className="flex flex-wrap gap-1.5">
                  {quickEmojiChoices.slice(0, 6).map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => handleManualEmoji(em)}
                      className={cn(
                        'w-9 h-9 rounded-lg text-lg flex items-center justify-center transition-colors border',
                        formData.icon === em
                          ? 'bg-primary/15 border-primary'
                          : 'bg-muted/40 border-transparent hover:bg-muted'
                      )}
                      aria-label={`Choisir l’emoji ${em}`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
                {showEmojiPicker && (
                  <div
                    className="absolute left-0 top-12 z-30 w-[min(320px,calc(100vw-2rem))] overflow-hidden rounded-xl shadow-xl border"
                    ref={emojiPickerRef}
                  >
                    <EmojiPicker
                      onEmojiClick={(emojiObject) => handleManualEmoji(emojiObject.emoji)}
                      theme={theme === 'dark' ? Theme.DARK : Theme.LIGHT}
                      searchPlaceholder="Rechercher..."
                      width="100%"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">Couleur</label>
                <span className="text-xs text-muted-foreground">
                  {manualColorOverride ? 'Personnalisée' : 'Auto distincte'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {predefinedColors.map((color) => {
                  const usedBy = colorUsageMap.get(color.toLowerCase()) || [];
                  const isSelected = !isCustomColor && formData.color.toLowerCase() === color.toLowerCase();
                  return (
                    <button
                      key={color}
                      type="button"
                      onClick={() => handleManualColor(color)}
                      className={cn(
                        'relative w-8 h-8 rounded-full border-2 transition-transform flex items-center justify-center',
                        isSelected
                          ? 'border-foreground scale-110 ring-2 ring-primary/40'
                          : 'border-transparent hover:scale-105'
                      )}
                      style={{ backgroundColor: color }}
                      title={
                        usedBy.length > 0
                          ? `Déjà utilisée par : ${usedBy.map((a) => a.name).join(', ')}`
                          : 'Couleur disponible'
                      }
                      aria-label={`Choisir la couleur ${color}${
                        usedBy.length > 0 ? ` (utilisée par ${usedBy[0].name})` : ''
                      }`}
                    >
                      {usedBy.length > 0 && !isSelected && (
                        <span
                          className={cn(
                            'w-2 h-2 rounded-full',
                            isColorLight(color) ? 'bg-black/45' : 'bg-white/75'
                          )}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => colorInputRef.current?.click()}
                    className={cn(
                      'w-8 h-8 rounded-full border-2 flex items-center justify-center transition-transform',
                      isCustomColor
                        ? 'border-foreground scale-110 ring-2 ring-primary/40'
                        : 'border-border hover:border-muted-foreground'
                    )}
                    style={{ backgroundColor: isCustomColor ? formData.color : 'transparent' }}
                    aria-label="Choisir une couleur personnalisée"
                  >
                    {!isCustomColor && <Plus className="w-4 h-4 text-muted-foreground" />}
                  </button>
                  <input
                    ref={colorInputRef}
                    type="color"
                    value={formData.color}
                    onChange={(e) => handleManualColor(e.target.value)}
                    className="sr-only"
                  />
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Les pastilles sans point central ne sont encore utilisées par aucune activité active.
              </p>
            </div>
          </div>

          {/* Repetition & Date(s) */}
          <div className="space-y-3">
            <label className="text-sm font-medium">Répétition et dates</label>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-muted">
              <button
                type="button"
                onClick={() => setFormData((p) => ({ ...p, isRecurring: true }))}
                className={cn(
                  'min-h-[40px] px-3 py-2 text-sm font-semibold rounded-lg transition-colors',
                  isRecurring ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground'
                )}
              >
                Hebdomadaire
              </button>
              <button
                type="button"
                onClick={() => setFormData((p) => ({ ...p, isRecurring: false }))}
                className={cn(
                  'min-h-[40px] px-3 py-2 text-sm font-semibold rounded-lg transition-colors',
                  !isRecurring ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground'
                )}
              >
                Date unique
              </button>
            </div>

            <AnimatePresence mode="wait">
              {isRecurring ? (
                <motion.div
                  key="weekly"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15 }}
                  className="space-y-3"
                >
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => selectDayPreset('week')}
                      className="h-9 text-xs sm:text-sm font-semibold rounded-lg bg-muted hover:bg-muted/80 transition-colors"
                    >
                      Semaine
                    </button>
                    <button
                      type="button"
                      onClick={() => selectDayPreset('weekend')}
                      className="h-9 text-xs sm:text-sm font-semibold rounded-lg bg-muted hover:bg-muted/80 transition-colors"
                    >
                      Weekend
                    </button>
                    <button
                      type="button"
                      onClick={() => selectDayPreset('all')}
                      className="h-9 text-xs sm:text-sm font-semibold rounded-lg bg-muted hover:bg-muted/80 transition-colors"
                    >
                      Tous les jours
                    </button>
                  </div>
                  <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                    {orderedDays.map((day) => (
                      <button
                        key={day.full}
                        type="button"
                        onClick={() => toggleDay(day.dayIndex)}
                        aria-label={day.full}
                        aria-pressed={formData.days.includes(day.dayIndex)}
                        className={cn(
                          'min-h-[44px] font-bold text-sm rounded-xl transition-colors',
                          formData.days.includes(day.dayIndex)
                            ? 'bg-primary text-primary-foreground shadow-xs'
                            : 'bg-muted hover:bg-muted/80 text-foreground'
                        )}
                      >
                        {day.short}
                      </button>
                    ))}
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="single"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15 }}
                  className="space-y-1.5"
                >
                  <label htmlFor="specificDate" className="text-xs text-muted-foreground">
                    Date de programmation
                  </label>
                  <input
                    id="specificDate"
                    name="specificDate"
                    type="date"
                    value={formData.specificDate}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, specificDate: e.target.value }))
                    }
                    className="w-full h-11 px-3.5 border rounded-xl bg-background text-sm"
                    required
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* 24h Slot Picker with Visual Occupancy & Accessibility */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label className="text-sm font-medium">
                {timeFormat === '24h' ? 'Créneaux horaires (0h–23h)' : 'Créneaux horaires (12 AM–11 PM)'}
              </label>
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-muted border" aria-hidden="true" />
                  Libre
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-primary" aria-hidden="true" />
                  Sélectionné
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-500/40 border border-dashed border-amber-500" aria-hidden="true" />
                  Occupé / Partiel
                </span>
              </div>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2">
              {Array.from({ length: 24 }, (_, hour) => {
                const isSelected = formData.slots.includes(hour);
                const occ = conflictAnalysis.hourMap[hour];
                const primary = occ?.primaryActivity;
                const state = occ?.state || 'free';
                const rangeLabel = formatHourRange(hour, timeFormat);

                const tooltipText =
                  state === 'free'
                    ? `${rangeLabel} · Disponible`
                    : state === 'full' && primary
                    ? `${rangeLabel} · Occupé par ${primary.icon} ${primary.name}`
                    : primary
                    ? `${rangeLabel} · Partiellement occupé (${primary.icon} ${primary.name})`
                    : `${rangeLabel}`;

                let customStyle: React.CSSProperties | undefined;
                if (!isSelected && primary) {
                  if (state === 'full') {
                    customStyle = { backgroundColor: primary.color };
                  } else if (state === 'partial') {
                    customStyle = {
                      backgroundColor: `${primary.color}24`,
                      borderColor: primary.color,
                    };
                  }
                }

                return (
                  <motion.button
                    key={hour}
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    onClick={() => toggleSlot(hour)}
                    onMouseEnter={() => setInspectedHour(hour)}
                    onFocus={() => setInspectedHour(hour)}
                    title={tooltipText}
                    aria-label={tooltipText}
                    aria-pressed={isSelected}
                    style={customStyle}
                    className={cn(
                      'relative min-h-[44px] px-1.5 rounded-xl text-xs font-bold tabular-nums flex flex-col items-center justify-center transition-all border',
                      isSelected && state === 'free' &&
                        'bg-primary text-primary-foreground border-primary shadow-sm',
                      isSelected && state === 'partial' &&
                        'bg-primary text-primary-foreground border-primary ring-2 ring-amber-500 ring-offset-2 ring-offset-card',
                      isSelected && state === 'full' &&
                        'bg-primary text-primary-foreground border-primary ring-2 ring-destructive ring-offset-2 ring-offset-card',
                      !isSelected && state === 'free' &&
                        'bg-muted/70 hover:bg-muted border-transparent text-foreground',
                      !isSelected && state === 'full' && primary &&
                        cn(
                          'border-transparent shadow-xs hover:opacity-90',
                          isColorLight(primary.color) ? 'text-slate-950' : 'text-white'
                        ),
                      !isSelected && state === 'partial' &&
                        'border-dashed border-2 text-foreground hover:opacity-90'
                    )}
                  >
                    <span className="leading-none">{formatHourLabel(hour, timeFormat)}</span>
                    {primary && (
                      <span className="text-[11px] leading-none mt-1" aria-hidden="true">
                        {primary.icon}
                      </span>
                    )}
                  </motion.button>
                );
              })}
            </div>

            {/* Hover / Tap Slot Inspection Strip */}
            <div
              className="p-3 rounded-xl border bg-muted/40 text-xs flex items-start gap-2 min-h-[44px]"
              aria-live="polite"
            >
              <Info className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" />
              {inspectedOccupancy ? (
                <div className="space-y-0.5">
                  <div className="font-semibold text-foreground tabular-nums">
                    {formatHourRange(inspectedOccupancy.hour, timeFormat)} ·{' '}
                    {inspectedOccupancy.state === 'free'
                      ? 'Disponible sur toutes les dates sélectionnées'
                      : inspectedOccupancy.state === 'full'
                      ? 'Occupé sur toutes les dates sélectionnées'
                      : 'Disponibilité partielle selon les dates'}
                  </div>
                  {inspectedOccupancy.occupiedEntries.length > 0 && (
                    <div className="text-muted-foreground">
                      Occupé par{' '}
                      {inspectedOccupancy.occupiedEntries
                        .map(
                          (entry) =>
                            `${entry.activities.map((a) => `${a.icon} ${a.name}`).join(', ')} (${format(
                              entry.date,
                              'd MMM',
                              { locale: fr }
                            )})`
                        )
                        .join(' · ')}
                      {inspectedOccupancy.availableDates.length > 0 && (
                        <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                          {' '}
                          · Libre :{' '}
                          {inspectedOccupancy.availableDates
                            .map((d) => format(d.date, 'd MMM', { locale: fr }))
                            .join(', ')}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <span className="text-muted-foreground">
                  Survolez ou touchez un créneau pour afficher son activité et ses dates libres.
                </span>
              )}
            </div>

            {/* Dynamic Conflict Analysis Summary (Clear / Partial / Full) */}
            <ActivityConflictAlert
              analysis={conflictAnalysis}
              isRecurring={isRecurring}
              selectedDaysCount={formData.days.length}
              selectedSlotsCount={formData.slots.length}
            />
          </div>

          {/* Reminder Selector & Mode (Notification vs Alarme) */}
          <div className="space-y-3">
            <label htmlFor="reminderMinutes" className="text-sm font-medium block">
              Rappel avant l’activité
            </label>
            <div className="relative">
              <select
                id="reminderMinutes"
                name="reminderMinutes"
                value={formData.reminderMinutes ?? 'none'}
                onChange={handleReminderChange}
                className="w-full h-11 pl-3.5 pr-9 appearance-none border rounded-xl bg-background text-sm"
              >
                {reminderOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-muted-foreground" />
            </div>

            {formData.reminderMinutes && formData.reminderMinutes > 0 && (() => {
              const selectedModeOption: 'default' | ReminderMode = formData.reminderMode ?? 'default';
              const resolvedMode: ReminderMode = formData.reminderMode ?? defaultReminderMode;
              const effectiveIsAlarm = resolvedMode === 'alarm' && alarmsEnabled;

              return (
                <div className="space-y-2.5">
                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-muted-foreground block">
                      Mode de rappel pour cette activité
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {(
                        [
                          {
                            id: 'default',
                            label: `Par défaut (${defaultReminderMode === 'alarm' ? 'Alarme' : 'Notification'})`,
                            icon: defaultReminderMode === 'alarm' ? AlarmClock : Bell,
                          },
                          {
                            id: 'alarm',
                            label: 'Alarme',
                            icon: AlarmClock,
                          },
                          {
                            id: 'notification',
                            label: 'Notification',
                            icon: Bell,
                          },
                        ] as const
                      ).map((opt) => {
                        const Icon = opt.icon;
                        const active = selectedModeOption === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              setFormData((prev) => ({
                                ...prev,
                                reminderMode: opt.id === 'default' ? undefined : opt.id,
                              }))
                            }
                            aria-pressed={active}
                            className={cn(
                              'min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap',
                              active
                                ? opt.id === 'alarm' || (opt.id === 'default' && defaultReminderMode === 'alarm')
                                  ? 'bg-rose-600 text-white border-rose-600'
                                  : 'bg-primary text-primary-foreground border-primary'
                                : 'bg-background hover:bg-muted text-foreground'
                            )}
                          >
                            <Icon className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl border bg-muted/40 text-xs space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2 text-muted-foreground">
                        {effectiveIsAlarm ? (
                          <AlarmClock className="w-4 h-4 text-rose-600 dark:text-rose-400 flex-shrink-0 mt-0.5" />
                        ) : (
                          <Bell className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" />
                        )}
                        <div className="space-y-1">
                          <p className="text-foreground font-medium">
                            {effectiveIsAlarm
                              ? 'Mode Alarme : sonnerie insistante et écran avec « Arrêter » / « Reporter ».'
                              : resolvedMode === 'alarm' && !alarmsEnabled
                              ? 'Alarmes globalement désactivées dans Paramètres : bascule en notification discrète.'
                              : 'Mode Notification : alerte système discrète accompagnée d’un son court.'}
                          </p>
                          <p>{notifCapabilities.detailMessage}</p>
                        </div>
                      </div>
                      {notifCapabilities.supported && notifCapabilities.permission === 'default' && (
                        <button
                          type="button"
                          onClick={() => void handleRequestNotifPermission()}
                          className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground font-semibold whitespace-nowrap flex-shrink-0"
                        >
                          Autoriser
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>

          <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 sm:gap-3 pt-3 border-t">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] px-4 sm:px-6 font-semibold rounded-xl border hover:bg-muted transition-colors text-sm"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={!formData.name.trim()}
              className="min-h-[44px] px-4 sm:px-6 font-semibold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-colors text-sm disabled:opacity-50"
            >
              Sauvegarder
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
