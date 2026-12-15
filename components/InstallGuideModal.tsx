import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Download,
  Share,
  PlusSquare,
  Monitor,
  Smartphone,
  Tablet,
  Info,
  CheckCircle2,
} from 'lucide-react';
import {
  buildPlatformInstallGuide,
  type DetectedBrowser,
  type DetectedPlatform,
} from '../hooks/usePWAInstall';
import { BrandAppIcon } from './BrandLogo';
import { cn } from '../utils';

interface InstallGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  detectedPlatform: DetectedPlatform;
  detectedBrowser: DetectedBrowser;
  canDirectInstall: boolean;
  onTriggerNativeInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
}

const platformTabs: {
  id: DetectedPlatform;
  label: string;
  defaultBrowser: DetectedBrowser;
  Icon: typeof Smartphone;
}[] = [
  { id: 'android', label: 'Android', defaultBrowser: 'chrome', Icon: Smartphone },
  { id: 'iphone', label: 'iPhone', defaultBrowser: 'safari', Icon: Smartphone },
  { id: 'ipad', label: 'iPad', defaultBrowser: 'safari', Icon: Tablet },
  { id: 'windows', label: 'Windows', defaultBrowser: 'edge', Icon: Monitor },
  { id: 'macos', label: 'macOS', defaultBrowser: 'safari', Icon: Monitor },
  { id: 'linux', label: 'Linux', defaultBrowser: 'chrome', Icon: Monitor },
];

export function InstallGuideModal({
  isOpen,
  onClose,
  detectedPlatform,
  detectedBrowser,
  canDirectInstall,
  onTriggerNativeInstall,
}: InstallGuideModalProps) {
  const initialTab: DetectedPlatform =
    detectedPlatform === 'android-tablet'
      ? 'android'
      : detectedPlatform === 'other'
      ? 'android'
      : detectedPlatform;

  const [selectedPlatform, setSelectedPlatform] = useState<DetectedPlatform>(initialTab);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedPlatform(
        detectedPlatform === 'android-tablet'
          ? 'android'
          : detectedPlatform === 'other'
          ? 'android'
          : detectedPlatform
      );
    }
  }, [isOpen, detectedPlatform]);

  const effectiveBrowser =
    selectedPlatform === detectedPlatform ||
    (selectedPlatform === 'android' && detectedPlatform === 'android-tablet')
      ? detectedBrowser
      : platformTabs.find((t) => t.id === selectedPlatform)?.defaultBrowser ?? 'chrome';

  const guide = buildPlatformInstallGuide(selectedPlatform, effectiveBrowser);
  const isAppleTouchGuide = selectedPlatform === 'iphone' || selectedPlatform === 'ipad';
  const showDirectInstallHere =
    canDirectInstall &&
    (selectedPlatform === detectedPlatform ||
      (selectedPlatform === 'android' && detectedPlatform === 'android-tablet'));

  const handleInstallClick = async () => {
    setInstalling(true);
    try {
      const outcome = await onTriggerNativeInstall();
      if (outcome === 'accepted') {
        onClose();
      }
    } finally {
      setInstalling(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="absolute inset-0 bg-black/65 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-guide-title"
            className="relative z-10 w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-card text-card-foreground border shadow-2xl p-4 sm:p-6 space-y-4 sm:space-y-5"
            initial={{ scale: 0.95, opacity: 0, y: 10 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 10 }}
            transition={{ duration: 0.18 }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <BrandAppIcon size="lg" className="rounded-xl shadow-md" />
                <div className="min-w-0">
                  <h2 id="install-guide-title" className="text-base sm:text-lg font-bold leading-snug">
                    {guide.title}
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">{guide.subtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-muted transition-colors flex-shrink-0"
                aria-label="Fermer"
              >
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>

            {/* Platform Switcher */}
            <div className="grid grid-cols-3 sm:flex sm:flex-wrap gap-1.5 p-1 rounded-xl bg-muted">
              {platformTabs.map((tab) => {
                const active = selectedPlatform === tab.id;
                const Icon = tab.Icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSelectedPlatform(tab.id)}
                    className={cn(
                      'sm:flex-1 min-h-[38px] px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap',
                      active
                        ? 'bg-background text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <Icon className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {showDirectInstallHere && (
              <div className="p-4 rounded-xl bg-primary/10 border border-primary/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs space-y-0.5">
                  <p className="font-semibold text-foreground text-sm">
                    Installation directe prise en charge
                  </p>
                  <p className="text-muted-foreground">
                    Votre navigateur autorise l’installation en un clic.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={installing}
                  onClick={() => void handleInstallClick()}
                  className="min-h-[42px] px-4 rounded-xl bg-primary text-primary-foreground text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-primary/90 transition-colors flex-shrink-0 disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  <span>{installing ? 'Ouverture...' : 'Installer l’application'}</span>
                </button>
              </div>
            )}

            {/* Visual Safari illustration for iPhone / iPad */}
            {isAppleTouchGuide && (
              <div className="p-4 rounded-xl bg-muted/60 border space-y-3">
                <p className="text-xs font-semibold text-foreground">
                  Repères visuels dans Safari ({selectedPlatform === 'ipad' ? 'barre supérieure' : 'barre inférieure'})
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-background border flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-primary/15 text-primary flex items-center justify-center flex-shrink-0">
                      <Share className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold">1. Partager</p>
                      <p className="text-[11px] text-muted-foreground">Icône Safari</p>
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-background border flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-primary/15 text-primary flex items-center justify-center flex-shrink-0">
                      <PlusSquare className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">2. Écran d’accueil</p>
                      <p className="text-[11px] text-muted-foreground">Ajouter</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Numbered steps */}
            <ol className="space-y-3">
              {guide.steps.map((step, index) => (
                <li
                  key={step.title}
                  className="flex items-start gap-3 p-3 rounded-xl bg-muted/40 border"
                >
                  <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5 tabular-nums">
                    {index + 1}
                  </span>
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-sm font-semibold">{step.title}</p>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {step.description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>

            {guide.note && (
              <div className="p-3 rounded-xl bg-muted/50 border text-xs text-muted-foreground flex items-start gap-2.5">
                <Info className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" />
                <span>{guide.note}</span>
              </div>
            )}

            <div className="pt-1 flex items-center justify-between gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                Vos activités et données restent inchangées.
              </span>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 rounded-xl border font-semibold text-foreground hover:bg-muted transition-colors flex-shrink-0"
              >
                Fermer
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
