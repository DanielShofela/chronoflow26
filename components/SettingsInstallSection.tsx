import React, { useState } from 'react';
import {
  Download,
  BookOpen,
  CheckCircle2,
  Smartphone,
  WifiOff,
  Zap,
  ShieldCheck,
} from 'lucide-react';
import type { DetectedBrowser, DetectedPlatform } from '../hooks/usePWAInstall';
import { BrandAppIcon } from './BrandLogo';

interface SettingsInstallSectionProps {
  isInstalled: boolean;
  canDirectInstall: boolean;
  isManualPlatform: boolean;
  platform: DetectedPlatform;
  browser: DetectedBrowser;
  platformLabel: string;
  browserLabel: string;
  installMethodLabel: string;
  onTriggerNativeInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  onOpenGuide: () => void;
}

export function SettingsInstallSection({
  isInstalled,
  canDirectInstall,
  isManualPlatform,
  platformLabel,
  browserLabel,
  installMethodLabel,
  onTriggerNativeInstall,
  onOpenGuide,
}: SettingsInstallSectionProps) {
  const [installing, setInstalling] = useState(false);
  const [showBenefits, setShowBenefits] = useState(false);

  const handleInstall = async () => {
    setInstalling(true);
    try {
      const outcome = await onTriggerNativeInstall();
      if (outcome === 'unavailable') {
        onOpenGuide();
      }
    } finally {
      setInstalling(false);
    }
  };

  const stateDescription = isInstalled
    ? 'Application installée (mode autonome)'
    : canDirectInstall
    ? 'Application utilisée depuis un navigateur · Installation disponible'
    : isManualPlatform
    ? 'Application utilisée depuis un navigateur · Installation manuelle nécessaire'
    : 'Application utilisée depuis un navigateur · Installation via menu ou guidée';

  return (
    <div className="p-6 rounded-xl border bg-card space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <BrandAppIcon size="lg" className="rounded-xl shadow-md" />
          <div>
            <h3 className="text-lg font-semibold">Installer CHRONOFLOW</h3>
            <p className="text-xs text-muted-foreground mt-0.5">{stateDescription}</p>
          </div>
        </div>
      </div>

      {isInstalled ? (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-foreground leading-relaxed">
            CHRONOFLOW est installé sur cet appareil. Vous pouvez accéder à votre espace directement depuis votre écran d’accueil ou votre menu d’applications.
          </p>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2.5">
          {canDirectInstall && (
            <button
              type="button"
              disabled={installing}
              onClick={() => void handleInstall()}
              className="min-h-[42px] px-4 rounded-xl bg-primary text-primary-foreground text-sm font-semibold inline-flex items-center gap-2 hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>{installing ? 'Confirmation en cours...' : 'Installer l’application'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenGuide}
            className="min-h-[42px] px-4 rounded-xl border bg-background text-sm font-semibold inline-flex items-center gap-2 hover:bg-muted transition-colors"
          >
            <BookOpen className="w-4 h-4 text-primary" />
            <span>Consulter le guide d’installation</span>
          </button>
        </div>
      )}

      {/* Device & compatibility info */}
      <div className="p-4 rounded-xl bg-muted/50 border space-y-2.5 text-sm">
        <div className="flex items-center gap-2 font-semibold text-xs text-muted-foreground">
          <Smartphone className="w-4 h-4 text-primary" />
          <span>Informations sur l’appareil</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <p className="text-muted-foreground">Appareil détecté</p>
            <p className="font-semibold text-foreground mt-0.5">{platformLabel}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Navigateur détecté</p>
            <p className="font-semibold text-foreground mt-0.5">{browserLabel}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Méthode disponible</p>
            <p className="font-semibold text-foreground mt-0.5">{installMethodLabel}</p>
          </div>
        </div>
      </div>

      {/* Benefits toggle */}
      <div>
        <button
          type="button"
          onClick={() => setShowBenefits((prev) => !prev)}
          className="text-xs font-semibold text-primary hover:underline"
        >
          {showBenefits
            ? 'Masquer les avantages du mode installé'
            : 'Comprendre les avantages du mode installé'}
        </button>

        {showBenefits && (
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-muted/40 border space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-foreground">
                <Zap className="w-3.5 h-3.5 text-primary" />
                <span>Accès instantané</span>
              </div>
              <p className="text-muted-foreground leading-relaxed">
                Lancement en fenêtre dédiée depuis l’écran d’accueil, le Dock ou le menu Démarrer.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-muted/40 border space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-foreground">
                <WifiOff className="w-3.5 h-3.5 text-primary" />
                <span>Fonctionnement hors ligne</span>
              </div>
              <p className="text-muted-foreground leading-relaxed">
                Vos activités, votre horloge 24h et vos séries restent accessibles sans connexion.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-muted/40 border space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-foreground">
                <ShieldCheck className="w-3.5 h-3.5 text-primary" />
                <span>Données conservées</span>
              </div>
              <p className="text-muted-foreground leading-relaxed">
                Votre compte, vos historiques et vos préférences restent synchronisés sans doublon.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
