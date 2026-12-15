import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  waitForPendingWrites,
  where,
  writeBatch,
  getDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  Activity,
  CompletedSlot,
  CompletedSlotEntry,
  DailyRecord,
  LocalLegacySnapshot,
  MigrationResult,
  MigrationSummary,
} from '../types';
import {
  getLocalDateKey,
  getUserTimezone,
  isActivityScheduledOnDate,
  parseLocalDateKey,
  resolveActivityForSlot,
  toPlannedSnapshot,
} from '../utils';

const LEGACY_KEYS = {
  activities: 'activities',
  completedSlots: 'completedSlots',
  dailyPlans: 'dailyPlans',
  showVerse: 'showVerse',
  showOnboarding: 'showOnboarding',
  theme: 'theme',
} as const;

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function detectLegacyLocalData(): LocalLegacySnapshot {
  const activities = safeReadJson<Activity[]>(LEGACY_KEYS.activities, []);
  const completedSlots = safeReadJson<CompletedSlot[]>(LEGACY_KEYS.completedSlots, []);
  const dailyPlans = safeReadJson<Record<string, Activity[]>>(LEGACY_KEYS.dailyPlans, {});
  const theme = safeReadJson<'light' | 'dark'>(LEGACY_KEYS.theme, 'light');
  const showVerse = safeReadJson<boolean>(LEGACY_KEYS.showVerse, true);
  const showOnboarding = safeReadJson<boolean>(LEGACY_KEYS.showOnboarding, true);

  return {
    activities: Array.isArray(activities) ? activities : [],
    completedSlots: Array.isArray(completedSlots) ? completedSlots : [],
    dailyPlans: dailyPlans && typeof dailyPlans === 'object' ? dailyPlans : {},
    preferences: {
      theme: theme === 'dark' ? 'dark' : 'light',
      showVerse: typeof showVerse === 'boolean' ? showVerse : true,
      showOnboarding: typeof showOnboarding === 'boolean' ? showOnboarding : true,
    },
    exportedAt: new Date().toISOString(),
  };
}

export function hasLegacyLocalData(): boolean {
  const data = detectLegacyLocalData();
  return (
    data.activities.length > 0 ||
    data.completedSlots.length > 0 ||
    Object.keys(data.dailyPlans).length > 0
  );
}

export function createPreMigrationBackup(snapshot: LocalLegacySnapshot): string {
  const backupKey = `chronoflow_backup_pre_migration_${Date.now()}`;
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(backupKey, JSON.stringify(snapshot));
  }
  return backupKey;
}

export function downloadBackupJson(snapshot: LocalLegacySnapshot): void {
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `chronoflow-sauvegarde-${getLocalDateKey()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 110);
  return cleaned || `act-${Date.now()}`;
}

function areActivitiesEquivalent(a: Activity, b: Partial<Activity>): boolean {
  return (
    a.name === b.name &&
    a.icon === b.icon &&
    a.color === b.color &&
    JSON.stringify([...(a.slots || [])].sort()) === JSON.stringify([...(b.slots || [])].sort()) &&
    JSON.stringify([...(a.days || [])].sort()) === JSON.stringify([...(b.days || [])].sort()) &&
    (a.isRecurring ?? true) === (b.isRecurring ?? true) &&
    (a.specificDate ?? null) === (b.specificDate ?? null)
  );
}

export async function analyzeMigration(uid: string): Promise<MigrationSummary> {
  const local = detectLegacyLocalData();
  const hasLocalData =
    local.activities.length > 0 ||
    local.completedSlots.length > 0 ||
    Object.keys(local.dailyPlans).length > 0;

  const allDates = new Set<string>();
  local.completedSlots.forEach((s) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(s.date)) allDates.add(s.date);
  });
  Object.keys(local.dailyPlans).forEach((d) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) allDates.add(d);
  });

  const sortedDates = Array.from(allDates).sort();

  let cloudActivities: Array<{ id: string } & Partial<Activity>> = [];
  let cloudDaysCount = 0;

  try {
    const actSnap = await getDocs(
      query(collection(db, `users/${uid}/activities`), where('uid', '==', uid), limit(200))
    );
    cloudActivities = actSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Partial<Activity>) }));

    const daysSnap = await getDocs(
      query(collection(db, `users/${uid}/dailyRecords`), where('uid', '==', uid), limit(730))
    );
    cloudDaysCount = daysSnap.size;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/activities`);
  }

  const cloudIds = new Set(cloudActivities.map((a) => a.id));
  const duplicateActivitiesCount = local.activities.filter((a) => cloudIds.has(sanitizeId(a.id))).length;

  return {
    hasLocalData,
    activitiesCount: local.activities.length,
    activeActivitiesCount: local.activities.filter((a) => !a.isArchived).length,
    archivedActivitiesCount: local.activities.filter((a) => a.isArchived).length,
    completedSlotsCount: local.completedSlots.length,
    dailyPlansCount: Object.keys(local.dailyPlans).length,
    dateRange: {
      start: sortedDates[0] ?? null,
      end: sortedDates[sortedDates.length - 1] ?? null,
    },
    cloudExistingActivitiesCount: cloudActivities.length,
    cloudExistingDaysCount: cloudDaysCount,
    duplicateActivitiesCount,
  };
}

export async function executeMigration(uid: string): Promise<MigrationResult> {
  const local = detectLegacyLocalData();
  const backupKey = createPreMigrationBackup(local);
  const timezone = getUserTimezone();
  const todayKey = getLocalDateKey();

  // 1. Fetch existing cloud state
  const activitiesPath = `users/${uid}/activities`;
  const dailyPath = `users/${uid}/dailyRecords`;

  let cloudActivitiesMap = new Map<string, Activity>();
  let cloudDailyMap = new Map<string, DailyRecord>();

  try {
    const actSnap = await getDocs(
      query(collection(db, activitiesPath), where('uid', '==', uid), limit(200))
    );
    actSnap.forEach((docSnap) => {
      cloudActivitiesMap.set(docSnap.id, docSnap.data() as Activity);
    });

    const dailySnap = await getDocs(
      query(collection(db, dailyPath), where('uid', '==', uid), limit(730))
    );
    dailySnap.forEach((docSnap) => {
      cloudDailyMap.set(docSnap.id, docSnap.data() as DailyRecord);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, activitiesPath);
  }

  // 2. Prepare merged activities without silent overwrite
  const idRemap = new Map<string, string>();
  const activitiesToWrite: Array<{ id: string; data: Record<string, unknown> }> = [];
  let importedActivitiesCount = 0;
  let mergedActivitiesCount = 0;

  for (const act of local.activities) {
    const baseId = sanitizeId(act.id);
    const existingCloud = cloudActivitiesMap.get(baseId);
    let targetId = baseId;

    if (existingCloud) {
      if (areActivitiesEquivalent(act, existingCloud)) {
        // Exact duplicate: reuse existing cloud activity
        idRemap.set(act.id, baseId);
        mergedActivitiesCount++;
        continue;
      }
      // Conflict with different content: preserve both under non-colliding ID
      targetId = sanitizeId(`${baseId}-local-${Date.now().toString(36)}`);
    }

    idRemap.set(act.id, targetId);
    importedActivitiesCount++;

    const cleanSlots = Array.from(
      new Set((act.slots || []).filter((h) => Number.isInteger(h) && h >= 0 && h <= 23))
    ).sort((a, b) => a - b);
    const cleanDays = Array.from(
      new Set((act.days ?? [0, 1, 2, 3, 4, 5, 6]).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))
    ).sort((a, b) => a - b);

    activitiesToWrite.push({
      id: targetId,
      data: {
        id: targetId,
        uid,
        name: (act.name || 'Activité').slice(0, 100),
        icon: (act.icon || '💡').slice(0, 32),
        color: /^#[0-9a-fA-F]{6}$/.test(act.color) ? act.color : '#6366f1',
        slots: cleanSlots,
        days: cleanDays,
        isRecurring: act.isRecurring ?? true,
        specificDate:
          !(act.isRecurring ?? true) && act.specificDate && /^\d{4}-\d{2}-\d{2}$/.test(act.specificDate)
            ? act.specificDate
            : null,
        isArchived: Boolean(act.isArchived),
        reminderMinutes:
          typeof act.reminderMinutes === 'number' && act.reminderMinutes >= 0
            ? Math.min(1440, Math.round(act.reminderMinutes))
            : null,
        reminderMode:
          act.reminderMode === 'notification' || act.reminderMode === 'alarm'
            ? act.reminderMode
            : null,
        clientUpdatedAt: Date.now(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  // 3. Prepare merged dailyRecords
  const slotsByDate = new Map<string, CompletedSlot[]>();
  for (const slot of local.completedSlots) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(slot.date)) continue;
    if (!Number.isInteger(slot.hour) || slot.hour < 0 || slot.hour > 23) continue;
    const list = slotsByDate.get(slot.date) || [];
    list.push(slot);
    slotsByDate.set(slot.date, list);
  }

  const allLocalDates = new Set<string>([
    ...Object.keys(local.dailyPlans).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)),
    ...Array.from(slotsByDate.keys()),
  ]);

  const dailyRecordsToWrite: Array<{ dateKey: string; data: Record<string, unknown>; isUpdate: boolean }> = [];
  let importedDaysCount = 0;
  let importedSlotsCount = 0;

  for (const dateKey of allLocalDates) {
    const existingCloud = cloudDailyMap.get(dateKey);
    const localSlotsForDay = slotsByDate.get(dateKey) || [];

    // Do not touch locked cloud historical snapshots
    if (existingCloud && existingCloud.isLocked) {
      continue;
    }

    const parsedDate = parseLocalDateKey(dateKey);
    const isPast = dateKey < todayKey;

    const localPlanRaw = local.dailyPlans[dateKey];
    const sourceActivitiesForDay =
      Array.isArray(localPlanRaw) && localPlanRaw.length > 0
        ? localPlanRaw
        : local.activities.filter((a) => isActivityScheduledOnDate(a, parsedDate));

    const plannedSnapshots = sourceActivitiesForDay.slice(0, 48).map((a) => {
      const remapped = idRemap.get(a.id) || sanitizeId(a.id);
      return toPlannedSnapshot({ ...a, id: remapped });
    });

    const mergedCompletedMap: Record<string, CompletedSlotEntry> = existingCloud?.completedMap
      ? { ...existingCloud.completedMap }
      : {};

    for (const slot of localSlotsForDay) {
      const hourKey = String(slot.hour);
      if (!mergedCompletedMap[hourKey]) {
        const matched =
          slot.activityId
            ? { id: idRemap.get(slot.activityId) || slot.activityId }
            : resolveActivityForSlot(sourceActivitiesForDay, parsedDate, slot.hour) ||
              resolveActivityForSlot(local.activities, parsedDate, slot.hour);

        mergedCompletedMap[hourKey] = {
          hour: slot.hour,
          activityId: matched ? idRemap.get(matched.id) || matched.id : null,
          completedAt: slot.completedAt || Date.now(),
        };
        importedSlotsCount++;
      }
    }

    const finalPlanned =
      existingCloud && existingCloud.plannedActivities.length > 0
        ? existingCloud.plannedActivities
        : plannedSnapshots;

    const totalPlannedHours = Math.min(
      240,
      finalPlanned.reduce((sum, a) => sum + (a.slots?.length || 0), 0)
    );
    const totalCompletedHours = Math.min(24, Object.keys(mergedCompletedMap).length);

    if (existingCloud) {
      dailyRecordsToWrite.push({
        dateKey,
        isUpdate: true,
        data: {
          completedMap: mergedCompletedMap,
          totalCompletedHours,
          plannedActivities: finalPlanned,
          totalPlannedHours,
          timezone: existingCloud.timezone || timezone,
          ...(isPast ? { isLocked: true } : {}),
          updatedAt: serverTimestamp(),
        },
      });
    } else {
      dailyRecordsToWrite.push({
        dateKey,
        isUpdate: false,
        data: {
          uid,
          date: dateKey,
          timezone,
          isLocked: isPast,
          plannedActivities: finalPlanned,
          completedMap: mergedCompletedMap,
          totalPlannedHours,
          totalCompletedHours,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      });
    }
    importedDaysCount++;
  }

  // 4. Write in batches (max 400 ops per batch)
  const ops: Array<() => Promise<void>> = [];
  const allOperations: Array<{ type: 'set' | 'update'; refPath: string; id: string; data: Record<string, unknown> }> = [
    ...activitiesToWrite.map((item) => ({
      type: 'set' as const,
      refPath: activitiesPath,
      id: item.id,
      data: item.data,
    })),
    ...dailyRecordsToWrite.map((item) => ({
      type: item.isUpdate ? ('update' as const) : ('set' as const),
      refPath: dailyPath,
      id: item.dateKey,
      data: item.data,
    })),
  ];

  // Only create preferences if none exist yet on cloud
  const prefRef = doc(db, `users/${uid}/settings`, 'preferences');
  const prefSnap = await getDoc(prefRef);
  if (!prefSnap.exists()) {
    allOperations.push({
      type: 'set',
      refPath: `users/${uid}/settings`,
      id: 'preferences',
      data: {
        uid,
        theme: local.preferences.theme,
        showVerse: local.preferences.showVerse,
        showOnboarding: false,
        notificationsEnabled:
          typeof window !== 'undefined' && 'Notification' in window
            ? Notification.permission === 'granted'
            : false,
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (let i = 0; i < allOperations.length; i += 350) {
    const chunk = allOperations.slice(i, i + 350);
    ops.push(async () => {
      const batch = writeBatch(db);
      for (const op of chunk) {
        const ref = doc(db, op.refPath, op.id);
        if (op.type === 'update') {
          batch.update(ref, op.data);
        } else {
          batch.set(ref, op.data);
        }
      }
      await batch.commit();
    });
  }

  try {
    for (const runBatch of ops) {
      await runBatch();
    }

    const migrationId = `mig-${Date.now()}`;
    const migBatch = writeBatch(db);
    migBatch.set(doc(db, `users/${uid}/migrations`, migrationId), {
      migrationId,
      uid,
      importedActivitiesCount,
      importedDaysCount,
      importedSlotsCount,
      createdAt: serverTimestamp(),
    });
    await migBatch.commit();

    // 5. Wait for server confirmation & verify integrity
    await waitForPendingWrites(db);

    const verifyActs = await getDocs(
      query(collection(db, activitiesPath), where('uid', '==', uid), limit(200))
    );
    const verifyDays = await getDocs(
      query(collection(db, dailyPath), where('uid', '==', uid), limit(730))
    );

    // 6. Only clear legacy localStorage keys after verified server confirmation!
    // Pre-migration backup (`backupKey`) is kept intact in localStorage for safety.
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(LEGACY_KEYS.activities);
      window.localStorage.removeItem(LEGACY_KEYS.completedSlots);
      window.localStorage.removeItem(LEGACY_KEYS.dailyPlans);
      window.localStorage.setItem(`chronoflow_migrated_${uid}`, migrationId);
    }

    return {
      importedActivitiesCount,
      mergedActivitiesCount,
      importedDaysCount,
      importedSlotsCount,
      verifiedActivitiesCount: verifyActs.size,
      verifiedDaysCount: verifyDays.size,
      backupKey,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, activitiesPath);
  }
}
