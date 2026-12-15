import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, AlertTriangle, XCircle, CalendarClock } from 'lucide-react';
import type { ConflictAnalysis } from '../services/activityIntelligence';

interface ActivityConflictAlertProps {
  analysis: ConflictAnalysis;
  isRecurring: boolean;
  selectedDaysCount: number;
  selectedSlotsCount: number;
}

function formatFrenchDateList(labels: string[]): string {
  if (labels.length === 0) return '';
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} et ${labels[1]}`;
  return `${labels.slice(0, -1).join(', ')} et ${labels[labels.length - 1]}`;
}

export function ActivityConflictAlert({
  analysis,
  isRecurring,
  selectedDaysCount,
  selectedSlotsCount,
}: ActivityConflictAlertProps) {
  return (
    <AnimatePresence mode="wait">
      {analysis.status === 'empty' && (
        <motion.div
          key="empty"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.15 }}
          className="p-3.5 rounded-xl border bg-muted/40 text-xs text-muted-foreground flex items-center gap-2.5"
        >
          <CalendarClock className="w-4 h-4 flex-shrink-0 text-muted-foreground" />
          <span>
            {isRecurring && selectedDaysCount === 0
              ? 'Sélectionnez au moins un jour de la semaine pour vérifier les disponibilités.'
              : selectedSlotsCount === 0
              ? 'Sélectionnez un ou plusieurs créneaux horaires pour vérifier les disponibilités.'
              : 'Choisissez une date pour vérifier les disponibilités.'}
          </span>
        </motion.div>
      )}

      {analysis.status === 'clear' && (
        <motion.div
          key="clear"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.15 }}
          className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 text-sm flex items-center gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span className="font-medium">Parfait ! Tous les créneaux sont disponibles.</span>
        </motion.div>
      )}

      {analysis.status === 'partial' && (
        <motion.div
          key="partial"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.15 }}
          className="p-4 rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-950 dark:text-amber-100 space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-sm font-semibold">Quelques ajustements à prévoir</p>
              <p className="text-xs text-amber-900/80 dark:text-amber-200/80">
                Certains créneaux sont déjà occupés à certaines dates, mais d’autres restent libres.
              </p>
            </div>
          </div>

          <div className="space-y-3 pl-7">
            {analysis.slotBreakdowns.map((slot) => (
              <div key={slot.hour} className="space-y-1.5 text-xs">
                <p className="font-semibold text-amber-950 dark:text-amber-100 tabular-nums">
                  {slot.isFullyOccupied
                    ? `Le créneau ${slot.hourLabel} est occupé sur toutes les dates :`
                    : `Le créneau ${slot.hourLabel} est déjà occupé à certaines dates :`}
                </p>
                <ul className="space-y-1 text-amber-900/90 dark:text-amber-200/90">
                  {slot.conflicts.map((c) => (
                    <li key={c.dateKey} className="flex items-center gap-2 flex-wrap">
                      <span className="capitalize">{c.dateLabel} :</span>
                      {c.activities.map((act) => (
                        <span key={act.id} className="inline-flex items-center gap-1 font-medium">
                          <span>{act.icon}</span>
                          <span>{act.name}</span>
                        </span>
                      ))}
                    </li>
                  ))}
                </ul>
                {slot.availableDates.length > 0 && (
                  <p className="text-emerald-800 dark:text-emerald-300 font-medium pt-0.5">
                    Ce créneau reste disponible {slot.availableDates.length === 1 ? 'le' : 'les'}{' '}
                    {formatFrenchDateList(slot.availableDates.map((d) => d.shortLabel))}.
                  </p>
                )}
              </div>
            ))}

            <p className="text-xs text-amber-900/75 dark:text-amber-200/75 pt-1 border-t border-amber-500/20">
              Vous pouvez modifier les horaires ou ajuster les dates de cette activité. Aucune activité existante ne sera remplacée automatiquement.
            </p>
          </div>
        </motion.div>
      )}

      {analysis.status === 'full' && (
        <motion.div
          key="full"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.15 }}
          className="p-4 rounded-xl border border-destructive/35 bg-destructive/10 text-foreground space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <XCircle className="w-5 h-5 text-destructive flex-shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-destructive">
                Créneau indisponible sur toute la période
              </p>
              <p className="text-xs text-muted-foreground">
                Les créneaux sélectionnés sont déjà occupés à toutes les dates choisies :
              </p>
            </div>
          </div>

          <div className="space-y-2.5 pl-7 text-xs">
            {analysis.slotBreakdowns.map((slot) => (
              <div key={slot.hour} className="space-y-1">
                <p className="font-semibold tabular-nums">{slot.hourLabel}</p>
                <ul className="space-y-1 text-muted-foreground">
                  {slot.conflicts.map((c) => (
                    <li key={c.dateKey} className="flex items-center gap-2 flex-wrap">
                      <span className="capitalize">{c.dateLabel} :</span>
                      {c.activities.map((act) => (
                        <span key={act.id} className="inline-flex items-center gap-1 font-medium text-foreground">
                          <span>{act.icon}</span>
                          <span>{act.name}</span>
                        </span>
                      ))}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <p className="text-xs text-muted-foreground pt-1 border-t border-destructive/20">
              Choisissez un autre horaire ou modifiez les jours sélectionnés. Vos activités existantes restent intactes.
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
