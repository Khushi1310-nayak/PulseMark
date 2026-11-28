'use client';

import { useEffect, useRef } from 'react';
import { api, getCleanApiBase } from '../lib/api';
import { localStore } from '../lib/local-store';

export function useSessionTracker() {
  const isMountedRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    const useExternalApi = process.env.NEXT_PUBLIC_USE_EXTERNAL_API === 'true';

    // 1. Session Liveness: Periodic 30-second heartbeat to keep session active
    const heartbeatInterval = setInterval(() => {
      api.sendHeartbeat().catch(() => {
        // Silent failure on transient network glitch; will retry next interval
      });
    }, 30000);

    api.sendHeartbeat().catch(() => {});

    // 2. Exit Snapshot (T0): Save directly to localStorage in serverless mode, or sendBeacon when using external API
    const handleUnload = () => {
      if (!useExternalApi) {
        const lastTicks = localStore.getLastTicks();
        if (lastTicks.length > 0) {
          localStore.commitSnapshot(lastTicks);
        }
        return;
      }

      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        const cleanApiBase = getCleanApiBase();
        const url = cleanApiBase ? `${cleanApiBase}/api/session/snapshot` : '/api/session/snapshot';
        const payload = JSON.stringify({ timestamp: new Date().toISOString() });
        const blob = new Blob([payload], { type: 'application/json' });
        navigator.sendBeacon(url, blob);
      }
    };

    window.addEventListener('beforeunload', handleUnload);

    return () => {
      clearInterval(heartbeatInterval);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, []);
}
