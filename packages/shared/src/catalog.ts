import { AuditLogEntry, StockHistoricalCandle, StockTick, Watchlist } from './types.js';

export interface StockDefinition {
  symbol: string;
  name: string;
  basePrice: number;
  avgVolume30d: number;
  week52High: number;
  week52Low: number;
  volatility: number;
}

/**
 * Canonical mapping from PulseMark NSE symbols to Yahoo Finance tickers.
 */
export const SYMBOL_TO_YAHOO: Record<string, string> = {
  TATAMOTORS: 'TMCV.NS',
  INFY: 'INFY.NS',
  TCS: 'TCS.NS',
  RELIANCE: 'RELIANCE.NS',
  HDFCBANK: 'HDFCBANK.NS',
  ITC: 'ITC.NS',
  ICICIBANK: 'ICICIBANK.NS',
  BHARTIARTL: 'BHARTIARTL.NS',
  SBIN: 'SBIN.NS',
  BAJFINANCE: 'BAJFINANCE.NS',
  MARUTI: 'MARUTI.NS',
  'M&M': 'M&M.NS',
  LT: 'LT.NS',
  TITAN: 'TITAN.NS',
  SUNPHARMA: 'SUNPHARMA.NS',
  KOTAKBANK: 'KOTAKBANK.NS',
  AXISBANK: 'AXISBANK.NS',
  WIPRO: 'WIPRO.NS',
};

export const YAHOO_TO_SYMBOL: Record<string, string> = Object.entries(SYMBOL_TO_YAHOO).reduce(
  (acc, [sym, ySym]) => {
    acc[ySym] = sym;
    return acc;
  },
  {} as Record<string, string>
);

export const STOCK_DEFINITIONS: StockDefinition[] = [
  { symbol: 'TATAMOTORS', name: 'Tata Motors Ltd', basePrice: 458.20, avgVolume30d: 12500000, week52High: 469.20, week52Low: 380.50, volatility: 0.008 },
  { symbol: 'INFY', name: 'Infosys Limited', basePrice: 1130.00, avgVolume30d: 6800000, week52High: 1250.00, week52Low: 980.00, volatility: 0.006 },
  { symbol: 'TCS', name: 'Tata Consultancy Services', basePrice: 2820.00, avgVolume30d: 2400000, week52High: 3200.00, week52Low: 2400.00, volatility: 0.004 },
  { symbol: 'RELIANCE', name: 'Reliance Industries', basePrice: 1322.00, avgVolume30d: 7900000, week52High: 1600.00, week52Low: 1100.00, volatility: 0.005 },
  { symbol: 'HDFCBANK', name: 'HDFC Bank Limited', basePrice: 712.10, avgVolume30d: 18000000, week52High: 850.00, week52Low: 620.00, volatility: 0.005 },
  { symbol: 'ITC', name: 'ITC Limited', basePrice: 264.10, avgVolume30d: 11000000, week52High: 310.00, week52Low: 220.00, volatility: 0.003 },
  { symbol: 'ICICIBANK', name: 'ICICI Bank Ltd', basePrice: 1423.20, avgVolume30d: 14000000, week52High: 1550.00, week52Low: 1150.00, volatility: 0.006 },
  { symbol: 'BHARTIARTL', name: 'Bharti Airtel Ltd', basePrice: 1840.00, avgVolume30d: 5500000, week52High: 1950.00, week52Low: 1350.00, volatility: 0.005 },
  { symbol: 'SBIN', name: 'State Bank of India', basePrice: 1016.10, avgVolume30d: 19000000, week52High: 1120.00, week52Low: 750.00, volatility: 0.007 },
  { symbol: 'BAJFINANCE', name: 'Bajaj Finance Ltd', basePrice: 1060.50, avgVolume30d: 1500000, week52High: 1250.00, week52Low: 850.00, volatility: 0.009 },
  { symbol: 'MARUTI', name: 'Maruti Suzuki India', basePrice: 12420.00, avgVolume30d: 480000, week52High: 13400.00, week52Low: 9250.00, volatility: 0.006 },
  { symbol: 'M&M', name: 'Mahindra & Mahindra', basePrice: 2755.00, avgVolume30d: 3200000, week52High: 3010.00, week52Low: 1450.00, volatility: 0.008 },
  { symbol: 'LT', name: 'Larsen & Toubro', basePrice: 3560.00, avgVolume30d: 2100000, week52High: 3919.00, week52Low: 2860.00, volatility: 0.005 },
  { symbol: 'TITAN', name: 'Titan Company Ltd', basePrice: 5020.00, avgVolume30d: 1100000, week52High: 5400.00, week52Low: 3200.00, volatility: 0.007 },
  { symbol: 'SUNPHARMA', name: 'Sun Pharma Industries', basePrice: 1585.00, avgVolume30d: 3900000, week52High: 1720.00, week52Low: 1080.00, volatility: 0.005 },
  { symbol: 'KOTAKBANK', name: 'Kotak Mahindra Bank', basePrice: 424.50, avgVolume30d: 4200000, week52High: 550.00, week52Low: 350.00, volatility: 0.006 },
  { symbol: 'AXISBANK', name: 'Axis Bank Ltd', basePrice: 1195.00, avgVolume30d: 8500000, week52High: 1339.00, week52Low: 960.00, volatility: 0.006 },
  { symbol: 'WIPRO', name: 'Wipro Limited', basePrice: 176.40, avgVolume30d: 7100000, week52High: 220.00, week52Low: 130.00, volatility: 0.006 },
];

/**
 * Returns fresh default watchlists across the three market decks.
 */
export function createInitialWatchlists(): Watchlist[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'wl-tech-leaders',
      name: 'Tech & Heavyweights',
      description: 'Premier Indian IT & Conglomerate Leaders',
      isDefault: true,
      createdAt: now,
      updatedAt: now,
      items: [
        { symbol: 'TATAMOTORS', name: 'Tata Motors Ltd', orderIndex: 0, addedAt: now },
        { symbol: 'INFY', name: 'Infosys Limited', orderIndex: 1, addedAt: now },
        { symbol: 'TCS', name: 'Tata Consultancy Services', orderIndex: 2, addedAt: now },
        { symbol: 'RELIANCE', name: 'Reliance Industries', orderIndex: 3, addedAt: now },
        { symbol: 'HDFCBANK', name: 'HDFC Bank Limited', orderIndex: 4, addedAt: now },
        { symbol: 'ITC', name: 'ITC Limited', orderIndex: 5, addedAt: now },
        { symbol: 'ICICIBANK', name: 'ICICI Bank Ltd', orderIndex: 6, addedAt: now },
        { symbol: 'BHARTIARTL', name: 'Bharti Airtel Ltd', orderIndex: 7, addedAt: now },
      ],
    },
    {
      id: 'wl-banking-finance',
      name: 'Banking & Financials',
      description: 'High liquidity banking & NBFC watch',
      isDefault: false,
      createdAt: now,
      updatedAt: now,
      items: [
        { symbol: 'HDFCBANK', name: 'HDFC Bank Limited', orderIndex: 0, addedAt: now },
        { symbol: 'ICICIBANK', name: 'ICICI Bank Ltd', orderIndex: 1, addedAt: now },
        { symbol: 'SBIN', name: 'State Bank of India', orderIndex: 2, addedAt: now },
        { symbol: 'BAJFINANCE', name: 'Bajaj Finance Ltd', orderIndex: 3, addedAt: now },
        { symbol: 'KOTAKBANK', name: 'Kotak Mahindra Bank', orderIndex: 4, addedAt: now },
        { symbol: 'AXISBANK', name: 'Axis Bank Ltd', orderIndex: 5, addedAt: now },
      ],
    },
    {
      id: 'wl-auto-manufacturing',
      name: 'Auto & Industrials',
      description: 'High beta cyclical & manufacturing giants',
      isDefault: false,
      createdAt: now,
      updatedAt: now,
      items: [
        { symbol: 'TATAMOTORS', name: 'Tata Motors Ltd', orderIndex: 0, addedAt: now },
        { symbol: 'MARUTI', name: 'Maruti Suzuki India', orderIndex: 1, addedAt: now },
        { symbol: 'M&M', name: 'Mahindra & Mahindra', orderIndex: 2, addedAt: now },
        { symbol: 'LT', name: 'Larsen & Toubro', orderIndex: 3, addedAt: now },
        { symbol: 'TITAN', name: 'Titan Company Ltd', orderIndex: 4, addedAt: now },
        { symbol: 'SUNPHARMA', name: 'Sun Pharma Industries', orderIndex: 5, addedAt: now },
      ],
    },
  ];
}

/**
 * Returns seeded audit log entries illustrating market triggers.
 */
export function createInitialAuditLogs(): AuditLogEntry[] {
  const now = Date.now();
  return [
    {
      id: 'audit-seed-1',
      symbol: 'TATAMOTORS',
      triggerType: 'VOLUME_SPIKE',
      title: 'Volume: 2.1x normal',
      details: 'Heavy commercial vehicle block delivery detected on NSE during morning session.',
      deltaAtTrigger: 2.40,
      priceAtTrigger: 458.20,
      severity: 'high',
      timestamp: new Date(now - 25 * 60 * 1000).toISOString(),
    },
    {
      id: 'audit-seed-2',
      symbol: 'TATAMOTORS',
      triggerType: 'VWAP_DIVERGENCE',
      title: 'VWAP Divergence +0.8%',
      details: 'Price expanded above intraday volume-weighted average price ₹455.70.',
      deltaAtTrigger: 3.65,
      priceAtTrigger: 459.35,
      severity: 'high',
      timestamp: new Date(now - 55 * 60 * 1000).toISOString(),
    },
    {
      id: 'audit-seed-3',
      symbol: 'INFY',
      triggerType: 'RESISTANCE_BREAKOUT',
      title: "Broke Day's Resistance",
      details: 'Price pierced above the morning session high of ₹1,130.00.',
      deltaAtTrigger: 8.50,
      priceAtTrigger: 1134.20,
      severity: 'high',
      timestamp: new Date(now - 40 * 60 * 1000).toISOString(),
    },
    {
      id: 'audit-seed-4',
      symbol: 'RELIANCE',
      triggerType: 'PRICE_SURGE',
      title: 'Delta: +₹14.20 (+1.1%) since logout',
      details: 'Steady energy sector buying momentum since previous session snapshot.',
      deltaAtTrigger: 14.20,
      priceAtTrigger: 1324.50,
      severity: 'high',
      timestamp: new Date(now - 90 * 60 * 1000).toISOString(),
    },
  ];
}

/**
 * Checks whether an audit log entry is clean (excludes legacy pre-split / impossible triggers).
 */
export function isValidAuditLogEntry(log: Pick<AuditLogEntry, 'title' | 'details' | 'deltaAtTrigger' | 'priceAtTrigger'>): boolean {
  const isExtremeArtificialDrop =
    /(-[2-9]\d+(\.\d+)?%)/.test(log.title) ||
    /(-[2-9]\d+(\.\d+)?%)/.test(log.details) ||
    log.title.includes('53.') ||
    log.title.includes('54.') ||
    log.details.includes('53.') ||
    log.details.includes('54.');

  const isLegacyStaleBasePrice =
    log.details.includes('985') ||
    log.details.includes('984') ||
    log.details.includes('2894') ||
    log.details.includes('4108') ||
    log.details.includes('1465') ||
    log.details.includes('1482') ||
    log.details.includes('1780');

  const isImpossibleDelta =
    log.deltaAtTrigger !== undefined &&
    log.priceAtTrigger !== undefined &&
    log.priceAtTrigger > 0 &&
    Math.abs(log.deltaAtTrigger) / log.priceAtTrigger > 0.20;

  return !isExtremeArtificialDrop && !isLegacyStaleBasePrice && !isImpossibleDelta;
}

/**
 * Generates deterministic-seeded synthetic market ticks and 5m candle history as Tier-3 fallback.
 */
export function generateFallbackMarketData(): {
  ticks: StockTick[];
  candlesBySymbol: Record<string, StockHistoricalCandle[]>;
} {
  const now = new Date();
  const marketOpen = new Date(now);
  marketOpen.setHours(9, 15, 0, 0);

  const ticks: StockTick[] = [];
  const candlesBySymbol: Record<string, StockHistoricalCandle[]> = {};

  for (const def of STOCK_DEFINITIONS) {
    const openPrice = def.basePrice;
    const prevClose = Number((openPrice * 0.996).toFixed(2));
    let currentPrice = openPrice;
    let dayHigh = openPrice;
    let dayLow = openPrice;
    const sparkline: number[] = [prevClose, openPrice];
    const candles: StockHistoricalCandle[] = [];

    let runningVolume = 0;
    let runningValue = 0;

    for (let i = 0; i < 40; i++) {
      const pointTime = new Date(marketOpen.getTime() + i * 5 * 60 * 1000);
      const stepPct = (Math.random() - 0.495) * def.volatility;
      const candleOpen = currentPrice;
      currentPrice = Number(Math.max(def.week52Low * 0.95, currentPrice * (1 + stepPct)).toFixed(2));
      const candleHigh = Number(Math.max(candleOpen, currentPrice, currentPrice * (1 + Math.random() * 0.002)).toFixed(2));
      const candleLow = Number(Math.min(candleOpen, currentPrice, currentPrice * (1 - Math.random() * 0.002)).toFixed(2));
      const candleClose = currentPrice;

      dayHigh = Math.max(dayHigh, candleHigh);
      dayLow = Math.min(dayLow, candleLow);

      const candleVolume = Math.floor(Math.random() * (def.avgVolume30d / 75)) + 5000;
      runningVolume += candleVolume;
      runningValue += candleClose * candleVolume;
      const currentVWAP = Number((runningValue / runningVolume).toFixed(2));

      sparkline.push(currentPrice);
      candles.push({
        timestamp: pointTime.toISOString(),
        open: candleOpen,
        high: candleHigh,
        low: candleLow,
        close: candleClose,
        volume: candleVolume,
        vwap: currentVWAP,
        isAnomalyPoint: false,
      });
    }

    let initialVolumeRatio = 1.0;
    if (def.symbol === 'TATAMOTORS') {
      currentPrice = Number((openPrice * 1.008).toFixed(2));
      dayHigh = Math.max(dayHigh, currentPrice);
      initialVolumeRatio = 2.1;
      sparkline[sparkline.length - 1] = currentPrice;
      const lastCandle = candles[candles.length - 1];
      if (lastCandle) {
        lastCandle.close = currentPrice;
        lastCandle.high = Math.max(lastCandle.high, currentPrice);
        lastCandle.isAnomalyPoint = true;
        lastCandle.anomalyReason = 'Institutional Volume Spike & Trend Continuation';
      }
    } else if (def.symbol === 'INFY') {
      currentPrice = Number((openPrice * 0.992).toFixed(2));
      dayLow = Math.min(dayLow, currentPrice);
      initialVolumeRatio = 1.8;
      sparkline[sparkline.length - 1] = currentPrice;
      const lastCandle = candles[candles.length - 1];
      if (lastCandle) {
        lastCandle.close = currentPrice;
        lastCandle.low = Math.min(lastCandle.low, currentPrice);
        lastCandle.isAnomalyPoint = true;
        lastCandle.anomalyReason = 'Support Test Near Session Low';
      }
    } else if (def.symbol === 'RELIANCE') {
      initialVolumeRatio = 0.45;
    }

    const spread = Number((currentPrice * 0.0003).toFixed(2));
    const bidPrice = Number((currentPrice - spread / 2).toFixed(2));
    const askPrice = Number((currentPrice + spread / 2).toFixed(2));
    const change24h = Number((currentPrice - prevClose).toFixed(2));
    const change24hPercent = Number(((change24h / prevClose) * 100).toFixed(2));
    const vwap = Number((runningValue / (runningVolume || 1)).toFixed(2));

    ticks.push({
      symbol: def.symbol,
      name: def.name,
      price: currentPrice,
      change24h,
      change24hPercent,
      volume: runningVolume,
      avgVolume30d: def.avgVolume30d,
      volumeRatio: initialVolumeRatio,
      dayHigh,
      dayLow,
      week52High: def.week52High,
      week52Low: def.week52Low,
      openPrice,
      prevClose,
      vwap,
      bidPrice,
      askPrice,
      spread,
      timestamp: now.toISOString(),
      sparkline,
      isStale: false,
    });
    candlesBySymbol[def.symbol] = candles;
  }

  return { ticks, candlesBySymbol };
}
