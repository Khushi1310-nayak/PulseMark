# PulseMark

PulseMark is a market watchlist and anomaly-monitoring dashboard for Indian equities. It compares current quotes with a saved session baseline, highlights notable changes, and provides intraday charts, watchlists, and a scenario simulator.

**Live app:** [pulse-mark-web.vercel.app](https://pulse-mark-web.vercel.app)
**Architecture:** [ARCHITECTURE.md](ARCHITECTURE.md)

## Market data and what is real

The deployed Next.js app requests quotes, charts, search results, and historical bars from Yahoo Finance using NSE (`.NS`) and BSE (`.BO`) symbols. The supported catalog contains 18 default NSE symbols, and Yahoo search can add matching Indian equities to a watchlist.

- Quote fields such as price, previous close, day change, volume, day range, and 52-week range come from Yahoo Finance quote responses.
- Intraday charts use Yahoo Finance 5-minute OHLCV bars. Session VWAP is calculated from those bars; the chart and watchlist sparkline use historical closes.
- Time Travel baselines are requested from Yahoo Finance historical bars (5-minute bars for shorter periods and daily bars for longer periods).
- Yahoo Finance is a third-party data source. Its prices may be delayed, cached, unavailable, or unchanged while the exchange is closed. The app polls its API every 3 seconds; this does not make the upstream data an exchange-grade real-time feed.
- Yahoo Finance often omits NSE bid and ask values. In that case PulseMark reports no spread (zero/unavailable) and does not infer a spread from the last price.
- If Yahoo quote requests fail, the server can serve its warm in-memory quote cache as stale. If no cached quote is available, a synthetic fallback keeps the UI usable. Intraday history also has a synthetic fallback when Yahoo has no usable chart data. Check the feed source and stale status in the app before relying on a value.
- The Evaluator/Chaos simulator intentionally creates hypothetical price and volume shocks and network-failure states. Simulator values are not market observations.

PulseMark is for market monitoring and experimentation, not order execution or investment advice.

## Features

- Session-baseline (`T0`) price, volume, range, and VWAP comparisons.
- Multi-factor anomaly scoring and an Attention Desk with trigger explanations.
- Watchlists with historical intraday sparklines and day/52-week ranges.
- Stock detail pages with 5-minute candles and audit entries generated from observed or simulated triggers.
- Yahoo Finance search for NSE/BSE equities.
- Time Travel, volatility shock, and network resilience controls for evaluation.
- Browser-local persistence for watchlists, session snapshots, settings, audit logs, and simulator state.

## Architecture at a glance

```mermaid
flowchart LR
    Browser[Next.js browser UI] -->|polls every 3 seconds| Routes[Next.js API routes]
    Routes --> Quotes[/api/stocks/]
    Routes --> History[/api/history/]
    Routes --> Search[/api/stocks/search/]
    Quotes --> Yahoo[Yahoo Finance]
    History --> Yahoo
    Search --> Yahoo
    Quotes --> QuoteCache[Instance-local quote cache]
    QuoteCache -. on provider failure .-> Stale[Stale cached quotes]
    Stale -. cache miss .-> Synthetic[Synthetic fallback]
    Browser --> LocalStorage[Browser localStorage]
    Browser --> Scoring[Shared anomaly evaluator]
```

The live Vercel path uses Next.js serverless API routes and browser polling. The repository also contains an optional Fastify API with an SSE stream for dedicated-server deployments; it is not the default data path used by the deployed Vercel app. See [ARCHITECTURE.md](ARCHITECTURE.md) for the details and limitations.

## Repository layout

```text
packages/shared/     Shared types, catalog, fallback fixtures, and anomaly evaluator
apps/web/            Next.js app, API routes, Yahoo Finance integration, and UI
apps/api/            Optional Fastify REST/SSE server for dedicated deployments
```

## Run locally

Requirements: Node.js and npm. Install dependencies from the repository root:

```bash
npm install
```

Run the deployed-style Next.js application:

```bash
npm run dev:web
```

Then open [http://localhost:3000](http://localhost:3000). Yahoo Finance access requires network connectivity and may be throttled or unavailable. The app has fallbacks for those cases.

To run the optional Fastify API instead, use another terminal:

```bash
npm run dev:api
```

The Fastify API listens on port 3001 by default. The external API mode is controlled by `NEXT_PUBLIC_USE_EXTERNAL_API=true` and `NEXT_PUBLIC_API_URL`; without it, the web app uses its own Next.js routes.

## Useful scripts

```bash
npm run build       # Build workspace packages
npm test            # Run workspace tests
npm run dev:web     # Start the Next.js app
npm run dev:api     # Start the optional Fastify API
```

## Persistence and deployment notes

In the default web app, watchlists, session baselines, settings, audit history, and simulator state are stored in the current browser's `localStorage`. They do not automatically sync between browsers or devices. The Yahoo quote and intraday caches are in-memory within a server process/instance, so they are best-effort caches rather than durable shared storage.

The Vercel deployment serves the Next.js app and its API routes. The Fastify service is a separate optional deployment target. Current implementation and deployment assumptions are documented in [ARCHITECTURE.md](ARCHITECTURE.md).

## License

MIT. See [LICENSE](LICENSE).
