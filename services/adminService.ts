import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  AccountStatus,
  AdminAuditLog,
  AdminPermission,
  AdminRoleRecord,
  PlatformConfig,
  PlatformStats,
  UserDirectoryEntry,
} from '../types';
import { getLocalDateKey } from '../utils';

export const OWNER_BOOTSTRAP_EMAIL = 'digitalsoutien@gmail.com';

export const DEFAULT_PLATFORM_CONFIG: PlatformConfig = {
  maintenanceMode: false,
  maintenanceMessage:
    'ChronoFlow est actuellement en maintenance planifiée. Merci de réessayer dans quelques instants.',
  announcement: {
    enabled: false,
    message: '',
    level: 'info',
  },
  features: {
    registrationsEnabled: true,
    cloudSyncEnabled: true,
    statsEnabled: true,
    dailyVerseEnabled: true,
    pipEnabled: true,
  },
  updatedBy: '',
};

export interface AdminActor {
  uid: string;
  email: string;
  role: 'ADMIN' | 'SUPER_ADMIN';
}

export async function writeAuditLog(
  actor: AdminActor,
  action: string,
  targetUid: string | null,
  details: string
): Promise<void> {
  const logId = `log-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const path = `adminAuditLogs/${logId}`;
  try {
    await setDoc(doc(db, 'adminAuditLogs', logId), {
      logId,
      actorUid: actor.uid,
      actorEmail: actor.email.slice(0, 254),
      actorRole: actor.role,
      action: action.slice(0, 80),
      targetUid: targetUid ? targetUid.slice(0, 128) : null,
      details: details.slice(0, 500),
      createdAtMs: Date.now(),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function bootstrapFirstSuperAdmin(
  uid: string,
  email: string,
  displayName: string
): Promise<void> {
  if (email.toLowerCase() !== OWNER_BOOTSTRAP_EMAIL) {
    throw new Error('Seul le propriétaire du projet peut initialiser le premier Super Admin.');
  }

  const statsRef = doc(db, 'platformStats', 'global');
  const statsSnap = await getDoc(statsRef);
  const currentSuperAdmins = statsSnap.exists()
    ? Number(statsSnap.data().superAdminCount || 0)
    : 0;

  if (currentSuperAdmins > 0) {
    throw new Error('Un Super Administrateur existe déjà sur cette plateforme.');
  }

  // Ensure userDirectory/{uid} exists first as USER so the atomic batch can promote it
  const dirRef = doc(db, 'userDirectory', uid);
  const dirSnap = await getDoc(dirRef);
  const nowMs = Date.now();
  if (!dirSnap.exists()) {
    await setDoc(dirRef, {
      uid,
      email: email.slice(0, 254),
      displayName: (displayName || 'Super Admin').slice(0, 80),
      role: 'USER',
      status: 'active',
      createdAtMs: nowMs,
      lastLoginAtMs: nowMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const batch = writeBatch(db);
  const allPerms: AdminPermission[] = [
    'stats:read',
    'users:read',
    'users:suspend',
    'users:delete',
    'config:manage',
    'audit:read',
    'admins:manage',
  ];

  batch.set(doc(db, 'adminRoles', uid), {
    uid,
    email: email.slice(0, 254),
    role: 'SUPER_ADMIN',
    permissions: allPerms,
    isActive: true,
    grantedBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(dirRef, {
    role: 'SUPER_ADMIN',
    updatedAt: serverTimestamp(),
  });

  const todayKey = getLocalDateKey();
  if (!statsSnap.exists()) {
    batch.set(statsRef, {
      totalUsers: 1,
      activeUsers: 1,
      suspendedUsers: 0,
      superAdminCount: 1,
      dailySignups: { [todayKey]: 1 },
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(statsRef, {
      superAdminCount: 1,
      updatedAt: serverTimestamp(),
    });
  }

  const cfgRef = doc(db, 'platformConfig', 'global');
  const cfgSnap = await getDoc(cfgRef);
  if (!cfgSnap.exists()) {
    batch.set(cfgRef, {
      ...DEFAULT_PLATFORM_CONFIG,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `adminRoles/${uid}`);
  }

  await writeAuditLog(
    { uid, email, role: 'SUPER_ADMIN' },
    'BOOTSTRAP_SUPER_ADMIN',
    uid,
    `Initialisation du premier Super Administrateur (${email}).`
  );
}

export async function fetchUserDirectory(): Promise<UserDirectoryEntry[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'userDirectory'), where('status', 'in', ['active', 'suspended']), limit(300))
    );
    const list: UserDirectoryEntry[] = [];
    snap.forEach((d) => {
      const data = d.data();
      list.push({
        uid: data.uid,
        email: data.email ?? null,
        displayName: data.displayName || 'Utilisateur',
        role: data.role || 'USER',
        status: data.status || 'active',
        createdAtMs: Number(data.createdAtMs || 0),
        lastLoginAtMs: Number(data.lastLoginAtMs || 0),
      });
    });
    return list.sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'userDirectory');
  }
}

export async function fetchAdminRoles(): Promise<AdminRoleRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'adminRoles'), where('role', 'in', ['ADMIN', 'SUPER_ADMIN']), limit(100))
    );
    const list: AdminRoleRecord[] = [];
    snap.forEach((d) => {
      const data = d.data();
      list.push({
        uid: data.uid,
        email: data.email,
        role: data.role,
        permissions: Array.isArray(data.permissions) ? data.permissions : [],
        isActive: Boolean(data.isActive),
        grantedBy: data.grantedBy,
      });
    });
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'adminRoles');
  }
}

export async function fetchAuditLogs(): Promise<AdminAuditLog[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'adminAuditLogs'), where('actorRole', 'in', ['ADMIN', 'SUPER_ADMIN']), limit(150))
    );
    const list: AdminAuditLog[] = [];
    snap.forEach((d) => {
      const data = d.data();
      list.push({
        logId: data.logId,
        actorUid: data.actorUid,
        actorEmail: data.actorEmail || '',
        actorRole: data.actorRole,
        action: data.action,
        targetUid: data.targetUid ?? null,
        details: data.details,
        createdAtMs: Number(data.createdAtMs || 0),
      });
    });
    return list.sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'adminAuditLogs');
  }
}

export async function fetchPlatformStats(): Promise<PlatformStats | null> {
  try {
    const snap = await getDoc(doc(db, 'platformStats', 'global'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      totalUsers: Number(d.totalUsers || 0),
      activeUsers: Number(d.activeUsers || 0),
      suspendedUsers: Number(d.suspendedUsers || 0),
      superAdminCount: Number(d.superAdminCount || 0),
      dailySignups: d.dailySignups && typeof d.dailySignups === 'object' ? d.dailySignups : {},
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'platformStats/global');
  }
}

export async function reconcilePlatformStats(
  users: UserDirectoryEntry[],
  preserveSuperAdminCount?: number
): Promise<PlatformStats> {
  const statsRef = doc(db, 'platformStats', 'global');
  const existingSnap = await getDoc(statsRef);
  const currentSuperAdminCount =
    preserveSuperAdminCount !== undefined
      ? preserveSuperAdminCount
      : existingSnap.exists()
      ? Number(existingSnap.data().superAdminCount || 0)
      : users.filter((u) => u.role === 'SUPER_ADMIN').length;

  const dailySignups: Record<string, number> = {};
  users.forEach((u) => {
    if (u.createdAtMs > 0) {
      const key = getLocalDateKey(new Date(u.createdAtMs));
      dailySignups[key] = (dailySignups[key] || 0) + 1;
    }
  });

  // Cap dailySignups map to 365 most recent keys to respect Firestore rule bounds
  const sortedKeys = Object.keys(dailySignups).sort().slice(-365);
  const boundedDailySignups: Record<string, number> = {};
  sortedKeys.forEach((k) => {
    boundedDailySignups[k] = dailySignups[k];
  });

  const payload: PlatformStats = {
    totalUsers: users.length,
    activeUsers: users.filter((u) => u.status === 'active').length,
    suspendedUsers: users.filter((u) => u.status === 'suspended').length,
    superAdminCount: currentSuperAdminCount,
    dailySignups: boundedDailySignups,
  };

  try {
    if (existingSnap.exists()) {
      await updateDoc(statsRef, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(statsRef, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'platformStats/global');
  }

  return payload;
}

export async function setUserAccountStatus(
  actor: AdminActor,
  targetUser: UserDirectoryEntry,
  newStatus: AccountStatus,
  currentSuperAdminCount: number
): Promise<void> {
  if (targetUser.role === 'SUPER_ADMIN' && newStatus === 'suspended' && currentSuperAdminCount <= 1) {
    throw new Error('Impossible de suspendre le dernier Super Administrateur.');
  }
  if (actor.role !== 'SUPER_ADMIN' && targetUser.role !== 'USER') {
    throw new Error('Seul un Super Administrateur peut modifier le statut d’un administrateur.');
  }

  const path = `userDirectory/${targetUser.uid}`;
  try {
    await updateDoc(doc(db, 'userDirectory', targetUser.uid), {
      status: newStatus,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actor,
      newStatus === 'suspended' ? 'SUSPEND_USER' : 'REACTIVATE_USER',
      targetUser.uid,
      `${newStatus === 'suspended' ? 'Suspension' : 'Réactivation'} du compte ${targetUser.email || targetUser.uid}.`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteUserDirectoryAccount(
  actor: AdminActor,
  targetUser: UserDirectoryEntry
): Promise<void> {
  if (targetUser.role === 'SUPER_ADMIN') {
    throw new Error('Un Super Administrateur ne peut pas être supprimé tant qu’il conserve ce rôle.');
  }
  if (actor.role !== 'SUPER_ADMIN' && targetUser.role !== 'USER') {
    throw new Error('Seul un Super Administrateur peut supprimer un compte administrateur.');
  }

  const batch = writeBatch(db);
  batch.delete(doc(db, 'userDirectory', targetUser.uid));
  if (targetUser.role === 'ADMIN') {
    batch.delete(doc(db, 'adminRoles', targetUser.uid));
  }

  try {
    await batch.commit();
    await writeAuditLog(
      actor,
      'DELETE_USER_ACCOUNT',
      targetUser.uid,
      `Suppression administrative de la fiche compte ${targetUser.email || targetUser.uid}.`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `userDirectory/${targetUser.uid}`);
  }
}

export async function saveAdminRole(
  actor: AdminActor,
  targetUser: UserDirectoryEntry,
  role: 'ADMIN' | 'SUPER_ADMIN',
  permissions: AdminPermission[],
  isActive: boolean
): Promise<void> {
  if (actor.role !== 'SUPER_ADMIN') {
    throw new Error('Seul un Super Administrateur peut attribuer ou modifier des rôles.');
  }

  const roleRef = doc(db, 'adminRoles', targetUser.uid);
  const roleSnap = await getDoc(roleRef);
  const statsRef = doc(db, 'platformStats', 'global');
  const statsSnap = await getDoc(statsRef);
  const currentSuperAdminCount = statsSnap.exists()
    ? Number(statsSnap.data().superAdminCount || 0)
    : 1;

  const wasActiveSuperAdmin =
    roleSnap.exists() &&
    roleSnap.data().role === 'SUPER_ADMIN' &&
    roleSnap.data().isActive === true;
  const willBeActiveSuperAdmin = role === 'SUPER_ADMIN' && isActive;

  if (wasActiveSuperAdmin && !willBeActiveSuperAdmin && currentSuperAdminCount <= 1) {
    throw new Error('Impossible de rétrograder ou désactiver le dernier Super Administrateur.');
  }

  let nextSuperAdminCount = currentSuperAdminCount;
  if (!wasActiveSuperAdmin && willBeActiveSuperAdmin) nextSuperAdminCount += 1;
  if (wasActiveSuperAdmin && !willBeActiveSuperAdmin) nextSuperAdminCount -= 1;

  const effectivePerms: AdminPermission[] =
    role === 'SUPER_ADMIN'
      ? ['stats:read', 'users:read', 'users:suspend', 'users:delete', 'config:manage', 'audit:read', 'admins:manage']
      : Array.from(new Set(permissions.filter((p) => p !== 'admins:manage')));

  const batch = writeBatch(db);
  if (roleSnap.exists()) {
    batch.update(roleRef, {
      role,
      permissions: effectivePerms,
      isActive,
      grantedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(roleRef, {
      uid: targetUser.uid,
      email: (targetUser.email || 'admin@chronoflow.app').slice(0, 254),
      role,
      permissions: effectivePerms,
      isActive,
      grantedBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.update(doc(db, 'userDirectory', targetUser.uid), {
    role: isActive ? role : 'USER',
    updatedAt: serverTimestamp(),
  });

  if (nextSuperAdminCount !== currentSuperAdminCount && statsSnap.exists()) {
    batch.update(statsRef, {
      superAdminCount: nextSuperAdminCount,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    await writeAuditLog(
      actor,
      roleSnap.exists() ? 'UPDATE_ADMIN_ROLE' : 'CREATE_ADMIN_ROLE',
      targetUser.uid,
      `Rôle ${isActive ? role : 'désactivé (USER)'} attribué à ${targetUser.email || targetUser.uid} (${effectivePerms.join(', ')}).`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `adminRoles/${targetUser.uid}`);
  }
}

export async function revokeAdminRole(
  actor: AdminActor,
  targetUser: UserDirectoryEntry
): Promise<void> {
  if (actor.role !== 'SUPER_ADMIN') {
    throw new Error('Seul un Super Administrateur peut révoquer un administrateur.');
  }

  const roleRef = doc(db, 'adminRoles', targetUser.uid);
  const roleSnap = await getDoc(roleRef);
  const statsRef = doc(db, 'platformStats', 'global');
  const statsSnap = await getDoc(statsRef);
  const currentSuperAdminCount = statsSnap.exists()
    ? Number(statsSnap.data().superAdminCount || 0)
    : 1;

  const wasActiveSuperAdmin =
    roleSnap.exists() &&
    roleSnap.data().role === 'SUPER_ADMIN' &&
    roleSnap.data().isActive === true;

  if (wasActiveSuperAdmin && currentSuperAdminCount <= 1) {
    throw new Error('Impossible de révoquer le dernier Super Administrateur.');
  }

  const batch = writeBatch(db);
  if (roleSnap.exists()) {
    batch.delete(roleRef);
  }
  batch.update(doc(db, 'userDirectory', targetUser.uid), {
    role: 'USER',
    updatedAt: serverTimestamp(),
  });
  if (wasActiveSuperAdmin && statsSnap.exists()) {
    batch.update(statsRef, {
      superAdminCount: currentSuperAdminCount - 1,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    await writeAuditLog(
      actor,
      'REVOKE_ADMIN_ROLE',
      targetUser.uid,
      `Révocation des droits d'administration pour ${targetUser.email || targetUser.uid}.`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `adminRoles/${targetUser.uid}`);
  }
}

export async function savePlatformConfig(
  actor: AdminActor,
  config: Omit<PlatformConfig, 'updatedBy'>
): Promise<void> {
  const cfgRef = doc(db, 'platformConfig', 'global');
  const snap = await getDoc(cfgRef);

  const payload = {
    maintenanceMode: Boolean(config.maintenanceMode),
    maintenanceMessage: config.maintenanceMessage.slice(0, 500),
    announcement: {
      enabled: Boolean(config.announcement.enabled),
      message: config.announcement.message.slice(0, 500),
      level: config.announcement.level === 'warning' ? 'warning' : 'info',
    },
    features: {
      registrationsEnabled: Boolean(config.features.registrationsEnabled),
      cloudSyncEnabled: Boolean(config.features.cloudSyncEnabled),
      statsEnabled: Boolean(config.features.statsEnabled),
      dailyVerseEnabled: Boolean(config.features.dailyVerseEnabled),
      pipEnabled: Boolean(config.features.pipEnabled),
    },
    updatedBy: actor.uid,
    updatedAt: serverTimestamp(),
  };

  try {
    if (snap.exists()) {
      await updateDoc(cfgRef, payload);
    } else {
      await setDoc(cfgRef, payload);
    }
    await writeAuditLog(
      actor,
      'UPDATE_PLATFORM_CONFIG',
      null,
      `Mise à jour configuration globale (maintenance=${payload.maintenanceMode}, annonce=${payload.announcement.enabled}).`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'platformConfig/global');
  }
}
