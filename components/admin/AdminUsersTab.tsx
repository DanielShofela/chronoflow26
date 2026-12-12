import React, { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale/fr';
import { Search, ShieldBan, ShieldCheck, Trash2, Eye, X, ShieldAlert } from 'lucide-react';
import type { AdminPermission, UserDirectoryEntry } from '../../types';
import { ConfirmationDialog } from '../ConfirmationDialog';

interface AdminUsersTabProps {
  users: UserDirectoryEntry[];
  currentUserUid: string;
  isSuperAdmin: boolean;
  hasPermission: (perm: AdminPermission) => boolean;
  onToggleSuspend: (user: UserDirectoryEntry) => Promise<void>;
  onDeleteUser: (user: UserDirectoryEntry) => Promise<void>;
}

export function AdminUsersTab({
  users,
  currentUserUid,
  isSuperAdmin,
  hasPermission,
  onToggleSuspend,
  onDeleteUser,
}: AdminUsersTabProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [selectedUser, setSelectedUser] = useState<UserDirectoryEntry | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<UserDirectoryEntry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserDirectoryEntry | null>(null);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');
  const [busy, setBusy] = useState(false);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        (u.email && u.email.toLowerCase().includes(q)) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [users, search, statusFilter]);

  const formatDate = (ms: number) => {
    if (!ms) return 'Inconnue';
    return format(new Date(ms), 'dd MMM yyyy HH:mm', { locale: fr });
  };

  const canSuspendTarget = (target: UserDirectoryEntry) => {
    if (!hasPermission('users:suspend')) return false;
    if (target.uid === currentUserUid) return false;
    if (!isSuperAdmin && target.role !== 'USER') return false;
    return true;
  };

  const canDeleteTarget = (target: UserDirectoryEntry) => {
    if (!hasPermission('users:delete')) return false;
    if (target.uid === currentUserUid) return false;
    if (target.role === 'SUPER_ADMIN') return false;
    if (!isSuperAdmin && target.role !== 'USER') return false;
    return true;
  };

  const handleConfirmSuspend = async () => {
    if (!suspendTarget) return;
    setBusy(true);
    try {
      await onToggleSuspend(suspendTarget);
    } finally {
      setBusy(false);
      setSuspendTarget(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await onDeleteUser(deleteTarget);
    } finally {
      setBusy(false);
      setDeleteTarget(null);
      setDeleteConfirmInput('');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher par nom, adresse e-mail ou UID..."
            className="w-full h-10 pl-10 pr-3 rounded-lg border bg-background text-sm"
          />
        </div>
        <div className="flex gap-1 p-1 rounded-lg bg-muted">
          {(['all', 'active', 'suspended'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setStatusFilter(f)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                statusFilter === f ? 'bg-background shadow-sm' : 'text-muted-foreground'
              }`}
            >
              {f === 'all' ? 'Tous' : f === 'active' ? 'Actifs' : 'Suspendus'}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/50 border-b text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Utilisateur</th>
                <th className="px-4 py-3">Rôle</th>
                <th className="px-4 py-3">Statut</th>
                <th className="px-4 py-3 hidden md:table-cell">Inscription</th>
                <th className="px-4 py-3 hidden lg:table-cell">Dernière connexion</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filteredUsers.map((u) => (
                <tr key={u.uid} className="hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-medium">{u.displayName}</div>
                    <div className="text-xs text-muted-foreground">{u.email || 'Sans e-mail'}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${
                        u.role === 'SUPER_ADMIN'
                          ? 'bg-violet-500/15 text-violet-600 dark:text-violet-400'
                          : u.role === 'ADMIN'
                          ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                          : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      {u.role}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${
                        u.status === 'active'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                          : 'bg-destructive/15 text-destructive'
                      }`}
                    >
                      {u.status === 'active' ? 'Actif' : 'Suspendu'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground hidden md:table-cell">
                    {formatDate(u.createdAtMs)}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground hidden lg:table-cell">
                    {formatDate(u.lastLoginAtMs)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setSelectedUser(u)}
                        className="p-2 rounded-md hover:bg-muted"
                        title="Consulter les détails"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      {canSuspendTarget(u) && (
                        <button
                          type="button"
                          onClick={() => setSuspendTarget(u)}
                          className={`p-2 rounded-md hover:bg-muted ${
                            u.status === 'active' ? 'text-amber-600' : 'text-emerald-600'
                          }`}
                          title={u.status === 'active' ? 'Suspendre' : 'Réactiver'}
                        >
                          {u.status === 'active' ? (
                            <ShieldBan className="w-4 h-4" />
                          ) : (
                            <ShieldCheck className="w-4 h-4" />
                          )}
                        </button>
                      )}
                      {canDeleteTarget(u) && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteConfirmInput('');
                            setDeleteTarget(u);
                          }}
                          className="p-2 rounded-md text-destructive hover:bg-destructive/10"
                          title="Supprimer le compte"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    Aucun utilisateur trouvé.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* User Detail Modal (Strictly Account Metadata Only) */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setSelectedUser(null)} />
          <div className="relative z-10 w-full max-w-md p-6 rounded-2xl bg-card border shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Fiche compte utilisateur</h3>
              <button onClick={() => setSelectedUser(null)} className="p-1 rounded-full hover:bg-muted">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between py-1.5 border-b">
                <span className="text-muted-foreground">Nom</span>
                <span className="font-medium">{selectedUser.displayName}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b">
                <span className="text-muted-foreground">E-mail</span>
                <span className="font-medium">{selectedUser.email || 'Non renseigné'}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b gap-4">
                <span className="text-muted-foreground">UID</span>
                <span className="font-mono text-xs break-all">{selectedUser.uid}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b">
                <span className="text-muted-foreground">Rôle</span>
                <span className="font-semibold">{selectedUser.role}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b">
                <span className="text-muted-foreground">Statut</span>
                <span className="font-semibold">{selectedUser.status === 'active' ? 'Actif' : 'Suspendu'}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b">
                <span className="text-muted-foreground">Inscription</span>
                <span>{formatDate(selectedUser.createdAtMs)}</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-muted-foreground">Dernière connexion</span>
                <span>{formatDate(selectedUser.lastLoginAtMs)}</span>
              </div>
            </div>
            <p className="text-xs text-muted-foreground bg-muted/50 p-3 rounded-lg">
              Les activités, créneaux horaires et historiques quotidiens de cet utilisateur sont chiffrés/isolés dans son espace privé et ne sont pas accessibles depuis la console.
            </p>
          </div>
        </div>
      )}

      {/* Suspend / Reactivate Confirmation */}
      <ConfirmationDialog
        isOpen={!!suspendTarget}
        onClose={() => setSuspendTarget(null)}
        onConfirm={handleConfirmSuspend}
        title={suspendTarget?.status === 'active' ? 'Suspendre le compte' : 'Réactiver le compte'}
        message={
          suspendTarget?.status === 'active'
            ? `L'utilisateur ${suspendTarget?.email || suspendTarget?.displayName} ne pourra plus modifier ses données ni accéder à la synchronisation cloud.`
            : `Rétablir l'accès normal pour ${suspendTarget?.email || suspendTarget?.displayName} ?`
        }
        confirmText={busy ? 'Traitement...' : suspendTarget?.status === 'active' ? 'Suspendre' : 'Réactiver'}
      />

      {/* Strong Verification Delete Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setDeleteTarget(null)} />
          <div className="relative z-10 w-full max-w-md p-6 rounded-2xl bg-card border shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-full bg-destructive/10 text-destructive">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold">Suppression sécurisée du compte</h3>
                <p className="text-sm text-muted-foreground mt-1">
                  Cette action supprime la fiche d’accès et les droits de <strong>{deleteTarget.email || deleteTarget.uid}</strong>. Pour confirmer, saisissez <code className="px-1 py-0.5 rounded bg-muted">SUPPRIMER</code> :
                </p>
              </div>
            </div>
            <input
              type="text"
              value={deleteConfirmInput}
              onChange={(e) => setDeleteConfirmInput(e.target.value)}
              placeholder="Saisissez SUPPRIMER"
              className="w-full h-10 px-3 rounded-lg border bg-background text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="h-10 px-4 rounded-lg border text-sm"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={busy || deleteConfirmInput !== 'SUPPRIMER'}
                onClick={handleConfirmDelete}
                className="h-10 px-4 rounded-lg bg-destructive text-destructive-foreground text-sm font-semibold disabled:opacity-50"
              >
                {busy ? 'Suppression...' : 'Confirmer la suppression'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
