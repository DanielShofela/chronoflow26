import React, { useState, useEffect } from 'react';
import { Save, Megaphone, Wrench, Sliders, CheckCircle } from 'lucide-react';
import type { PlatformConfig } from '../../types';
import { cn } from '../../utils';

interface AdminConfigTabProps {
  config: PlatformConfig;
  onSaveConfig: (nextConfig: Omit<PlatformConfig, 'updatedBy'>) => Promise<void>;
}

export function AdminConfigTab({ config, onSaveConfig }: AdminConfigTabProps) {
  const [draft, setDraft] = useState<Omit<PlatformConfig, 'updatedBy'>>({
    maintenanceMode: config.maintenanceMode,
    maintenanceMessage: config.maintenanceMessage,
    announcement: { ...config.announcement },
    features: { ...config.features },
  });
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);

  useEffect(() => {
    setDraft({
      maintenanceMode: config.maintenanceMode,
      maintenanceMessage: config.maintenanceMessage,
      announcement: { ...config.announcement },
      features: { ...config.features },
    });
  }, [config]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedOk(false);
    try {
      await onSaveConfig(draft);
      setSavedOk(true);
      setTimeout(() => setSavedOk(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  const toggleFeature = (key: keyof PlatformConfig['features']) => {
    setDraft((prev) => ({
      ...prev,
      features: { ...prev.features, [key]: !prev.features[key] },
    }));
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="p-5 rounded-xl border bg-card space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wrench className="w-5 h-5 text-amber-500" />
            <h3 className="font-semibold">Mode Maintenance</h3>
          </div>
          <button
            type="button"
            onClick={() => setDraft((p) => ({ ...p, maintenanceMode: !p.maintenanceMode }))}
            className={cn(
              'relative inline-flex h-6 w-11 rounded-full border-2 border-transparent transition-colors',
              draft.maintenanceMode ? 'bg-amber-500' : 'bg-muted-foreground/40'
            )}
          >
            <span
              className={cn(
                'inline-block h-5 w-5 rounded-full bg-white shadow transition-transform',
                draft.maintenanceMode ? 'translate-x-5' : 'translate-x-0'
              )}
            />
          </button>
        </div>
        <p className="text-xs text-muted-foreground">
          En mode maintenance, les utilisateurs standards voient l’écran de maintenance tandis que les administrateurs conservent l’accès à la console.
        </p>
        <textarea
          value={draft.maintenanceMessage}
          onChange={(e) => setDraft((p) => ({ ...p, maintenanceMessage: e.target.value }))}
          maxLength={500}
          rows={2}
          className="w-full p-3 rounded-lg border bg-background text-sm"
          placeholder="Message affiché pendant la maintenance..."
        />
      </div>

      <div className="p-5 rounded-xl border bg-card space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-primary" />
            <h3 className="font-semibold">Annonce globale</h3>
          </div>
          <button
            type="button"
            onClick={() =>
              setDraft((p) => ({
                ...p,
                announcement: { ...p.announcement, enabled: !p.announcement.enabled },
              }))
            }
            className={cn(
              'relative inline-flex h-6 w-11 rounded-full border-2 border-transparent transition-colors',
              draft.announcement.enabled ? 'bg-primary' : 'bg-muted-foreground/40'
            )}
          >
            <span
              className={cn(
                'inline-block h-5 w-5 rounded-full bg-white shadow transition-transform',
                draft.announcement.enabled ? 'translate-x-5' : 'translate-x-0'
              )}
            />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <select
            value={draft.announcement.level}
            onChange={(e) =>
              setDraft((p) => ({
                ...p,
                announcement: {
                  ...p.announcement,
                  level: e.target.value === 'warning' ? 'warning' : 'info',
                },
              }))
            }
            className="h-10 px-3 rounded-lg border bg-background text-sm"
          >
            <option value="info">Information</option>
            <option value="warning">Alerte</option>
          </select>
          <input
            type="text"
            value={draft.announcement.message}
            onChange={(e) =>
              setDraft((p) => ({
                ...p,
                announcement: { ...p.announcement, message: e.target.value },
              }))
            }
            maxLength={500}
            placeholder="Texte de la bannière d'annonce..."
            className="sm:col-span-3 h-10 px-3 rounded-lg border bg-background text-sm"
          />
        </div>
      </div>

      <div className="p-5 rounded-xl border bg-card space-y-4">
        <div className="flex items-center gap-2">
          <Sliders className="w-5 h-5 text-primary" />
          <h3 className="font-semibold">Activation des fonctionnalités</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            { key: 'registrationsEnabled' as const, label: 'Nouvelles inscriptions' },
            { key: 'cloudSyncEnabled' as const, label: 'Synchronisation Cloud' },
            { key: 'statsEnabled' as const, label: 'Onglet Statistiques' },
            { key: 'dailyVerseEnabled' as const, label: 'Verset quotidien' },
            { key: 'pipEnabled' as const, label: 'Horloge flottante (PiP)' },
          ].map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between p-3 rounded-lg bg-muted/50 border"
            >
              <span className="text-sm font-medium">{item.label}</span>
              <button
                type="button"
                onClick={() => toggleFeature(item.key)}
                className={cn(
                  'relative inline-flex h-6 w-11 rounded-full border-2 border-transparent transition-colors',
                  draft.features[item.key] ? 'bg-primary' : 'bg-muted-foreground/40'
                )}
              >
                <span
                  className={cn(
                    'inline-block h-5 w-5 rounded-full bg-white shadow transition-transform',
                    draft.features[item.key] ? 'translate-x-5' : 'translate-x-0'
                  )}
                />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-end gap-3">
        {savedOk && (
          <span className="text-sm text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5">
            <CheckCircle className="w-4 h-4" />
            Configuration enregistrée
          </span>
        )}
        <button
          type="submit"
          disabled={saving}
          className="h-11 px-6 rounded-lg bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 inline-flex items-center gap-2 disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Enregistrement...' : 'Appliquer la configuration'}
        </button>
      </div>
    </form>
  );
}
