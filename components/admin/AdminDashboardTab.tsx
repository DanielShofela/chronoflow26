import React, { useMemo } from 'react';
import { Users, UserPlus, UserCheck, UserX, Lock } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { subDays, format } from 'date-fns';
import { fr } from 'date-fns/locale/fr';
import type { PlatformStats, UserDirectoryEntry } from '../../types';
import { getLocalDateKey } from '../../utils';

interface AdminDashboardTabProps {
  users: UserDirectoryEntry[];
  stats: PlatformStats | null;
}

export function AdminDashboardTab({ users, stats }: AdminDashboardTabProps) {
  const computed = useMemo(() => {
    const total = users.length || stats?.totalUsers || 0;
    const active = users.length
      ? users.filter((u) => u.status === 'active').length
      : stats?.activeUsers || 0;
    const suspended = users.length
      ? users.filter((u) => u.status === 'suspended').length
      : stats?.suspendedUsers || 0;

    const today = new Date();
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const newLast7Days =
      users.length > 0
        ? users.filter((u) => u.createdAtMs >= sevenDaysAgo).length
        : Array.from({ length: 7 }, (_, idx) => getLocalDateKey(subDays(today, idx))).reduce(
            (sum, key) => sum + (stats?.dailySignups?.[key] || 0),
            0
          );

    const signupSeries = Array.from({ length: 14 }, (_, idx) => {
      const day = subDays(today, 13 - idx);
      const key = getLocalDateKey(day);
      const countFromUsers = users.filter(
        (u) => u.createdAtMs > 0 && getLocalDateKey(new Date(u.createdAtMs)) === key
      ).length;
      const countFromStats = stats?.dailySignups?.[key] || 0;
      return {
        date: format(day, 'dd MMM', { locale: fr }),
        Inscriptions: users.length > 0 ? countFromUsers : countFromStats,
      };
    });

    const statusPie = [
      { name: 'Actifs', value: active, color: '#10b981' },
      { name: 'Suspendus', value: suspended, color: '#ef4444' },
    ].filter((d) => d.value > 0);

    return { total, active, suspended, newLast7Days, signupSeries, statusPie };
  }, [users, stats]);

  return (
    <div className="space-y-6">
      <div className="p-3 rounded-xl bg-muted/50 border text-xs text-muted-foreground flex items-center gap-2">
        <Lock className="w-4 h-4 text-primary flex-shrink-0" />
        <span>
          Confidentialité garantie : ces métriques sont exclusivement agrégées. Les activités, créneaux et historiques personnels des utilisateurs restent strictement privés.
        </span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl border bg-card">
          <div className="flex items-center justify-between text-muted-foreground text-sm">
            <span>Total utilisateurs</span>
            <Users className="w-4 h-4" />
          </div>
          <p className="text-2xl font-bold mt-2">{computed.total}</p>
        </div>
        <div className="p-4 rounded-xl border bg-card">
          <div className="flex items-center justify-between text-muted-foreground text-sm">
            <span>Nouveaux (7j)</span>
            <UserPlus className="w-4 h-4 text-blue-500" />
          </div>
          <p className="text-2xl font-bold mt-2">{computed.newLast7Days}</p>
        </div>
        <div className="p-4 rounded-xl border bg-card">
          <div className="flex items-center justify-between text-muted-foreground text-sm">
            <span>Comptes actifs</span>
            <UserCheck className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold mt-2">{computed.active}</p>
        </div>
        <div className="p-4 rounded-xl border bg-card">
          <div className="flex items-center justify-between text-muted-foreground text-sm">
            <span>Comptes suspendus</span>
            <UserX className="w-4 h-4 text-destructive" />
          </div>
          <p className="text-2xl font-bold mt-2">{computed.suspended}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-4 rounded-xl border bg-card">
          <h3 className="font-semibold mb-4">Évolution des inscriptions (14 derniers jours)</h3>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={computed.signupSeries} margin={{ top: 5, right: 16, left: -16, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
              <XAxis
                dataKey="date"
                tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'hsl(var(--card))',
                  border: '1px solid hsl(var(--border))',
                }}
              />
              <Bar dataKey="Inscriptions" fill="#3b82f6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="p-4 rounded-xl border bg-card">
          <h3 className="font-semibold mb-4">État des comptes</h3>
          {computed.statusPie.length > 0 ? (
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie
                  data={computed.statusPie}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  label
                >
                  {computed.statusPie.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    border: '1px solid hsl(var(--border))',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[260px] flex items-center justify-center text-sm text-muted-foreground">
              Aucune donnée utilisateur
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
