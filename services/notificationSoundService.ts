import type { NotificationSoundId } from '../types';

export interface NotificationSoundPreset {
  id: NotificationSoundId;
  name: string;
  description: string;
  durationLabel: string;
  isDefault?: boolean;
}

export const DEFAULT_NOTIFICATION_SOUND_ID: NotificationSoundId = 'cristal';
export const DEFAULT_NOTIFICATION_SOUND_VOLUME = 0.7;

export const NOTIFICATION_SOUND_PRESETS: NotificationSoundPreset[] = [
  {
    id: 'cristal',
    name: 'Écho Cristal',
    description: 'Doux carillon cristallin à deux notes, clair et discret.',
    durationLabel: '0,8 s',
    isDefault: true,
  },
  {
    id: 'aurore',
    name: 'Brise Aurore',
    description: 'Accord ascendant chaleureux et apaisant.',
    durationLabel: '1,0 s',
  },
  {
    id: 'zen',
    name: 'Goutte Zen',
    description: 'Onde harmonique pure, calme et minimaliste.',
    durationLabel: '0,7 s',
  },
  {
    id: 'horloge',
    name: 'Carillon Chrono',
    description: 'Double tonalité d’horloge précise et élégante.',
    durationLabel: '0,8 s',
  },
];

export function isValidNotificationSoundId(value: unknown): value is NotificationSoundId {
  return value === 'cristal' || value === 'aurore' || value === 'zen' || value === 'horloge';
}

export function clampSoundVolume(value: unknown): number {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return DEFAULT_NOTIFICATION_SOUND_VOLUME;
  }
  return Math.min(1, Math.max(0, Math.round(value * 100) / 100));
}

export type AudioContextStatus = 'running' | 'suspended' | 'unsupported';

export interface AudioSoundCapabilities {
  audioApiSupported: boolean;
  audioState: AudioContextStatus;
  isIOS: boolean;
  isAndroid: boolean;
  isStandalonePwa: boolean;
  canPlayCustomChimeWhenOpen: boolean;
  volumeControlNote: string;
  platformSummary: string;
  openAppNote: string;
  backgroundNote: string;
  closedAppNote: string;
}

let sharedAudioCtx: AudioContext | null = null;
let globalUnlockAttached = false;
let activeNodes: Array<{ stop: () => void }> = [];
let lastReminderChimeAt = 0;

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return win.AudioContext || win.webkitAudioContext || null;
}

export function getOrCreateAudioContext(): AudioContext | null {
  const Ctx = getAudioContextConstructor();
  if (!Ctx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    try {
      sharedAudioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

export function getCurrentAudioStatus(): AudioContextStatus {
  const Ctx = getAudioContextConstructor();
  if (!Ctx) return 'unsupported';
  if (!sharedAudioCtx) return 'suspended';
  if (sharedAudioCtx.state === 'running') return 'running';
  return 'suspended';
}

export async function unlockAudioContext(): Promise<AudioContextStatus> {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return 'unsupported';

  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return getCurrentAudioStatus();
    }
  }

  return ctx.state === 'running' ? 'running' : 'suspended';
}

export function attachGlobalAudioUnlock(): () => void {
  if (typeof window === 'undefined' || globalUnlockAttached) {
    return () => {};
  }
  globalUnlockAttached = true;

  const handleFirstGesture = () => {
    void unlockAudioContext().then((status) => {
      if (status === 'running') {
        window.removeEventListener('pointerdown', handleFirstGesture);
        window.removeEventListener('keydown', handleFirstGesture);
        window.removeEventListener('touchstart', handleFirstGesture);
      }
    });
  };

  window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
  window.addEventListener('keydown', handleFirstGesture, { passive: true });
  window.addEventListener('touchstart', handleFirstGesture, { passive: true });

  return () => {
    window.removeEventListener('pointerdown', handleFirstGesture);
    window.removeEventListener('keydown', handleFirstGesture);
    window.removeEventListener('touchstart', handleFirstGesture);
    globalUnlockAttached = false;
  };
}

export function getAudioSoundCapabilities(): AudioSoundCapabilities {
  if (typeof window === 'undefined') {
    return {
      audioApiSupported: false,
      audioState: 'unsupported',
      isIOS: false,
      isAndroid: false,
      isStandalonePwa: false,
      canPlayCustomChimeWhenOpen: false,
      volumeControlNote: 'Contrôlé par votre appareil.',
      platformSummary: 'Environnement navigateur indisponible.',
      openAppNote: 'Non disponible hors navigateur.',
      backgroundNote: 'Non disponible hors navigateur.',
      closedAppNote: 'Aucun serveur Push actif.',
    };
  }

  const ua = window.navigator.userAgent.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua);
  const isAndroid = /android/.test(ua);
  const isStandalonePwa =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  const audioApiSupported = Boolean(getAudioContextConstructor());
  const audioState = getCurrentAudioStatus();

  const volumeControlNote =
    isIOS || isAndroid
      ? 'Ce curseur ajuste l’intensité de la sonorité CHRONOFLOW dans l’application ; le volume matériel et le mode silencieux de votre appareil restent prioritaires.'
      : 'Règle le volume de la sonorité CHRONOFLOW lorsque l’application est active (sous réserve du volume système).';

  const platformSummary = isIOS
    ? isStandalonePwa
      ? 'iPhone / iPad · PWA installée'
      : 'iPhone / iPad · Navigateur Safari'
    : isAndroid
    ? isStandalonePwa
      ? 'Android · PWA installée'
      : 'Android · Navigateur mobile'
    : isStandalonePwa
    ? 'Ordinateur · Application installée (PWA)'
    : 'Ordinateur · Navigateur web';

  const openAppNote = audioApiSupported
    ? 'Joue la sonorité CHRONOFLOW choisie avec la notification visuelle (après une première interaction dans l’application).'
    : 'L’audio Web n’est pas supporté par ce navigateur ; seule la notification système standard s’affiche.';

  const backgroundNote = isIOS
    ? 'En arrière-plan, iOS suspend l’audio Web personnalisé : seule la notification système (si autorisée en PWA) peut émettre le son natif d’iOS.'
    : 'En arrière-plan ou en PWA minimisée, la notification est gérée par le Service Worker et utilise la sonorité système de votre appareil si le navigateur met l’audio en pause.';

  const closedAppNote =
    'Lorsque l’application est complètement fermée, aucun son ne peut être déclenché par le navigateur sans serveur de notifications Push dédié (FCM / VAPID).';

  return {
    audioApiSupported,
    audioState,
    isIOS,
    isAndroid,
    isStandalonePwa,
    canPlayCustomChimeWhenOpen: audioApiSupported && audioState === 'running',
    volumeControlNote,
    platformSummary,
    openAppNote,
    backgroundNote,
    closedAppNote,
  };
}

function stopActiveChime(): void {
  activeNodes.forEach((node) => {
    try {
      node.stop();
    } catch {
      // Ignore already-stopped nodes
    }
  });
  activeNodes = [];
}

interface ToneStep {
  freq: number;
  startOffset: number;
  duration: number;
  gainRatio: number;
  type: OscillatorType;
  harmonicFreq?: number;
  harmonicRatio?: number;
}

const SOUND_PATTERNS: Record<NotificationSoundId, ToneStep[]> = {
  cristal: [
    {
      freq: 783.99, // G5
      startOffset: 0,
      duration: 0.42,
      gainRatio: 0.24,
      type: 'sine',
      harmonicFreq: 1567.98,
      harmonicRatio: 0.07,
    },
    {
      freq: 1046.5, // C6
      startOffset: 0.14,
      duration: 0.62,
      gainRatio: 0.28,
      type: 'sine',
      harmonicFreq: 2093.0,
      harmonicRatio: 0.06,
    },
  ],
  aurore: [
    {
      freq: 523.25, // C5
      startOffset: 0,
      duration: 0.38,
      gainRatio: 0.22,
      type: 'triangle',
      harmonicFreq: 1046.5,
      harmonicRatio: 0.05,
    },
    {
      freq: 659.25, // E5
      startOffset: 0.13,
      duration: 0.42,
      gainRatio: 0.22,
      type: 'triangle',
    },
    {
      freq: 783.99, // G5
      startOffset: 0.26,
      duration: 0.68,
      gainRatio: 0.25,
      type: 'sine',
      harmonicFreq: 1567.98,
      harmonicRatio: 0.05,
    },
  ],
  zen: [
    {
      freq: 587.33, // D5
      startOffset: 0,
      duration: 0.72,
      gainRatio: 0.26,
      type: 'sine',
      harmonicFreq: 1174.66,
      harmonicRatio: 0.09,
    },
  ],
  horloge: [
    {
      freq: 659.25, // E5
      startOffset: 0,
      duration: 0.28,
      gainRatio: 0.23,
      type: 'sine',
      harmonicFreq: 1318.51,
      harmonicRatio: 0.06,
    },
    {
      freq: 987.77, // B5
      startOffset: 0.18,
      duration: 0.56,
      gainRatio: 0.25,
      type: 'sine',
      harmonicFreq: 1975.53,
      harmonicRatio: 0.05,
    },
  ],
};

export async function playNotificationChime(params: {
  soundId: NotificationSoundId;
  volume: number;
  isPreview?: boolean;
}): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  const safeVolume = clampSoundVolume(params.volume);
  if (safeVolume <= 0) {
    return false;
  }

  const nowMs = Date.now();
  if (!params.isPreview && nowMs - lastReminderChimeAt < 800) {
    // Prevent back-to-back overlapping chimes if multiple triggers overlap
    return false;
  }

  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return false;
    }
  }

  if (ctx.state !== 'running') {
    return false;
  }

  if (params.isPreview) {
    stopActiveChime();
  } else {
    lastReminderChimeAt = nowMs;
  }

  const steps = SOUND_PATTERNS[params.soundId] ?? SOUND_PATTERNS[DEFAULT_NOTIFICATION_SOUND_ID];
  const baseTime = ctx.currentTime + 0.015;

  const masterFilter = ctx.createBiquadFilter();
  masterFilter.type = 'lowpass';
  masterFilter.frequency.setValueAtTime(3400, baseTime);
  masterFilter.Q.setValueAtTime(0.7, baseTime);

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(safeVolume, baseTime);

  masterFilter.connect(masterGain);
  masterGain.connect(ctx.destination);

  const spawned: Array<{ stop: () => void }> = [];

  steps.forEach((step) => {
    const startAt = baseTime + step.startOffset;
    const stopAt = startAt + step.duration;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = step.type;
    osc.frequency.setValueAtTime(step.freq, startAt);

    const peak = Math.max(0.001, step.gainRatio);
    env.gain.setValueAtTime(0.0001, startAt);
    env.gain.linearRampToValueAtTime(peak, startAt + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, stopAt);

    osc.connect(env);
    env.connect(masterFilter);
    osc.start(startAt);
    osc.stop(stopAt + 0.02);

    spawned.push({
      stop: () => {
        try {
          osc.stop();
          osc.disconnect();
          env.disconnect();
        } catch {
          // Ignore
        }
      },
    });

    if (step.harmonicFreq && step.harmonicRatio) {
      const harmOsc = ctx.createOscillator();
      const harmEnv = ctx.createGain();
      harmOsc.type = 'sine';
      harmOsc.frequency.setValueAtTime(step.harmonicFreq, startAt);

      harmEnv.gain.setValueAtTime(0.0001, startAt);
      harmEnv.gain.linearRampToValueAtTime(step.harmonicRatio, startAt + 0.015);
      harmEnv.gain.exponentialRampToValueAtTime(0.0001, startAt + step.duration * 0.75);

      harmOsc.connect(harmEnv);
      harmEnv.connect(masterFilter);
      harmOsc.start(startAt);
      harmOsc.stop(stopAt + 0.02);

      spawned.push({
        stop: () => {
          try {
            harmOsc.stop();
            harmOsc.disconnect();
            harmEnv.disconnect();
          } catch {
            // Ignore
          }
        },
      });
    }
  });

  if (params.isPreview) {
    activeNodes = spawned;
  }

  return true;
}
