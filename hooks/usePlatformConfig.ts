import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { DEFAULT_PLATFORM_CONFIG } from '../services/adminService';
import type { PlatformConfig } from '../types';

export function usePlatformConfig() {
  const { authReady, isCloudReady } = useAuth();
  const [config, setConfig] = useState<PlatformConfig>(DEFAULT_PLATFORM_CONFIG);

  useEffect(() => {
    if (!authReady || !isCloudReady) {
      setConfig(DEFAULT_PLATFORM_CONFIG);
      return;
    }

    const unsubscribe = onSnapshot(
      doc(db, 'platformConfig', 'global'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setConfig({
            maintenanceMode: Boolean(d.maintenanceMode),
            maintenanceMessage:
              typeof d.maintenanceMessage === 'string' && d.maintenanceMessage
                ? d.maintenanceMessage
                : DEFAULT_PLATFORM_CONFIG.maintenanceMessage,
            announcement: {
              enabled: Boolean(d.announcement?.enabled),
              message: typeof d.announcement?.message === 'string' ? d.announcement.message : '',
              level: d.announcement?.level === 'warning' ? 'warning' : 'info',
            },
            features: {
              registrationsEnabled: d.features?.registrationsEnabled ?? true,
              cloudSyncEnabled: d.features?.cloudSyncEnabled ?? true,
              statsEnabled: d.features?.statsEnabled ?? true,
              dailyVerseEnabled: d.features?.dailyVerseEnabled ?? true,
              pipEnabled: d.features?.pipEnabled ?? true,
            },
            updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : '',
          });
        } else {
          setConfig(DEFAULT_PLATFORM_CONFIG);
        }
      },
      () => {
        setConfig(DEFAULT_PLATFORM_CONFIG);
      }
    );

    return unsubscribe;
  }, [authReady, isCloudReady]);

  return config;
}
