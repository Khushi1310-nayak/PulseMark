import YahooFinance from 'yahoo-finance2';
import {
  BenchmarkPricePoint,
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

interface IntradayCacheEntry {
  fetchedAt: number;
  candles: StockHistoricalCandle[];
  sparkline: number[];
  vwap: number;
}

const QUOTE_CACHE_TTL_MS = 2500;
const INTRADAY_CACHE_TTL_MS = 60000;
const YAHOO_TIMEOUT_MS = 6500;

const yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] });

let cachedResult: {
  ticksBySymbol: Map<string, StockTick>;
  fetchedAt: number;
  health: ServerFeedHealth;
} | null = null;

const intradayCache = new Map<string, IntradayCacheEntry>();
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

export function resolveYahooTicker(symbol: string): string {
  const upper = symbol.trim().toUpperCase();
  if (SYMBOL_TO_YAHOO[upper]) return SYMBOL_TO_YAHOO[upper];
  if (upper.endsWith('.NS') || upper.endsWith('.BO')) return upper;
  return `${upper}.NS`;
}

export function resolveCanonicalSymbol(yahooTicker: string): string {
  const upper = yahooTicker.trim().toUpperCase();
  if (YAHOO_TO_SYMBOL[upper]) return YAHOO_TO_SYMBOL[upper];
  return upper.replace(/\.(NS|BO)$/i, '');
}

async function fetchAndCacheIntraday(symbol: string): Promise<IntradayCacheEntry | null> {
  const upperSym = symbol.toUpperCase();
  const cached = intradayCache.get(upperSym);
  if (cached && Date.now() - cached.fetchedAt < INTRADAY_CACHE_TTL_MS) {
    return cached;
  }

  const yahooTicker = resolveYahooTicker(upperSym);
  try {
    const period1 = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);
    const chartResult = await withTimeout(
      yf.chart(yahooTicker, { period1, interval: '5m' }),
      YAHOO_TIMEOUT_MS,
      `Yahoo 5m chart ${yahooTicker}`
    );

    const validQuotes = (chartResult?.quotes || []).filter(
      (q) => q.close !== null && q.close !== undefined
    );

    if (validQuotes.length === 0) return null;

    // Group cumulative VWAP on the most recent trading day present in candles
    const latestDateStr = new Date(validQuotes[validQuotes.length - 1].date).toDateString();
    let cumulativeVolume = 0;
    let cumulativeValue = 0;

    const recentQuotes = validQuotes.slice(-40);
    const candles: StockHistoricalCandle[] = recentQuotes.map((q) => {
      const open = Number((q.open ?? q.close ?? 0).toFixed(2));
      const high = Number((q.high ?? open).toFixed(2));
      const low = Number((q.low ?? open).toFixed(2));
      const close = Number((q.close ?? open).toFixed(2));
      const volume = q.volume ?? 0;

      const typicalPrice = (high + low + close) / 3;
      if (new Date(q.date).toDateString() === latestDateStr) {
        cumulativeVolume += volume;
        cumulativeValue += typicalPrice * volume;
      }

      const runningVwap =
        cumulativeVolume > 0 ? Number((cumulativeValue / cumulativeVolume).toFixed(2)) : close;

      return {
        timestamp: q.date instanceof Date ? q.date.toISOString() : new Date(q.date).toISOString(),
        open,
        high,
        low,
        close,
        volume,
        vwap: runningVwap,
        isAnomalyPoint: false,
      };
    });

    // Calculate true session VWAP across all latest-day 5m bars
    let sessionVol = 0;
    let sessionVal = 0;
    for (const q of validQuotes) {
      if (new Date(q.date).toDateString() !== latestDateStr) continue;
      const c = q.close ?? 0;
      const h = q.high ?? c;
      const l = q.low ?? c;
      const v = q.volume ?? 0;
      sessionVol += v;
      sessionVal += ((h + l + c) / 3) * v;
    }

    const latestClose = candles[candles.length - 1]?.close ?? 0;
    const vwap = sessionVol > 0 ? Number((sessionVal / sessionVol).toFixed(2)) : latestClose;
    const sparkline = candles.slice(-24).map((c) => c.close);

    const entry: IntradayCacheEntry = {
      fetchedAt: Date.now(),
      candles,
      sparkline,
      vwap,
    };
    intradayCache.set(upperSym, entry);
    return entry;
  } catch (err: any) {
    console.warn(`[VercelFeed] Intraday fetch failed for ${yahooTicker}:`, err?.message || err);
    return cached ?? null;
  }
}

/**
 * Fetches batch NSE quotes (default 18 + any extra custom symbols) with real 5m VWAP & sparklines.
 */
export async function getMarketQuotes(
  extraSymbols: string[] = []
): Promise<{ ticks: StockTick[]; feedHealth: ServerFeedHealth }> {
  const requestedSymbols = Array.from(
    new Set([
      ...Object.keys(SYMBOL_TO_YAHOO),
      ...extraSymbols.map((s) => s.trim().toUpperCase()).filter(Boolean),
    ])
  );

  const nowMs = Date.now();
  if (
    cachedResult &&
    nowMs - cachedResult.fetchedAt < QUOTE_CACHE_TTL_MS &&
    requestedSymbols.every((sym) => cachedResult!.ticksBySymbol.has(sym))
  ) {
    const ticks = requestedSymbols
      .map((sym) => cachedResult!.ticksBySymbol.get(sym))
      .filter((t): t is StockTick => Boolean(t));
    return { ticks, feedHealth: cachedResult.health };
  }

  const start = Date.now();
  const yahooTickers = requestedSymbols.map(resolveYahooTicker);

  try {
    const quotes = await withTimeout(yf.quote(yahooTickers), YAHOO_TIMEOUT_MS, 'Yahoo quote batch');
    if (!quotes || quotes.length === 0) {
      throw new Error('Empty quote response received from Yahoo Finance');
    }

    // Refresh stale/missing intraday 5m charts in parallel for real VWAP & sparklines
    const symbolsNeedingIntraday = requestedSymbols.filter((sym) => {
      const entry = intradayCache.get(sym);
      return !entry || nowMs - entry.fetchedAt >= INTRADAY_CACHE_TTL_MS;
    });

    if (symbolsNeedingIntraday.length > 0) {
      await Promise.allSettled(symbolsNeedingIntraday.map((sym) => fetchAndCacheIntraday(sym)));
    }

    const nowIso = new Date().toISOString();
    const ticks: StockTick[] = [];
    const nextMap = new Map<string, StockTick>(cachedResult?.ticksBySymbol || []);

    for (const q of quotes) {
      if (!q.symbol) continue;
      const canonicalSymbol = resolveCanonicalSymbol(q.symbol);
      const price = Number((q.regularMarketPrice ?? 0).toFixed(2));
      if (price <= 0) continue;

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

      // Preserve true exchange bid/ask when provided; avoid fake spread when market is closed
      const bidPrice = q.bid && q.bid > 0 ? Number(q.bid.toFixed(2)) : 0;
      const askPrice = q.ask && q.ask > 0 ? Number(q.ask.toFixed(2)) : 0;
      const spread =
        bidPrice > 0 && askPrice > 0 && askPrice >= bidPrice
          ? Number((askPrice - bidPrice).toFixed(2))
          : 0;

      const intraday = intradayCache.get(canonicalSymbol);
      const vwap = intraday && intraday.vwap > 0 ? intraday.vwap : price;
      const baseSparkline =
        intraday && intraday.sparkline.length > 0
          ? intraday.sparkline
          : [prevClose, openPrice];
      const sparkline =
        baseSparkline[baseSparkline.length - 1] === price
          ? baseSparkline
          : [...baseSparkline.slice(-29), price];

      const tick: StockTick = {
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
      };

      nextMap.set(canonicalSymbol, tick);
      ticks.push(tick);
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

    cachedResult = { ticksBySymbol: nextMap, fetchedAt: Date.now(), health };
    return { ticks, feedHealth: health };
  } catch (err: any) {
    console.warn('[VercelFeed] Live quote fetch failed, using fallback:', err?.message || err);

    if (cachedResult && cachedResult.ticksBySymbol.size > 0) {
      const staleTicks = requestedSymbols
        .map((sym) => cachedResult!.ticksBySymbol.get(sym))
        .filter((t): t is StockTick => Boolean(t))
        .map((t) => ({ ...t, isStale: true }));

      const staleHealth: ServerFeedHealth = {
        ...cachedResult.health,
        source: 'STALE_REDIS_CACHE',
        isCircuitBreakerTripped: true,
        errorCount: cachedResult.health.errorCount + 1,
        latencyMs: Date.now() - start,
        provider: 'Warm Cache Snapshot (Fallback)',
      };
      return { ticks: staleTicks, feedHealth: staleHealth };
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
export async function getStockIntradayHistory(symbol: string): Promise<StockHistoricalCandle[]> {
  const upperSym = symbol.toUpperCase();
  const entry = await fetchAndCacheIntraday(upperSym);
  if (entry && entry.candles.length > 0) {
    return entry.candles;
  }
  return getFallbackData().candlesBySymbol[upperSym] ?? [];
}

/**
 * Searches real NSE/BSE equities via Yahoo Finance and enriches with live prices.
 */
export async function searchYahooStocks(
  query: string
): Promise<{ symbol: string; name: string; price: number }[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    const { ticks } = await getMarketQuotes();
    return ticks.map((t) => ({ symbol: t.symbol, name: t.name, price: t.price }));
  }

  const searchRes = await withTimeout(
    yf.search(trimmed, { quotesCount: 15, newsCount: 0 }),
    YAHOO_TIMEOUT_MS,
    `Yahoo search ${trimmed}`
  );

  const indianQuotes = (searchRes?.quotes || [])
    .filter((q: any) => {
      const sym = String(q.symbol || '');
      return (sym.endsWith('.NS') || sym.endsWith('.BO')) && (q.quoteType === 'EQUITY' || !q.quoteType);
    })
    .slice(0, 10);

  if (indianQuotes.length === 0) return [];

  const tickers = indianQuotes.map((q: any) => String(q.symbol));
  const liveQuotes = await withTimeout(
    yf.quote(tickers),
    YAHOO_TIMEOUT_MS,
    `Yahoo search prices ${trimmed}`
  );

  const priceMap = new Map<string, { name: string; price: number }>();
  for (const lq of liveQuotes || []) {
    if (!lq.symbol) continue;
    priceMap.set(lq.symbol, {
      name: lq.shortName || lq.longName || resolveCanonicalSymbol(lq.symbol),
      price: Number((lq.regularMarketPrice ?? 0).toFixed(2)),
    });
  }

  const seen = new Set<string>();
  const results: { symbol: string; name: string; price: number }[] = [];

  for (const item of indianQuotes as any[]) {
    const rawTicker = String(item.symbol);
    const canonical = resolveCanonicalSymbol(rawTicker);
    if (seen.has(canonical)) continue;
    seen.add(canonical);

    const live = priceMap.get(rawTicker);
    if (!live || live.price <= 0) continue;

    results.push({
      symbol: canonical,
      name: live.name || item.shortname || item.longname || canonical,
      price: live.price,
    });
  }

  return results;
}

/**
 * Fetches real historical benchmark prices for Time Travel presets from Yahoo Finance candles.
 */
export async function getHistoricalBenchmarks(
  symbols: string[],
  minutesAgo: number
): Promise<{
  prices: Record<string, BenchmarkPricePoint>;
  benchmarkTime: string;
}> {
  const uniqueSymbols = Array.from(
    new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))
  );
  const useDaily = minutesAgo >= 1440;
  const interval = useDaily ? '1d' : '5m';
  const lookbackDays = useDaily ? 21 : 5;
  const period1 = new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000);

  const prices: Record<string, BenchmarkPricePoint> = {};
  let resolvedTimestamp = new Date(Date.now() - minutesAgo * 60 * 1000).toISOString();

  await Promise.allSettled(
    uniqueSymbols.map(async (sym) => {
      const yahooTicker = resolveYahooTicker(sym);
      const chart = await withTimeout(
        yf.chart(yahooTicker, { period1, interval }),
        YAHOO_TIMEOUT_MS,
        `Yahoo history ${yahooTicker}`
      );

      const bars = (chart?.quotes || []).filter((q) => q.close !== null && q.close !== undefined);
      if (bars.length === 0) return;

      const latestBar = bars[bars.length - 1];
      const latestMs = new Date(latestBar.date).getTime();
      const targetMs = latestMs - minutesAgo * 60 * 1000;

      // Pick the latest trading bar at or before targetMs (fallback to earliest bar)
      let chosen = bars[0];
      for (const bar of bars) {
        const barMs = new Date(bar.date).getTime();
        if (barMs <= targetMs) {
          chosen = bar;
        }
      }

      // Compute dayHigh / dayLow on that chosen trading date
      const chosenDateStr = new Date(chosen.date).toDateString();
      const sameDayBars = bars.filter((b) => new Date(b.date).toDateString() === chosenDateStr);
      let dayHigh = chosen.high ?? chosen.close ?? 0;
      let dayLow = chosen.low ?? chosen.close ?? 0;
      let cumVol = 0;
      let cumVal = 0;

      for (const b of sameDayBars) {
        const bMs = new Date(b.date).getTime();
        if (!useDaily && bMs > new Date(chosen.date).getTime()) continue;
        const c = b.close ?? 0;
        const h = b.high ?? c;
        const l = b.low ?? c;
        const v = b.volume ?? 0;
        dayHigh = Math.max(dayHigh, h);
        dayLow = Math.min(dayLow, l);
        cumVol += v;
        cumVal += ((h + l + c) / 3) * v;
      }

      const price = Number((chosen.close ?? 0).toFixed(2));
      const vwap = cumVol > 0 ? Number((cumVal / cumVol).toFixed(2)) : price;
      const barTime = new Date(chosen.date).toISOString();
      resolvedTimestamp = barTime;

      prices[sym] = {
        price,
        volume: cumVol > 0 ? cumVol : (chosen.volume ?? 0),
        timestamp: barTime,
        dayHigh: Number(dayHigh.toFixed(2)),
        dayLow: Number(dayLow.toFixed(2)),
        vwap,
        spread: 0,
      };
    })
  );

  return { prices, benchmarkTime: resolvedTimestamp };
}
