import { NextResponse } from 'next/server';
import { getMarketQuotes } from '../../../lib/server/yahoo-feed';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const { ticks, feedHealth } = await getMarketQuotes();
  return NextResponse.json({
    success: true,
    data: ticks,
    feedHealth,
  });
}
