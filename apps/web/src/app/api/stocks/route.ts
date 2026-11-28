import { NextResponse } from 'next/server';
import { getMarketQuotes } from '../../../lib/server/yahoo-feed';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawSymbols = searchParams.get('symbols') || '';
  const extraSymbols = rawSymbols
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);

  const { ticks, feedHealth } = await getMarketQuotes(extraSymbols);
  return NextResponse.json({
    success: true,
    data: ticks,
    feedHealth,
  });
}
