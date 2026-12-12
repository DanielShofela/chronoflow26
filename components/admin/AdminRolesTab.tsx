import React, { useState } from 'react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale/fr';
import { Shield, UserPlus, Trash2, History, AlertCircle } from 'lucide-react';
import {
  ALL_ADMIN_PERMISSIONS,
  type AdminAuditLog,
  type AdminPermission,
  type AdminRoleRecord,
  type UserDirectoryEntry,
} from '../../types';
import { ConfirmationDialog } from '../ConfirmationDialog';

interface AdminRolesTabProps {
  users: UserDirectoryEntry[];
  adminRoles: AdminRoleRecord[];
  auditLogs: AdminAuditLog[];
  isSuperAdmin: boolean;
  canViewAudit: boolean;
  superAdminCount: number;
  onSaveAdminRole: (
    targetUser: UserDirectoryEntry,
    role: 'ADMIN' | 'SUPER_ADMIN',
    permissions: AdminPermission[],
    isActive: boolean
  ) => Promise<void>;
  onRevokeAdmin: (targetUser: UserDirectoryEntry) => Promise<void>;
}

export function AdminRolesTab({
  users,
  adminRoles,
  auditLogs,
  isSuperAdmin,
  canViewAudit,
  superAdminCount,
  onSaveAdminRole,
  onRevokeAdmin,
}: AdminRolesTabProps) {
  const [selectedUid, setSelectedUid] = useState('');
  const [roleChoice, setRoleChoice] = useState<'ADMIN' | 'SUPER_ADMIN'>('ADMIN');
  const [selectedPerms, setSelectedPerms] = useState<AdminPermission[]>(['stats:read', 'users:read']);
  const [revokeTarget, setRevokeTarget] = useState<UserDirectoryEntry | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const togglePerm = (perm: AdminPermission) => {
    setSelectedPerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleSelectExisting = (record: AdminRoleRecord) => {
    setSelectedUid(record.uid);
    setRoleChoice(record.role);
    setSelectedPerms(record.permissions);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const targetUser = users.find((u) => u.uid === selectedUid);
    if (!targetUser) {
      setError('Sélectionnez un utilisateur dans la liste.');
      return;
    }

    setBusy(true);
    try {
      await onSaveAdminRole(targetUser, roleChoice, selectedPerms, true);
      setSelectedUid('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de mettre à jour ce rôle.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) return;
    setError(null);
    setBusy(true);
    try {
      await onRevokeAdmin(revokeTarget);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de révoquer cet administrateur.');
    } finally {
      setBusy(false);
      setRevokeTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive text-sm flex items-start gap-2">
          <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {isSuperAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleSubmit} className="p-5 rounded-xl border bg-card space-y-4">
            <div className="flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-primary" />
              <h3 className="font-semibold">Nommer ou modifier un administrateur</h3>
            </div>

            <div>
              <label className="text-sm font-medium">Compte utilisateur</label>
              <select
                value={selectedUid}
                onChange={(e) => {
                  const uid = e.target.value;
                  setSelectedUid(uid);
                  const existing = adminRoles.find((r) => r.uid === uid);
                  if (existing) {
                    setRoleChoice(existing.role);
                    setSelectedPerms(existing.permissions);
                  }
                }}
                className="mt-1 w-full h-10 px-3 rounded-lg border bg-background text-sm"
                required
              >
                <option value="">-- Choisir un utilisateur --</option>
                {users.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.displayName} ({u.email || u.uid}) [{u.role}]
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-sm font-medium">Niveau d’accès</label>
              <div className="mt-1 grid grid-cols-2 gap-2 p-1 rounded-lg bg-muted">
                <button
                  type="button"
                  onClick={() => setRoleChoice('ADMIN')}
                  className={`py-2 text-xs font-semibold rounded-md ${
                    roleChoice === 'ADMIN' ? 'bg-background shadow-sm' : 'text-muted-foreground'
                  }`}
                >
                  ADMIN
                </button>
                <button
                  type="button"
                  onClick={() => setRoleChoice('SUPER_ADMIN')}
                  className={`py-2 text-xs font-semibold rounded-md ${
                    roleChoice === 'SUPER_ADMIN' ? 'bg-background shadow-sm' : 'text-muted-foreground'
                  }`}
                >
                  SUPER_ADMIN
                </button>
              </div>
            </div>

            {roleChoice === 'ADMIN' ? (
              <div className="space-y-2">
                <label className="text-sm font-medium">Permissions attribuées</label>
                <div className="space-y-2">
                  {ALL_ADMIN_PERMISSIONS.map((perm) => (
                    <label
                      key={perm.id}
                      className="flex items-start gap-2.5 p-2.5 rounded-lg bg-muted/40 cursor-pointer text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={selectedPerms.includes(perm.id)}
                        onChange={() => togglePerm(perm.id)}
                        className="mt-1"
                      />
                      <div>
                        <div className="font-medium">{perm.label}</div>
                        <div className="text-xs text-muted-foreground">{perm.description}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground p-3 rounded-lg bg-violet-500/10 border border-violet-500/20">
                Un <strong>SUPER_ADMIN</strong> dispose de toutes les permissions et peut gérer les autres administrateurs. Le dernier Super Admin est protégé contre toute suppression ou rétrogradation.
              </p>
            )}

            <button
              type="submit"
              disabled={busy || !selectedUid}
              className="w-full h-10 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 disabled:opacity-50"
            >
              {busy ? 'Enregistrement...' : 'Enregistrer les droits'}
            </button>
          </form>

          <div className="p-5 rounded-xl border bg-card space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-primary" />
                <h3 className="font-semibold">Administrateurs actifs ({adminRoles.length})</h3>
              </div>
              <span className="text-xs text-muted-foreground">
                Super Admins : {superAdminCount}
              </span>
            </div>

            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {adminRoles.map((r) => {
                const isLastSuper = r.role === 'SUPER_ADMIN' && r.isActive && superAdminCount <= 1;
                const userMatch = users.find((u) => u.uid === r.uid);
                return (
                  <div
                    key={r.uid}
                    className="p-3 rounded-lg bg-muted/50 border flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-sm truncate">{r.email}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                            r.role === 'SUPER_ADMIN'
                              ? 'bg-violet-500/15 text-violet-600 dark:text-violet-400'
                              : 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                          }`}
                        >
                          {r.role}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground mt-1">
                        {r.role === 'SUPER_ADMIN'
                          ? 'Contrôle global complet'
                          : r.permissions.length > 0
                          ? r.permissions.join(', ')
                          : 'Aucune permission'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => handleSelectExisting(r)}
                        className="px-2.5 py-1 rounded-md border text-xs hover:bg-background"
                      >
                        Éditer
                      </button>
                      {!isLastSuper && userMatch && (
                        <button
                          type="button"
                          onClick={() => setRevokeTarget(userMatch)}
                          className="p-1.5 rounded-md text-destructive hover:bg-destructive/10"
                          title="Révoquer les droits"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {canViewAudit && (
        <div className="p-5 rounded-xl border bg-card space-y-4">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-primary" />
            <h3 className="font-semibold">Journal des opérations administratives ({auditLogs.length})</h3>
          </div>
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {auditLogs.map((log) => (
              <div key={log.logId} className="p-3 rounded-lg bg-muted/40 border text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs px-2 py-0.5 rounded bg-background border font-semibold">
                      {log.action}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      par <strong>{log.actorEmail}</strong> ({log.actorRole})
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{log.details}</p>
                </div>
                <span className="text-xs text-muted-foreground whitespace-nowrap">
                  {log.createdAtMs ? format(new Date(log.createdAtMs), 'dd/MM/yyyy HH:mm', { locale: fr }) : ''}
                </span>
              </div>
            ))}
            {auditLogs.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-4">
                Aucune opération enregistrée pour le moment.
              </p>
            )}
          </div>
        </div>
      )}

      <ConfirmationDialog
        isOpen={!!revokeTarget}
        onClose={() => setRevokeTarget(null)}
        onConfirm={handleConfirmRevoke}
        title="Révoquer les droits administrateur"
        message={`Retirer tous les privilèges d'administration à ${revokeTarget?.email || revokeTarget?.displayName} ?`}
        confirmText="Révoquer"
      />
    </div>
  );
}
