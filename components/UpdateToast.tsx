import React from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { BrandAppIcon } from './BrandLogo';

interface UpdateToastProps {
  onClose: () => void;
}

export function UpdateToast({ onClose }: UpdateToastProps) {
  return (
    <div className="fixed bottom-24 md:bottom-4 right-4 z-[200]">
      <motion.div
        className="flex items-center justify-between gap-4 pl-3 pr-2 py-2.5 rounded-xl bg-card text-foreground border shadow-xl"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.92 }}
      >
        <div className="flex items-center gap-3">
          <BrandAppIcon size="sm" />
          <div className="leading-tight">
            <p className="font-semibold text-sm">ChronoFlow mis à jour</p>
            <p className="text-xs text-muted-foreground">Nouvelle version prête hors ligne</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-full hover:bg-muted transition-colors flex-shrink-0"
          aria-label="Fermer"
        >
          <X className="w-4 h-4 text-muted-foreground" />
        </button>
      </motion.div>
    </div>
  );
}