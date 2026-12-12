import React from 'react';
import { Cloud, CloudOff, Clock, RefreshCw, AlertTriangle, HardDrive } from 'lucide-react';
import type { SyncStatus } from '../types';

interface SyncStatusBadgeProps {
  status: SyncStatus;
  onClick?: () => void;
}

const statusConfig: Record<
  SyncStatus,
  {
    label: string;
    title: string;
    className: string;
    Icon: typeof Cloud;
    spin?: boolean;
  }
> = {
  guest: {
    label: 'Local',
    title: 'Mode invité : données sauvegardées localement sur cet appareil.',
    className: 'bg-muted text-muted-foreground border-border',
    Icon: HardDrive,
  },
  synced: {
    label: 'Synchronisé',
    title: 'Toutes vos données sont confirmées dans le cloud.',
    className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
    Icon: Cloud,
  },
  syncing: {
    label: 'Synchro...',
    title: 'Synchronisation avec le cloud en cours.',
    className: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/30',
    Icon: RefreshCw,
    spin: true,
  },
  pending: {
    label: 'En attente',
    title: 'Modifications enregistrées localement, en attente de confirmation cloud.',
    className: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30',
    Icon: Clock,
  },
  offline: {
    label: 'Hors ligne',
    title: 'Hors ligne : vos modifications restent sauvegardées localement.',
    className: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30',
    Icon: CloudOff,
  },
  error: {
    label: 'Erreur synchro',
    title: 'La synchronisation a rencontré un problème.',
    className: 'bg-destructive/10 text-destructive border-destructive/30',
    Icon: AlertTriangle,
  },
};

export function SyncStatusBadge({ status, onClick }: SyncStatusBadgeProps) {
  const cfg = statusConfig[status];
  const Icon = cfg.Icon;

  return (
    <button
      type="button"
      onClick={onClick}
      title={cfg.title}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-medium transition-colors ${cfg.className}`}
    >
      <Icon className={`w-3.5 h-3.5 ${cfg.spin ? 'animate-spin' : ''}`} />
      <span className="hidden sm:inline">{cfg.label}</span>
    </button>
  );
}
