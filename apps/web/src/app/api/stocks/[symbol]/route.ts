import { NextResponse } from 'next/server';
import { getMarketQuotes, getStockIntradayHistory } from '../../../../lib/server/yahoo-feed';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(
  _request: Request,
  { params }: { params: { symbol: string } }
) {
  const symbol = decodeURIComponent(params.symbol || '').toUpperCase();
  const { ticks, feedHealth } = await getMarketQuotes();
  const tick = ticks.find((t) => t.symbol === symbol);

  if (!tick) {
    return NextResponse.json(
      { success: false, error: `Stock ${symbol} not found` },
      { status: 404 }
    );
  }

  const history = await getStockIntradayHistory(symbol, tick.price);

  return NextResponse.json({
    success: true,
    data: {
      tick,
      history,
      feedHealth,
    },
  });
}
