import React, { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  signOut as firebaseSignOut,
  updateProfile as firebaseUpdateProfile,
  updatePassword as firebaseUpdatePassword,
  reauthenticateWithPopup,
  reauthenticateWithCredential,
  EmailAuthProvider,
  deleteUser,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  query,
  where,
  writeBatch,
  limit,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isCloudReady: boolean;
  isGuest: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, displayName: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshUser: () => Promise<boolean>;
  updateDisplayName: (displayName: string) => Promise<void>;
  updatePhotoURL: (photoURL: string | null) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: (currentPassword?: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function formatAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Adresse e-mail ou mot de passe incorrect.';
    case 'auth/email-already-in-use':
      return 'Un compte existe déjà avec cette adresse e-mail.';
    case 'auth/weak-password':
      return 'Le mot de passe doit contenir au moins 6 caractères.';
    case 'auth/invalid-email':
      return "L'adresse e-mail n'est pas valide.";
    case 'auth/too-many-requests':
      return 'Trop de tentatives. Veuillez réessayer dans quelques minutes.';
    case 'auth/popup-closed-by-user':
      return 'La fenêtre de connexion a été fermée avant la fin.';
    case 'auth/popup-blocked':
      return 'La fenêtre de connexion a été bloquée par votre navigateur.';
    case 'auth/operation-not-allowed':
      return "Ce mode de connexion n'est pas encore activé dans la console Firebase.";
    case 'auth/requires-recent-login':
      return 'Par sécurité, veuillez vous reconnecter avant cette opération.';
    case 'auth/network-request-failed':
      return 'Connexion réseau impossible. Vérifiez votre accès Internet.';
    default:
      return error instanceof Error ? error.message : 'Une erreur d’authentification est survenue.';
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const isGuest = authReady && !user;
  const isCloudReady = authReady && !!user && user.emailVerified;

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const signUpWithEmail = useCallback(async (email: string, password: string, displayName: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    const trimmedName = displayName.trim();
    if (trimmedName) {
      await firebaseUpdateProfile(cred.user, { displayName: trimmedName });
    }
    await sendEmailVerification(cred.user);
    await cred.user.reload();
    setUser(auth.currentUser);
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) throw new Error('Aucun utilisateur connecté.');
    await sendEmailVerification(auth.currentUser);
  }, []);

  const refreshUser = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    setUser({ ...auth.currentUser } as User);
    return auth.currentUser.emailVerified;
  }, []);

  const updateDisplayName = useCallback(async (displayName: string) => {
    if (!auth.currentUser) throw new Error('Aucun utilisateur connecté.');
    const trimmed = displayName.trim();
    if (!trimmed) throw new Error('Le nom ne peut pas être vide.');
    await firebaseUpdateProfile(auth.currentUser, { displayName: trimmed });
    setUser({ ...auth.currentUser } as User);
  }, []);

  const updatePhotoURL = useCallback(async (photoURL: string | null) => {
    if (!auth.currentUser) throw new Error('Aucun utilisateur connecté.');
    await firebaseUpdateProfile(auth.currentUser, { photoURL: photoURL || '' });
    setUser({ ...auth.currentUser } as User);
  }, []);

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    const currentUser = auth.currentUser;
    if (!currentUser || !currentUser.email) {
      throw new Error('Aucun compte e-mail actif.');
    }
    const credential = EmailAuthProvider.credential(currentUser.email, currentPassword);
    await reauthenticateWithCredential(currentUser, credential);
    await firebaseUpdatePassword(currentUser, newPassword);
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
  }, []);

  const deleteAccount = useCallback(async (currentPassword?: string) => {
    const currentUser = auth.currentUser;
    if (!currentUser) throw new Error('Aucun utilisateur connecté.');

    const hasPasswordProvider = currentUser.providerData.some((p) => p.providerId === 'password');
    if (hasPasswordProvider && currentPassword && currentUser.email) {
      const cred = EmailAuthProvider.credential(currentUser.email, currentPassword);
      await reauthenticateWithCredential(currentUser, cred);
    } else if (currentUser.providerData.some((p) => p.providerId === 'google.com')) {
      await reauthenticateWithPopup(currentUser, googleProvider);
    }

    const uid = currentUser.uid;
    const subcollections = [
      'activities',
      'dailyRecords',
      'goals',
      'devices',
      'migrations',
      'profile',
      'settings',
    ];

    for (const sub of subcollections) {
      const colPath = `users/${uid}/${sub}`;
      try {
        // Delete in bounded batches
        let hasMore = true;
        while (hasMore) {
          const q = query(collection(db, colPath), where('uid', '==', uid), limit(200));
          const snap = await getDocs(q);
          if (snap.empty) {
            hasMore = false;
          } else {
            const batch = writeBatch(db);
            snap.docs.forEach((d) => batch.delete(d.ref));
            await batch.commit();
            hasMore = snap.size === 200;
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, colPath);
      }
    }

    // Ensure singleton docs and directory entry are removed
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, `users/${uid}/profile`, 'main'));
      batch.delete(doc(db, `users/${uid}/settings`, 'preferences'));
      batch.delete(doc(db, 'userDirectory', uid));
      await batch.commit();
    } catch {
      // Ignore if already deleted or protected (e.g. last SUPER_ADMIN)
    }

    await deleteUser(currentUser);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isCloudReady,
        isGuest,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resetPassword,
        resendVerificationEmail,
        refreshUser,
        updateDisplayName,
        updatePhotoURL,
        changePassword,
        signOut,
        deleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
