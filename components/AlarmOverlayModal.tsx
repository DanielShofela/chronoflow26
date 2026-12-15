import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { AlarmClock, Clock, Volume2, VolumeX } from 'lucide-react';
import type { ActiveAlarmInstance, TimeFormat } from '../types';
import { cn, formatHourLabel } from '../utils';

interface AlarmOverlayModalProps {
  alarm: ActiveAlarmInstance;
  timeFormat: TimeFormat;
  audioPlaying: boolean;
  autoTimedOut: boolean;
  queuedCount: number;
  onStop: () => void;
  onSnooze: () => void;
  onUnlockAudio: () => void;
}

export function AlarmOverlayModal({
  alarm,
  timeFormat,
  audioPlaying,
  autoTimedOut,
  queuedCount,
  onStop,
  onSnooze,
  onUnlockAudio,
}: AlarmOverlayModalProps) {
  const [elapsedSec, setElapsedSec] = useState(() =>
    Math.max(0, Math.floor((Date.now() - alarm.triggeredAtMs) / 1000))
  );

  useEffect(() => {
    setElapsedSec(Math.max(0, Math.floor((Date.now() - alarm.triggeredAtMs) / 1000)));
    const timer = window.setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - alarm.triggeredAtMs) / 1000)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [alarm.instanceId, alarm.triggeredAtMs]);

  const remainingSec = Math.max(0, alarm.maxDurationSeconds - elapsedSec);
  const slotLabel = formatHourLabel(alarm.hour, timeFormat);

  return (
    <motion.div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="absolute inset-0 bg-black/75 backdrop-blur-md" aria-hidden="true" />

      <motion.div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="chronoflow-alarm-title"
        aria-describedby="chronoflow-alarm-desc"
        initial={{ scale: 0.94, opacity: 0, y: 12 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.94, opacity: 0, y: 12 }}
        transition={{ duration: 0.18 }}
        className="relative z-10 w-full max-w-md rounded-2xl bg-card border shadow-2xl p-6 sm:p-7 text-center space-y-6"
      >
        {/* Mode identifier */}
        <div className="flex items-center justify-center gap-2 text-xs font-semibold text-rose-600 dark:text-rose-400">
          <AlarmClock className="w-4 h-4 shrink-0" />
          <span>
            Alarme CHRONOFLOW{alarm.isTest ? ' · Aperçu test' : ''}
          </span>
        </div>

        {/* Visual icon anchor */}
        <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
          {!autoTimedOut && (
            <span
              className="absolute inset-0 rounded-full border-2 border-rose-500/40 motion-safe:animate-ping"
              aria-hidden="true"
            />
          )}
          <div
            className="relative w-20 h-20 rounded-2xl border flex items-center justify-center text-4xl shadow-sm"
            style={{
              backgroundColor: `${alarm.activityColor}22`,
              borderColor: `${alarm.activityColor}66`,
            }}
            aria-hidden="true"
          >
            {alarm.activityIcon}
          </div>
        </div>

        {/* Activity & Schedule Details */}
        <div className="space-y-2">
          <h2 id="chronoflow-alarm-title" className="text-2xl font-bold text-foreground break-words">
            {alarm.activityName}
          </h2>
          <div
            id="chronoflow-alarm-desc"
            className="text-sm text-muted-foreground flex flex-wrap items-center justify-center gap-x-2 gap-y-1 tabular-nums"
          >
            <span className="inline-flex items-center gap-1 font-semibold text-foreground">
              <Clock className="w-4 h-4 text-primary" />
              {slotLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {alarm.reminderMinutes > 0
                ? `Commence dans ${alarm.reminderMinutes} min`
                : 'Commence maintenant'}
            </span>
          </div>
        </div>

        {/* Live ringing state / audio unlock prompt */}
        <div className="p-3.5 rounded-xl bg-muted/50 border text-xs space-y-2">
          {autoTimedOut ? (
            <div className="flex items-center justify-center gap-2 text-muted-foreground">
              <VolumeX className="w-4 h-4 shrink-0" />
              <span>
                Sonnerie terminée automatiquement après {alarm.maxDurationSeconds} s.
              </span>
            </div>
          ) : audioPlaying ? (
            <div className="flex items-center justify-center gap-2 text-foreground font-medium tabular-nums">
              <Volume2 className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <span>
                Sonnerie active · arrêt automatique dans {remainingSec} s
              </span>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-muted-foreground">
                Le navigateur attend une interaction ou le volume est à 0 % pour jouer la sonnerie.
              </p>
              <button
                type="button"
                onClick={onUnlockAudio}
                className="min-h-[38px] px-4 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 inline-flex items-center gap-1.5"
              >
                <Volume2 className="w-3.5 h-3.5" />
                Activer la sonnerie
              </button>
            </div>
          )}
        </div>

        {/* Primary & Secondary Actions */}
        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={onStop}
            className={cn(
              'w-full min-h-[48px] px-5 rounded-xl font-semibold text-sm transition-colors',
              autoTimedOut
                ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                : 'bg-rose-600 hover:bg-rose-700 text-white shadow-sm'
            )}
          >
            {autoTimedOut ? 'Fermer' : 'Arrêter l’alarme'}
          </button>

          {alarm.snoozeEnabled && (
            <button
              type="button"
              onClick={onSnooze}
              className="w-full min-h-[46px] px-5 rounded-xl border bg-background hover:bg-muted text-foreground font-semibold text-sm transition-colors tabular-nums"
            >
              Reporter ({alarm.snoozeMinutes} min)
            </button>
          )}
        </div>

        {queuedCount > 0 && (
          <p className="text-xs text-muted-foreground tabular-nums">
            + {queuedCount} autre alarme en attente
          </p>
        )}
      </motion.div>
    </motion.div>
  );
}
