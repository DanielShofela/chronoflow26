import { useEffect, useState, useCallback } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { OWNER_BOOTSTRAP_EMAIL } from '../services/adminService';
import type { AdminPermission, UserRole } from '../types';

export function useAdminRole() {
  const { user, authReady, isCloudReady } = useAuth();
  const [role, setRole] = useState<UserRole>('USER');
  const [permissions, setPermissions] = useState<AdminPermission[]>([]);
  const [isSuspended, setIsSuspended] = useState(false);
  const [superAdminCount, setSuperAdminCount] = useState<number | null>(null);
  const [roleLoaded, setRoleLoaded] = useState(false);

  const isOwnerEmail =
    !!user?.email &&
    user.emailVerified &&
    user.email.toLowerCase() === OWNER_BOOTSTRAP_EMAIL;

  useEffect(() => {
    if (!authReady || !isCloudReady || !user) {
      setRole('USER');
      setPermissions([]);
      setIsSuspended(false);
      setSuperAdminCount(null);
      setRoleLoaded(authReady);
      return;
    }

    const uid = user.uid;
    let roleDocDone = false;
    let dirDocDone = false;

    const markLoaded = () => {
      if (roleDocDone && dirDocDone) setRoleLoaded(true);
    };

    const unsubRole = onSnapshot(
      doc(db, 'adminRoles', uid),
      (snap) => {
        if (snap.exists() && snap.data().isActive === true) {
          const d = snap.data();
          setRole(d.role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'ADMIN');
          setPermissions(Array.isArray(d.permissions) ? d.permissions : []);
        } else {
          setRole('USER');
          setPermissions([]);
        }
        roleDocDone = true;
        markLoaded();
      },
      () => {
        setRole('USER');
        setPermissions([]);
        roleDocDone = true;
        markLoaded();
      }
    );

    const unsubDir = onSnapshot(
      doc(db, 'userDirectory', uid),
      (snap) => {
        if (snap.exists()) {
          setIsSuspended(snap.data().status === 'suspended');
        } else {
          setIsSuspended(false);
        }
        dirDocDone = true;
        markLoaded();
      },
      () => {
        setIsSuspended(false);
        dirDocDone = true;
        markLoaded();
      }
    );

    let unsubStats = () => {};
    if (isOwnerEmail) {
      unsubStats = onSnapshot(
        doc(db, 'platformStats', 'global'),
        (snap) => {
          setSuperAdminCount(snap.exists() ? Number(snap.data().superAdminCount || 0) : 0);
        },
        () => {
          setSuperAdminCount(null);
        }
      );
    }

    return () => {
      unsubRole();
      unsubDir();
      unsubStats();
    };
  }, [authReady, isCloudReady, user, isOwnerEmail]);

  const isSuperAdmin = role === 'SUPER_ADMIN';
  const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';

  const hasPermission = useCallback(
    (perm: AdminPermission): boolean => {
      if (role === 'SUPER_ADMIN') return true;
      if (role === 'ADMIN') return permissions.includes(perm);
      return false;
    },
    [role, permissions]
  );

  const canBootstrapSuperAdmin =
    isOwnerEmail && roleLoaded && !isSuperAdmin && superAdminCount === 0;

  return {
    role,
    permissions,
    isAdmin,
    isSuperAdmin,
    hasPermission,
    isSuspended,
    canBootstrapSuperAdmin,
    roleLoaded,
  };
}
