import {
  Watchlist,
  SessionSnapshot,
  MeaningfulChange,
  SensitivityConfig,
  StockDeepDiveResponse,
  StockTick,
  StockHistoricalCandle,
  STOCK_DEFINITIONS,
  buildMarketOpenSnapshot,
  buildTimeTravelSnapshot,
  evaluateMarketState,
  evaluateStockAnomaly,
  generateFallbackMarketData,
} from '@pulsemark/shared';
import { localStore } from './local-store';

export function getCleanApiBase(): string {
  if (process.env.NEXT_PUBLIC_USE_EXTERNAL_API !== 'true') {
    return '';
  }

  const rawApiUrl = process.env.NEXT_PUBLIC_API_URL || '';
  const cleanBase = rawApiUrl.replace(/\/api\/?$/, '').replace(/\/+$/, '');

  if (typeof window !== 'undefined' && window.location.protocol === 'https:' && cleanBase.startsWith('http://')) {
    return '';
  }

  return cleanBase;
}

async function fetchRawJson<T>(url: string, options?: RequestInit): Promise<T> {
  const normalizedUrl = url.startsWith('/') ? url : `/${url}`;
  const apiBase = getCleanApiBase();
  const targetUrl = apiBase ? `${apiBase}${normalizedUrl}` : normalizedUrl;
  const res = await fetch(targetUrl, {
    ...options,
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`API error ${res.status}: ${errBody}`);
  }

  return (await res.json()) as T;
}

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const json: any = await fetchRawJson(url, options);
  return json.data !== undefined ? json.data : json;
}

async function fetchServerQuotes(extraSymbols: string[] = []): Promise<{ ticks: StockTick[]; feedHealth: any }> {
  const watched = Array.from(new Set([...localStore.getAllWatchedSymbols(), ...extraSymbols]));
  const query = watched.length > 0 ? `?symbols=${encodeURIComponent(watched.join(','))}` : '';

  try {
    const res = await fetchRawJson<{ success: boolean; data: StockTick[]; feedHealth?: any }>(
      `/api/stocks${query}`
    );
    const ticks = res.data || [];
    localStore.saveLastTicks(ticks);
    return localStore.applyShocksAndChaos(ticks, res.feedHealth);
  } catch {
    const cached = localStore.getLastTicks();
    const fallbackTicks = cached.length > 0 ? cached : generateFallbackMarketData().ticks;
    return localStore.applyShocksAndChaos(fallbackTicks, {
      source: 'SYNTHETIC_MOCK_FEED',
      isCircuitBreakerTripped: true,
      errorCount: 1,
      latencyMs: 0,
    });
  }
}

function evaluateWithAuditLogging(
  ticks: StockTick[],
  snapshot: SessionSnapshot,
  config: SensitivityConfig
) {
  const evaluation = evaluateMarketState(ticks, snapshot, config);

  for (const item of evaluation.attentionDesk) {
    for (const reason of item.reasons) {
      if (reason.severity === 'critical' || reason.severity === 'high') {
        const existingLogs = localStore.getAuditLogs(item.symbol);
        const alreadyLogged = existingLogs.some(
          (l) => l.title === reason.label && Date.now() - new Date(l.timestamp).getTime() < 300000
        );
        if (!alreadyLogged) {
          localStore.addAuditLog({
            symbol: item.symbol,
            triggerType: reason.type,
            title: reason.label,
            details: reason.description,
            deltaAtTrigger: item.priceDelta,
            priceAtTrigger: item.currentPrice,
            severity: reason.severity,
            timestamp: new Date().toISOString(),
          });
        }
      }
    }
  }

  return evaluation;
}

const useExternalApi = process.env.NEXT_PUBLIC_USE_EXTERNAL_API === 'true';

export const api = {
  // Watchlists
  async getWatchlists(): Promise<Watchlist[]> {
    if (useExternalApi) return fetchJson<Watchlist[]>('/api/watchlists');
    return localStore.getWatchlists();
  },

  async searchSymbols(query?: string): Promise<{ symbol: string; name: string; price: number }[]> {
    if (useExternalApi) {
      const trimmed = query?.trim();
      const suffix = trimmed ? `?q=${encodeURIComponent(trimmed)}` : '';
      return fetchJson<{ symbol: string; name: string; price: number }[]>(`/api/watchlists/search-symbols${suffix}`);
    }
    const trimmed = query?.trim() || '';
    if (trimmed.length >= 2) {
      try {
        const res = await fetchRawJson<{
          success: boolean;
          data: { symbol: string; name: string; price: number }[];
        }>(`/api/stocks/search?q=${encodeURIComponent(trimmed)}`);
        if (res.data && res.data.length > 0) {
          return res.data;
        }
      } catch {
        // fall through to loaded catalog
      }
    }
    const { ticks } = await fetchServerQuotes();
    if (ticks.length > 0) {
      return ticks.map((t) => ({ symbol: t.symbol, name: t.name, price: t.price }));
    }
    return STOCK_DEFINITIONS.map((d) => ({ symbol: d.symbol, name: d.name, price: d.basePrice }));
  },

  async createWatchlist(name: string, description?: string): Promise<Watchlist> {
    if (useExternalApi) {
      return fetchJson<Watchlist>('/api/watchlists', {
        method: 'POST',
        body: JSON.stringify({ name, description }),
      });
    }
    return localStore.createWatchlist(name.trim(), description?.trim());
  },

  async updateWatchlist(id: string, updates: Partial<Watchlist>): Promise<Watchlist> {
    if (useExternalApi) {
      return fetchJson<Watchlist>(`/api/watchlists/${id}`, {
        method: 'PUT',
        body: JSON.stringify(updates),
      });
    }
    const updated = localStore.updateWatchlist(id, updates);
    if (!updated) throw new Error('Watchlist not found');
    return updated;
  },

  async deleteWatchlist(id: string): Promise<void> {
    if (useExternalApi) {
      return fetchJson<void>(`/api/watchlists/${id}`, { method: 'DELETE' });
    }
    localStore.deleteWatchlist(id);
  },

  async addTicker(watchlistId: string, symbol: string, name?: string, price?: number): Promise<Watchlist> {
    if (useExternalApi) {
      return fetchJson<Watchlist>(`/api/watchlists/${watchlistId}/items`, {
        method: 'POST',
        body: JSON.stringify({ symbol, name }),
      });
    }
    const upperSym = symbol.toUpperCase();
    let cachedTick = localStore.getLastTicks().find((t) => t.symbol === upperSym);
    if (!cachedTick) {
      const { ticks } = await fetchServerQuotes([upperSym]);
      cachedTick = ticks.find((t) => t.symbol === upperSym);
    }
    const stockName = name || cachedTick?.name || upperSym;
    const updated = localStore.addTickerToWatchlist(
      watchlistId,
      upperSym,
      stockName,
      price ?? cachedTick?.price
    );
    if (!updated) throw new Error('Watchlist not found');
    return updated;
  },

  async removeTicker(watchlistId: string, symbol: string): Promise<Watchlist> {
    if (useExternalApi) {
      return fetchJson<Watchlist>(`/api/watchlists/${watchlistId}/items/${encodeURIComponent(symbol)}`, {
        method: 'DELETE',
      });
    }
    const updated = localStore.removeTickerFromWatchlist(watchlistId, symbol);
    if (!updated) throw new Error('Watchlist not found');
    return updated;
  },

  // Session
  async getSessionSnapshot(): Promise<{
    snapshot: SessionSnapshot;
    attentionDesk: MeaningfulChange[];
    allEvaluations: MeaningfulChange[];
    ticks: StockTick[];
    feedHealth: any;
  }> {
    if (useExternalApi) return fetchJson('/api/session/snapshot');

    const { ticks, feedHealth } = await fetchServerQuotes();
    const snapshot = localStore.getOrCreateSnapshot(ticks);
    const config = localStore.getSettings();
    const evaluation = evaluateWithAuditLogging(ticks, snapshot, config);

    return {
      snapshot,
      attentionDesk: evaluation.attentionDesk,
      allEvaluations: evaluation.allEvaluations,
      ticks,
      feedHealth,
    };
  },

  async commitSnapshot(): Promise<SessionSnapshot> {
    if (useExternalApi) {
      return fetchJson<SessionSnapshot>('/api/session/snapshot', {
        method: 'POST',
        body: JSON.stringify({}),
      });
    }
    const { ticks } = await fetchServerQuotes();
    return localStore.commitSnapshot(ticks);
  },

  async sendHeartbeat(): Promise<{ success: boolean; lastActiveAt: string }> {
    if (useExternalApi) {
      return fetchJson('/api/session/heartbeat', {
        method: 'POST',
        body: JSON.stringify({}),
      });
    }
    return localStore.touchHeartbeat(localStore.getLastTicks());
  },

  async getSettings(): Promise<SensitivityConfig> {
    if (useExternalApi) return fetchJson<SensitivityConfig>('/api/session/settings');
    return localStore.getSettings();
  },

  async updateSettings(config: Partial<SensitivityConfig>): Promise<SensitivityConfig> {
    if (useExternalApi) {
      return fetchJson<SensitivityConfig>('/api/session/settings', {
        method: 'PUT',
        body: JSON.stringify(config),
      });
    }
    return localStore.updateSettings(config);
  },

  // Stock Deep Dive
  async getStockDeepDive(symbol: string): Promise<StockDeepDiveResponse> {
    const encodedSym = encodeURIComponent(symbol.toUpperCase());
    if (useExternalApi) {
      return fetchJson<StockDeepDiveResponse>(`/api/stocks/${encodedSym}`);
    }

    const upperSym = symbol.toUpperCase();
    const res = await fetchRawJson<{
      success: boolean;
      data: { tick: StockTick; history: StockHistoricalCandle[]; feedHealth?: any };
    }>(`/api/stocks/${encodedSym}`);

    const activeShocks = localStore.getActiveShocks();
    const tick = activeShocks[upperSym]?.tick ?? res.data.tick;
    const rawHistory = res.data.history || [];

    const snapshot = localStore.getOrCreateSnapshot([tick]);
    const benchmark = snapshot.prices[upperSym] ?? null;
    const config = localStore.getSettings();
    const anomaly = evaluateStockAnomaly(tick, benchmark, config);
    const auditLogs = localStore.getAuditLogs(upperSym);

    const history = rawHistory.map((candle, idx, arr) => {
      const isLatest = idx === arr.length - 1;
      const isAnomalyPoint = isLatest && anomaly.requiresAttention;
      return {
        ...candle,
        isAnomalyPoint,
        anomalyReason: isAnomalyPoint ? anomaly.reasons[0]?.label : candle.anomalyReason,
      };
    });

    const benchmarkPrice = benchmark?.price ?? tick.openPrice;
    const benchmarkVolume = benchmark?.volume ?? Math.floor(tick.avgVolume30d / 20);
    const benchmarkVWAP = benchmark?.vwap ?? tick.vwap;

    const priceDelta = Number((tick.price - benchmarkPrice).toFixed(2));
    const priceDeltaPercent = benchmarkPrice > 0 ? Number(((priceDelta / benchmarkPrice) * 100).toFixed(2)) : 0;
    const volumeDelta = tick.volume - benchmarkVolume;
    const vwapDelta = Number((tick.vwap - benchmarkVWAP).toFixed(2));
    const dayRangeExpanded = benchmark
      ? tick.dayHigh > benchmark.dayHigh || tick.dayLow < benchmark.dayLow
      : false;

    return {
      symbol: tick.symbol,
      name: tick.name,
      current: tick,
      benchmark,
      benchmarkTime: snapshot.benchmarkTime,
      benchmarkLabel: snapshot.benchmarkLabel,
      delta: {
        priceDelta,
        priceDeltaPercent,
        volumeDelta,
        volumeRatio: tick.volumeRatio,
        vwapDelta,
        dayRangeExpanded,
      },
      anomaly,
      history,
      auditLogs,
    };
  },

  // Chaos & Evaluator Tools
  async injectVolatility(
    symbol: string,
    deltaPercent: number,
    volumeMultiplier: number = 3.0,
    reason?: string
  ): Promise<any> {
    if (useExternalApi) {
      return fetchJson('/api/chaos/inject-volatility', {
        method: 'POST',
        body: JSON.stringify({ symbol, deltaPercent, volumeMultiplier, reason }),
      });
    }

    const upperSym = symbol.toUpperCase();
    const { ticks } = await fetchServerQuotes();
    const baseTick = ticks.find((t) => t.symbol === upperSym);
    if (!baseTick) throw new Error(`Stock ${upperSym} not found`);

    const updatedTick = localStore.saveShock(upperSym, baseTick, deltaPercent, volumeMultiplier);
    const updatedTicks = ticks.map((t) => (t.symbol === upperSym ? updatedTick : t));
    const snapshot = localStore.getOrCreateSnapshot(updatedTicks);
    const benchmark = snapshot.prices[upperSym];
    const deltaAmount = benchmark ? updatedTick.price - benchmark.price : 0;

    const auditLog = localStore.addAuditLog({
      symbol: upperSym,
      triggerType: deltaPercent >= 0 ? 'PRICE_SURGE' : 'PRICE_DROP',
      title: reason || `Forced Volatility: ${deltaPercent >= 0 ? '+' : ''}${deltaPercent}% Shock`,
      details: `Simulated anomaly injected. Volume surge: ${volumeMultiplier}x, Price shifted to ₹${updatedTick.price.toFixed(2)}.`,
      deltaAtTrigger: Number(deltaAmount.toFixed(2)),
      priceAtTrigger: updatedTick.price,
      severity: Math.abs(deltaPercent) > 3 ? 'critical' : 'high',
      timestamp: new Date().toISOString(),
    });

    const marketState = evaluateWithAuditLogging(updatedTicks, snapshot, localStore.getSettings());
    return {
      tick: updatedTick,
      ticks: updatedTicks,
      auditLog,
      attentionDesk: marketState.attentionDesk,
      allEvaluations: marketState.allEvaluations,
      normalTrading: marketState.normalTrading,
    };
  },

  async simulateTimeTravel(minutesAgo: number, customLabel?: string): Promise<any> {
    if (useExternalApi) {
      return fetchJson('/api/chaos/time-travel', {
        method: 'POST',
        body: JSON.stringify({ minutesAgo, customLabel }),
      });
    }

    const { ticks } = await fetchServerQuotes();
    const fallbackSnapshot = buildTimeTravelSnapshot(ticks, minutesAgo, 'demo-user-groww', customLabel);

    try {
      const watched = localStore.getAllWatchedSymbols();
      const symParam = watched.length > 0 ? `&symbols=${encodeURIComponent(watched.join(','))}` : '';
      const res = await fetchRawJson<{
        success: boolean;
        data: { prices: Record<string, any>; benchmarkTime: string };
      }>(`/api/history?minutesAgo=${minutesAgo}${symParam}`);

      if (res?.data?.prices && Object.keys(res.data.prices).length > 0) {
        fallbackSnapshot.prices = {
          ...fallbackSnapshot.prices,
          ...res.data.prices,
        };
        fallbackSnapshot.benchmarkTime = res.data.benchmarkTime || fallbackSnapshot.benchmarkTime;
      }
    } catch {
      // Retain computed fallback snapshot if historical fetch fails
    }

    localStore.saveSnapshot(fallbackSnapshot);
    const evaluated = evaluateWithAuditLogging(ticks, fallbackSnapshot, localStore.getSettings());

    return {
      snapshot: fallbackSnapshot,
      attentionDesk: evaluated.attentionDesk,
      allEvaluations: evaluated.allEvaluations,
      normalTrading: evaluated.normalTrading,
      ticks,
    };
  },

  async simulateNetworkChaos(networkDrop: boolean, forceStale: boolean = false): Promise<any> {
    if (useExternalApi) {
      return fetchJson('/api/chaos/network', {
        method: 'POST',
        body: JSON.stringify({ networkDrop, forceStale }),
      });
    }

    localStore.setChaosState(networkDrop, forceStale);
    const { feedHealth } = await fetchServerQuotes();
    return feedHealth;
  },

  async resetChaos(): Promise<any> {
    if (useExternalApi) {
      return fetchJson('/api/chaos/reset', { method: 'POST' });
    }

    localStore.clearShocks();
    localStore.setChaosState(false, false);
    const { ticks, feedHealth } = await fetchServerQuotes();
    const freshSnapshot = buildMarketOpenSnapshot(ticks);
    localStore.saveSnapshot(freshSnapshot);
    const evaluated = evaluateWithAuditLogging(ticks, freshSnapshot, localStore.getSettings());

    return {
      snapshot: freshSnapshot,
      ticks,
      attentionDesk: evaluated.attentionDesk,
      allEvaluations: evaluated.allEvaluations,
      normalTrading: evaluated.normalTrading,
      feedHealth,
    };
  },
};
