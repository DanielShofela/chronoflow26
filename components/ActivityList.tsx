import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { format } from 'date-fns';
import { PlusCircle, CheckCircle, Circle, Bell, AlarmClock } from 'lucide-react';
import type { Activity } from '../types';
import { cn, formatHourLabel, isColorLight } from '../utils';
import { useAppPreferences } from '../contexts/AppPreferencesContext';
import { StreakFlame } from './StreakFlame';

interface ActivityListProps {
  activities: Activity[];
  completedSlots: Set<string>;
  selectedDate: Date;
  onSlotToggle: (hour: number) => void;
  onGoToSettings: () => void;
  isPastDate: boolean;
  streaks: { [key: string]: number };
  totalActivitiesCount: number;
}

export function ActivityList({
  activities,
  completedSlots,
  selectedDate,
  onSlotToggle,
  onGoToSettings,
  isPastDate,
  streaks,
  totalActivitiesCount,
}: ActivityListProps) {
  const { timeFormat, density, defaultReminderMode, alarmsEnabled } = useAppPreferences();
  const dateKey = format(selectedDate, 'yyyy-MM-dd');

  const getSlotKey = (hour: number) => `${dateKey}-${hour}`;

  const isActivityCompleted = (activity: Activity) => {
    if (activity.slots.length === 0) return false;
    return activity.slots.every(slot => completedSlots.has(getSlotKey(slot)));
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="flex justify-between items-center gap-3">
        <h2 className="text-lg sm:text-xl font-semibold">Activités du jour</h2>
        <motion.button
          onClick={onGoToSettings}
          className="min-h-[40px] px-2 -mr-2 flex items-center gap-1.5 text-sm text-primary font-medium hover:underline shrink-0"
          whileTap={{ scale: 0.95 }}
        >
          <PlusCircle className="w-4 h-4" />
          Gérer
        </motion.button>
      </div>
      
      <AnimatePresence>
        {activities.length > 0 ? (
          <motion.div
            className="space-y-2.5 sm:space-y-3"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {activities.map((activity, index) => {
              const completed = isActivityCompleted(activity);
              return (
                <motion.div
                  key={activity.id}
                  layout
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0, transition: { delay: index * 0.05 } }}
                  exit={{ opacity: 0, x: -20 }}
                  className={cn(
                    "rounded-xl border transition-all duration-200",
                    density === 'compact' ? 'p-3' : 'p-3.5 sm:p-4',
                    completed ? 'bg-muted/50 border-dashed' : 'bg-card'
                  )}
                >
                  <div className="flex justify-between items-start gap-2.5">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span className="text-2xl shrink-0">{activity.icon}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                           {streaks[activity.id] > 0 && <StreakFlame streakCount={streaks[activity.id]} />}
                           <h3 className={cn("font-semibold truncate", completed && 'line-through text-muted-foreground')}>
                            {activity.name}
                          </h3>
                          {activity.reminderMinutes && activity.reminderMinutes > 0 && (() => {
                            const effectiveMode = activity.reminderMode ?? defaultReminderMode;
                            const isAlarm = effectiveMode === 'alarm' && alarmsEnabled;
                            return (
                              <span
                                title={`${isAlarm ? 'Alarme' : 'Notification'} ${activity.reminderMinutes} minutes avant.`}
                                className="shrink-0"
                              >
                                {isAlarm ? (
                                  <AlarmClock className="w-4 h-4 text-rose-500" />
                                ) : (
                                  <Bell className="w-4 h-4 text-amber-500" />
                                )}
                              </span>
                            );
                          })()}
                        </div>
                        <p className="text-xs sm:text-sm text-muted-foreground tabular-nums">
                          {activity.slots.length} créneau{activity.slots.length > 1 ? 'x' : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center shrink-0 pt-0.5">
                       {completed ? (
                         <CheckCircle className="w-5 h-5 text-green-500" />
                       ) : (
                         <Circle className="w-5 h-5 text-muted-foreground" />
                       )}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {activity.slots.map(hour => {
                      const isCompleted = completedSlots.has(getSlotKey(hour));
                      const label = formatHourLabel(hour, timeFormat);
                      return (
                        <button
                          key={hour}
                          onClick={() => onSlotToggle(hour)}
                          disabled={isPastDate}
                          className={cn(
                            "min-h-[40px] min-w-[46px] px-2 text-xs font-bold tabular-nums rounded-lg flex items-center justify-center transition-all whitespace-nowrap",
                            isCompleted
                              ? isColorLight(activity.color) ? 'text-black shadow-inner' : 'text-white shadow-inner'
                              : "bg-muted hover:bg-muted/80",
                            isPastDate && !isCompleted && "opacity-50 cursor-not-allowed",
                            isPastDate && isCompleted && "opacity-80"
                          )}
                          style={{ backgroundColor: isCompleted ? activity.color : undefined }}
                          aria-label={`Marquer le créneau de ${label} comme ${isCompleted ? 'incomplet' : 'complet'}`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="text-center py-8 px-4 border-2 border-dashed rounded-xl bg-card"
          >
            {totalActivitiesCount === 0 ? (
              <>
                <h3 className="text-lg font-semibold text-foreground">Bienvenue !</h3>
                <p className="mt-2 text-sm text-muted-foreground">Prêt à organiser votre journée ?<br/>Créez votre première activité pour commencer.</p>
                <button
                  onClick={onGoToSettings}
                  className="mt-5 inline-flex items-center gap-2 px-5 h-11 bg-primary text-primary-foreground rounded-xl font-semibold text-sm hover:bg-primary/90 transition-colors"
                >
                  <PlusCircle className="w-5 h-5" />
                  Créer ma première activité
                </button>
              </>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">Aucune activité prévue pour aujourd'hui.</p>
                <button onClick={onGoToSettings} className="mt-3 min-h-[40px] px-3 text-sm text-primary font-semibold hover:underline">
                  Ajouter une activité
                </button>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}