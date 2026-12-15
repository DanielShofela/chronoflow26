import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  getDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { useLocalStorage } from './useLocalStorage';
import { defaultActivities } from '../constants';
import { sampleCompletedSlots } from '../data/sample-completed-slots';
import type {
  Activity,
  CompletedSlot,
  CompletedSlotEntry,
  DailyRecord,
  DeletedActivityEntry,
  DeviceInfo,
  SyncStatus,
  UserPreferences,
} from '../types';
import {
  getDeviceLabel,
  getLocalDateKey,
  getOrCreateDeviceId,
  getUserTimezone,
  isActivityScheduledOnDate,
  parseLocalDateKey,
  resolveActivityForSlot,
  toPlannedSnapshot,
} from '../utils';
import { sanitizeId } from '../services/migrationService';

export function useChronoData() {
  const { user, authReady, isCloudReady } = useAuth();

  // --- Guest / Local Storage State ---
  const [localActivities, setLocalActivities] = useLocalStorage<Activity[]>('activities', defaultActivities);
  const [localCompletedSlots, setLocalCompletedSlots] = useLocalStorage<CompletedSlot[]>(
    'completedSlots',
    sampleCompletedSlots
  );
  const [localDailyPlans, setLocalDailyPlans] = useLocalStorage<{ [date: string]: Activity[] }>(
    'dailyPlans',
    {}
  );
  const [localShowVerse, setLocalShowVerse] = useLocalStorage<boolean>('showVerse', true);
  const [localShowOnboarding, setLocalShowOnboarding] = useLocalStorage<boolean>('showOnboarding', true);
  const [localNotificationsEnabled, setLocalNotificationsEnabled] = useLocalStorage<boolean>(
    'notificationsEnabled',
    true
  );

  // --- Cloud State ---
  const [cloudActivities, setCloudActivities] = useState<Activity[]>([]);
  const [cloudDailyRecords, setCloudDailyRecords] = useState<Record<string, DailyRecord>>({});
  const [cloudPreferences, setCloudPreferences] = useState<UserPreferences | null>(null);
  const [cloudTimezone, setCloudTimezone] = useState<string | null>(null);
  const [cloudDevices, setCloudDevices] = useState<DeviceInfo[]>([]);

  const currentDeviceId = useMemo(() => getOrCreateDeviceId(), []);
  const trashScope = isCloudReady && user ? user.uid : 'guest';
  const trashStorageKey = `chronoflow_trash_${trashScope}`;

  const [deletedActivities, setDeletedActivities] = useState<DeletedActivityEntry[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(trashStorageKey);
      const parsed = raw ? (JSON.parse(raw) as DeletedActivityEntry[]) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(trashStorageKey);
      const parsed = raw ? (JSON.parse(raw) as DeletedActivityEntry[]) : [];
      setDeletedActivities(Array.isArray(parsed) ? parsed : []);
    } catch {
      setDeletedActivities([]);
    }
  }, [trashStorageKey]);

  const persistTrash = useCallback(
    (updater: (prev: DeletedActivityEntry[]) => DeletedActivityEntry[]) => {
      setDeletedActivities((prev) => {
        const next = updater(prev);
        if (typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(trashStorageKey, JSON.stringify(next));
          } catch {
            // Ignore storage quota errors
          }
        }
        return next;
      });
    },
    [trashStorageKey]
  );

  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [hasPendingWrites, setHasPendingWrites] = useState(false);
  const [isFromCache, setIsFromCache] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const initializedUidRef = useRef<string | null>(null);

  // Track browser connectivity
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Legacy migration of local activity schema
  useEffect(() => {
    if (
      localActivities.length > 0 &&
      localActivities.some((a) => a.days === undefined || typeof a.isRecurring === 'undefined')
    ) {
      setLocalActivities((prev) =>
        prev.map((a) => ({
          ...a,
          days: a.days ?? [0, 1, 2, 3, 4, 5, 6],
          isRecurring: a.isRecurring ?? true,
        }))
      );
    }
  }, [localActivities, setLocalActivities]);

  // Bootstrap profile/preferences/device once per authenticated verified user
  useEffect(() => {
    if (!authReady || !isCloudReady || !user) {
      setCloudActivities([]);
      setCloudDailyRecords({});
      setCloudPreferences(null);
      setCloudDevices([]);
      setHasPendingWrites(false);
      setIsFromCache(false);
      setSyncError(null);
      initializedUidRef.current = null;
      return;
    }

    const uid = user.uid;
    if (initializedUidRef.current !== uid) {
      initializedUidRef.current = uid;
      const bootstrapUserDocs = async () => {
        try {
          const profileRef = doc(db, `users/${uid}/profile`, 'main');
          const profileSnap = await getDoc(profileRef);
          if (!profileSnap.exists()) {
            const detectedTz = getUserTimezone();
            await setDoc(profileRef, {
              uid,
              email: user.email ?? null,
              displayName: (user.displayName || user.email?.split('@')[0] || 'Utilisateur').slice(0, 80),
              timezone: detectedTz,
              schemaVersion: 2,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            setCloudTimezone(detectedTz);
          } else {
            const pData = profileSnap.data();
            if (typeof pData.timezone === 'string' && pData.timezone) {
              setCloudTimezone(pData.timezone);
            }
          }

          const prefRef = doc(db, `users/${uid}/settings`, 'preferences');
          const prefSnap = await getDoc(prefRef);
          if (!prefSnap.exists()) {
            await setDoc(prefRef, {
              uid,
              theme: window.document.documentElement.classList.contains('dark') ? 'dark' : 'light',
              showVerse: true,
              showOnboarding: false,
              notificationsEnabled:
                typeof window !== 'undefined' && 'Notification' in window
                  ? Notification.permission === 'granted'
                  : false,
              updatedAt: serverTimestamp(),
            });
          }

          const deviceId = getOrCreateDeviceId();
          const deviceRef = doc(db, `users/${uid}/devices`, deviceId);
          await setDoc(
            deviceRef,
            {
              deviceId,
              uid,
              label: getDeviceLabel(),
              isStandalonePwa: window.matchMedia('(display-mode: standalone)').matches,
              lastSeenAt: serverTimestamp(),
            },
            { merge: false }
          );

          // Sync minimal administrative directory entry (no private habit data)
          const dirRef = doc(db, 'userDirectory', uid);
          const dirSnap = await getDoc(dirRef);
          const nowMs = Date.now();
          const safeDisplayName = (
            user.displayName ||
            user.email?.split('@')[0] ||
            'Utilisateur'
          ).slice(0, 80);
          if (!dirSnap.exists()) {
            await setDoc(dirRef, {
              uid,
              email: user.email ? user.email.slice(0, 254) : null,
              displayName: safeDisplayName,
              role: 'USER',
              status: 'active',
              createdAtMs: nowMs,
              lastLoginAtMs: nowMs,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else if (dirSnap.data().status !== 'suspended') {
            await updateDoc(dirRef, {
              email: user.email ? user.email.slice(0, 254) : null,
              displayName: safeDisplayName,
              lastLoginAtMs: nowMs,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          console.error('Bootstrap error:', err);
        }
      };
      void bootstrapUserDocs();
    }

    let pendingActs = false;
    let pendingDays = false;
    let cacheActs = false;
    let cacheDays = false;

    const updateFlags = () => {
      setHasPendingWrites(pendingActs || pendingDays);
      setIsFromCache(cacheActs || cacheDays);
    };

    const unsubActs = onSnapshot(
      query(collection(db, `users/${uid}/activities`), where('uid', '==', uid), limit(200)),
      { includeMetadataChanges: true },
      (snap) => {
        const list: Activity[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: d.id,
            name: d.name,
            icon: d.icon,
            color: d.color,
            slots: Array.isArray(d.slots) ? d.slots : [],
            days: Array.isArray(d.days) ? d.days : [0, 1, 2, 3, 4, 5, 6],
            isRecurring: d.isRecurring ?? true,
            specificDate: d.specificDate || undefined,
            isArchived: Boolean(d.isArchived),
            reminderMinutes: typeof d.reminderMinutes === 'number' ? d.reminderMinutes : undefined,
            reminderMode:
              d.reminderMode === 'notification' || d.reminderMode === 'alarm'
                ? d.reminderMode
                : undefined,
            clientUpdatedAt: d.clientUpdatedAt,
          });
        });
        setCloudActivities(list);
        pendingActs = snap.metadata.hasPendingWrites;
        cacheActs = snap.metadata.fromCache;
        setSyncError(null);
        updateFlags();
      },
      (err) => {
        setSyncError(err.message);
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/activities`);
      }
    );

    const unsubDays = onSnapshot(
      query(collection(db, `users/${uid}/dailyRecords`), where('uid', '==', uid), limit(730)),
      { includeMetadataChanges: true },
      (snap) => {
        const map: Record<string, DailyRecord> = {};
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          map[docSnap.id] = {
            date: d.date,
            timezone: d.timezone || getUserTimezone(),
            isLocked: Boolean(d.isLocked),
            plannedActivities: Array.isArray(d.plannedActivities) ? d.plannedActivities : [],
            completedMap: d.completedMap && typeof d.completedMap === 'object' ? d.completedMap : {},
            totalPlannedHours: typeof d.totalPlannedHours === 'number' ? d.totalPlannedHours : 0,
            totalCompletedHours: typeof d.totalCompletedHours === 'number' ? d.totalCompletedHours : 0,
          };
        });
        setCloudDailyRecords(map);
        pendingDays = snap.metadata.hasPendingWrites;
        cacheDays = snap.metadata.fromCache;
        setSyncError(null);
        updateFlags();
      },
      (err) => {
        setSyncError(err.message);
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/dailyRecords`);
      }
    );

    const unsubPrefs = onSnapshot(
      doc(db, `users/${uid}/settings`, 'preferences'),
      (docSnap) => {
        if (docSnap.exists()) {
          const d = docSnap.data();
          setCloudPreferences({
            theme: d.theme === 'dark' ? 'dark' : 'light',
            showVerse: typeof d.showVerse === 'boolean' ? d.showVerse : true,
            showOnboarding: typeof d.showOnboarding === 'boolean' ? d.showOnboarding : false,
            notificationsEnabled: Boolean(d.notificationsEnabled),
          });
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `users/${uid}/settings/preferences`);
      }
    );

    const unsubDevices = onSnapshot(
      query(collection(db, `users/${uid}/devices`), where('uid', '==', uid), limit(20)),
      (snap) => {
        const list: DeviceInfo[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          const lastSeenMs =
            d.lastSeenAt && typeof d.lastSeenAt.toMillis === 'function'
              ? d.lastSeenAt.toMillis()
              : undefined;
          list.push({
            deviceId: d.deviceId,
            label: d.label,
            isStandalonePwa: Boolean(d.isStandalonePwa),
            lastSeenAt: lastSeenMs,
          });
        });
        list.sort((a, b) => {
          if (a.deviceId === currentDeviceId) return -1;
          if (b.deviceId === currentDeviceId) return 1;
          return (b.lastSeenAt || 0) - (a.lastSeenAt || 0);
        });
        setCloudDevices(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/devices`);
      }
    );

    return () => {
      unsubActs();
      unsubDays();
      unsubPrefs();
      unsubDevices();
    };
  }, [authReady, isCloudReady, user]);

  // Unified exposed state
  const activities = isCloudReady ? cloudActivities : localActivities;

  const completedSlots: CompletedSlot[] = useMemo(() => {
    if (!isCloudReady) return localCompletedSlots;
    const result: CompletedSlot[] = [];
    Object.values(cloudDailyRecords).forEach((rec) => {
      Object.values(rec.completedMap || {}).forEach((entry) => {
        result.push({
          date: rec.date,
          hour: entry.hour,
          activityId: entry.activityId,
          completedAt: entry.completedAt,
        });
      });
    });
    return result;
  }, [isCloudReady, localCompletedSlots, cloudDailyRecords]);

  const dailyPlans: Record<string, Activity[]> = useMemo(() => {
    if (!isCloudReady) return localDailyPlans;
    const result: Record<string, Activity[]> = {};
    Object.values(cloudDailyRecords).forEach((rec) => {
      if (rec.isLocked || rec.plannedActivities.length > 0) {
        result[rec.date] = rec.plannedActivities.map((snap) => ({
          id: snap.id,
          name: snap.name,
          icon: snap.icon,
          color: snap.color,
          slots: snap.slots || [],
          days: [0, 1, 2, 3, 4, 5, 6],
          isRecurring: true,
          reminderMinutes: snap.reminderMinutes,
        }));
      }
    });
    return result;
  }, [isCloudReady, localDailyPlans, cloudDailyRecords]);

  const showVerse = isCloudReady && cloudPreferences ? cloudPreferences.showVerse : localShowVerse;
  const showOnboarding = isCloudReady ? false : localShowOnboarding;
  const notificationsEnabled =
    isCloudReady && cloudPreferences
      ? cloudPreferences.notificationsEnabled
      : localNotificationsEnabled;

  const syncStatus: SyncStatus = useMemo(() => {
    if (!isCloudReady) return 'guest';
    if (syncError) return 'error';
    if (!isOnline) return hasPendingWrites ? 'pending' : 'offline';
    if (hasPendingWrites) return 'pending';
    if (isFromCache) return 'syncing';
    return 'synced';
  }, [isCloudReady, syncError, isOnline, hasPendingWrites, isFromCache]);

  // --- Mutations ---
  const saveActivity = useCallback(
    async (activity: Activity) => {
      if (!isCloudReady || !user) {
        setLocalActivities((prev) => {
          const exists = prev.some((a) => a.id === activity.id);
          return exists ? prev.map((a) => (a.id === activity.id ? activity : a)) : [...prev, activity];
        });
        return;
      }

      const uid = user.uid;
      const safeId = sanitizeId(activity.id);
      const path = `users/${uid}/activities/${safeId}`;
      const exists = cloudActivities.some((a) => a.id === safeId);

      const cleanSlots = Array.from(
        new Set((activity.slots || []).filter((h) => Number.isInteger(h) && h >= 0 && h <= 23))
      ).sort((a, b) => a - b);
      const cleanDays = Array.from(
        new Set((activity.days || []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))
      ).sort((a, b) => a - b);

      const commonPayload = {
        name: activity.name.trim().slice(0, 100),
        icon: (activity.icon || '💡').slice(0, 32),
        color: /^#[0-9a-fA-F]{6}$/.test(activity.color) ? activity.color : '#6366f1',
        slots: cleanSlots,
        days: cleanDays,
        isRecurring: activity.isRecurring ?? true,
        specificDate:
          !(activity.isRecurring ?? true) && activity.specificDate ? activity.specificDate : null,
        reminderMinutes:
          typeof activity.reminderMinutes === 'number' ? activity.reminderMinutes : null,
        reminderMode:
          activity.reminderMode === 'notification' || activity.reminderMode === 'alarm'
            ? activity.reminderMode
            : null,
        clientUpdatedAt: Date.now(),
        updatedAt: serverTimestamp(),
      };

      try {
        if (exists) {
          await updateDoc(doc(db, `users/${uid}/activities`, safeId), commonPayload);
        } else {
          await setDoc(doc(db, `users/${uid}/activities`, safeId), {
            id: safeId,
            uid,
            isArchived: Boolean(activity.isArchived),
            ...commonPayload,
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, exists ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [isCloudReady, user, cloudActivities, setLocalActivities]
  );

  const archiveActivity = useCallback(
    async (activityId: string, archived: boolean) => {
      if (!isCloudReady || !user) {
        setLocalActivities((prev) =>
          prev.map((a) => (a.id === activityId ? { ...a, isArchived: archived } : a))
        );
        return;
      }
      const uid = user.uid;
      const path = `users/${uid}/activities/${activityId}`;
      try {
        await updateDoc(doc(db, `users/${uid}/activities`, activityId), {
          isArchived: archived,
          clientUpdatedAt: Date.now(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [isCloudReady, user, setLocalActivities]
  );

  const deleteActivity = useCallback(
    async (activityId: string) => {
      if (!isCloudReady || !user) {
        setLocalActivities((prev) => prev.filter((a) => a.id !== activityId));
        return;
      }
      const uid = user.uid;
      const path = `users/${uid}/activities/${activityId}`;
      try {
        await deleteDoc(doc(db, `users/${uid}/activities`, activityId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [isCloudReady, user, setLocalActivities]
  );

  const toggleSlot = useCallback(
    async (date: Date, hour: number, explicitActivityId?: string | null) => {
      const dateKey = getLocalDateKey(date);
      const todayKey = getLocalDateKey();
      if (dateKey < todayKey) return; // Read-only past days

      const scheduledToday = activities.filter((a) => isActivityScheduledOnDate(a, date));
      const resolvedActivity =
        explicitActivityId !== undefined
          ? activities.find((a) => a.id === explicitActivityId)
          : resolveActivityForSlot(activities, date, hour);
      const resolvedId = resolvedActivity?.id ?? null;

      if (!isCloudReady || !user) {
        setLocalCompletedSlots((prev) => {
          const exists = prev.some((s) => s.date === dateKey && s.hour === hour);
          if (exists) {
            return prev.filter((s) => !(s.date === dateKey && s.hour === hour));
          }
          return [
            ...prev,
            { date: dateKey, hour, activityId: resolvedId, completedAt: Date.now() },
          ];
        });
        return;
      }

      const uid = user.uid;
      const path = `users/${uid}/dailyRecords/${dateKey}`;
      const existingRec = cloudDailyRecords[dateKey];
      if (existingRec?.isLocked) return;

      const plannedSnapshots = scheduledToday.slice(0, 48).map(toPlannedSnapshot);
      const totalPlannedHours = Math.min(
        240,
        plannedSnapshots.reduce((s, a) => s + a.slots.length, 0)
      );

      const nextMap: Record<string, CompletedSlotEntry> = existingRec?.completedMap
        ? { ...existingRec.completedMap }
        : {};
      const hourKey = String(hour);

      if (nextMap[hourKey]) {
        delete nextMap[hourKey];
      } else {
        nextMap[hourKey] = {
          hour,
          activityId: resolvedId,
          completedAt: Date.now(),
        };
      }

      const totalCompletedHours = Math.min(24, Object.keys(nextMap).length);

      try {
        if (!existingRec) {
          await setDoc(doc(db, `users/${uid}/dailyRecords`, dateKey), {
            uid,
            date: dateKey,
            timezone: getUserTimezone(),
            isLocked: false,
            plannedActivities: plannedSnapshots,
            completedMap: nextMap,
            totalPlannedHours,
            totalCompletedHours,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(doc(db, `users/${uid}/dailyRecords`, dateKey), {
            completedMap: nextMap,
            totalCompletedHours,
            plannedActivities: plannedSnapshots,
            totalPlannedHours,
            timezone: getUserTimezone(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [isCloudReady, user, activities, cloudDailyRecords, setLocalCompletedSlots]
  );

  const ensurePastDaySnapshot = useCallback(
    async (date: Date) => {
      const dateKey = getLocalDateKey(date);
      const todayKey = getLocalDateKey();
      if (dateKey >= todayKey) return;

      if (!isCloudReady || !user) {
        if (localDailyPlans[dateKey] === undefined) {
          const planToSave = localActivities.filter((a) => isActivityScheduledOnDate(a, date));
          setLocalDailyPlans((prev) => ({ ...prev, [dateKey]: planToSave }));
        }
        return;
      }

      const existingRec = cloudDailyRecords[dateKey];
      if (existingRec?.isLocked) return;

      const uid = user.uid;
      const path = `users/${uid}/dailyRecords/${dateKey}`;
      const planForDate = activities.filter((a) => isActivityScheduledOnDate(a, date));
      const plannedSnapshots =
        existingRec && existingRec.plannedActivities.length > 0
          ? existingRec.plannedActivities
          : planForDate.slice(0, 48).map(toPlannedSnapshot);
      const totalPlannedHours = Math.min(
        240,
        plannedSnapshots.reduce((s, a) => s + a.slots.length, 0)
      );

      try {
        if (!existingRec) {
          await setDoc(doc(db, `users/${uid}/dailyRecords`, dateKey), {
            uid,
            date: dateKey,
            timezone: getUserTimezone(),
            isLocked: true,
            plannedActivities: plannedSnapshots,
            completedMap: {},
            totalPlannedHours,
            totalCompletedHours: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(doc(db, `users/${uid}/dailyRecords`, dateKey), {
            isLocked: true,
            plannedActivities: plannedSnapshots,
            totalPlannedHours,
            completedMap: existingRec.completedMap || {},
            totalCompletedHours: existingRec.totalCompletedHours || 0,
            timezone: existingRec.timezone || getUserTimezone(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [
      isCloudReady,
      user,
      localDailyPlans,
      localActivities,
      setLocalDailyPlans,
      cloudDailyRecords,
      activities,
    ]
  );

  // Also snapshot TODAY's plan proactively so history isn't lost if edited tomorrow
  const syncTodayPlanSnapshot = useCallback(
    async (todayDate: Date) => {
      if (!isCloudReady || !user) return;
      const dateKey = getLocalDateKey(todayDate);
      const existingRec = cloudDailyRecords[dateKey];
      if (existingRec?.isLocked) return;

      const plannedSnapshots = activities
        .filter((a) => isActivityScheduledOnDate(a, todayDate))
        .slice(0, 48)
        .map(toPlannedSnapshot);
      const totalPlannedHours = Math.min(
        240,
        plannedSnapshots.reduce((s, a) => s + a.slots.length, 0)
      );

      // Avoid no-op writes if nothing changed
      if (
        existingRec &&
        JSON.stringify(existingRec.plannedActivities) === JSON.stringify(plannedSnapshots)
      ) {
        return;
      }

      if (plannedSnapshots.length === 0 && !existingRec) return;

      const uid = user.uid;
      try {
        if (!existingRec) {
          await setDoc(doc(db, `users/${uid}/dailyRecords`, dateKey), {
            uid,
            date: dateKey,
            timezone: getUserTimezone(),
            isLocked: false,
            plannedActivities: plannedSnapshots,
            completedMap: {},
            totalPlannedHours,
            totalCompletedHours: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(doc(db, `users/${uid}/dailyRecords`, dateKey), {
            plannedActivities: plannedSnapshots,
            totalPlannedHours,
            completedMap: existingRec.completedMap || {},
            totalCompletedHours: existingRec.totalCompletedHours || 0,
            timezone: getUserTimezone(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Non-blocking background snapshot
      }
    },
    [isCloudReady, user, cloudDailyRecords, activities]
  );

  const setShowVerse = useCallback(
    async (value: boolean) => {
      setLocalShowVerse(value);
      if (!isCloudReady || !user) return;
      const uid = user.uid;
      try {
        await updateDoc(doc(db, `users/${uid}/settings`, 'preferences'), {
          showVerse: value,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/settings/preferences`);
      }
    },
    [isCloudReady, user, setLocalShowVerse]
  );

  const setShowOnboarding = useCallback(
    (persistHide: boolean) => {
      if (persistHide) {
        setLocalShowOnboarding(false);
      }
    },
    [setLocalShowOnboarding]
  );

  const updateCloudProfileName = useCallback(
    async (newName: string) => {
      if (!isCloudReady || !user) return;
      const uid = user.uid;
      try {
        await updateDoc(doc(db, `users/${uid}/profile`, 'main'), {
          displayName: newName.slice(0, 80),
          timezone: getUserTimezone(),
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'userDirectory', uid), {
          displayName: newName.slice(0, 80),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/profile/main`);
      }
    },
    [isCloudReady, user]
  );

  const syncThemePreference = useCallback(
    async (theme: 'light' | 'dark') => {
      if (!isCloudReady || !user) return;
      const uid = user.uid;
      try {
        await updateDoc(doc(db, `users/${uid}/settings`, 'preferences'), {
          theme,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore if preferences doc hasn't bootstrapped yet
      }
    },
    [isCloudReady, user]
  );

  const setNotificationsEnabled = useCallback(
    async (value: boolean) => {
      setLocalNotificationsEnabled(value);
      if (!isCloudReady || !user) return;
      const uid = user.uid;
      try {
        await updateDoc(doc(db, `users/${uid}/settings`, 'preferences'), {
          notificationsEnabled: value,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/settings/preferences`);
      }
    },
    [isCloudReady, user, setLocalNotificationsEnabled]
  );

  const updateCloudTimezone = useCallback(
    async (timezone: string) => {
      const cleanTz = timezone.trim().slice(0, 64) || getUserTimezone();
      setCloudTimezone(cleanTz);
      if (!isCloudReady || !user) return;
      const uid = user.uid;
      try {
        await updateDoc(doc(db, `users/${uid}/profile`, 'main'), {
          timezone: cleanTz,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking if profile not initialized yet
      }
    },
    [isCloudReady, user]
  );

  const moveActivityToTrash = useCallback(
    async (activityId: string) => {
      const target = activities.find((a) => a.id === activityId);
      if (!target) return;
      persistTrash((prev) => [
        { activity: target, deletedAt: Date.now() },
        ...prev.filter((entry) => entry.activity.id !== activityId),
      ]);
      await deleteActivity(activityId);
    },
    [activities, deleteActivity, persistTrash]
  );

  const restoreActivityFromTrash = useCallback(
    async (activityId: string) => {
      const entry = deletedActivities.find((item) => item.activity.id === activityId);
      if (!entry) return;
      await saveActivity({
        ...entry.activity,
        isArchived: false,
        clientUpdatedAt: Date.now(),
      });
      persistTrash((prev) => prev.filter((item) => item.activity.id !== activityId));
    },
    [deletedActivities, saveActivity, persistTrash]
  );

  const permanentlyDeleteFromTrash = useCallback(
    (activityId: string) => {
      persistTrash((prev) => prev.filter((item) => item.activity.id !== activityId));
    },
    [persistTrash]
  );

  const emptyTrash = useCallback(() => {
    persistTrash(() => []);
  }, [persistTrash]);

  const resetGuestLocalData = useCallback(() => {
    setLocalActivities(defaultActivities);
    setLocalCompletedSlots([]);
    setLocalDailyPlans({});
    persistTrash(() => []);
  }, [setLocalActivities, setLocalCompletedSlots, setLocalDailyPlans, persistTrash]);

  const getPlannedActivitiesForDate = useCallback(
    (date: Date): Activity[] => {
      const dateKey = getLocalDateKey(date);
      const todayKey = getLocalDateKey();
      if (dateKey < todayKey && dailyPlans[dateKey] !== undefined) {
        return dailyPlans[dateKey];
      }
      return activities.filter((a) => isActivityScheduledOnDate(a, date));
    },
    [activities, dailyPlans]
  );

  return {
    activities,
    deletedActivities,
    completedSlots,
    dailyPlans,
    dailyRecordsMap: cloudDailyRecords,
    showVerse,
    showOnboarding,
    notificationsEnabled,
    cloudTimezone,
    syncStatus,
    devices: cloudDevices,
    currentDeviceId,
    saveActivity,
    archiveActivity,
    deleteActivity,
    moveActivityToTrash,
    restoreActivityFromTrash,
    permanentlyDeleteFromTrash,
    emptyTrash,
    resetGuestLocalData,
    toggleSlot,
    ensurePastDaySnapshot,
    syncTodayPlanSnapshot,
    setShowVerse,
    setShowOnboarding,
    setNotificationsEnabled,
    updateCloudProfileName,
    updateCloudTimezone,
    syncThemePreference,
    getPlannedActivitiesForDate,
    parseLocalDateKey,
  };
}
