import { BenchmarkPricePoint, SessionSnapshot, StockTick } from './types.js';

/**
 * Builds a default market-open snapshot anchored to each tick's opening price.
 */
export function buildMarketOpenSnapshot(
  ticks: StockTick[],
  userId: string = 'demo-user-groww'
): SessionSnapshot {
  const now = new Date();
  const isWeekend = now.getDay() === 0 || now.getDay() === 6;
  const marketStatus = isWeekend ? 'WEEKEND' : 'OPEN';
  const label = `Today at ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} (Just now)`;
  const prices: Record<string, BenchmarkPricePoint> = {};

  for (const tick of ticks) {
    const benchmarkPrice = tick.openPrice > 0 ? tick.openPrice : tick.price;
    prices[tick.symbol] = {
      price: benchmarkPrice,
      volume: Math.floor(tick.avgVolume30d / 20),
      timestamp: now.toISOString(),
      dayHigh: tick.dayHigh > 0 ? tick.dayHigh : benchmarkPrice,
      dayLow: tick.dayLow > 0 ? tick.dayLow : benchmarkPrice,
      vwap: tick.vwap > 0 ? tick.vwap : benchmarkPrice,
      spread: tick.spread > 0 ? tick.spread : 0.05,
    };
  }

  return {
    sessionId: `sess-${Date.now()}`,
    userId,
    benchmarkTime: now.toISOString(),
    benchmarkLabel: label,
    marketStatus,
    prices,
    lastActiveAt: now.toISOString(),
    isFirstSession: true,
  };
}

/**
 * Builds an exit/commit snapshot from the latest live ticks.
 */
export function buildCommittedSnapshot(
  ticks: StockTick[],
  userId: string = 'demo-user-groww'
): SessionSnapshot {
  const now = new Date();
  const prices: Record<string, BenchmarkPricePoint> = {};

  for (const tick of ticks) {
    prices[tick.symbol] = {
      price: tick.price,
      volume: tick.volume,
      timestamp: now.toISOString(),
      dayHigh: tick.dayHigh,
      dayLow: tick.dayLow,
      vwap: tick.vwap,
      spread: tick.spread,
    };
  }

  return {
    sessionId: `sess-${Date.now()}`,
    userId,
    benchmarkTime: now.toISOString(),
    benchmarkLabel: `Today at ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} (Just now)`,
    marketStatus: 'OPEN',
    prices,
    lastActiveAt: now.toISOString(),
    isFirstSession: false,
  };
}

/**
 * Builds a simulated historical baseline snapshot for evaluator time-travel presets.
 */
export function buildTimeTravelSnapshot(
  ticks: StockTick[],
  minutesAgo: number,
  userId: string = 'demo-user-groww',
  customLabel?: string
): SessionSnapshot {
  const now = new Date();
  const travelTime = new Date(now.getTime() - minutesAgo * 60 * 1000);
  const prices: Record<string, BenchmarkPricePoint> = {};

  let label = customLabel;
  if (!label) {
    if (minutesAgo < 60) {
      label = `Today at ${travelTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} (${minutesAgo}m ago)`;
    } else if (minutesAgo < 1440) {
      const h = Math.floor(minutesAgo / 60);
      const m = minutesAgo % 60;
      label = `Today at ${travelTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} (${h}h ${m}m ago)`;
    } else {
      const days = Math.floor(minutesAgo / 1440);
      label = `${days} day${days > 1 ? 's' : ''} ago (${travelTime.toLocaleDateString([], { month: 'short', day: 'numeric' })})`;
    }
  }

  for (const tick of ticks) {
    let benchmarkPrice = tick.openPrice > 0 ? tick.openPrice : tick.price;
    let benchmarkVolume = Math.floor(tick.volume * 0.4);

    if (minutesAgo >= 10080) {
      const weeklyDriftFactor = Math.sin(tick.symbol.charCodeAt(0) * 0.7 + 1.2) * 0.025;
      const baseRef = tick.prevClose > 0 ? tick.prevClose : tick.price;
      benchmarkPrice = Number((baseRef * (1 + weeklyDriftFactor)).toFixed(2));
      benchmarkVolume = Math.floor(tick.volume * 2.5);
    } else if (minutesAgo >= 4320) {
      const multiDayDriftFactor = Math.cos(tick.symbol.charCodeAt(1 || 0) * 0.5 + 2.1) * 0.015;
      const baseRef = tick.prevClose > 0 ? tick.prevClose : tick.price;
      benchmarkPrice = Number((baseRef * (1 + multiDayDriftFactor)).toFixed(2));
      benchmarkVolume = Math.floor(tick.volume * 1.8);
    } else if (minutesAgo >= 1440) {
      benchmarkPrice = tick.prevClose > 0 ? tick.prevClose : Number((tick.price * 0.995).toFixed(2));
      benchmarkVolume = Math.floor(tick.volume * 1.0);
    } else if (minutesAgo >= 240) {
      const midDayDrift = Math.cos(tick.symbol.charCodeAt(0) * 0.45) * 0.009;
      const baseMid = tick.vwap > 0 ? tick.vwap : (tick.openPrice > 0 ? (tick.openPrice + tick.price) / 2 : tick.price);
      benchmarkPrice = Number((baseMid * (1 + midDayDrift)).toFixed(2));
      benchmarkVolume = Math.max(100, Math.floor(tick.volume * 0.5));
    } else if (minutesAgo >= 120) {
      benchmarkPrice = tick.openPrice > 0 ? tick.openPrice : Number((tick.price * 0.998).toFixed(2));
      benchmarkVolume = Math.max(100, Math.floor(tick.volume * 0.35));
    } else {
      const microDrift = Math.sin(tick.symbol.charCodeAt(0) * 0.3) * 0.002;
      benchmarkPrice = Number((tick.price * (1 + microDrift)).toFixed(2));
      benchmarkVolume = Math.max(100, Math.floor(tick.volume * 0.85));
    }

    const dayHigh = tick.dayHigh > 0 ? Math.max(benchmarkPrice, tick.dayHigh) : benchmarkPrice * 1.01;
    const dayLow = tick.dayLow > 0 ? Math.min(benchmarkPrice, tick.dayLow) : benchmarkPrice * 0.99;

    prices[tick.symbol] = {
      price: benchmarkPrice,
      volume: benchmarkVolume,
      timestamp: travelTime.toISOString(),
      dayHigh: Number(dayHigh.toFixed(2)),
      dayLow: Number(dayLow.toFixed(2)),
      vwap: tick.vwap > 0 ? tick.vwap : benchmarkPrice,
      spread: tick.spread > 0 ? tick.spread : 0.05,
    };
  }

  return {
    sessionId: `sess-travel-${Date.now()}`,
    userId,
    benchmarkTime: travelTime.toISOString(),
    benchmarkLabel: label,
    marketStatus: 'OPEN',
    prices,
    lastActiveAt: now.toISOString(),
  };
}

/**
 * Applies a simulated price/volume shock to a StockTick immutably.
 */
export function applyShockToTick(
  baseTick: StockTick,
  deltaPercent: number,
  volumeMultiplier: number = 2.5
): StockTick {
  const priceShift = (baseTick.price * deltaPercent) / 100;
  const newPrice = Number((baseTick.price + priceShift).toFixed(2));
  const newDayHigh = Math.max(baseTick.dayHigh, newPrice);
  const newDayLow = Math.min(baseTick.dayLow, newPrice);
  const newVolumeRatio = Number(volumeMultiplier.toFixed(1));
  const newVolume = Math.floor(baseTick.volume + (baseTick.avgVolume30d / 20) * volumeMultiplier);
  const newChange24h = Number((newPrice - baseTick.prevClose).toFixed(2));
  const newChange24hPercent = baseTick.prevClose > 0
    ? Number(((newChange24h / baseTick.prevClose) * 100).toFixed(2))
    : baseTick.change24hPercent;

  return {
    ...baseTick,
    price: newPrice,
    dayHigh: newDayHigh,
    dayLow: newDayLow,
    change24h: newChange24h,
    change24hPercent: newChange24hPercent,
    volume: newVolume,
    volumeRatio: newVolumeRatio,
    sparkline: [...baseTick.sparkline.slice(-29), newPrice],
    timestamp: new Date().toISOString(),
  };
}
