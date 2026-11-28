import YahooFinance from 'yahoo-finance2';
import {
  StockHistoricalCandle,
  StockTick,
  SYMBOL_TO_YAHOO,
  YAHOO_TO_SYMBOL,
  generateFallbackMarketData,
} from '@pulsemark/shared';

export type ServerFeedSource = 'LIVE_FEED' | 'STALE_REDIS_CACHE' | 'SYNTHETIC_MOCK_FEED';

export interface ServerFeedHealth {
  source: ServerFeedSource;
  isCircuitBreakerTripped: boolean;
  lastSuccessfulIngest: string;
  errorCount: number;
  simulatedNetworkDrop: boolean;
  latencyMs: number;
  provider: string;
}

const CACHE_TTL_MS = 2500;
const YAHOO_TIMEOUT_MS = 6000;

const yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] });

let cachedResult: { ticks: StockTick[]; fetchedAt: number; health: ServerFeedHealth } | null = null;
const sparklineHistory = new Map<string, number[]>();
let fallbackSnapshot: ReturnType<typeof generateFallbackMarketData> | null = null;

function getFallbackData() {
  if (!fallbackSnapshot) {
    fallbackSnapshot = generateFallbackMarketData();
  }
  return fallbackSnapshot;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

/**
 * Fetches batch NSE quotes from Yahoo Finance with warm caching and 3-tier fallback.
 */
export async function getMarketQuotes(): Promise<{ ticks: StockTick[]; feedHealth: ServerFeedHealth }> {
  const nowMs = Date.now();
  if (cachedResult && nowMs - cachedResult.fetchedAt < CACHE_TTL_MS) {
    return { ticks: cachedResult.ticks, feedHealth: cachedResult.health };
  }

  const start = Date.now();
  const yahooTickers = Object.values(SYMBOL_TO_YAHOO);

  try {
    const quotes = await withTimeout(yf.quote(yahooTickers), YAHOO_TIMEOUT_MS, 'Yahoo quote batch');
    if (!quotes || quotes.length === 0) {
      throw new Error('Empty quote response received from Yahoo Finance');
    }

    const nowIso = new Date().toISOString();
    const ticks: StockTick[] = [];

    for (const q of quotes) {
      if (!q.symbol) continue;
      const canonicalSymbol = YAHOO_TO_SYMBOL[q.symbol] || q.symbol.replace('.NS', '');

      const price = Number((q.regularMarketPrice ?? 0).toFixed(2));
      const prevClose = Number((q.regularMarketPreviousClose ?? price).toFixed(2));
      const openPrice = Number((q.regularMarketOpen ?? prevClose).toFixed(2));
      const change24h = Number((q.regularMarketChange ?? price - prevClose).toFixed(2));
      const change24hPercent = Number((q.regularMarketChangePercent ?? 0).toFixed(2));
      const volume = q.regularMarketVolume ?? 0;
      const avgVolume30d = q.averageDailyVolume3Month ?? 10000000;
      const volumeRatio = Number((avgVolume30d > 0 ? volume / avgVolume30d : 1.0).toFixed(1));
      const dayHigh = Number((q.regularMarketDayHigh ?? price).toFixed(2));
      const dayLow = Number((q.regularMarketDayLow ?? price).toFixed(2));
      const week52High = Number((q.fiftyTwoWeekHigh ?? price).toFixed(2));
      const week52Low = Number((q.fiftyTwoWeekLow ?? price).toFixed(2));
      const bidPrice = Number((q.bid ?? price).toFixed(2));
      const askPrice = Number((q.ask ?? price).toFixed(2));
      const spread = Number(Math.max(0.05, askPrice - bidPrice).toFixed(2));
      const vwap = Number((price * 0.998).toFixed(2));

      const prevSparkline = sparklineHistory.get(canonicalSymbol) || [prevClose, openPrice];
      const sparkline = [...prevSparkline.slice(-29), price];
      sparklineHistory.set(canonicalSymbol, sparkline);

      ticks.push({
        symbol: canonicalSymbol,
        name: q.shortName || q.longName || canonicalSymbol,
        price,
        change24h,
        change24hPercent,
        volume,
        avgVolume30d,
        volumeRatio,
        dayHigh,
        dayLow,
        week52High,
        week52Low,
        openPrice,
        prevClose,
        vwap,
        bidPrice,
        askPrice,
        spread,
        timestamp: nowIso,
        sparkline,
        isStale: false,
      });
    }

    const health: ServerFeedHealth = {
      source: 'LIVE_FEED',
      isCircuitBreakerTripped: false,
      lastSuccessfulIngest: nowIso,
      errorCount: 0,
      simulatedNetworkDrop: false,
      latencyMs: Date.now() - start,
      provider: 'Yahoo Finance (NSE Live Feed)',
    };

    cachedResult = { ticks, fetchedAt: Date.now(), health };
    return { ticks, feedHealth: health };
  } catch (err: any) {
    console.warn('[VercelFeed] Live quote fetch failed, using fallback:', err?.message || err);

    if (cachedResult && cachedResult.ticks.length > 0) {
      const staleHealth: ServerFeedHealth = {
        ...cachedResult.health,
        source: 'STALE_REDIS_CACHE',
        isCircuitBreakerTripped: true,
        errorCount: cachedResult.health.errorCount + 1,
        latencyMs: Date.now() - start,
        provider: 'Warm Cache Snapshot (Fallback)',
      };
      return {
        ticks: cachedResult.ticks.map((t) => ({ ...t, isStale: true })),
        feedHealth: staleHealth,
      };
    }

    const fallback = getFallbackData();
    const mockHealth: ServerFeedHealth = {
      source: 'SYNTHETIC_MOCK_FEED',
      isCircuitBreakerTripped: true,
      lastSuccessfulIngest: new Date().toISOString(),
      errorCount: 1,
      simulatedNetworkDrop: false,
      latencyMs: Date.now() - start,
      provider: 'Synthetic Market Evaluator (Fallback)',
    };
    return { ticks: fallback.ticks, feedHealth: mockHealth };
  }
}

/**
 * Fetches 5-minute intraday candles for a symbol from Yahoo Finance with synthetic fallback.
 */
export async function getStockIntradayHistory(
  symbol: string,
  fallbackPrice?: number
): Promise<StockHistoricalCandle[]> {
  const upperSym = symbol.toUpperCase();
  const yahooTicker = SYMBOL_TO_YAHOO[upperSym] || `${upperSym}.NS`;

  try {
    const period1 = new Date(Date.now() - 48 * 60 * 60 * 1000);
    const chartResult = await withTimeout(
      yf.chart(yahooTicker, { period1, interval: '5m' }),
      YAHOO_TIMEOUT_MS,
      `Yahoo chart ${yahooTicker}`
    );

    if (chartResult?.quotes?.length) {
      let cumulativeVolume = 0;
      let cumulativeValue = 0;

      const history = chartResult.quotes
        .filter((q) => q.close !== null && q.close !== undefined)
        .slice(-40)
        .map((q) => {
          const open = Number((q.open ?? q.close ?? fallbackPrice ?? 0).toFixed(2));
          const high = Number((q.high ?? open).toFixed(2));
          const low = Number((q.low ?? open).toFixed(2));
          const close = Number((q.close ?? open).toFixed(2));
          const volume = q.volume ?? 0;

          cumulativeVolume += volume;
          cumulativeValue += close * (volume || 1);
          const vwap = Number((cumulativeValue / (cumulativeVolume || 1)).toFixed(2));

          return {
            timestamp: q.date instanceof Date ? q.date.toISOString() : new Date(q.date).toISOString(),
            open,
            high,
            low,
            close,
            volume,
            vwap,
            isAnomalyPoint: false,
          };
        });

      if (history.length > 0) {
        return history;
      }
    }
  } catch (err: any) {
    console.warn(`[VercelFeed] Chart query for ${yahooTicker} failed, using fallback:`, err?.message || err);
  }

  return getFallbackData().candlesBySymbol[upperSym] ?? [];
}
