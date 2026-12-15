import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, RefreshCw, Shield, BarChart2, Users, UserCog, Settings2, AlertCircle } from 'lucide-react';
import type {
  AdminAuditLog,
  AdminPermission,
  AdminRoleRecord,
  PlatformConfig,
  PlatformStats,
  UserDirectoryEntry,
} from '../../types';
import {
  deleteUserDirectoryAccount,
  fetchAdminRoles,
  fetchAuditLogs,
  fetchPlatformStats,
  fetchUserDirectory,
  reconcilePlatformStats,
  revokeAdminRole,
  saveAdminRole,
  savePlatformConfig,
  setUserAccountStatus,
  type AdminActor,
} from '../../services/adminService';
import { AdminDashboardTab } from './AdminDashboardTab';
import { AdminUsersTab } from './AdminUsersTab';
import { AdminRolesTab } from './AdminRolesTab';
import { AdminConfigTab } from './AdminConfigTab';
import { BrandLogo } from '../BrandLogo';

interface AdminConsoleProps {
  currentUserUid: string;
  currentUserEmail: string;
  role: 'ADMIN' | 'SUPER_ADMIN';
  hasPermission: (perm: AdminPermission) => boolean;
  platformConfig: PlatformConfig;
  onBack: () => void;
}

type AdminTab = 'dashboard' | 'users' | 'roles' | 'config';

export function AdminConsole({
  currentUserUid,
  currentUserEmail,
  role,
  hasPermission,
  platformConfig,
  onBack,
}: AdminConsoleProps) {
  const isSuperAdmin = role === 'SUPER_ADMIN';
  const actor: AdminActor = { uid: currentUserUid, email: currentUserEmail, role };

  const availableTabs: { id: AdminTab; label: string; Icon: typeof BarChart2; visible: boolean }[] = [
    { id: 'dashboard', label: 'Tableau de bord', Icon: BarChart2, visible: hasPermission('stats:read') },
    { id: 'users', label: 'Utilisateurs', Icon: Users, visible: hasPermission('users:read') },
    {
      id: 'roles',
      label: 'Admins & Audit',
      Icon: UserCog,
      visible: isSuperAdmin || hasPermission('audit:read'),
    },
    { id: 'config', label: 'Configuration', Icon: Settings2, visible: hasPermission('config:manage') },
  ];

  const visibleTabs = availableTabs.filter((t) => t.visible);
  const firstVisible = visibleTabs[0]?.id || 'dashboard';
  const [activeTab, setActiveTab] = useState<AdminTab>(firstVisible);

  useEffect(() => {
    if (visibleTabs.length > 0 && !visibleTabs.some((t) => t.id === activeTab)) {
      setActiveTab(visibleTabs[0].id);
    }
  }, [activeTab, visibleTabs]);

  const [users, setUsers] = useState<UserDirectoryEntry[]>([]);
  const [adminRoles, setAdminRoles] = useState<AdminRoleRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [fetchedUsers, fetchedStats, fetchedRoles, fetchedLogs] = await Promise.all([
        hasPermission('users:read') ? fetchUserDirectory() : Promise.resolve([]),
        hasPermission('stats:read') ? fetchPlatformStats() : Promise.resolve(null),
        isSuperAdmin ? fetchAdminRoles() : Promise.resolve([]),
        hasPermission('audit:read') || isSuperAdmin ? fetchAuditLogs() : Promise.resolve([]),
      ]);
      setUsers(fetchedUsers);
      setStats(fetchedStats);
      setAdminRoles(fetchedRoles);
      setAuditLogs(fetchedLogs);

      if (hasPermission('users:read') && hasPermission('stats:read') && fetchedUsers.length > 0) {
        const reconciled = await reconcilePlatformStats(fetchedUsers, fetchedStats?.superAdminCount);
        setStats(reconciled);
      }
    } catch (err) {
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message);
          setError(
            parsed?.error
              ? `${parsed.error} (${parsed.operationType || 'read'} ${parsed.path || ''})`
              : err.message
          );
        } catch {
          setError(err.message);
        }
      } else {
        setError('Erreur de chargement de la console.');
      }
    } finally {
      setLoading(false);
    }
  }, [hasPermission, isSuperAdmin]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleToggleSuspend = async (target: UserDirectoryEntry) => {
    const nextStatus = target.status === 'active' ? 'suspended' : 'active';
    await setUserAccountStatus(actor, target, nextStatus, stats?.superAdminCount ?? 1);
    await loadAll();
  };

  const handleDeleteUser = async (target: UserDirectoryEntry) => {
    await deleteUserDirectoryAccount(actor, target);
    await loadAll();
  };

  const handleSaveRole = async (
    targetUser: UserDirectoryEntry,
    nextRole: 'ADMIN' | 'SUPER_ADMIN',
    perms: AdminPermission[],
    isActive: boolean
  ) => {
    await saveAdminRole(actor, targetUser, nextRole, perms, isActive);
    await loadAll();
  };

  const handleRevokeAdmin = async (targetUser: UserDirectoryEntry) => {
    await revokeAdminRole(actor, targetUser);
    await loadAll();
  };

  const handleSaveConfig = async (nextConfig: Omit<PlatformConfig, 'updatedBy'>) => {
    await savePlatformConfig(actor, nextConfig);
    await loadAll();
  };

  return (
    <motion.div
      className="space-y-6"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl bg-card border shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onBack}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-muted transition-colors shrink-0 -ml-1.5 sm:ml-0"
            aria-label="Retour à l'espace personnel"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <BrandLogo size="sm" />
              <span className="text-muted-foreground hidden sm:inline" aria-hidden="true">·</span>
              <div className="flex items-center gap-2 min-w-0">
                <Shield className="w-4 h-4 text-primary shrink-0" />
                <h2 className="text-base sm:text-lg font-bold truncate">Console d’administration</h2>
                <span className="text-xs font-semibold text-primary shrink-0">
                  {role}
                </span>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Espace d’administration distinct — données personnelles des utilisateurs strictement isolées
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="h-10 px-3.5 rounded-xl border text-sm font-medium hover:bg-muted inline-flex items-center justify-center gap-2 w-full sm:w-auto shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Actualiser
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive text-sm flex items-start gap-2">
          <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {visibleTabs.length === 0 ? (
        <div className="p-8 rounded-xl border bg-card text-center space-y-2">
          <Shield className="w-8 h-8 text-muted-foreground mx-auto" />
          <p className="font-semibold">Aucune permission attribuée</p>
          <p className="text-sm text-muted-foreground">
            Votre compte administrateur est actif mais aucune permission spécifique ne lui est encore attribuée. Contactez un Super Administrateur.
          </p>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap p-1.5 rounded-xl bg-muted border">
            {visibleTabs.map((tab) => {
              const Icon = tab.Icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeTab === 'dashboard' && <AdminDashboardTab users={users} stats={stats} />}

          {activeTab === 'users' && (
            <AdminUsersTab
              users={users}
              currentUserUid={currentUserUid}
              isSuperAdmin={isSuperAdmin}
              hasPermission={hasPermission}
              onToggleSuspend={handleToggleSuspend}
              onDeleteUser={handleDeleteUser}
            />
          )}

          {activeTab === 'roles' && (
            <AdminRolesTab
              users={users}
              adminRoles={adminRoles}
              auditLogs={auditLogs}
              isSuperAdmin={isSuperAdmin}
              canViewAudit={hasPermission('audit:read') || isSuperAdmin}
              superAdminCount={stats?.superAdminCount ?? adminRoles.filter((r) => r.role === 'SUPER_ADMIN' && r.isActive).length}
              onSaveAdminRole={handleSaveRole}
              onRevokeAdmin={handleRevokeAdmin}
            />
          )}

          {activeTab === 'config' && (
            <AdminConfigTab config={platformConfig} onSaveConfig={handleSaveConfig} />
          )}
        </>
      )}
    </motion.div>
  );
}
