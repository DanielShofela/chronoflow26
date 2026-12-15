import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Download, BookOpen, X } from 'lucide-react';
import { BrandAppIcon } from './BrandLogo';

interface InstallPromptProps {
  canDirectInstall: boolean;
  platformLabel: string;
  onInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  onOpenGuide: () => void;
  onDismiss: () => void;
}

export function InstallPrompt({
  canDirectInstall,
  platformLabel,
  onInstall,
  onOpenGuide,
  onDismiss,
}: InstallPromptProps) {
  const [busy, setBusy] = useState(false);

  const handlePrimaryClick = async () => {
    if (!canDirectInstall) {
      onOpenGuide();
      return;
    }
    setBusy(true);
    try {
      const outcome = await onInstall();
      if (outcome === 'unavailable') {
        onOpenGuide();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.aside
      aria-label="Invitation à installer ChronoFlow"
      initial={{ opacity: 0, y: 24, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 24, scale: 0.96 }}
      transition={{ duration: 0.22 }}
      className="fixed bottom-24 md:bottom-5 left-3 right-3 md:left-auto md:right-5 md:w-[400px] z-[80]"
    >
      <div className="rounded-2xl bg-card text-card-foreground border shadow-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex items-start gap-3.5">
          <BrandAppIcon size="lg" className="rounded-xl shadow-md" />
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-bold text-base leading-tight">Installez CHRONOFLOW</h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">{platformLabel}</p>
              </div>
              <button
                type="button"
                onClick={onDismiss}
                className="p-1 rounded-full hover:bg-muted transition-colors -mt-1 -mr-1"
                aria-label="Fermer l’invitation"
              >
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed mt-2">
              Votre temps mérite une meilleure organisation. Retrouvez CHRONOFLOW directement sur votre appareil et accédez à votre espace plus rapidement.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-0.5">
          <button
            type="button"
            onClick={onDismiss}
            className="min-h-[40px] px-3.5 rounded-xl text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            Plus tard
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handlePrimaryClick()}
            className="min-h-[40px] px-4 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors inline-flex items-center gap-2 shadow-sm disabled:opacity-50"
          >
            {canDirectInstall ? (
              <>
                <Download className="w-4 h-4" />
                <span>{busy ? 'Installation...' : 'Installer l’application'}</span>
              </>
            ) : (
              <>
                <BookOpen className="w-4 h-4" />
                <span>Installer l’application</span>
              </>
            )}
          </button>
        </div>
      </div>
    </motion.aside>
  );
}