import {
  AuditLogEntry,
  DEFAULT_SENSITIVITY_CONFIG,
  SensitivityConfig,
  SessionSnapshot,
  StockTick,
  Watchlist,
  applyShockToTick,
  buildCommittedSnapshot,
  buildMarketOpenSnapshot,
  createInitialAuditLogs,
  createInitialWatchlists,
  isValidAuditLogEntry,
} from '@pulsemark/shared';

const STORAGE_KEYS = {
  WATCHLISTS: 'pulsemark:watchlists:v1',
  SNAPSHOT: 'pulsemark:snapshot:v1',
  SETTINGS: 'pulsemark:settings:v1',
  AUDIT_LOGS: 'pulsemark:audit-logs:v2',
  SHOCKS: 'pulsemark:shocks:v1',
  CHAOS: 'pulsemark:chaos:v1',
  LAST_TICKS: 'pulsemark:last-ticks:v1',
} as const;

export interface StoredShock {
  tick: StockTick;
  expiresAt: number;
}

export interface StoredChaosState {
  simulatedNetworkDrop: boolean;
  forceStale: boolean;
}

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function readStorage<T>(key: string, fallback: () => T): T {
  if (!isBrowser()) return fallback();
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      const initial = fallback();
      window.localStorage.setItem(key, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw) as T;
  } catch {
    return fallback();
  }
}

function writeStorage<T>(key: string, value: T): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota/storage errors
  }
}

export const localStore = {
  getWatchlists(): Watchlist[] {
    return readStorage<Watchlist[]>(STORAGE_KEYS.WATCHLISTS, createInitialWatchlists);
  },

  getAllWatchedSymbols(): string[] {
    const symbols = new Set<string>();
    for (const wl of this.getWatchlists()) {
      for (const item of wl.items) {
        if (item.symbol) symbols.add(item.symbol.toUpperCase());
      }
    }
    return Array.from(symbols);
  },

  saveWatchlists(watchlists: Watchlist[]): void {
    writeStorage(STORAGE_KEYS.WATCHLISTS, watchlists);
  },

  createWatchlist(name: string, description?: string): Watchlist {
    const watchlists = this.getWatchlists();
    const now = new Date().toISOString();
    const newWl: Watchlist = {
      id: `wl-${Date.now()}`,
      name,
      description,
      isDefault: false,
      items: [],
      createdAt: now,
      updatedAt: now,
    };
    this.saveWatchlists([...watchlists, newWl]);
    return newWl;
  },

  updateWatchlist(id: string, updates: Partial<Watchlist>): Watchlist | null {
    const watchlists = this.getWatchlists();
    let updated: Watchlist | null = null;
    const next = watchlists.map((wl) => {
      if (wl.id !== id) return wl;
      updated = { ...wl, ...updates, updatedAt: new Date().toISOString() };
      return updated;
    });
    if (updated) this.saveWatchlists(next);
    return updated;
  },

  deleteWatchlist(id: string): boolean {
    const watchlists = this.getWatchlists();
    const next = watchlists.filter((wl) => wl.id !== id);
    if (next.length === watchlists.length) return false;
    this.saveWatchlists(next);
    return true;
  },

  addTickerToWatchlist(watchlistId: string, symbol: string, name: string, currentPrice?: number): Watchlist | null {
    const upperSym = symbol.toUpperCase();
    const watchlists = this.getWatchlists();
    let updated: Watchlist | null = null;

    const next = watchlists.map((wl) => {
      if (wl.id !== watchlistId) return wl;
      if (wl.items.some((i) => i.symbol === upperSym)) {
        updated = wl;
        return wl;
      }
      const now = new Date().toISOString();
      updated = {
        ...wl,
        updatedAt: now,
        items: [
          ...wl.items,
          {
            symbol: upperSym,
            name,
            orderIndex: wl.items.length,
            addedAt: now,
          },
        ],
      };
      return updated;
    });

    if (updated) {
      this.saveWatchlists(next);
      this.benchmarkSymbolOnAddition(upperSym, currentPrice);
    }
    return updated;
  },

  removeTickerFromWatchlist(watchlistId: string, symbol: string): Watchlist | null {
    const upperSym = symbol.toUpperCase();
    const watchlists = this.getWatchlists();
    let updated: Watchlist | null = null;

    const next = watchlists.map((wl) => {
      if (wl.id !== watchlistId) return wl;
      updated = {
        ...wl,
        updatedAt: new Date().toISOString(),
        items: wl.items.filter((i) => i.symbol !== upperSym),
      };
      return updated;
    });

    if (updated) this.saveWatchlists(next);
    return updated;
  },

  getSnapshot(): SessionSnapshot | null {
    if (!isBrowser()) return null;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEYS.SNAPSHOT);
      return raw ? (JSON.parse(raw) as SessionSnapshot) : null;
    } catch {
      return null;
    }
  },

  getOrCreateSnapshot(ticks: StockTick[]): SessionSnapshot {
    const existing = this.getSnapshot();
    if (existing) return existing;
    const created = buildMarketOpenSnapshot(ticks);
    this.saveSnapshot(created);
    return created;
  },

  saveSnapshot(snapshot: SessionSnapshot): void {
    writeStorage(STORAGE_KEYS.SNAPSHOT, snapshot);
  },

  commitSnapshot(ticks: StockTick[]): SessionSnapshot {
    const snapshot = buildCommittedSnapshot(ticks);
    this.saveSnapshot(snapshot);
    return snapshot;
  },

  touchHeartbeat(ticks?: StockTick[]): { success: boolean; lastActiveAt: string } {
    const existing = this.getSnapshot();
    const now = new Date().toISOString();
    if (existing) {
      existing.lastActiveAt = now;
      this.saveSnapshot(existing);
    } else if (ticks && ticks.length > 0) {
      this.saveSnapshot(buildMarketOpenSnapshot(ticks));
    }
    return { success: true, lastActiveAt: now };
  },

  benchmarkSymbolOnAddition(symbol: string, currentPrice?: number): void {
    const snapshot = this.getSnapshot();
    if (!snapshot) return;
    const upperSym = symbol.toUpperCase();
    const cachedTick = this.getLastTicks().find((t) => t.symbol === upperSym);
    const benchmarkPrice = currentPrice ?? cachedTick?.price ?? 100;
    snapshot.prices[upperSym] = {
      price: benchmarkPrice,
      volume: cachedTick?.volume ?? 1000,
      timestamp: new Date().toISOString(),
      dayHigh: cachedTick?.dayHigh ?? benchmarkPrice,
      dayLow: cachedTick?.dayLow ?? benchmarkPrice,
      vwap: cachedTick?.vwap ?? benchmarkPrice,
      spread: cachedTick?.spread ?? 0.1,
    };
    this.saveSnapshot(snapshot);
  },

  getSettings(): SensitivityConfig {
    return readStorage<SensitivityConfig>(STORAGE_KEYS.SETTINGS, () => ({ ...DEFAULT_SENSITIVITY_CONFIG }));
  },

  updateSettings(updates: Partial<SensitivityConfig>): SensitivityConfig {
    const next = { ...this.getSettings(), ...updates };
    writeStorage(STORAGE_KEYS.SETTINGS, next);
    return next;
  },

  getAuditLogs(symbol?: string): AuditLogEntry[] {
    const logs = readStorage<AuditLogEntry[]>(STORAGE_KEYS.AUDIT_LOGS, createInitialAuditLogs)
      .filter(isValidAuditLogEntry);
    return symbol ? logs.filter((l) => l.symbol === symbol.toUpperCase()) : logs;
  },

  addAuditLog(entry: Omit<AuditLogEntry, 'id'>): AuditLogEntry {
    if (!isValidAuditLogEntry(entry)) {
      return { id: `noop-${Date.now()}`, ...entry };
    }
    const existing = this.getAuditLogs();
    const log: AuditLogEntry = {
      id: `audit-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      ...entry,
    };
    const next = [log, ...existing].slice(0, 200);
    writeStorage(STORAGE_KEYS.AUDIT_LOGS, next);
    return log;
  },

  getLastTicks(): StockTick[] {
    return readStorage<StockTick[]>(STORAGE_KEYS.LAST_TICKS, () => []);
  },

  saveLastTicks(ticks: StockTick[]): void {
    if (ticks.length > 0) {
      writeStorage(STORAGE_KEYS.LAST_TICKS, ticks);
    }
  },

  getActiveShocks(): Record<string, StoredShock> {
    const shocks = readStorage<Record<string, StoredShock>>(STORAGE_KEYS.SHOCKS, () => ({}));
    const now = Date.now();
    const active: Record<string, StoredShock> = {};
    let changed = false;

    for (const [sym, entry] of Object.entries(shocks)) {
      if (entry && entry.expiresAt > now) {
        active[sym] = entry;
      } else {
        changed = true;
      }
    }
    if (changed) writeStorage(STORAGE_KEYS.SHOCKS, active);
    return active;
  },

  saveShock(symbol: string, baseTick: StockTick, deltaPercent: number, volumeMultiplier: number): StockTick {
    const upperSym = symbol.toUpperCase();
    const shockedTick = applyShockToTick(baseTick, deltaPercent, volumeMultiplier);
    const shocks = this.getActiveShocks();
    shocks[upperSym] = {
      tick: shockedTick,
      expiresAt: Date.now() + 15 * 60 * 1000,
    };
    writeStorage(STORAGE_KEYS.SHOCKS, shocks);
    return shockedTick;
  },

  clearShocks(): void {
    writeStorage(STORAGE_KEYS.SHOCKS, {});
  },

  applyShocksAndChaos(ticks: StockTick[], serverHealth: any): { ticks: StockTick[]; feedHealth: any } {
    const shocks = this.getActiveShocks();
    const chaos = this.getChaosState();

    const mergedTicks = ticks.map((t) => {
      const shock = shocks[t.symbol];
      const base = shock ? shock.tick : t;
      return chaos.simulatedNetworkDrop ? { ...base, isStale: true } : base;
    });

    if (chaos.simulatedNetworkDrop) {
      return {
        ticks: mergedTicks,
        feedHealth: {
          ...(serverHealth || {}),
          source: chaos.forceStale ? 'STALE_REDIS_CACHE' : 'SYNTHETIC_MOCK_FEED',
          isCircuitBreakerTripped: true,
          simulatedNetworkDrop: true,
          provider: chaos.forceStale
            ? 'Warm Cache Snapshot (Circuit Breaker Active)'
            : 'Synthetic Evaluator Fallback (Circuit Breaker Active)',
        },
      };
    }

    return {
      ticks: mergedTicks,
      feedHealth: serverHealth || {
        source: 'LIVE_FEED',
        isCircuitBreakerTripped: false,
        errorCount: 0,
        latencyMs: 18,
      },
    };
  },

  getChaosState(): StoredChaosState {
    return readStorage<StoredChaosState>(STORAGE_KEYS.CHAOS, () => ({
      simulatedNetworkDrop: false,
      forceStale: false,
    }));
  },

  setChaosState(simulatedNetworkDrop: boolean, forceStale: boolean = false): StoredChaosState {
    const next = { simulatedNetworkDrop, forceStale };
    writeStorage(STORAGE_KEYS.CHAOS, next);
    if (!simulatedNetworkDrop && !forceStale) {
      this.clearShocks();
    }
    return next;
  },
};
