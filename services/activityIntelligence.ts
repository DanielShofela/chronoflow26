import { addDays, format, getDay } from 'date-fns';
import { fr } from 'date-fns/locale/fr';
import type { Activity } from '../types';
import { predefinedColors } from '../constants';
import {
  formatHourRangeLabel,
  getLocalDateKey,
  isActivityScheduledOnDate,
  parseLocalDateKey,
} from '../utils';

interface AppearanceRule {
  keywords: string[];
  emoji: string;
  preferredColors: string[];
  categoryLabel: string;
}

const APPEARANCE_RULES: AppearanceRule[] = [
  {
    categoryLabel: 'Spiritualité / Prière',
    keywords: [
      'priere',
      'prier',
      'meditation',
      'mediter',
      'culte',
      'louange',
      'coran',
      'bible',
      'spirituel',
      'recueillement',
      'salat',
      'prayer',
    ],
    emoji: '🙏',
    preferredColors: ['#8b5cf6', '#6366f1', '#d946ef'],
  },
  {
    categoryLabel: 'Travail',
    keywords: [
      'travail',
      'travailler',
      'boulot',
      'bureau',
      'code',
      'coder',
      'dev',
      'developpement',
      'programmation',
      'reunion',
      'meeting',
      'projet',
      'client',
      'tache',
      'work',
      'job',
      'email',
    ],
    emoji: '💻',
    preferredColors: ['#3b82f6', '#6366f1', '#06b6d4'],
  },
  {
    categoryLabel: 'Sport & Santé physique',
    keywords: [
      'sport',
      'fitness',
      'muscu',
      'musculation',
      'gym',
      'course',
      'courir',
      'running',
      'yoga',
      'velo',
      'cyclisme',
      'foot',
      'football',
      'basket',
      'natation',
      'nager',
      'marche',
      'entrainement',
      'cardio',
      'workout',
    ],
    emoji: '🏋️',
    preferredColors: ['#f97316', '#ef4444', '#10b981'],
  },
  {
    categoryLabel: 'Lecture',
    keywords: ['lecture', 'lire', 'livre', 'roman', 'bouquin', 'article', 'read', 'reading'],
    emoji: '📖',
    preferredColors: ['#10b981', '#06b6d4', '#8b5cf6'],
  },
  {
    categoryLabel: 'Sommeil & Repos',
    keywords: ['sommeil', 'dormir', 'dodo', 'sieste', 'repos', 'nuit', 'coucher', 'sleep', 'nap'],
    emoji: '😴',
    preferredColors: ['#64748b', '#6366f1', '#8b5cf6'],
  },
  {
    categoryLabel: 'Repas & Cuisine',
    keywords: [
      'repas',
      'manger',
      'dejeuner',
      'diner',
      'souper',
      'petit-dejeuner',
      'cuisine',
      'cuisiner',
      'cafe',
      'gouter',
      'breakfast',
      'lunch',
      'dinner',
      'eat',
    ],
    emoji: '🍽️',
    preferredColors: ['#f59e0b', '#84cc16', '#f97316'],
  },
  {
    categoryLabel: 'Études & Révisions',
    keywords: [
      'etude',
      'etudier',
      'etudes',
      'revision',
      'reviser',
      'cours',
      'apprendre',
      'apprentissage',
      'ecole',
      'universite',
      'fac',
      'devoir',
      'examen',
      'formation',
      'langue',
      'study',
    ],
    emoji: '📚',
    preferredColors: ['#3b82f6', '#06b6d4', '#8b5cf6'],
  },
  {
    categoryLabel: 'Transport & Déplacements',
    keywords: [
      'transport',
      'trajet',
      'voiture',
      'bus',
      'train',
      'metro',
      'tram',
      'conduire',
      'route',
      'deplacement',
      'voyage',
      'commute',
    ],
    emoji: '🚗',
    preferredColors: ['#64748b', '#06b6d4', '#f59e0b'],
  },
  {
    categoryLabel: 'Musique',
    keywords: ['musique', 'piano', 'guitare', 'chant', 'chanter', 'instrument', 'solfege', 'music'],
    emoji: '🎵',
    preferredColors: ['#ec4899', '#d946ef', '#8b5cf6'],
  },
  {
    categoryLabel: 'Maison & Ménage',
    keywords: ['menage', 'rangement', 'ranger', 'nettoyage', 'nettoyer', 'lessive', 'vaisselle', 'maison'],
    emoji: '🧹',
    preferredColors: ['#06b6d4', '#84cc16', '#10b981'],
  },
  {
    categoryLabel: 'Famille & Proches',
    keywords: ['famille', 'enfant', 'enfants', 'parents', 'amis', 'appel', 'telephone', 'visite'],
    emoji: '👨‍👩‍👧',
    preferredColors: ['#ec4899', '#f59e0b', '#ef4444'],
  },
  {
    categoryLabel: 'Création & Art',
    keywords: ['dessin', 'dessiner', 'peinture', 'photo', 'video', 'ecriture', 'ecrire', 'art', 'design'],
    emoji: '🎨',
    preferredColors: ['#d946ef', '#ec4899', '#f97316'],
  },
  {
    categoryLabel: 'Santé & Soins',
    keywords: ['sante', 'medecin', 'docteur', 'rdv', 'soin', 'hydratation', 'eau', 'therapie'],
    emoji: '🩺',
    preferredColors: ['#10b981', '#ef4444', '#06b6d4'],
  },
  {
    categoryLabel: 'Courses & Achats',
    keywords: ['courses', 'shopping', 'supermarche', 'marche', 'achat', 'achats'],
    emoji: '🛒',
    preferredColors: ['#84cc16', '#10b981', '#f59e0b'],
  },
  {
    categoryLabel: 'Finance & Administratif',
    keywords: ['finance', 'budget', 'banque', 'comptabilite', 'facture', 'administratif', 'papiers'],
    emoji: '💼',
    preferredColors: ['#64748b', '#3b82f6', '#10b981'],
  },
  {
    categoryLabel: 'Jeux & Détente',
    keywords: ['jeu', 'jeux', 'gaming', 'film', 'serie', 'cinema', 'detente', 'pause', 'relax'],
    emoji: '🎮',
    preferredColors: ['#8b5cf6', '#ec4899', '#06b6d4'],
  },
  {
    categoryLabel: 'Jardin & Nature',
    keywords: ['jardin', 'jardinage', 'plante', 'plantes', 'nature', 'promenade', 'balade'],
    emoji: '🌱',
    preferredColors: ['#84cc16', '#10b981', '#f59e0b'],
  },
];

export const QUICK_EMOJIS = ['💡', '🙏', '💻', '🏋️', '📖', '😴', '🍽️', '📚', '🚗', '🎵', '🎨', '🌱'];

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function getColorUsageMap(
  activities: Activity[],
  excludeActivityId?: string
): Map<string, Activity[]> {
  const map = new Map<string, Activity[]>();
  activities.forEach((act) => {
    if (act.isArchived || act.id === excludeActivityId) return;
    const key = act.color.toLowerCase();
    const list = map.get(key) || [];
    list.push(act);
    map.set(key, list);
  });
  return map;
}

export function pickDistinctColor(
  name: string,
  preferredColors: string[],
  existingActivities: Activity[],
  excludeActivityId?: string
): string {
  const usageMap = getColorUsageMap(existingActivities, excludeActivityId);
  const countFor = (hex: string) => usageMap.get(hex.toLowerCase())?.length ?? 0;

  // 1. Prefer an unused color from the category's preferred palette
  for (const hex of preferredColors) {
    if (countFor(hex) === 0) return hex;
  }

  // 2. Otherwise pick an unused color from predefinedColors, seeded by name hash so consecutive activities vary
  const seed = hashString(normalizeText(name) || 'chronoflow') % predefinedColors.length;
  for (let offset = 0; offset < predefinedColors.length; offset++) {
    const candidate = predefinedColors[(seed + offset) % predefinedColors.length];
    if (countFor(candidate) === 0) return candidate;
  }

  // 3. If all colors are in use, pick the least-used color (preferring category match on ties)
  const orderedCandidates = Array.from(
    new Set([
      ...preferredColors,
      ...predefinedColors.map((_, idx) => predefinedColors[(seed + idx) % predefinedColors.length]),
    ])
  );
  let best = orderedCandidates[0];
  let bestCount = countFor(best);
  for (const hex of orderedCandidates) {
    const c = countFor(hex);
    if (c < bestCount) {
      best = hex;
      bestCount = c;
    }
  }
  return best;
}

export interface AppearanceSuggestion {
  emoji: string;
  color: string;
  matchedCategory: string | null;
}

export function suggestActivityAppearance(
  rawName: string,
  existingActivities: Activity[],
  excludeActivityId?: string
): AppearanceSuggestion {
  const normalized = normalizeText(rawName);
  if (!normalized) {
    return {
      emoji: '💡',
      color: pickDistinctColor('', predefinedColors, existingActivities, excludeActivityId),
      matchedCategory: null,
    };
  }

  const tokens = normalized.split(/[^a-z0-9]+/).filter(Boolean);

  let matchedRule: AppearanceRule | null = null;
  let bestScore = 0;

  for (const rule of APPEARANCE_RULES) {
    let score = 0;
    for (const kw of rule.keywords) {
      if (tokens.includes(kw)) {
        score += 10;
      } else if (tokens.some((t) => t.length >= 4 && (t.startsWith(kw) || kw.startsWith(t)))) {
        score += 6;
      } else if (normalized.includes(kw) && kw.length >= 4) {
        score += 4;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      matchedRule = rule;
    }
  }

  const emoji = matchedRule ? matchedRule.emoji : '✨';
  const preferred = matchedRule ? matchedRule.preferredColors : predefinedColors;
  const color = pickDistinctColor(rawName, preferred, existingActivities, excludeActivityId);

  return {
    emoji,
    color,
    matchedCategory: matchedRule ? matchedRule.categoryLabel : null,
  };
}

// --- Date-Aware Conflict Detection & Slot Occupancy ---

export interface DateOccupancyEntry {
  date: Date;
  dateKey: string;
  activities: Activity[];
}

export interface HourOccupancy {
  hour: number;
  totalDatesCount: number;
  occupiedEntries: DateOccupancyEntry[];
  availableDates: { date: Date; dateKey: string }[];
  state: 'free' | 'partial' | 'full';
  primaryActivity: Activity | null;
  uniqueOccupyingActivities: Activity[];
}

export interface SlotConflictDetail {
  hour: number;
  hourLabel: string;
  isFullyOccupied: boolean;
  conflicts: {
    date: Date;
    dateKey: string;
    dateLabel: string;
    activities: Activity[];
  }[];
  availableDates: {
    date: Date;
    dateKey: string;
    shortLabel: string;
  }[];
}

export interface ConflictAnalysis {
  status: 'empty' | 'clear' | 'partial' | 'full';
  evaluatedDates: Date[];
  hourMap: Record<number, HourOccupancy>;
  slotBreakdowns: SlotConflictDetail[];
}

export function formatHourRange(hour: number, timeFormat: '24h' | '12h' = '24h'): string {
  return formatHourRangeLabel(hour, timeFormat);
}

export function analyzeScheduleAvailability(params: {
  activities: Activity[];
  currentActivityId?: string;
  isRecurring: boolean;
  days: number[];
  specificDate: string;
  selectedSlots: number[];
  referenceToday?: Date;
  timeFormat?: '24h' | '12h';
}): ConflictAnalysis {
  const {
    activities,
    currentActivityId,
    isRecurring,
    days,
    specificDate,
    selectedSlots,
    referenceToday,
    timeFormat = '24h',
  } = params;

  const baseToday = referenceToday ? new Date(referenceToday) : new Date();
  baseToday.setHours(0, 0, 0, 0);

  const otherActivities = activities.filter(
    (a) => !a.isArchived && a.id !== currentActivityId
  );

  // Build exact target dates to evaluate
  const dateMap = new Map<string, Date>();

  if (!isRecurring) {
    if (specificDate) {
      const parsed = parseLocalDateKey(specificDate);
      dateMap.set(getLocalDateKey(parsed), parsed);
    }
  } else if (days.length > 0) {
    // 7-day cycle gives 1 exact upcoming date per selected day of the week
    for (let offset = 0; offset < 7; offset++) {
      const candidate = addDays(baseToday, offset);
      if (days.includes(getDay(candidate))) {
        dateMap.set(getLocalDateKey(candidate), candidate);
      }
    }

    // Also include upcoming single-date activities (next 30 days) that land on selected weekdays
    for (let offset = 7; offset < 30; offset++) {
      const candidate = addDays(baseToday, offset);
      if (!days.includes(getDay(candidate))) continue;
      const key = getLocalDateKey(candidate);
      const hasSingleDateConflict = otherActivities.some(
        (a) => (a.isRecurring ?? true) === false && a.specificDate === key
      );
      if (hasSingleDateConflict) {
        dateMap.set(key, candidate);
      }
    }
  }

  const evaluatedDates = Array.from(dateMap.values()).sort(
    (a, b) => a.getTime() - b.getTime()
  );

  const hourMap: Record<number, HourOccupancy> = {};

  for (let hour = 0; hour < 24; hour++) {
    const occupiedEntries: DateOccupancyEntry[] = [];
    const availableDates: { date: Date; dateKey: string }[] = [];
    const activityFrequency = new Map<string, { activity: Activity; count: number }>();

    evaluatedDates.forEach((date) => {
      const dateKey = getLocalDateKey(date);
      const occupying = otherActivities.filter(
        (act) => act.slots.includes(hour) && isActivityScheduledOnDate(act, date)
      );

      if (occupying.length > 0) {
        occupiedEntries.push({ date, dateKey, activities: occupying });
        occupying.forEach((act) => {
          const prev = activityFrequency.get(act.id);
          activityFrequency.set(act.id, {
            activity: act,
            count: (prev?.count || 0) + 1,
          });
        });
      } else {
        availableDates.push({ date, dateKey });
      }
    });

    const totalDatesCount = evaluatedDates.length;
    let state: 'free' | 'partial' | 'full' = 'free';
    if (totalDatesCount > 0 && occupiedEntries.length > 0) {
      state = availableDates.length === 0 ? 'full' : 'partial';
    }

    const sortedUnique = Array.from(activityFrequency.values())
      .sort((a, b) => b.count - a.count)
      .map((item) => item.activity);

    hourMap[hour] = {
      hour,
      totalDatesCount,
      occupiedEntries,
      availableDates,
      state,
      primaryActivity: sortedUnique[0] || null,
      uniqueOccupyingActivities: sortedUnique,
    };
  }

  if (selectedSlots.length === 0 || evaluatedDates.length === 0) {
    return {
      status: 'empty',
      evaluatedDates,
      hourMap,
      slotBreakdowns: [],
    };
  }

  const sortedSelectedSlots = [...selectedSlots].sort((a, b) => a - b);
  const slotBreakdowns: SlotConflictDetail[] = [];

  sortedSelectedSlots.forEach((hour) => {
    const occ = hourMap[hour];
    if (occ && occ.occupiedEntries.length > 0) {
      slotBreakdowns.push({
        hour,
        hourLabel: formatHourRange(hour, timeFormat),
        isFullyOccupied: occ.state === 'full',
        conflicts: occ.occupiedEntries.map((entry) => ({
          date: entry.date,
          dateKey: entry.dateKey,
          dateLabel: format(entry.date, 'EEEE d MMMM', { locale: fr }),
          activities: entry.activities,
        })),
        availableDates: occ.availableDates.map((d) => ({
          date: d.date,
          dateKey: d.dateKey,
          shortLabel: format(d.date, 'd MMMM', { locale: fr }),
        })),
      });
    }
  });

  let status: ConflictAnalysis['status'] = 'clear';
  if (slotBreakdowns.length > 0) {
    const allSelectedFull = sortedSelectedSlots.every(
      (hour) => hourMap[hour]?.state === 'full'
    );
    status = allSelectedFull ? 'full' : 'partial';
  }

  return {
    status,
    evaluatedDates,
    hourMap,
    slotBreakdowns,
  };
}
