import { NextResponse } from 'next/server';
import { getMarketQuotes } from '../../../lib/server/yahoo-feed';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const { feedHealth } = await getMarketQuotes();
  return NextResponse.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    feedHealth,
  });
}
