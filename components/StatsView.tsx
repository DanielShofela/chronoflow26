import React, { useMemo, useState } from 'react';
import {
  addDays,
  eachDayOfInterval,
  eachMonthOfInterval,
  endOfMonth,
  endOfWeek,
  endOfYear,
  format,
  isWithinInterval,
  startOfWeek,
} from 'date-fns';
import { fr } from 'date-fns/locale/fr';
import { motion } from 'framer-motion';
import { ArrowLeft, Flame, Trophy } from 'lucide-react';
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import type { Activity, CompletedSlot } from '../types';
import {
  cn,
  getLocalDateKey,
  isActivityScheduledOnDate,
  parseLocalDateKey,
  resolveActivityForSlot,
} from '../utils';
import { useAppPreferences } from '../contexts/AppPreferencesContext';

interface Interval {
  start: Date;
  end: Date;
}

interface StatsViewProps {
  activities: Activity[];
  completedSlots: CompletedSlot[];
  dailyPlans?: Record<string, Activity[]>;
  selectedDate: Date;
  onBack: () => void;
}

type Period = 'day' | 'week' | 'month' | 'year';

const StatCard = ({ title, value }: { title: string; value: string | number }) => (
  <div className="p-3.5 sm:p-4 rounded-xl border bg-card min-w-0">
    <p className="text-xs sm:text-sm text-muted-foreground truncate">{title}</p>
    <p className="text-xl sm:text-2xl font-bold truncate tabular-nums">{value}</p>
  </div>
);

const NoDataPlaceholder = () => (
  <div className="h-[300px] flex items-center justify-center text-muted-foreground bg-muted/50 rounded-lg">
    Aucune donnée pour cette période
  </div>
);

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 },
  },
};

const itemVariants = {
  hidden: { y: 20, opacity: 0 },
  visible: { y: 0, opacity: 1, transition: { type: 'spring' as const, stiffness: 100 } },
};

export function StatsView({
  activities,
  completedSlots,
  dailyPlans = {},
  selectedDate,
  onBack,
}: StatsViewProps) {
  const [period, setPeriod] = useState<Period>('day');
  const { firstDayOfWeek } = useAppPreferences();

  const stats = useMemo(() => {
    const options = { locale: fr, weekStartsOn: firstDayOfWeek };
    let interval: Interval;
    let periodTitle: string;
    let trendChartType: 'bar' | 'line' = 'bar';
    const todayKey = getLocalDateKey();

    switch (period) {
      case 'week':
        interval = {
          start: startOfWeek(selectedDate, options),
          end: endOfWeek(selectedDate, options),
        };
        periodTitle = `Semaine du ${format(interval.start, 'd MMM', options)} au ${format(interval.end, 'd MMM yyyy', options)}`;
        break;
      case 'month':
        interval = {
          start: new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1),
          end: endOfMonth(selectedDate),
        };
        periodTitle = format(selectedDate, 'MMMM yyyy', options);
        trendChartType = 'line';
        break;
      case 'year':
        interval = {
          start: new Date(selectedDate.getFullYear(), 0, 1),
          end: endOfYear(selectedDate),
        };
        periodTitle = format(selectedDate, 'yyyy', options);
        break;
      case 'day':
      default: {
        const startOfDay = new Date(selectedDate);
        startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date(selectedDate);
        endOfDay.setHours(23, 59, 59, 999);
        interval = { start: startOfDay, end: endOfDay };
        periodTitle = format(selectedDate, 'dd MMMM yyyy', options);
        break;
      }
    }

    const getActivitiesForDay = (day: Date): Activity[] => {
      const dateKey = getLocalDateKey(day);
      if (dateKey < todayKey && dailyPlans[dateKey] !== undefined) {
        return dailyPlans[dateKey];
      }
      return activities.filter((act) => isActivityScheduledOnDate(act, day));
    };

    const resolveSlotOwnerId = (slot: CompletedSlot): string | null => {
      if (slot.activityId) return slot.activityId;
      const slotDate = parseLocalDateKey(slot.date);
      const dayActs = getActivitiesForDay(slotDate);
      const match =
        dayActs.find((a) => a.slots.includes(slot.hour)) ||
        resolveActivityForSlot(activities, slotDate, slot.hour);
      return match ? match.id : null;
    };

    const periodCompletedSlots = completedSlots.filter((slot) => {
      const slotDate = parseLocalDateKey(slot.date);
      return isWithinInterval(slotDate, interval);
    });

    const periodDays = eachDayOfInterval(interval);

    const plannedByActivity: Record<string, number> = {};
    const totalPlanned = periodDays.reduce((total, day) => {
      const plannedActs = getActivitiesForDay(day);
      let dayHours = 0;
      plannedActs.forEach((act) => {
        const count = act.slots?.length || 0;
        plannedByActivity[act.id] = (plannedByActivity[act.id] || 0) + count;
        dayHours += count;
      });
      return total + dayHours;
    }, 0);

    const completedCounts: Record<string, number> = {};
    periodCompletedSlots.forEach((slot) => {
      const ownerId = resolveSlotOwnerId(slot);
      if (ownerId) {
        completedCounts[ownerId] = (completedCounts[ownerId] || 0) + 1;
      }
    });

    const totalCompleted = periodCompletedSlots.length;
    const overallCompletion = totalPlanned > 0 ? Math.round((totalCompleted / totalPlanned) * 100) : 0;

    // Collect metadata for all activities referenced (active + snapshots)
    const activityMetaMap = new Map<string, { id: string; name: string; color: string }>();
    activities.forEach((a) => activityMetaMap.set(a.id, { id: a.id, name: a.name, color: a.color }));
    Object.values(dailyPlans).forEach((planList) => {
      planList.forEach((a) => {
        if (!activityMetaMap.has(a.id)) {
          activityMetaMap.set(a.id, { id: a.id, name: a.name, color: a.color });
        }
      });
    });

    const allRelevantIds = new Set<string>([
      ...activities.filter((a) => !a.isArchived).map((a) => a.id),
      ...Object.keys(plannedByActivity),
      ...Object.keys(completedCounts),
    ]);

    const activityStats = Array.from(allRelevantIds).map((id) => {
      const meta = activityMetaMap.get(id) || { id, name: 'Activité', color: '#6366f1' };
      return {
        id,
        name: meta.name,
        color: meta.color,
        planned: plannedByActivity[id] || 0,
        completed: completedCounts[id] || 0,
      };
    });

    let mostFrequentActivity = 'Aucune';
    if (Object.keys(completedCounts).length > 0) {
      const mostFrequentId = Object.keys(completedCounts).reduce((a, b) =>
        completedCounts[a] > completedCounts[b] ? a : b
      );
      mostFrequentActivity = activityMetaMap.get(mostFrequentId)?.name || 'Aucune';
    }

    const pieData = activityStats
      .filter((stat) => stat.completed > 0)
      .map((stat) => ({ name: stat.name, value: stat.completed, color: stat.color }));
    const barData = activityStats
      .filter((s) => s.planned > 0 || s.completed > 0)
      .map((stat) => ({ name: stat.name, Prévu: stat.planned, Réalisé: stat.completed }));

    let trendData: { name: string; Réalisé: number }[] = [];
    if (period === 'week') {
      trendData = eachDayOfInterval(interval).map((day) => {
        const dk = getLocalDateKey(day);
        return {
          name: format(day, 'eee', options),
          Réalisé: periodCompletedSlots.filter((s) => s.date === dk).length,
        };
      });
    } else if (period === 'month') {
      trendData = eachDayOfInterval(interval).map((day) => {
        const dk = getLocalDateKey(day);
        return {
          name: format(day, 'd'),
          Réalisé: periodCompletedSlots.filter((s) => s.date === dk).length,
        };
      });
    } else if (period === 'year') {
      trendData = eachMonthOfInterval(interval).map((month) => ({
        name: format(month, 'MMM', options),
        Réalisé: periodCompletedSlots.filter((s) => s.date.startsWith(format(month, 'yyyy-MM'))).length,
      }));
    } else {
      trendData = activityStats
        .filter((s) => s.completed > 0)
        .map((s) => ({ name: s.name, Réalisé: s.completed }));
    }

    // Index completed slots by dateKey -> Set of hours
    const completedHoursByDate = new Map<string, Set<number>>();
    const completedHoursByActivityAndDate = new Map<string, Set<number>>();
    completedSlots.forEach((slot) => {
      if (!completedHoursByDate.has(slot.date)) {
        completedHoursByDate.set(slot.date, new Set());
      }
      completedHoursByDate.get(slot.date)!.add(slot.hour);

      const ownerId = resolveSlotOwnerId(slot);
      if (ownerId) {
        const k = `${ownerId}::${slot.date}`;
        if (!completedHoursByActivityAndDate.has(k)) {
          completedHoursByActivityAndDate.set(k, new Set());
        }
        completedHoursByActivityAndDate.get(k)!.add(slot.hour);
      }
    });

    const isActivityCompletedOnDate = (activity: Activity, date: Date): boolean => {
      const dateKey = getLocalDateKey(date);
      const dayActs = getActivitiesForDay(date);
      const effectiveAct = dayActs.find((a) => a.id === activity.id) || activity;
      if (effectiveAct.slots.length === 0) return false;

      const byAct = completedHoursByActivityAndDate.get(`${activity.id}::${dateKey}`);
      const byDay = completedHoursByDate.get(dateKey);
      return effectiveAct.slots.every(
        (h) => (byAct ? byAct.has(h) : false) || (byDay ? byDay.has(h) : false)
      );
    };

    const allCompletedDatesSorted = Array.from(completedHoursByDate.keys())
      .map((d) => parseLocalDateKey(d))
      .sort((a, b) => a.getTime() - b.getTime());

    const streakData = activities
      .filter((act) => !act.isArchived)
      .map((activity) => {
        let currentStreak = 0;
        let dateToCheck = new Date(selectedDate);
        for (let i = 0; i < 365 * 5; i++) {
          const dateKey = getLocalDateKey(dateToCheck);
          const dayActs = getActivitiesForDay(dateToCheck);
          const isPlanned =
            dateKey < todayKey && dailyPlans[dateKey] !== undefined
              ? dayActs.some((a) => a.id === activity.id)
              : isActivityScheduledOnDate(activity, dateToCheck);

          if (isPlanned) {
            if (isActivityCompletedOnDate(activity, dateToCheck)) {
              currentStreak++;
            } else {
              break;
            }
          }
          dateToCheck = addDays(dateToCheck, -1);
        }

        let longestStreak = 0;
        let localCurrentStreak = 0;
        if (allCompletedDatesSorted.length > 0) {
          const allDaysInRange = eachDayOfInterval({
            start: allCompletedDatesSorted[0],
            end: new Date(),
          });
          for (const day of allDaysInRange) {
            const dateKey = getLocalDateKey(day);
            const dayActs = getActivitiesForDay(day);
            const isPlanned =
              dateKey < todayKey && dailyPlans[dateKey] !== undefined
                ? dayActs.some((a) => a.id === activity.id)
                : isActivityScheduledOnDate(activity, day);

            if (isPlanned) {
              if (isActivityCompletedOnDate(activity, day)) {
                localCurrentStreak++;
              } else {
                localCurrentStreak = 0;
              }
            }
            longestStreak = Math.max(longestStreak, localCurrentStreak);
          }
        }

        return { id: activity.id, name: activity.name, current: currentStreak, longest: longestStreak };
      });

    return {
      periodTitle,
      totalPlanned,
      totalCompleted,
      overallCompletion,
      mostFrequentActivity,
      pieData,
      barData,
      trendData,
      trendChartType,
      streakData,
    };
  }, [period, selectedDate, activities, completedSlots, dailyPlans, firstDayOfWeek]);

  if (!stats) return null;
  const hasData = stats.totalCompleted > 0;

  return (
    <motion.div
      className="space-y-4 sm:space-y-6"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
    >
      <div className="flex items-center gap-3">
        <button
          onClick={onBack}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-muted transition-colors -ml-1.5 sm:ml-0"
          aria-label="Retour à l'horloge"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-xl sm:text-2xl font-bold">Statistiques</h2>
      </div>

      <div className="p-1 rounded-xl bg-muted grid grid-cols-4 sm:inline-flex items-center gap-1 w-full sm:w-auto">
        {(['day', 'week', 'month', 'year'] as Period[]).map((p) => (
          <button
            key={p}
            onClick={() => setPeriod(p)}
            className={cn(
              'min-h-[38px] px-2 sm:px-4 py-1.5 text-xs sm:text-sm font-semibold rounded-lg capitalize transition-colors whitespace-nowrap',
              period === p ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:bg-background/50'
            )}
          >
            {p === 'day' ? 'Jour' : p === 'week' ? 'Semaine' : p === 'month' ? 'Mois' : 'Année'}
          </button>
        ))}
      </div>

      <p className="text-sm sm:text-base font-semibold text-muted-foreground">{stats.periodTitle}</p>

      <motion.div variants={containerVariants} initial="hidden" animate="visible">
        <motion.div variants={itemVariants} className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          <StatCard title="Temps prévu" value={`${stats.totalPlanned}h`} />
          <StatCard title="Temps réalisé" value={`${stats.totalCompleted}h`} />
          <StatCard title="Complétion" value={`${stats.overallCompletion}%`} />
          <StatCard title="Activité principale" value={stats.mostFrequentActivity} />
        </motion.div>

        <motion.div variants={itemVariants} className="mt-5 sm:mt-6 grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
          <div className="p-3.5 sm:p-4 rounded-xl border bg-card">
            <h3 className="text-base font-semibold mb-3 sm:mb-4">Répartition du temps réalisé</h3>
            {hasData ? (
              <div className="h-[250px] sm:h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={stats.pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={100}
                    labelLine={false}
                    animationDuration={500}
                    label={({ cx, cy, midAngle, innerRadius, outerRadius, percent }: any) => {
                      const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
                      const x = cx + radius * Math.cos(-midAngle * (Math.PI / 180));
                      const y = cy + radius * Math.sin(-midAngle * (Math.PI / 180));
                      return percent > 0.05 ? (
                        <text
                          x={x}
                          y={y}
                          fill="white"
                          textAnchor="middle"
                          dominantBaseline="central"
                          className="text-xs font-bold"
                        >
                          {`${(percent * 100).toFixed(0)}%`}
                        </text>
                      ) : null;
                    }}
                  >
                    {stats.pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    animationDuration={200}
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                    }}
                    formatter={(value: number) => [`${value}h`, 'Temps réalisé']}
                  />
                  <Legend iconType="square" iconSize={10} wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <NoDataPlaceholder />
            )}
          </div>

          <div className="p-3.5 sm:p-4 rounded-xl border bg-card">
            <h3 className="text-base font-semibold mb-3 sm:mb-4">Performance par activité</h3>
            {hasData ? (
              <div className="h-[250px] sm:h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.barData} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                    unit="h"
                  />
                  <Tooltip
                    animationDuration={200}
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                    }}
                    cursor={{ fill: 'hsl(var(--muted))' }}
                  />
                  <Legend iconType="square" iconSize={10} wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="Prévu" fill="#a1a1aa" radius={[4, 4, 0, 0]} animationDuration={500} />
                  <Bar dataKey="Réalisé" fill="#3b82f6" radius={[4, 4, 0, 0]} animationDuration={500} />
                </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <NoDataPlaceholder />
            )}
          </div>
        </motion.div>

        <motion.div variants={itemVariants} className="mt-4 sm:mt-6 p-3.5 sm:p-4 rounded-xl border bg-card">
          <h3 className="text-base font-semibold mb-3 sm:mb-4">Tendance de complétion</h3>
          {hasData ? (
            <div className="h-[250px] sm:h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
              {stats.trendChartType === 'line' ? (
                <LineChart data={stats.trendData} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                    unit="h"
                    allowDecimals={false}
                  />
                  <Tooltip
                    animationDuration={200}
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="Réalisé"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    dot={{ r: 4, fill: '#3b82f6' }}
                    activeDot={{ r: 6 }}
                    animationDuration={500}
                  />
                </LineChart>
              ) : (
                <BarChart data={stats.trendData} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                    unit="h"
                    allowDecimals={false}
                  />
                  <Tooltip
                    animationDuration={200}
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                    }}
                    cursor={{ fill: 'hsl(var(--muted))' }}
                  />
                  <Bar dataKey="Réalisé" fill="#3b82f6" radius={[4, 4, 0, 0]} animationDuration={500} />
                </BarChart>
              )}
              </ResponsiveContainer>
            </div>
          ) : (
            <NoDataPlaceholder />
          )}
        </motion.div>

        <motion.div variants={itemVariants} className="mt-4 sm:mt-6 p-3.5 sm:p-4 rounded-xl border bg-card">
          <h3 className="text-base font-semibold mb-3 sm:mb-4">Séries d'activités</h3>
          <div className="space-y-2.5 sm:space-y-3">
            {stats.streakData.filter((s) => s.current > 0 || s.longest > 0).length > 0 ? (
              stats.streakData
                .filter((s) => s.current > 0 || s.longest > 0)
                .sort((a, b) => b.current - a.current || b.longest - a.longest)
                .map((streak) => (
                  <div key={streak.id} className="flex items-center justify-between gap-2 p-3 rounded-lg bg-muted/50">
                    <span className="font-medium text-sm sm:text-base truncate min-w-0">{streak.name}</span>
                    <div className="flex items-center gap-3 sm:gap-4 text-xs sm:text-sm shrink-0 tabular-nums">
                      <div className="flex items-center gap-1" title="Série actuelle">
                        <Flame className="w-4 h-4 text-orange-500" />
                        <span className="font-semibold">{streak.current} j</span>
                      </div>
                      <div className="flex items-center gap-1 text-muted-foreground" title="Meilleure série">
                        <Trophy className="w-4 h-4" />
                        <span className="font-semibold">{streak.longest} j</span>
                      </div>
                    </div>
                  </div>
                ))
            ) : (
              <p className="text-center text-sm text-muted-foreground py-4">
                Commencez à compléter des activités pour voir vos séries !
              </p>
            )}
          </div>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}