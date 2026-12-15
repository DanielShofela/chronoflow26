import { useCallback, useEffect, useMemo, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type DetectedPlatform =
  | 'android'
  | 'android-tablet'
  | 'iphone'
  | 'ipad'
  | 'windows'
  | 'macos'
  | 'linux'
  | 'other';

export type DetectedBrowser =
  | 'chrome'
  | 'edge'
  | 'safari'
  | 'firefox'
  | 'samsung'
  | 'opera'
  | 'other';

export interface InstallGuideStep {
  title: string;
  description: string;
}

const PROMPT_STORAGE_KEY = 'chronoflow_install_prompt_state_v1';
const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

interface StoredPromptState {
  dismissedAt?: number;
  installed?: boolean;
}

function readPromptState(): StoredPromptState {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(PROMPT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writePromptState(next: StoredPromptState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PROMPT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

function detectPlatformAndBrowser(): {
  platform: DetectedPlatform;
  browser: DetectedBrowser;
  platformLabel: string;
  browserLabel: string;
} {
  if (typeof window === 'undefined') {
    return {
      platform: 'other',
      browser: 'other',
      platformLabel: 'Navigateur Web',
      browserLabel: 'Navigateur',
    };
  }

  const ua = window.navigator.userAgent || '';
  const uaLower = ua.toLowerCase();
  const maxTouchPoints = window.navigator.maxTouchPoints || 0;

  let platform: DetectedPlatform = 'other';
  let platformLabel = 'Appareil compatible';

  if (/ipad/i.test(ua) || (/macintosh/i.test(ua) && maxTouchPoints > 1)) {
    platform = 'ipad';
    platformLabel = 'iPad';
  } else if (/iphone|ipod/i.test(ua)) {
    platform = 'iphone';
    platformLabel = 'iPhone';
  } else if (/android/i.test(ua)) {
    const isMobilePhone = /mobile/i.test(ua);
    platform = isMobilePhone ? 'android' : 'android-tablet';
    platformLabel = isMobilePhone ? 'Android' : 'Tablette Android';
  } else if (/windows/i.test(ua)) {
    platform = 'windows';
    platformLabel = 'Windows';
  } else if (/macintosh|mac os x/i.test(ua)) {
    platform = 'macos';
    platformLabel = 'macOS';
  } else if (/linux|x11|cros/i.test(ua)) {
    platform = 'linux';
    platformLabel = 'Linux';
  }

  let browser: DetectedBrowser = 'other';
  let browserLabel = 'Navigateur Web';

  if (uaLower.includes('edg/') || uaLower.includes('edga/') || uaLower.includes('edgios/')) {
    browser = 'edge';
    browserLabel = 'Microsoft Edge';
  } else if (uaLower.includes('samsungbrowser/')) {
    browser = 'samsung';
    browserLabel = 'Samsung Internet';
  } else if (uaLower.includes('opr/') || uaLower.includes('opera')) {
    browser = 'opera';
    browserLabel = 'Opera';
  } else if (uaLower.includes('firefox') || uaLower.includes('fxios')) {
    browser = 'firefox';
    browserLabel = 'Firefox';
  } else if (uaLower.includes('crios') || (uaLower.includes('chrome') && !uaLower.includes('edg'))) {
    browser = 'chrome';
    browserLabel = 'Google Chrome';
  } else if (uaLower.includes('safari') && !uaLower.includes('chrome')) {
    browser = 'safari';
    browserLabel = 'Safari';
  }

  return { platform, browser, platformLabel, browserLabel };
}

function checkIsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const standaloneQuery = window.matchMedia?.('(display-mode: standalone)')?.matches ?? false;
  const wcoQuery = window.matchMedia?.('(display-mode: window-controls-overlay)')?.matches ?? false;
  const iosStandalone = (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return standaloneQuery || wcoQuery || iosStandalone;
}

export function buildPlatformInstallGuide(
  platform: DetectedPlatform,
  browser: DetectedBrowser
): {
  title: string;
  subtitle: string;
  steps: InstallGuideStep[];
  note: string | null;
} {
  if (platform === 'iphone') {
    return {
      title: 'Installer ChronoFlow sur iPhone',
      subtitle: 'Ajout sur l’écran d’accueil via Safari',
      steps: [
        {
          title: 'Ouvrir dans Safari',
          description:
            browser === 'safari'
              ? 'Vous utilisez déjà Safari : vous pouvez passer directement à l’étape suivante.'
              : 'Si vous êtes dans un autre navigateur, ouvrez cette page dans Safari pour activer l’ajout à l’écran d’accueil.',
        },
        {
          title: 'Appuyer sur le bouton Partager',
          description: 'Touchez l’icône Partager (carré avec une flèche vers le haut) dans la barre inférieure de Safari.',
        },
        {
          title: 'Choisir « Sur l’écran d’accueil »',
          description: 'Faites défiler le menu et sélectionnez « Sur l’écran d’accueil » (ou « Ajouter à l’écran d’accueil »).',
        },
        {
          title: 'Confirmer l’ajout',
          description: 'Appuyez sur « Ajouter » en haut à droite. L’icône ChronoFlow apparaîtra sur votre écran d’accueil.',
        },
      ],
      note: 'Sur iOS, Apple impose l’ajout manuel depuis Safari ; aucun bouton web ne peut déclencher cette installation automatiquement.',
    };
  }

  if (platform === 'ipad') {
    return {
      title: 'Installer ChronoFlow sur iPad',
      subtitle: 'Ajout sur l’écran d’accueil iPadOS via Safari',
      steps: [
        {
          title: 'Ouvrir ChronoFlow dans Safari',
          description:
            browser === 'safari'
              ? 'ChronoFlow est ouvert dans Safari, prêt pour l’ajout.'
              : 'Ouvrez ChronoFlow dans Safari sur votre iPad pour accéder à l’option d’écran d’accueil.',
        },
        {
          title: 'Toucher le bouton Partager en haut à droite',
          description: 'Dans la barre d’adresse de Safari sur iPad, appuyez sur l’icône Partager (carré avec flèche vers le haut).',
        },
        {
          title: 'Sélectionner « Sur l’écran d’accueil »',
          description: 'Choisissez « Sur l’écran d’accueil » dans la liste des actions proposées.',
        },
        {
          title: 'Valider avec « Ajouter »',
          description: 'ChronoFlow s’ouvrira ensuite dans sa propre fenêtre dédiée sur votre iPad.',
        },
      ],
      note: 'Sur iPadOS, l’installation s’effectue uniquement depuis le menu Partager de Safari.',
    };
  }

  if (platform === 'android' || platform === 'android-tablet') {
    return {
      title: `Installer ChronoFlow sur ${platform === 'android-tablet' ? 'tablette Android' : 'Android'}`,
      subtitle: `Procédure pour ${browser === 'samsung' ? 'Samsung Internet' : browser === 'chrome' ? 'Google Chrome' : 'votre navigateur Android'}`,
      steps: [
        {
          title: 'Ouvrir le menu du navigateur',
          description: 'Appuyez sur le bouton menu (⋮ ou ≡) en haut ou en bas de votre navigateur.',
        },
        {
          title: 'Choisir « Installer l’application »',
          description: 'Sélectionnez « Installer l’application » ou « Ajouter à l’écran d’accueil ».',
        },
        {
          title: 'Confirmer l’installation',
          description: 'Validez la fenêtre système. ChronoFlow sera ajouté à votre tiroir d’applications et écran d’accueil.',
        },
      ],
      note:
        browser === 'firefox'
          ? 'Avec Firefox Android, utilisez le menu (⋮) → « Installer » pour ajouter ChronoFlow.'
          : 'Si le navigateur propose l’installation directe, le bouton « Installer l’application » déclenche directement cette fenêtre.',
    };
  }

  if (platform === 'windows') {
    return {
      title: 'Installer ChronoFlow sur Windows',
      subtitle: `Application de bureau via ${browser === 'edge' ? 'Microsoft Edge' : 'votre navigateur'}`,
      steps: [
        {
          title: 'Utiliser l’icône d’installation dans la barre d’adresse',
          description:
            browser === 'edge'
              ? 'Cliquez sur l’icône « Application disponible » à droite de la barre d’adresse Edge (ou menu ⋯ → Applications → Installer ce site).'
              : 'Cliquez sur l’icône d’installation dans la barre d’adresse (ou menu ⋮ → Caster, enregistrer et partager → Installer ChronoFlow).',
        },
        {
          title: 'Confirmer dans la fenêtre du navigateur',
          description: 'Cliquez sur « Installer » pour créer la fenêtre autonome ChronoFlow.',
        },
        {
          title: 'Lancer depuis le menu Démarrer ou le Bureau',
          description: 'ChronoFlow apparaît ensuite comme une application Windows dédiée.',
        },
      ],
      note:
        browser === 'firefox'
          ? 'Firefox sur Windows ne prend pas en charge l’installation PWA native. Utilisez Chrome ou Microsoft Edge pour installer ChronoFlow sur le bureau.'
          : null,
    };
  }

  if (platform === 'macos') {
    return {
      title: 'Installer ChronoFlow sur macOS',
      subtitle: browser === 'safari' ? 'Ajout au Dock via Safari (macOS Sonoma+)' : 'Application macOS via navigateur compatible',
      steps:
        browser === 'safari'
          ? [
              {
                title: 'Ouvrir le menu Fichier de Safari',
                description: 'Dans la barre de menus macOS en haut de l’écran, cliquez sur « Fichier » (ou sur le bouton Partager).',
              },
              {
                title: 'Choisir « Ajouter au Dock… »',
                description: 'Sélectionnez « Ajouter au Dock… » pour transformer ChronoFlow en application web autonome.',
              },
              {
                title: 'Valider l’ajout',
                description: 'ChronoFlow est désormais accessible directement depuis votre Dock et le dossier Applications.',
              },
            ]
          : [
              {
                title: 'Cliquer sur l’icône d’installation',
                description: 'Dans la barre d’adresse (Chrome/Edge), cliquez sur l’icône d’installation ou ouvrez le menu → Installer ChronoFlow.',
              },
              {
                title: 'Confirmer l’installation',
                description: 'L’application s’ajoute à votre dossier Applications Chrome/Edge et peut être épinglée au Dock.',
              },
            ],
      note:
        browser === 'firefox'
          ? 'Firefox sur macOS ne propose pas d’installation PWA native. Ouvrez ChronoFlow avec Safari (« Ajouter au Dock ») ou Chrome.'
          : null,
    };
  }

  if (platform === 'linux') {
    return {
      title: 'Installer ChronoFlow sur Linux',
      subtitle: 'Application autonome via navigateur Chromium',
      steps: [
        {
          title: 'Ouvrir dans Chrome, Chromium ou Edge',
          description: 'Assurez-vous d’utiliser un navigateur prenant en charge les PWA sur Linux.',
        },
        {
          title: 'Cliquer sur l’icône d’installation',
          description: 'Cliquez sur l’icône d’installation dans la barre d’adresse ou dans le menu du navigateur → « Installer ChronoFlow ».',
        },
        {
          title: 'Lancer depuis votre menu d’applications',
          description: 'Un raccourci bureau/lanceur est créé automatiquement.',
        },
      ],
      note:
        browser === 'firefox'
          ? 'Firefox sur Linux ne prend pas en charge l’installation PWA native sans extension. Utilisez Chrome, Chromium ou Brave.'
          : null,
    };
  }

  return {
    title: 'Installer ChronoFlow',
    subtitle: 'Installation depuis votre navigateur',
    steps: [
      {
        title: 'Ouvrir le menu du navigateur',
        description: 'Recherchez l’option « Installer l’application » ou « Ajouter à l’écran d’accueil ».',
      },
      {
        title: 'Confirmer l’ajout',
        description: 'Validez pour lancer ChronoFlow dans une fenêtre dédiée.',
      },
    ],
    note: null,
  };
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => checkIsStandalone());
  const [justInstalled, setJustInstalled] = useState(false);
  const [dwellElapsed, setDwellElapsed] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [dismissedUntil, setDismissedUntil] = useState<number>(() => {
    const stored = readPromptState();
    return stored.dismissedAt ? stored.dismissedAt + DISMISS_COOLDOWN_MS : 0;
  });

  const env = useMemo(() => detectPlatformAndBrowser(), []);

  useEffect(() => {
    const updateStandalone = () => {
      const standalone = checkIsStandalone();
      if (standalone) {
        setIsInstalled(true);
        writePromptState({ installed: true });
      }
    };

    updateStandalone();

    const mqStandalone = window.matchMedia?.('(display-mode: standalone)');
    mqStandalone?.addEventListener?.('change', updateStandalone);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setJustInstalled(true);
      setDeferredPrompt(null);
      writePromptState({ installed: true });
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      mqStandalone?.removeEventListener?.('change', updateStandalone);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  // Wait >= 10s dwell + first user interaction before showing automatic prompt
  useEffect(() => {
    if (isInstalled) return;
    const timer = window.setTimeout(() => setDwellElapsed(true), 10000);
    const markInteraction = () => setHasInteracted(true);
    window.addEventListener('pointerdown', markInteraction, { once: true, passive: true });
    window.addEventListener('keydown', markInteraction, { once: true, passive: true });

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', markInteraction);
      window.removeEventListener('keydown', markInteraction);
    };
  }, [isInstalled]);

  const triggerNativeInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setDeferredPrompt(null);
        // Wait for appinstalled event or update standalone state; do not fabricate before accepted
        return 'accepted';
      }
      return 'dismissed';
    } catch {
      return 'unavailable';
    }
  }, [deferredPrompt]);

  const dismissPromptForLater = useCallback(() => {
    const now = Date.now();
    writePromptState({ ...readPromptState(), dismissedAt: now });
    setDismissedUntil(now + DISMISS_COOLDOWN_MS);
  }, []);

  const canDirectInstall = Boolean(deferredPrompt) && !isInstalled;
  const isManualPlatform =
    env.platform === 'iphone' ||
    env.platform === 'ipad' ||
    (env.platform === 'macos' && env.browser === 'safari');

  const isInCooldown = Date.now() < dismissedUntil;
  const shouldShowAutoPrompt =
    !isInstalled &&
    !isInCooldown &&
    dwellElapsed &&
    hasInteracted &&
    (canDirectInstall ||
      env.platform === 'iphone' ||
      env.platform === 'ipad' ||
      env.platform === 'android' ||
      env.platform === 'android-tablet' ||
      env.platform === 'windows' ||
      env.platform === 'macos' ||
      env.platform === 'linux');

  const guide = useMemo(
    () => buildPlatformInstallGuide(env.platform, env.browser),
    [env.platform, env.browser]
  );

  const installMethodLabel = isInstalled
    ? 'Application déjà installée (mode autonome)'
    : canDirectInstall
    ? 'Installation directe en 1 clic disponible'
    : isManualPlatform
    ? 'Installation guidée via Safari requise'
    : env.browser === 'firefox'
    ? 'Procédure manuelle ou navigateur compatible'
    : 'Installation via le menu du navigateur';

  useEffect(() => {
    if (!justInstalled) return;
    const t = window.setTimeout(() => setJustInstalled(false), 6000);
    return () => window.clearTimeout(t);
  }, [justInstalled]);

  const dismissJustInstalled = useCallback(() => setJustInstalled(false), []);

  return {
    platform: env.platform,
    browser: env.browser,
    platformLabel: env.platformLabel,
    browserLabel: env.browserLabel,
    isInstalled,
    justInstalled,
    dismissJustInstalled,
    canDirectInstall,
    isManualPlatform,
    shouldShowAutoPrompt,
    installMethodLabel,
    guide,
    triggerNativeInstall,
    dismissPromptForLater,
  };
}
