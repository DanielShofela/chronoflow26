import type { ActiveAlarmInstance, AlarmSoundId } from '../types';
import {
  clampSoundVolume,
  getCurrentAudioStatus,
  getOrCreateAudioContext,
  unlockAudioContext,
  type AudioContextStatus,
} from './notificationSoundService';

export interface AlarmSoundPreset {
  id: AlarmSoundId;
  name: string;
  description: string;
  cadenceLabel: string;
  isDefault?: boolean;
}

export const DEFAULT_ALARM_SOUND_ID: AlarmSoundId = 'impulsion';
export const DEFAULT_ALARM_SOUND_VOLUME = 0.85;
export const DEFAULT_ALARM_MAX_DURATION_SECONDS = 60;
export const DEFAULT_ALARM_SNOOZE_MINUTES = 5;

export const ALARM_SOUND_PRESETS: AlarmSoundPreset[] = [
  {
    id: 'impulsion',
    name: 'Impulsion Chrono',
    description: 'Sonnerie rythmée à trois impulsions montantes, nette et perceptible.',
    cadenceLabel: 'Répétée · 1,8 s',
    isDefault: true,
  },
  {
    id: 'cadence',
    name: 'Cadence Claire',
    description: 'Motif de réveil moderne à quatre notes claires et équilibrées.',
    cadenceLabel: 'Répétée · 2,0 s',
  },
  {
    id: 'resonance',
    name: 'Résonance Profonde',
    description: 'Double accord chaleureux et soutenu pour capter l’attention.',
    cadenceLabel: 'Répétée · 2,2 s',
  },
  {
    id: 'double_bell',
    name: 'Double Sonnerie',
    description: 'Double tintement d’horloge classique, vif et immédiatement reconnaissable.',
    cadenceLabel: 'Répétée · 1,7 s',
  },
];

export const ALARM_DURATION_OPTIONS: Array<{ seconds: number; label: string }> = [
  { seconds: 15, label: '15 secondes' },
  { seconds: 30, label: '30 secondes' },
  { seconds: 60, label: '1 minute' },
  { seconds: 120, label: '2 minutes' },
];

export const ALARM_SNOOZE_OPTIONS: Array<{ minutes: number; label: string }> = [
  { minutes: 5, label: '5 minutes' },
  { minutes: 10, label: '10 minutes' },
];

export function isValidAlarmSoundId(value: unknown): value is AlarmSoundId {
  return (
    value === 'impulsion' ||
    value === 'cadence' ||
    value === 'resonance' ||
    value === 'double_bell'
  );
}

export function sanitizeAlarmDuration(value: unknown): number {
  if (value === 15 || value === 30 || value === 60 || value === 120) {
    return value;
  }
  return DEFAULT_ALARM_MAX_DURATION_SECONDS;
}

export function sanitizeAlarmSnoozeMinutes(value: unknown): number {
  if (value === 5 || value === 10) {
    return value;
  }
  return DEFAULT_ALARM_SNOOZE_MINUTES;
}

interface AlarmNoteStep {
  freq: number;
  offset: number;
  duration: number;
  gain: number;
  type: OscillatorType;
  harmonicFreq?: number;
  harmonicGain?: number;
}

interface AlarmPatternConfig {
  cycleMs: number;
  vibratePattern: number[];
  notes: AlarmNoteStep[];
}

const ALARM_PATTERNS: Record<AlarmSoundId, AlarmPatternConfig> = {
  impulsion: {
    cycleMs: 1800,
    vibratePattern: [240, 120, 240, 120, 320],
    notes: [
      { freq: 659.25, offset: 0, duration: 0.16, gain: 0.34, type: 'triangle', harmonicFreq: 1318.51, harmonicGain: 0.12 },
      { freq: 783.99, offset: 0.2, duration: 0.16, gain: 0.36, type: 'triangle', harmonicFreq: 1567.98, harmonicGain: 0.12 },
      { freq: 987.77, offset: 0.4, duration: 0.34, gain: 0.42, type: 'sine', harmonicFreq: 1975.53, harmonicGain: 0.14 },
      { freq: 987.77, offset: 0.86, duration: 0.32, gain: 0.38, type: 'sine', harmonicFreq: 1975.53, harmonicGain: 0.12 },
    ],
  },
  cadence: {
    cycleMs: 2000,
    vibratePattern: [200, 100, 200, 100, 200],
    notes: [
      { freq: 587.33, offset: 0, duration: 0.15, gain: 0.34, type: 'triangle', harmonicFreq: 1174.66, harmonicGain: 0.11 },
      { freq: 880.0, offset: 0.19, duration: 0.15, gain: 0.36, type: 'triangle', harmonicFreq: 1760.0, harmonicGain: 0.12 },
      { freq: 739.99, offset: 0.38, duration: 0.15, gain: 0.34, type: 'triangle' },
      { freq: 1174.66, offset: 0.58, duration: 0.42, gain: 0.4, type: 'sine', harmonicFreq: 2349.32, harmonicGain: 0.12 },
    ],
  },
  resonance: {
    cycleMs: 2200,
    vibratePattern: [320, 180, 320],
    notes: [
      { freq: 440.0, offset: 0, duration: 0.55, gain: 0.34, type: 'sine', harmonicFreq: 880.0, harmonicGain: 0.15 },
      { freq: 659.25, offset: 0.04, duration: 0.52, gain: 0.3, type: 'sine' },
      { freq: 554.37, offset: 0.72, duration: 0.65, gain: 0.36, type: 'sine', harmonicFreq: 1108.73, harmonicGain: 0.14 },
      { freq: 880.0, offset: 0.76, duration: 0.6, gain: 0.28, type: 'sine' },
    ],
  },
  double_bell: {
    cycleMs: 1700,
    vibratePattern: [220, 110, 220, 280, 220],
    notes: [
      { freq: 1046.5, offset: 0, duration: 0.13, gain: 0.36, type: 'sine', harmonicFreq: 2093.0, harmonicGain: 0.14 },
      { freq: 1318.51, offset: 0.14, duration: 0.18, gain: 0.38, type: 'sine', harmonicFreq: 2637.02, harmonicGain: 0.12 },
      { freq: 1046.5, offset: 0.52, duration: 0.13, gain: 0.36, type: 'sine', harmonicFreq: 2093.0, harmonicGain: 0.14 },
      { freq: 1318.51, offset: 0.66, duration: 0.24, gain: 0.4, type: 'sine', harmonicFreq: 2637.02, harmonicGain: 0.12 },
    ],
  },
};

let activeCycleInterval: number | null = null;
let activeAutoStopTimeout: number | null = null;
let previewStopTimeout: number | null = null;
let activeAlarmStopNodes: Array<() => void> = [];

function clearTimers(): void {
  if (activeCycleInterval !== null) {
    window.clearInterval(activeCycleInterval);
    activeCycleInterval = null;
  }
  if (activeAutoStopTimeout !== null) {
    window.clearTimeout(activeAutoStopTimeout);
    activeAutoStopTimeout = null;
  }
  if (previewStopTimeout !== null) {
    window.clearTimeout(previewStopTimeout);
    previewStopTimeout = null;
  }
}

function stopSpawnedAlarmNodes(): void {
  activeAlarmStopNodes.forEach((fn) => {
    try {
      fn();
    } catch {
      // Ignore already stopped oscillators
    }
  });
  activeAlarmStopNodes = [];
}

function playSingleAlarmCycle(
  ctx: AudioContext,
  soundId: AlarmSoundId,
  volume: number,
  vibrate: boolean
): void {
  const pattern = ALARM_PATTERNS[soundId] ?? ALARM_PATTERNS[DEFAULT_ALARM_SOUND_ID];
  const baseTime = ctx.currentTime + 0.02;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(4200, baseTime);
  filter.Q.setValueAtTime(0.6, baseTime);

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(Math.max(0.05, volume), baseTime);

  filter.connect(masterGain);
  masterGain.connect(ctx.destination);

  pattern.notes.forEach((note) => {
    const startAt = baseTime + note.offset;
    const stopAt = startAt + note.duration;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = note.type;
    osc.frequency.setValueAtTime(note.freq, startAt);

    env.gain.setValueAtTime(0.0001, startAt);
    env.gain.linearRampToValueAtTime(note.gain, startAt + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, stopAt);

    osc.connect(env);
    env.connect(filter);
    osc.start(startAt);
    osc.stop(stopAt + 0.02);

    activeAlarmStopNodes.push(() => {
      try {
        osc.stop();
        osc.disconnect();
        env.disconnect();
      } catch {
        // Ignore
      }
    });

    if (note.harmonicFreq && note.harmonicGain) {
      const hOsc = ctx.createOscillator();
      const hEnv = ctx.createGain();
      hOsc.type = 'sine';
      hOsc.frequency.setValueAtTime(note.harmonicFreq, startAt);

      hEnv.gain.setValueAtTime(0.0001, startAt);
      hEnv.gain.linearRampToValueAtTime(note.harmonicGain, startAt + 0.015);
      hEnv.gain.exponentialRampToValueAtTime(0.0001, stopAt);

      hOsc.connect(hEnv);
      hEnv.connect(filter);
      hOsc.start(startAt);
      hOsc.stop(stopAt + 0.02);

      activeAlarmStopNodes.push(() => {
        try {
          hOsc.stop();
          hOsc.disconnect();
          hEnv.disconnect();
        } catch {
          // Ignore
        }
      });
    }
  });

  if (vibrate && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern.vibratePattern);
    } catch {
      // Ignore vibration errors on unsupported browsers
    }
  }
}

export function stopAlarmRingtone(): void {
  if (typeof window !== 'undefined') {
    clearTimers();
  }
  stopSpawnedAlarmNodes();
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(0);
    } catch {
      // Ignore
    }
  }
}

export async function startAlarmRingtone(params: {
  soundId: AlarmSoundId;
  volume: number;
  maxDurationSeconds: number;
  onAutoStop?: () => void;
}): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  stopAlarmRingtone();

  const safeVolume = clampSoundVolume(params.volume);
  const effectiveVolume = safeVolume <= 0 ? 0 : safeVolume;
  const maxSeconds = Math.max(5, params.maxDurationSeconds || DEFAULT_ALARM_MAX_DURATION_SECONDS);

  if (effectiveVolume <= 0) {
    // Still schedule auto-stop timeout for visual alarm duration consistency
    activeAutoStopTimeout = window.setTimeout(() => {
      stopAlarmRingtone();
      params.onAutoStop?.();
    }, maxSeconds * 1000);
    return false;
  }

  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  if (ctx.state === 'suspended') {
    await unlockAudioContext();
  }

  if (ctx.state !== 'running') {
    return false;
  }

  const pattern = ALARM_PATTERNS[params.soundId] ?? ALARM_PATTERNS[DEFAULT_ALARM_SOUND_ID];
  playSingleAlarmCycle(ctx, params.soundId, effectiveVolume, true);

  activeCycleInterval = window.setInterval(() => {
    const activeCtx = getOrCreateAudioContext();
    if (!activeCtx || activeCtx.state !== 'running') return;
    // Keep node reference list bounded to the current cycle
    activeAlarmStopNodes = [];
    playSingleAlarmCycle(activeCtx, params.soundId, effectiveVolume, true);
  }, pattern.cycleMs);

  activeAutoStopTimeout = window.setTimeout(() => {
    stopAlarmRingtone();
    params.onAutoStop?.();
  }, maxSeconds * 1000);

  return true;
}

export async function previewAlarmSound(params: {
  soundId: AlarmSoundId;
  volume: number;
}): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  stopAlarmRingtone();

  const status = await unlockAudioContext();
  if (status !== 'running') return false;

  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  const safeVolume = clampSoundVolume(params.volume);
  const previewVol = safeVolume > 0 ? safeVolume : 0.75;
  const pattern = ALARM_PATTERNS[params.soundId] ?? ALARM_PATTERNS[DEFAULT_ALARM_SOUND_ID];

  playSingleAlarmCycle(ctx, params.soundId, previewVol, false);

  previewStopTimeout = window.setTimeout(() => {
    const currentCtx = getOrCreateAudioContext();
    if (currentCtx && currentCtx.state === 'running') {
      playSingleAlarmCycle(currentCtx, params.soundId, previewVol, false);
    }
    previewStopTimeout = window.setTimeout(() => {
      stopAlarmRingtone();
    }, pattern.cycleMs);
  }, pattern.cycleMs);

  return true;
}

// --- Snoozed Alarms Persistence ---
const SNOOZED_ALARMS_KEY = 'chronoflow_snoozed_alarms_v1';

export interface SnoozedAlarmRecord {
  instanceId: string;
  reminderKey: string;
  activityId: string;
  activityName: string;
  activityIcon: string;
  activityColor: string;
  hour: number;
  reminderMinutes: number;
  snoozeUntilMs: number;
  snoozeMinutes: number;
}

export function readSnoozedAlarms(): SnoozedAlarmRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SNOOZED_ALARMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeSnoozedAlarms(list: SnoozedAlarmRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SNOOZED_ALARMS_KEY, JSON.stringify(list));
  } catch {
    // Ignore quota errors
  }
}

export function scheduleSnoozedAlarm(alarm: ActiveAlarmInstance): SnoozedAlarmRecord {
  const snoozeMinutes = Math.max(1, alarm.snoozeMinutes || DEFAULT_ALARM_SNOOZE_MINUTES);
  const record: SnoozedAlarmRecord = {
    instanceId: `snooze-${alarm.activityId}-${alarm.hour}-${Date.now()}`,
    reminderKey: `${alarm.reminderKey}|snooze|${Date.now()}`,
    activityId: alarm.activityId,
    activityName: alarm.activityName,
    activityIcon: alarm.activityIcon,
    activityColor: alarm.activityColor,
    hour: alarm.hour,
    reminderMinutes: alarm.reminderMinutes,
    snoozeUntilMs: Date.now() + snoozeMinutes * 60 * 1000,
    snoozeMinutes,
  };

  const current = readSnoozedAlarms().filter(
    (item) => !(item.activityId === alarm.activityId && item.hour === alarm.hour)
  );
  current.push(record);
  writeSnoozedAlarms(current);
  return record;
}

export function consumeDueSnoozedAlarms(nowMs = Date.now()): SnoozedAlarmRecord[] {
  const list = readSnoozedAlarms();
  if (list.length === 0) return [];

  // Discard stale snoozed alarms older than 2 hours past snooze target
  const validCutoff = nowMs - 2 * 60 * 60 * 1000;
  const due: SnoozedAlarmRecord[] = [];
  const remaining: SnoozedAlarmRecord[] = [];

  for (const item of list) {
    if (item.snoozeUntilMs < validCutoff) {
      continue;
    }
    if (item.snoozeUntilMs <= nowMs) {
      due.push(item);
    } else {
      remaining.push(item);
    }
  }

  if (due.length > 0 || remaining.length !== list.length) {
    writeSnoozedAlarms(remaining);
  }

  return due;
}

export interface AlarmCapabilities {
  audioState: AudioContextStatus;
  vibrationSupported: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  isStandalonePwa: boolean;
  snoozeAvailable: boolean;
  openAppBehavior: string;
  backgroundBehavior: string;
  closedAppBehavior: string;
}

export function getAlarmCapabilities(): AlarmCapabilities {
  if (typeof window === 'undefined') {
    return {
      audioState: 'unsupported',
      vibrationSupported: false,
      isIOS: false,
      isAndroid: false,
      isStandalonePwa: false,
      snoozeAvailable: true,
      openAppBehavior: 'Non disponible hors navigateur.',
      backgroundBehavior: 'Non disponible hors navigateur.',
      closedAppBehavior: 'Non disponible hors navigateur.',
    };
  }

  const ua = window.navigator.userAgent.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua);
  const isAndroid = /android/.test(ua);
  const isStandalonePwa =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  const vibrationSupported =
    typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

  return {
    audioState: getCurrentAudioStatus(),
    vibrationSupported,
    isIOS,
    isAndroid,
    isStandalonePwa,
    snoozeAvailable: true,
    openAppBehavior:
      'Déclenche immédiatement la sonnerie répétée CHRONOFLOW et affiche l’écran d’alarme avec « Arrêter » et « Reporter ».',
    backgroundBehavior: isIOS
      ? 'Sur iOS, l’audio Web est mis en pause en arrière-plan : CHRONOFLOW envoie une notification système (en PWA installée) et reprend l’alarme dès l’ouverture.'
      : 'En arrière-plan ou PWA minimisée, la notification système prioritaire s’affiche dans votre barre d’état ; l’écran d’alarme complet apparaît dès le retour sur l’application.',
    closedAppBehavior:
      'Une application Web / PWA ne peut pas faire sonner une alarme en continu lorsque l’application est complètement fermée sans serveur Push natif.',
  };
}
