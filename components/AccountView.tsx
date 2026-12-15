import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale/fr';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Camera,
  Check,
  KeyRound,
  LogIn,
  LogOut,
  Mail,
  MailCheck,
  RefreshCw,
  Shield,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Trash2,
  User as UserIcon,
  UserPlus,
} from 'lucide-react';
import { useAuth, formatAuthError } from '../contexts/AuthContext';
import { useAppPreferences } from '../contexts/AppPreferencesContext';
import type { AvatarMode, DeviceInfo, SyncStatus, UserRole } from '../types';
import { cn } from '../utils';
import { ConfirmationDialog } from './ConfirmationDialog';
import { UserAvatar, resolveGooglePhotoUrl } from './UserAvatar';

interface AccountViewProps {
  syncStatus: SyncStatus;
  devices: DeviceInfo[];
  currentDeviceId: string;
  onBack: () => void;
  onOpenAuth: (mode?: 'login' | 'signup') => void;
  onDisplayNameUpdated: (newName: string) => Promise<void>;
  role?: UserRole;
  isAdmin?: boolean;
  canBootstrapSuperAdmin?: boolean;
  onOpenAdminConsole?: () => void;
  onBootstrapSuperAdmin?: () => Promise<void>;
}

const AVATAR_SWATCHES = ['#0A74EC', '#08D3EF', '#6366f1', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'];

export function AccountView({
  syncStatus,
  devices,
  currentDeviceId,
  onBack,
  onOpenAuth,
  onDisplayNameUpdated,
  role = 'USER',
  isAdmin = false,
  canBootstrapSuperAdmin = false,
  onOpenAdminConsole,
  onBootstrapSuperAdmin,
}: AccountViewProps) {
  const {
    user,
    isCloudReady,
    resendVerificationEmail,
    refreshUser,
    updateDisplayName,
    updatePhotoURL,
    changePassword,
    resetPassword,
    signOut,
    deleteAccount,
  } = useAuth();
  const { profileExtras, updateProfileExtras } = useAppPreferences();

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [username, setUsername] = useState(profileExtras.username || '');
  const [avatarMode, setAvatarMode] = useState<AvatarMode>(profileExtras.avatarMode);
  const [customPhotoUrl, setCustomPhotoUrl] = useState(profileExtras.customPhotoUrl || '');
  const [avatarColor, setAvatarColor] = useState(profileExtras.avatarColor || '#0A74EC');
  const [showAvatarEditor, setShowAvatarEditor] = useState(false);

  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [deletePassword, setDeletePassword] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showSignOutPendingConfirm, setShowSignOutPendingConfirm] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [profileSaved, setProfileSaved] = useState(false);
  const [avatarSaved, setAvatarSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setDisplayName(user?.displayName || '');
  }, [user?.displayName]);

  useEffect(() => {
    setUsername(profileExtras.username || '');
    setAvatarMode(profileExtras.avatarMode);
    setCustomPhotoUrl(profileExtras.customPhotoUrl || '');
    setAvatarColor(profileExtras.avatarColor || '#0A74EC');
  }, [profileExtras]);

  const googlePhotoUrl = resolveGooglePhotoUrl(user);
  const isPasswordProvider = user?.providerData.some((p) => p.providerId === 'password') ?? false;
  const isGoogleProvider = user?.providerData.some((p) => p.providerId === 'google.com') ?? false;

  const accountCreatedLabel = (() => {
    const raw = user?.metadata?.creationTime;
    if (!raw) return 'Non disponible';
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return 'Non disponible';
    return format(parsed, 'd MMMM yyyy', { locale: fr });
  })();

  const accountStatusLabel = !user
    ? 'Mode invité local'
    : !user.emailVerified
    ? 'En attente de vérification e-mail'
    : isCloudReady
    ? 'Actif · E-mail vérifié'
    : 'Actif';

  const handleSaveIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !displayName.trim()) return;
    setBusy(true);
    setFeedback(null);
    const cleanedUsername = username
      .trim()
      .replace(/^@+/, '')
      .replace(/[^a-zA-Z0-9._-]/g, '')
      .slice(0, 32);

    try {
      await updateDisplayName(displayName.trim());
      await onDisplayNameUpdated(displayName.trim());
      updateProfileExtras({ username: cleanedUsername });
      setUsername(cleanedUsername);
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 2500);
    } catch (err) {
      setFeedback({ type: 'err', text: formatAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAvatar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFeedback(null);

    if (avatarMode === 'custom_url') {
      const trimmed = customPhotoUrl.trim();
      if (!/^https?:\/\/.+/i.test(trimmed)) {
        setFeedback({
          type: 'err',
          text: "Saisissez une URL d'image valide commençant par https:// ou http://.",
        });
        return;
      }
    }

    setBusy(true);
    try {
      let targetUrl: string | null = null;
      if (avatarMode === 'google') {
        targetUrl = googlePhotoUrl;
      } else if (avatarMode === 'custom_url') {
        targetUrl = customPhotoUrl.trim();
      }

      await updatePhotoURL(targetUrl);
      updateProfileExtras({
        avatarMode,
        customPhotoUrl: avatarMode === 'custom_url' ? customPhotoUrl.trim() : profileExtras.customPhotoUrl,
        avatarColor,
      });
      setAvatarSaved(true);
      setShowAvatarEditor(false);
      setTimeout(() => setAvatarSaved(false), 2500);
    } catch (err) {
      setFeedback({ type: 'err', text: formatAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (newPassword !== confirmPassword) {
      setFeedback({ type: 'err', text: 'La confirmation du nouveau mot de passe ne correspond pas.' });
      return;
    }
    setBusy(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowPasswordForm(false);
      setFeedback({ type: 'ok', text: 'Mot de passe mis à jour avec succès.' });
    } catch (err) {
      setFeedback({ type: 'err', text: formatAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleSendPasswordReset = async () => {
    if (!user?.email) return;
    setBusy(true);
    setFeedback(null);
    try {
      await resetPassword(user.email);
      setFeedback({
        type: 'ok',
        text: `Un lien de réinitialisation a été envoyé à ${user.email}.`,
      });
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
        setFeedback({
          type: 'err',
          text: "Votre adresse n'est pas encore vérifiée. Pensez à vérifier vos spams.",
        });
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
    <motion.div
      className="space-y-4 sm:space-y-6 max-w-4xl mx-auto"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.18 }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-muted transition-colors shrink-0 -ml-1.5 sm:ml-0"
            aria-label="Retour à l'horloge"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold truncate">Mon compte</h2>
            <p className="text-xs sm:text-sm text-muted-foreground truncate">
              Identité, sécurité et sessions connectées
            </p>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={cn(
            'p-3.5 rounded-xl text-sm border',
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
              : 'bg-destructive/10 border-destructive/30 text-destructive'
          )}
        >
          {feedback.text}
        </div>
      )}

      {!user ? (
        <div className="p-4 sm:p-8 rounded-2xl border bg-card space-y-5 sm:space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-muted border flex items-center justify-center shrink-0">
              <UserIcon className="w-7 h-7 sm:w-8 sm:h-8 text-muted-foreground" />
            </div>
            <div className="space-y-1.5 flex-1">
              <h3 className="text-lg sm:text-xl font-bold">Mode invité actif</h3>
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                Vous utilisez actuellement CHRONOFLOW sans compte. Vos activités sont enregistrées localement sur cet appareil. Connectez-vous pour synchroniser votre profil entre vos appareils.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3 pt-2 border-t">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 inline-flex items-center justify-center gap-2 transition-colors"
            >
              <LogIn className="w-4 h-4" />
              Se connecter
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl border bg-background text-sm font-semibold hover:bg-muted inline-flex items-center justify-center gap-2 transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              Créer un compte
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Email verification notice if unverified */}
          {!user.emailVerified && (
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-3">
              <div className="flex items-start gap-3">
                <MailCheck className="w-5 h-5 text-amber-500 mt-0.5 shrink-0" />
                <div className="text-sm">
                  <p className="font-semibold text-foreground">
                    Vérification de l’adresse e-mail requise
                  </p>
                  <p className="text-muted-foreground mt-1">
                    Validez le lien envoyé à <strong>{user.email}</strong> pour activer la sauvegarde cloud et les sessions multi-appareils.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCheckVerified}
                  disabled={busy}
                  className="min-h-[40px] px-4 rounded-xl bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  J'ai vérifié mon e-mail
                </button>
                <button
                  type="button"
                  onClick={handleResendEmail}
                  disabled={busy}
                  className="min-h-[40px] px-4 rounded-xl border bg-background text-xs font-medium hover:bg-muted"
                >
                  Renvoyer le lien
                </button>
              </div>
            </div>
          )}

          {/* Profile Identity Header Card */}
          <section className="p-4 sm:p-6 rounded-2xl border bg-card space-y-5 sm:space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                <UserAvatar
                  user={user}
                  profileExtras={{ ...profileExtras, avatarMode, customPhotoUrl, avatarColor }}
                  size="xl"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="text-lg sm:text-xl font-bold truncate">
                    {user.displayName || user.email?.split('@')[0] || 'Utilisateur'}
                  </h3>
                  <div className="text-xs sm:text-sm text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                    {profileExtras.username && (
                      <>
                        <span className="font-medium text-foreground">@{profileExtras.username}</span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span className="truncate max-w-full">{user.email || 'E-mail non renseigné'}</span>
                  </div>
                  <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                    <span
                      className={cn(
                        'font-medium',
                        user.emailVerified
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      )}
                    >
                      {accountStatusLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Inscrit le {accountCreatedLabel}</span>
                    {isAdmin && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-primary">{role}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowAvatarEditor((prev) => !prev)}
                className="w-full sm:w-auto min-h-[42px] px-4 rounded-xl border bg-background hover:bg-muted text-sm font-medium inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
              >
                <Camera className="w-4 h-4 text-primary" />
                {avatarSaved ? 'Photo enregistrée' : 'Modifier la photo'}
              </button>
            </div>

            {showAvatarEditor && (
              <form onSubmit={handleSaveAvatar} className="pt-5 border-t space-y-4">
                <p className="text-sm font-semibold">Photo de profil</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {isGoogleProvider && googlePhotoUrl && (
                    <button
                      type="button"
                      onClick={() => setAvatarMode('google')}
                      className={cn(
                        'min-h-[44px] px-3 py-2 rounded-xl border text-sm font-medium text-left transition-colors',
                        avatarMode === 'google'
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'bg-background hover:bg-muted text-muted-foreground'
                      )}
                    >
                      Photo Google
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setAvatarMode('initials')}
                    className={cn(
                      'min-h-[44px] px-3 py-2 rounded-xl border text-sm font-medium text-left transition-colors',
                      avatarMode === 'initials'
                        ? 'border-primary bg-primary/10 text-foreground'
                        : 'bg-background hover:bg-muted text-muted-foreground'
                    )}
                  >
                    Initiales colorées
                  </button>
                  <button
                    type="button"
                    onClick={() => setAvatarMode('custom_url')}
                    className={cn(
                      'min-h-[44px] px-3 py-2 rounded-xl border text-sm font-medium text-left transition-colors',
                      avatarMode === 'custom_url'
                        ? 'border-primary bg-primary/10 text-foreground'
                        : 'bg-background hover:bg-muted text-muted-foreground'
                    )}
                  >
                    URL personnalisée
                  </button>
                </div>

                {avatarMode === 'initials' && (
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">Couleur de fond de l’avatar</p>
                    <div className="flex flex-wrap gap-2">
                      {AVATAR_SWATCHES.map((swatch) => (
                        <button
                          key={swatch}
                          type="button"
                          onClick={() => setAvatarColor(swatch)}
                          className={cn(
                            'w-8 h-8 rounded-full border-2 transition-transform',
                            avatarColor === swatch
                              ? 'border-foreground scale-110 ring-2 ring-primary/40'
                              : 'border-transparent hover:scale-105'
                          )}
                          style={{ backgroundColor: swatch }}
                          aria-label={`Choisir la couleur ${swatch}`}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {avatarMode === 'custom_url' && (
                  <div className="space-y-1.5">
                    <label htmlFor="custom-avatar-url" className="text-xs font-medium text-muted-foreground">
                      Adresse URL de l’image
                    </label>
                    <input
                      id="custom-avatar-url"
                      type="url"
                      value={customPhotoUrl}
                      onChange={(e) => setCustomPhotoUrl(e.target.value)}
                      placeholder="https://exemple.com/avatar.jpg"
                      className="w-full h-11 px-3.5 rounded-xl border bg-background text-sm"
                    />
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAvatarEditor(false)}
                    className="min-h-[40px] px-4 rounded-xl border text-sm font-medium hover:bg-muted"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[40px] px-4 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 disabled:opacity-50"
                  >
                    Enregistrer la photo
                  </button>
                </div>
              </form>
            )}

            {/* Personal Information Form */}
            <form onSubmit={handleSaveIdentity} className="pt-5 border-t space-y-4">
              <h4 className="text-base font-semibold">Informations personnelles</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="account-display-name" className="text-xs font-medium text-muted-foreground">
                    Nom complet
                  </label>
                  <input
                    id="account-display-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Votre nom complet"
                    maxLength={80}
                    required
                    className="w-full h-11 px-3.5 rounded-xl border bg-background text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="account-username" className="text-xs font-medium text-muted-foreground">
                    Nom d’utilisateur
                  </label>
                  <input
                    id="account-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="pseudo"
                    maxLength={32}
                    className="w-full h-11 px-3.5 rounded-xl border bg-background text-sm"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="account-email-readonly" className="text-xs font-medium text-muted-foreground">
                    Adresse e-mail
                  </label>
                  <input
                    id="account-email-readonly"
                    type="email"
                    value={user.email || ''}
                    readOnly
                    className="w-full h-11 px-3.5 rounded-xl border bg-muted/50 text-sm text-muted-foreground cursor-default"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy || !displayName.trim()}
                  className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 inline-flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {profileSaved ? (
                    <>
                      <Check className="w-4 h-4" />
                      Modifications enregistrées
                    </>
                  ) : (
                    'Enregistrer les informations'
                  )}
                </button>
              </div>
            </form>
          </section>

          {/* Admin Console Access */}
          {isAdmin && onOpenAdminConsole && (
            <section className="p-5 rounded-2xl border bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Shield className="w-5 h-5 text-primary mt-0.5 shrink-0" />
                <div>
                  <h4 className="font-semibold text-sm">Administration de la plateforme</h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Rôle actif : {role} · Accès dédié à la console d’administration.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenAdminConsole}
                className="min-h-[42px] px-4 rounded-xl bg-primary text-primary-foreground text-sm font-semibold inline-flex items-center gap-2 shrink-0 hover:bg-primary/90"
              >
                <Shield className="w-4 h-4" />
                Ouvrir la console
              </button>
            </section>
          )}

          {canBootstrapSuperAdmin && onBootstrapSuperAdmin && (
            <section className="p-5 rounded-2xl border bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Sparkles className="w-5 h-5 text-primary mt-0.5 shrink-0" />
                <div>
                  <h4 className="font-semibold text-sm">Initialiser le premier Super Administrateur</h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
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
                className="min-h-[42px] px-4 rounded-xl bg-primary text-primary-foreground text-sm font-semibold inline-flex items-center gap-2 shrink-0 disabled:opacity-50"
              >
                <Shield className="w-4 h-4" />
                Initialiser Super Admin
              </button>
            </section>
          )}

          {/* Sign-in Method & Password Security */}
          <section className="p-4 sm:p-6 rounded-2xl border bg-card space-y-5">
            <h4 className="text-base font-semibold">Connexion et sécurité</h4>

            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2 border-b">
                <div>
                  <p className="text-sm font-medium">Méthode de connexion active</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {[
                      isGoogleProvider ? 'Compte Google' : null,
                      isPasswordProvider ? 'E-mail et mot de passe' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Authentification Firebase'}
                  </p>
                </div>
                {isPasswordProvider && (
                  <button
                    type="button"
                    onClick={() => void handleSendPasswordReset()}
                    disabled={busy}
                    className="w-full sm:w-auto min-h-[40px] px-3.5 rounded-xl border text-xs font-medium hover:bg-muted inline-flex items-center justify-center gap-2"
                  >
                    <Mail className="w-3.5 h-3.5 text-primary" />
                    Recevoir un lien de réinitialisation
                  </button>
                )}
              </div>

              {isPasswordProvider && (
                <div className="pt-1">
                  {!showPasswordForm ? (
                    <button
                      type="button"
                      onClick={() => setShowPasswordForm(true)}
                      className="min-h-[40px] text-sm font-medium text-primary hover:underline inline-flex items-center gap-2"
                    >
                      <KeyRound className="w-4 h-4" />
                      Modifier le mot de passe
                    </button>
                  ) : (
                    <form onSubmit={handlePasswordChange} className="space-y-3 pt-2">
                      <p className="text-sm font-semibold">Changer le mot de passe</p>
                      <input
                        type="password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Mot de passe actuel"
                        className="w-full h-11 px-3.5 rounded-xl border bg-background text-sm"
                        required
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Nouveau mot de passe (6+ caractères)"
                          minLength={6}
                          className="w-full h-11 px-3.5 rounded-xl border bg-background text-sm"
                          required
                        />
                        <input
                          type="password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Confirmer le nouveau mot de passe"
                          minLength={6}
                          className="w-full h-11 px-3.5 rounded-xl border bg-background text-sm"
                          required
                        />
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <button
                          type="submit"
                          disabled={busy}
                          className="w-full sm:w-auto min-h-[42px] px-4 rounded-xl bg-primary text-primary-foreground text-sm font-semibold"
                        >
                          Mettre à jour
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowPasswordForm(false)}
                          className="w-full sm:w-auto min-h-[42px] px-4 rounded-xl border text-sm hover:bg-muted"
                        >
                          Annuler
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Connected Devices & Sessions */}
          <section className="p-4 sm:p-6 rounded-2xl border bg-card space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Smartphone className="w-5 h-5 text-primary shrink-0" />
                <h4 className="text-base font-semibold truncate">Appareils et sessions connectés</h4>
              </div>
              <span className="text-xs text-muted-foreground tabular-nums shrink-0">
                {devices.length} appareil{devices.length > 1 ? 's' : ''}
              </span>
            </div>

            {devices.length > 0 ? (
              <div className="divide-y">
                {devices.map((dev) => {
                  const isCurrent = dev.deviceId === currentDeviceId;
                  const lastSeenText = dev.lastSeenAt
                    ? format(new Date(dev.lastSeenAt), 'd MMM yyyy à HH:mm', { locale: fr })
                    : 'Session active';
                  return (
                    <div
                      key={dev.deviceId}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-foreground truncate">
                          {dev.label}
                          {isCurrent ? ' · Cet appareil' : ''}
                        </p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {dev.isStandalonePwa ? 'Application installée (PWA)' : 'Navigateur web'} · {lastSeenText}
                        </p>
                      </div>
                      <span className="text-xs font-mono text-muted-foreground tabular-nums shrink-0">
                        {dev.deviceId.slice(0, 14)}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                {isCloudReady
                  ? 'Aucun autre appareil enregistré pour le moment.'
                  : 'Vérifiez votre e-mail pour consulter vos appareils synchronisés.'}
              </p>
            )}
          </section>

          {/* Sign Out & Account Deletion */}
          <section className="p-4 sm:p-6 rounded-2xl border bg-card space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={handleSignOutClick}
                disabled={busy}
                className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl border hover:bg-muted text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                Se déconnecter
              </button>

              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                disabled={busy}
                className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl text-destructive hover:bg-destructive/10 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                Supprimer définitivement le compte
              </button>
            </div>

            {showDeleteConfirm && isPasswordProvider && (
              <div className="p-4 rounded-xl border border-destructive/40 bg-destructive/5 space-y-3">
                <div className="flex items-start gap-2 text-sm text-destructive">
                  <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
                  <p>
                    Pour confirmer la suppression définitive de votre compte et de toutes vos données cloud, saisissez votre mot de passe actuel :
                  </p>
                </div>
                <input
                  type="password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="Mot de passe actuel"
                  className="w-full h-11 px-3.5 rounded-xl border bg-background text-sm"
                />
                <div className="flex gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(false)}
                    className="min-h-[40px] px-4 rounded-xl border text-sm"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDeleteAccount}
                    disabled={busy || !deletePassword}
                    className="min-h-[40px] px-4 rounded-xl bg-destructive text-destructive-foreground text-sm font-semibold disabled:opacity-50"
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
          </section>
        </div>
      )}
    </motion.div>
  );
}
