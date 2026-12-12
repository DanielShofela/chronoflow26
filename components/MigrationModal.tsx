import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { UploadCloud, Download, CheckCircle2, AlertTriangle, X, ShieldCheck, Loader2 } from 'lucide-react';
import type { MigrationResult, MigrationSummary } from '../types';
import {
  analyzeMigration,
  detectLegacyLocalData,
  downloadBackupJson,
  executeMigration,
} from '../services/migrationService';

interface MigrationModalProps {
  isOpen: boolean;
  uid: string;
  onClose: () => void;
  onSuccess: () => void;
}

export function MigrationModal({ isOpen, uid, onClose, onSuccess }: MigrationModalProps) {
  const [summary, setSummary] = useState<MigrationSummary | null>(null);
  const [result, setResult] = useState<MigrationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !uid) return;
    setLoading(true);
    setError(null);
    setResult(null);
    analyzeMigration(uid)
      .then((res) => setSummary(res))
      .catch((err) => setError(err instanceof Error ? err.message : 'Erreur lors de l’analyse.'))
      .finally(() => setLoading(false));
  }, [isOpen, uid]);

  const handleDownloadBackup = () => {
    const snapshot = detectLegacyLocalData();
    downloadBackupJson(snapshot);
  };

  const handleRunMigration = async () => {
    setMigrating(true);
    setError(null);
    try {
      const res = await executeMigration(uid);
      setResult(res);
      onSuccess();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'La migration a échoué. Vos données locales restent intactes.'
      );
    } finally {
      setMigrating(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-[95] flex items-center justify-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            className="relative z-10 w-full max-w-lg p-6 rounded-2xl bg-card border shadow-xl max-h-[90vh] overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="migration-title"
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.94, opacity: 0 }}
          >
            <button
              onClick={onClose}
              className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-muted"
              aria-label="Fermer"
            >
              <X className="w-5 h-5 text-muted-foreground" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center">
                <UploadCloud className="w-5 h-5" />
              </div>
              <div>
                <h2 id="migration-title" className="text-xl font-bold">
                  Importation de vos données locales
                </h2>
                <p className="text-xs text-muted-foreground">
                  Fusion sécurisée sans perte d'historique ni doublons
                </p>
              </div>
            </div>

            {loading && (
              <div className="py-10 flex flex-col items-center gap-3 text-muted-foreground">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
                <p className="text-sm">Analyse des données locales et du compte cloud...</p>
              </div>
            )}

            {error && (
              <div className="my-4 p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive text-sm flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {!loading && summary && !result && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-muted/50 border space-y-2 text-sm">
                  <p className="font-semibold">Données détectées sur cet appareil :</p>
                  <ul className="space-y-1 text-muted-foreground">
                    <li>
                      • <strong>{summary.activitiesCount}</strong> activité(s) ({summary.activeActivitiesCount} active(s), {summary.archivedActivitiesCount} archivée(s))
                    </li>
                    <li>
                      • <strong>{summary.completedSlotsCount}</strong> créneau(x) horaire(s) complété(s)
                    </li>
                    <li>
                      • <strong>{summary.dailyPlansCount}</strong> instantané(s) d'historique quotidien
                    </li>
                    {summary.dateRange.start && summary.dateRange.end && (
                      <li>
                        • Période couverte : du <strong>{summary.dateRange.start}</strong> au <strong>{summary.dateRange.end}</strong>
                      </li>
                    )}
                  </ul>
                </div>

                {(summary.cloudExistingActivitiesCount > 0 || summary.cloudExistingDaysCount > 0) && (
                  <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/30 text-sm space-y-1">
                    <p className="font-semibold text-blue-700 dark:text-blue-400">
                      Données déjà présentes sur votre compte cloud :
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {summary.cloudExistingActivitiesCount} activité(s) et {summary.cloudExistingDaysCount} journée(s) existantes.
                      {summary.duplicateActivitiesCount > 0 &&
                        ` ${summary.duplicateActivitiesCount} identifiant(s) identique(s) seront fusionnés sans écraser vos données.`}
                    </p>
                  </div>
                )}

                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-400 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  <span>
                    Une sauvegarde locale automatique sera créée avant l'importation. Vos données locales ne seront nettoyées qu'après vérification complète dans le cloud.
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <button
                    type="button"
                    onClick={handleDownloadBackup}
                    className="h-10 px-3 rounded-lg border text-sm font-medium hover:bg-muted inline-flex items-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    Sauvegarder en JSON
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={onClose}
                      disabled={migrating}
                      className="h-10 px-4 rounded-lg border text-sm font-medium hover:bg-muted"
                    >
                      Plus tard
                    </button>
                    <button
                      type="button"
                      onClick={handleRunMigration}
                      disabled={migrating}
                      className="h-10 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 inline-flex items-center gap-2 disabled:opacity-50"
                    >
                      {migrating ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Importation...
                        </>
                      ) : (
                        <>
                          <UploadCloud className="w-4 h-4" />
                          Importer et fusionner
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {result && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
                  <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-semibold">
                    <CheckCircle2 className="w-5 h-5" />
                    <span>Migration terminée et vérifiée !</span>
                  </div>
                  <ul className="text-sm text-muted-foreground space-y-1">
                    <li>• Activités importées : <strong>{result.importedActivitiesCount}</strong> (fusionnées : {result.mergedActivitiesCount})</li>
                    <li>• Journées fusionnées : <strong>{result.importedDaysCount}</strong> ({result.importedSlotsCount} créneaux)</li>
                    <li>• Vérification serveur : <strong>{result.verifiedActivitiesCount}</strong> activité(s) et <strong>{result.verifiedDaysCount}</strong> journée(s) confirmées</li>
                  </ul>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-10 px-6 rounded-lg bg-primary text-primary-foreground text-sm font-semibold"
                  >
                    Terminer
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
