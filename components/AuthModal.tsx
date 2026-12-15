import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Mail, Lock, User, LogIn, UserPlus, KeyRound, CheckCircle, AlertCircle } from 'lucide-react';
import { useAuth, formatAuthError } from '../contexts/AuthContext';
import { cn } from '../utils';
import { BrandLogo } from './BrandLogo';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: 'login' | 'signup' | 'reset';
  registrationsEnabled?: boolean;
}

export function AuthModal({
  isOpen,
  onClose,
  initialMode = 'login',
  registrationsEnabled = true,
}: AuthModalProps) {
  const { signInWithGoogle, signInWithEmail, signUpWithEmail, resetPassword } = useAuth();
  const resolvedInitialMode =
    !registrationsEnabled && initialMode === 'signup' ? 'login' : initialMode;
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>(resolvedInitialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  React.useEffect(() => {
    if (isOpen) {
      setMode(!registrationsEnabled && initialMode === 'signup' ? 'login' : initialMode);
      setError(null);
      setInfoMessage(null);
    }
  }, [isOpen, initialMode, registrationsEnabled]);

  const resetMessages = () => {
    setError(null);
    setInfoMessage(null);
  };

  const handleGoogleLogin = async () => {
    resetMessages();
    setLoading(true);
    try {
      await signInWithGoogle();
      onClose();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setLoading(true);

    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
        onClose();
      } else if (mode === 'signup') {
        if (!registrationsEnabled) {
          setError('Les nouvelles inscriptions sont temporairement suspendues par l’administrateur.');
          setLoading(false);
          return;
        }
        if (!displayName.trim()) {
          setError('Veuillez saisir votre prénom ou nom.');
          setLoading(false);
          return;
        }
        await signUpWithEmail(email, password, displayName);
        setInfoMessage('Compte créé ! Un e-mail de vérification vient de vous être envoyé. Validez-le pour activer la synchronisation cloud.');
      } else if (mode === 'reset') {
        await resetPassword(email);
        setInfoMessage('Un e-mail de réinitialisation du mot de passe vient d’être envoyé si ce compte existe.');
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            className="relative z-10 w-full max-w-md p-6 rounded-2xl bg-card border shadow-xl max-h-[90vh] overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-modal-title"
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.94, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
          >
            <button
              onClick={onClose}
              className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-muted transition-colors"
              aria-label="Fermer"
            >
              <X className="w-5 h-5 text-muted-foreground" />
            </button>

            <div className="mb-6">
              <BrandLogo size="md" className="mb-3" />
              <h2 id="auth-modal-title" className="text-xl font-bold">
                {mode === 'login' && 'Connexion à votre espace'}
                {mode === 'signup' && 'Créer un compte'}
                {mode === 'reset' && 'Mot de passe oublié'}
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                Synchronisez vos activités et votre historique sur tous vos appareils.
              </p>
            </div>

            {mode !== 'reset' && (
              <>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-muted mb-5">
                  <button
                    type="button"
                    onClick={() => { setMode('login'); resetMessages(); }}
                    className={cn(
                      'py-2 text-sm font-semibold rounded-md transition-colors',
                      mode === 'login' ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    Connexion
                  </button>
                  <button
                    type="button"
                    disabled={!registrationsEnabled}
                    onClick={() => { setMode('signup'); resetMessages(); }}
                    className={cn(
                      'py-2 text-sm font-semibold rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed',
                      mode === 'signup' ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'
                    )}
                    title={!registrationsEnabled ? 'Inscriptions suspendues' : undefined}
                  >
                    Inscription
                  </button>
                </div>

                {!registrationsEnabled && (
                  <div className="mb-4 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs">
                    Les nouvelles inscriptions sont temporairement suspendues par l’administrateur. Les comptes existants peuvent toujours se connecter.
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={loading}
                  className="w-full h-11 px-4 rounded-lg border bg-background hover:bg-muted font-medium text-sm flex items-center justify-center gap-3 transition-colors disabled:opacity-50"
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                    <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                  </svg>
                  <span>Continuer avec Google</span>
                </button>

                <div className="relative my-5">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t" />
                  </div>
                  <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-card px-2 text-muted-foreground">ou par e-mail</span>
                  </div>
                </div>
              </>
            )}

            {error && (
              <div className="mb-4 p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive text-sm flex items-start gap-2">
                <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {infoMessage && (
              <div className="mb-4 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-sm flex items-start gap-2">
                <CheckCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <span>{infoMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'signup' && (
                <div>
                  <label htmlFor="auth-name" className="text-sm font-medium">Nom affiché</label>
                  <div className="relative mt-1">
                    <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <input
                      id="auth-name"
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Votre prénom ou pseudo"
                      maxLength={80}
                      className="w-full h-11 pl-10 pr-3 border rounded-lg bg-background"
                      required
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="text-sm font-medium">Adresse e-mail</label>
                <div className="relative mt-1">
                  <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="auth-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="vous@exemple.com"
                    maxLength={254}
                    className="w-full h-11 pl-10 pr-3 border rounded-lg bg-background"
                    required
                  />
                </div>
              </div>

              {mode !== 'reset' && (
                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="auth-password" className="text-sm font-medium">Mot de passe</label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => { setMode('reset'); resetMessages(); }}
                        className="text-xs text-primary hover:underline"
                      >
                        Mot de passe oublié ?
                      </button>
                    )}
                  </div>
                  <div className="relative mt-1">
                    <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <input
                      id="auth-password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      minLength={6}
                      className="w-full h-11 pl-10 pr-3 border rounded-lg bg-background"
                      required
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 px-4 rounded-lg bg-primary text-primary-foreground font-semibold hover:bg-primary/90 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {mode === 'login' && <><LogIn className="w-4 h-4" /><span>Se connecter</span></>}
                {mode === 'signup' && <><UserPlus className="w-4 h-4" /><span>Créer mon compte</span></>}
                {mode === 'reset' && <><KeyRound className="w-4 h-4" /><span>Envoyer le lien</span></>}
              </button>
            </form>

            {mode === 'reset' && (
              <button
                type="button"
                onClick={() => { setMode('login'); resetMessages(); }}
                className="mt-4 w-full text-sm text-primary hover:underline text-center"
              >
                Retour à la connexion
              </button>
            )}

            <p className="mt-4 text-xs text-center text-muted-foreground">
              Vous pouvez aussi continuer en mode invité : vos données restent sauvegardées sur cet appareil.
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
