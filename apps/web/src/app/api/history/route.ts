import { NextResponse } from 'next/server';
import { SYMBOL_TO_YAHOO } from '@pulsemark/shared';
import { getHistoricalBenchmarks } from '../../../lib/server/yahoo-feed';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const minutesAgo = Math.max(1, parseInt(searchParams.get('minutesAgo') || '120', 10) || 120);
  const rawSymbols = searchParams.get('symbols') || '';
  const extraSymbols = rawSymbols
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);

  const symbols = Array.from(new Set([...Object.keys(SYMBOL_TO_YAHOO), ...extraSymbols]));

  try {
    const { prices, benchmarkTime } = await getHistoricalBenchmarks(symbols, minutesAgo);
    return NextResponse.json({
      success: true,
      data: {
        prices,
        benchmarkTime,
      },
    });
  } catch (err: any) {
    console.warn('[HistoryRoute] Historical benchmark fetch failed:', err?.message || err);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch historical benchmarks' },
      { status: 500 }
    );
  }
}
