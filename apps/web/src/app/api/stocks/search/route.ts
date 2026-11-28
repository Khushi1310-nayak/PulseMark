import { NextResponse } from 'next/server';
import { searchYahooStocks } from '../../../../lib/server/yahoo-feed';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('q') || '';

  try {
    const results = await searchYahooStocks(query);
    return NextResponse.json({
      success: true,
      data: results,
    });
  } catch (err: any) {
    console.warn('[SearchRoute] Yahoo search failed:', err?.message || err);
    return NextResponse.json({
      success: true,
      data: [],
    });
  }
}
