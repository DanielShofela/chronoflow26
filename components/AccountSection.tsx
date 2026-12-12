import React, { useState } from 'react';
import {
  User,
  LogIn,
  LogOut,
  ShieldAlert,
  MailCheck,
  RefreshCw,
  Download,
  UploadCloud,
  Smartphone,
  Trash2,
  Check,
  KeyRound,
  Shield,
  Sparkles,
} from 'lucide-react';
import { useAuth, formatAuthError } from '../contexts/AuthContext';
import type { DeviceInfo, SyncStatus, UserRole } from '../types';
import { ConfirmationDialog } from './ConfirmationDialog';

interface AccountSectionProps {
  syncStatus: SyncStatus;
  devices: DeviceInfo[];
  hasLocalLegacyData: boolean;
  onOpenAuth: (mode?: 'login' | 'signup') => void;
  onOpenMigration: () => void;
  onExportBackup: () => void;
  onDisplayNameUpdated: (newName: string) => Promise<void>;
  role?: UserRole;
  isAdmin?: boolean;
  canBootstrapSuperAdmin?: boolean;
  onOpenAdminConsole?: () => void;
  onBootstrapSuperAdmin?: () => Promise<void>;
}

export function AccountSection({
  syncStatus,
  devices,
  hasLocalLegacyData,
  onOpenAuth,
  onOpenMigration,
  onExportBackup,
  onDisplayNameUpdated,
  role = 'USER',
  isAdmin = false,
  canBootstrapSuperAdmin = false,
  onOpenAdminConsole,
  onBootstrapSuperAdmin,
}: AccountSectionProps) {
  const {
    user,
    isCloudReady,
    resendVerificationEmail,
    refreshUser,
    updateDisplayName,
    changePassword,
    signOut,
    deleteAccount,
  } = useAuth();

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [nameSaved, setNameSaved] = useState(false);
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showSignOutPendingConfirm, setShowSignOutPendingConfirm] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const isPasswordProvider = user?.providerData.some((p) => p.providerId === 'password') ?? false;

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      await updateDisplayName(displayName);
      await onDisplayNameUpdated(displayName.trim());
      setNameSaved(true);
      setTimeout(() => setNameSaved(false), 2500);
    } catch (err) {
      setFeedback({ type: 'err', text: formatAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setShowPasswordForm(false);
      setFeedback({ type: 'ok', text: 'Mot de passe mis à jour avec succès.' });
    } catch (err) {
      setFeedback({ type: 'err', text: formatAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleResendEmail = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await resendVerificationEmail();
      setFeedback({ type: 'ok', text: 'E-mail de vérification renvoyé.' });
    } catch (err) {
      setFeedback({ type: 'err', text: formatAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const verified = await refreshUser();
      if (verified) {
        setFeedback({ type: 'ok', text: 'Adresse e-mail vérifiée ! Synchronisation activée.' });
      } else {
        setFeedback({ type: 'err', text: "Votre adresse n'est pas encore vérifiée. Pensez à vérifier vos spams." });
      }
    } catch (err) {
      setFeedback({ type: 'err', text: formatAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleSignOutClick = async () => {
    if (syncStatus === 'pending' || syncStatus === 'offline') {
      setShowSignOutPendingConfirm(true);
      return;
    }
    await signOut();
  };

  const handleConfirmDeleteAccount = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await deleteAccount(deletePassword || undefined);
      setShowDeleteConfirm(false);
    } catch (err) {
      setFeedback({ type: 'err', text: formatAuthError(err) });
      setShowDeleteConfirm(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-6 rounded-xl border bg-card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <User className="w-5 h-5 text-primary" />
          <h3 className="text-lg font-semibold">Compte & Synchronisation Cloud</h3>
        </div>
        <button
          type="button"
          onClick={onExportBackup}
          className="inline-flex items-center gap-2 px-3 h-9 rounded-lg border text-sm font-medium hover:bg-muted transition-colors"
        >
          <Download className="w-4 h-4" />
          Sauvegarde JSON
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-lg text-sm border ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
              : 'bg-destructive/10 border-destructive/30 text-destructive'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {!user ? (
        <div className="p-4 rounded-xl bg-muted/50 border space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="font-semibold">Mode invité actif</p>
              <p className="text-sm text-muted-foreground">
                Vos activités et historiques sont enregistrés localement sur cet appareil. Connectez-vous pour les synchroniser et les sécuriser dans le cloud.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="h-10 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 inline-flex items-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                Se connecter
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {!user.emailVerified && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-3">
              <div className="flex items-start gap-3">
                <MailCheck className="w-5 h-5 text-amber-500 mt-0.5 flex-shrink-0" />
                <div className="text-sm">
                  <p className="font-semibold text-foreground">Vérification d'e-mail requise pour le cloud</p>
                  <p className="text-muted-foreground mt-1">
                    Validez le lien envoyé à <strong>{user.email}</strong> pour activer la synchronisation Firestore et l'importation de vos données locales.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCheckVerified}
                  disabled={busy}
                  className="h-9 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  J'ai vérifié mon e-mail
                </button>
                <button
                  type="button"
                  onClick={handleResendEmail}
                  disabled={busy}
                  className="h-9 px-3 rounded-lg border bg-background text-xs font-medium hover:bg-muted"
                >
                  Renvoyer le lien
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleSaveName} className="p-4 rounded-xl bg-muted/50 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
              <span className="text-muted-foreground">Compte connecté : <strong className="text-foreground">{user.email}</strong></span>
              <div className="flex items-center gap-2 flex-wrap">
                {isAdmin && (
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                      role === 'SUPER_ADMIN'
                        ? 'bg-violet-500/15 text-violet-600 dark:text-violet-400'
                        : 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                    }`}
                  >
                    {role}
                  </span>
                )}
                <span className="text-xs px-2 py-0.5 rounded-md bg-background border text-muted-foreground">
                  {isCloudReady ? 'Cloud actif' : 'En attente de vérification'}
                </span>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Nom affiché"
                maxLength={80}
                className="flex-1 h-10 px-3 rounded-lg border bg-background text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="h-10 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 inline-flex items-center justify-center gap-2"
              >
                {nameSaved ? <><Check className="w-4 h-4" />Enregistré</> : 'Mettre à jour'}
              </button>
            </div>
          </form>

          {isAdmin && onOpenAdminConsole && (
            <div className="p-4 rounded-xl bg-violet-500/10 border border-violet-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Shield className="w-5 h-5 text-violet-600 dark:text-violet-400 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="font-semibold text-sm">Administration de la plateforme</p>
                  <p className="text-xs text-muted-foreground">
                    Accédez à la console d’administration distincte ({role}).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenAdminConsole}
                className="h-9 px-4 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold inline-flex items-center gap-2 flex-shrink-0"
              >
                <Shield className="w-4 h-4" />
                Ouvrir la console
              </button>
            </div>
          )}

          {canBootstrapSuperAdmin && onBootstrapSuperAdmin && (
            <div className="p-4 rounded-xl bg-primary/10 border border-primary/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Sparkles className="w-5 h-5 text-primary mt-0.5 flex-shrink-0" />
                <div>
                  <p className="font-semibold text-sm">Initialiser le premier Super Administrateur</p>
                  <p className="text-xs text-muted-foreground">
                    Votre compte propriétaire est vérifié et aucun Super Administrateur n’est encore actif.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setFeedback(null);
                  try {
                    await onBootstrapSuperAdmin();
                  } catch (err) {
                    setFeedback({ type: 'err', text: formatAuthError(err) });
                  } finally {
                    setBusy(false);
                  }
                }}
                className="h-9 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-semibold inline-flex items-center gap-2 flex-shrink-0 disabled:opacity-50"
              >
                <Shield className="w-4 h-4" />
                Initialiser Super Admin
              </button>
            </div>
          )}

          {isCloudReady && hasLocalLegacyData && (
            <div className="p-4 rounded-xl bg-primary/10 border border-primary/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-sm">Données locales détectées sur cet appareil</p>
                <p className="text-xs text-muted-foreground">
                  Vous pouvez importer et fusionner vos anciennes activités et historiques locaux avec ce compte.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenMigration}
                className="h-9 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-semibold inline-flex items-center gap-2 flex-shrink-0"
              >
                <UploadCloud className="w-4 h-4" />
                Importer les données locales
              </button>
            </div>
          )}

          {isCloudReady && devices.length > 0 && (
            <div className="p-4 rounded-xl bg-muted/50 space-y-2">
              <p className="text-sm font-medium flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-muted-foreground" />
                Appareils synchronisés ({devices.length})
              </p>
              <div className="space-y-1">
                {devices.map((dev) => (
                  <div key={dev.deviceId} className="text-xs text-muted-foreground flex items-center justify-between py-1">
                    <span>{dev.label}{dev.isStandalonePwa ? ' (PWA)' : ''}</span>
                    <span className="font-mono opacity-70">{dev.deviceId.slice(0, 12)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {isPasswordProvider && (
            <div>
              {!showPasswordForm ? (
                <button
                  type="button"
                  onClick={() => setShowPasswordForm(true)}
                  className="text-sm font-medium text-primary hover:underline inline-flex items-center gap-1.5"
                >
                  <KeyRound className="w-4 h-4" />
                  Modifier mon mot de passe
                </button>
              ) : (
                <form onSubmit={handlePasswordChange} className="p-4 rounded-xl bg-muted/50 space-y-3">
                  <p className="text-sm font-semibold">Changer le mot de passe</p>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Mot de passe actuel"
                    className="w-full h-10 px-3 rounded-lg border bg-background text-sm"
                    required
                  />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Nouveau mot de passe (6+ caractères)"
                    minLength={6}
                    className="w-full h-10 px-3 rounded-lg border bg-background text-sm"
                    required
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="h-9 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-semibold"
                    >
                      Valider
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPasswordForm(false)}
                      className="h-9 px-4 rounded-lg border text-sm"
                    >
                      Annuler
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t">
            <button
              type="button"
              onClick={handleSignOutClick}
              disabled={busy}
              className="h-10 px-4 rounded-lg border hover:bg-muted text-sm font-medium inline-flex items-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              Déconnexion
            </button>

            <button
              type="button"
              onClick={() => setShowDeleteConfirm(true)}
              disabled={busy}
              className="h-10 px-4 rounded-lg text-destructive hover:bg-destructive/10 text-sm font-medium inline-flex items-center gap-2"
            >
              <Trash2 className="w-4 h-4" />
              Supprimer le compte
            </button>
          </div>

          {showDeleteConfirm && isPasswordProvider && (
            <div className="p-4 rounded-xl border border-destructive/40 bg-destructive/5 space-y-3">
              <div className="flex items-start gap-2 text-sm text-destructive">
                <ShieldAlert className="w-5 h-5 flex-shrink-0 mt-0.5" />
                <p>Pour confirmer la suppression définitive de votre compte et de toutes vos données cloud, saisissez votre mot de passe actuel :</p>
              </div>
              <input
                type="password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Mot de passe actuel"
                className="w-full h-10 px-3 rounded-lg border bg-background text-sm"
              />
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(false)}
                  className="h-9 px-3 rounded-lg border text-sm"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteAccount}
                  disabled={busy || !deletePassword}
                  className="h-9 px-4 rounded-lg bg-destructive text-destructive-foreground text-sm font-semibold disabled:opacity-50"
                >
                  Supprimer définitivement
                </button>
              </div>
            </div>
          )}

          {!isPasswordProvider && (
            <ConfirmationDialog
              isOpen={showDeleteConfirm}
              onClose={() => setShowDeleteConfirm(false)}
              onConfirm={handleConfirmDeleteAccount}
              title="Supprimer définitivement le compte"
              message="Toutes vos activités, préférences et historiques synchronisés dans le cloud seront définitivement supprimés. Vous devrez confirmer votre identité Google."
              confirmText="Supprimer mon compte"
            />
          )}

          <ConfirmationDialog
            isOpen={showSignOutPendingConfirm}
            onClose={() => setShowSignOutPendingConfirm(false)}
            onConfirm={async () => {
              setShowSignOutPendingConfirm(false);
              await signOut();
            }}
            title="Modifications non synchronisées"
            message="Certaines modifications récentes n'ont pas encore été confirmées dans le cloud. Êtes-vous sûr de vouloir vous déconnecter maintenant ?"
            confirmText="Se déconnecter"
          />
        </div>
      )}
    </div>
  );
}
