export type ReminderMode = 'notification' | 'alarm';

export interface Activity {
  id: string;
  name: string;
  icon: string;
  color: string;
  slots: number[];
  days: number[]; // Used for weekly recurring activities (0=Sunday .. 6=Saturday)
  isArchived?: boolean;
  reminderMinutes?: number;
  reminderMode?: ReminderMode | null; // null/undefined => follow global defaultReminderMode
  isRecurring?: boolean; // True for weekly, false for single-date
  specificDate?: string; // 'yyyy-MM-dd' for single-date activities
  clientUpdatedAt?: number;
}

export interface CompletedSlot {
  date: string;
  hour: number;
  activityId?: string | null;
  completedAt?: number;
}

export interface PlannedActivitySnapshot {
  id: string;
  name: string;
  icon: string;
  color: string;
  slots: number[];
  reminderMinutes?: number;
}

export interface CompletedSlotEntry {
  hour: number;
  activityId: string | null;
  completedAt: number;
}

export interface DailyRecord {
  date: string; // 'yyyy-MM-dd'
  timezone: string;
  isLocked: boolean;
  plannedActivities: PlannedActivitySnapshot[];
  completedMap: Record<string, CompletedSlotEntry>; // key: '0'..'23'
  totalPlannedHours: number;
  totalCompletedHours: number;
}

export type ThemeMode = 'light' | 'dark' | 'system';
export type TimeFormat = '24h' | '12h';
export type FirstDayOfWeek = 1 | 0; // 1 = Lundi, 0 = Dimanche
export type TextScale = 'normal' | 'large';
export type UiDensity = 'comfortable' | 'compact';

export interface DeletedActivityEntry {
  activity: Activity;
  deletedAt: number;
}

export type NotificationSoundId = 'cristal' | 'aurore' | 'zen' | 'horloge';
export type AlarmSoundId = 'impulsion' | 'cadence' | 'resonance' | 'double_bell';

export interface ActiveAlarmInstance {
  instanceId: string;
  reminderKey: string;
  activityId: string;
  activityName: string;
  activityIcon: string;
  activityColor: string;
  hour: number;
  reminderMinutes: number;
  triggeredAtMs: number;
  maxDurationSeconds: number;
  snoozeEnabled: boolean;
  snoozeMinutes: number;
  isTest?: boolean;
}

export interface AppLocalPreferences {
  timeFormat: TimeFormat;
  firstDayOfWeek: FirstDayOfWeek;
  timezone: string;
  textScale: TextScale;
  reducedMotion: boolean;
  density: UiDensity;
  defaultReminderMode: ReminderMode;
  notificationSoundEnabled: boolean;
  notificationSoundId: NotificationSoundId;
  notificationSoundVolume: number;
  alarmsEnabled: boolean;
  alarmSoundId: AlarmSoundId;
  alarmSoundVolume: number;
  alarmMaxDurationSeconds: number;
  alarmSnoozeEnabled: boolean;
  alarmSnoozeMinutes: number;
}

export type AvatarMode = 'initials' | 'google' | 'custom_url';

export interface LocalProfileExtras {
  username: string;
  avatarMode: AvatarMode;
  customPhotoUrl: string;
  avatarColor: string;
}

export interface UserPreferences {
  theme: 'light' | 'dark';
  showVerse: boolean;
  showOnboarding: boolean;
  notificationsEnabled: boolean;
}

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string;
  timezone: string;
  schemaVersion: number;
}

export interface DeviceInfo {
  deviceId: string;
  label: string;
  isStandalonePwa: boolean;
  lastSeenAt?: number;
}

export type SyncStatus = 'guest' | 'syncing' | 'synced' | 'offline' | 'pending' | 'error';

export type ViewType = 'main' | 'activities' | 'stats' | 'settings' | 'account' | 'faq' | 'admin';

export interface Verse {
  text: string;
  author: string;
}

export interface LocalLegacySnapshot {
  activities: Activity[];
  completedSlots: CompletedSlot[];
  dailyPlans: Record<string, Activity[]>;
  preferences: {
    theme: 'light' | 'dark';
    showVerse: boolean;
    showOnboarding: boolean;
  };
  exportedAt: string;
}

export interface MigrationSummary {
  hasLocalData: boolean;
  activitiesCount: number;
  activeActivitiesCount: number;
  archivedActivitiesCount: number;
  completedSlotsCount: number;
  dailyPlansCount: number;
  dateRange: { start: string | null; end: string | null };
  cloudExistingActivitiesCount: number;
  cloudExistingDaysCount: number;
  duplicateActivitiesCount: number;
}

export interface MigrationResult {
  importedActivitiesCount: number;
  mergedActivitiesCount: number;
  importedDaysCount: number;
  importedSlotsCount: number;
  verifiedActivitiesCount: number;
  verifiedDaysCount: number;
  backupKey: string;
}

// --- Roles & Super Admin Types ---
export type UserRole = 'USER' | 'ADMIN' | 'SUPER_ADMIN';

export type AdminPermission =
  | 'stats:read'
  | 'users:read'
  | 'users:suspend'
  | 'users:delete'
  | 'config:manage'
  | 'audit:read'
  | 'admins:manage';

export const ALL_ADMIN_PERMISSIONS: { id: AdminPermission; label: string; description: string }[] = [
  { id: 'stats:read', label: 'Statistiques globales', description: 'Consulter le tableau de bord agrégé' },
  { id: 'users:read', label: 'Consulter les utilisateurs', description: 'Rechercher et lire les fiches comptes' },
  { id: 'users:suspend', label: 'Suspendre / réactiver', description: 'Bloquer ou rétablir des comptes USER' },
  { id: 'users:delete', label: 'Supprimer des comptes', description: 'Supprimer les fiches comptes USER' },
  { id: 'config:manage', label: 'Configuration globale', description: 'Maintenance, annonces et fonctionnalités' },
  { id: 'audit:read', label: 'Journal d’audit', description: 'Consulter l’historique des actions admin' },
];

export type AccountStatus = 'active' | 'suspended';

export interface AdminRoleRecord {
  uid: string;
  email: string;
  role: 'ADMIN' | 'SUPER_ADMIN';
  permissions: AdminPermission[];
  isActive: boolean;
  grantedBy: string;
  createdAt?: number;
  updatedAt?: number;
}

export interface UserDirectoryEntry {
  uid: string;
  email: string | null;
  displayName: string;
  role: UserRole;
  status: AccountStatus;
  createdAtMs: number;
  lastLoginAtMs: number;
}

export interface PlatformFeatures {
  registrationsEnabled: boolean;
  cloudSyncEnabled: boolean;
  statsEnabled: boolean;
  dailyVerseEnabled: boolean;
  pipEnabled: boolean;
}

export interface PlatformConfig {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  announcement: {
    enabled: boolean;
    message: string;
    level: 'info' | 'warning';
  };
  features: PlatformFeatures;
  updatedBy: string;
}

export interface PlatformStats {
  totalUsers: number;
  activeUsers: number;
  suspendedUsers: number;
  superAdminCount: number;
  dailySignups: Record<string, number>;
}

export interface AdminAuditLog {
  logId: string;
  actorUid: string;
  actorEmail: string;
  actorRole: 'ADMIN' | 'SUPER_ADMIN';
  action: string;
  targetUid: string | null;
  details: string;
  createdAtMs: number;
}
