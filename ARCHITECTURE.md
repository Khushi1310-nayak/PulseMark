# PulseMark Architecture

This guide describes the current implementation, including the default Vercel deployment and the optional Fastify service. The default live app is a Next.js application: the browser polls Next.js API routes, which fetch public market data from Yahoo Finance. The Fastify/SSE service remains in the repository as an alternate deployment path.

## Runtime architecture

```mermaid
flowchart TD
    Browser[Browser: Next.js UI] -->|GET /api/stocks every 3 seconds| WebAPI[Next.js API routes]
    Browser -->|watchlists, T0, settings, audit| LS[(Browser localStorage)]
    Browser --> Evaluator[Shared anomaly scoring]
    Evaluator --> Desk[Attention Desk and stock detail]

    WebAPI --> Quotes[/api/stocks/]
    WebAPI --> Search[/api/stocks/search/]
    WebAPI --> History[/api/history/]
    WebAPI --> Detail[/api/stocks/:symbol/]
    Quotes --> Yahoo[Yahoo Finance]
    Search --> Yahoo
    History --> Yahoo
    Detail --> Yahoo

    Quotes --> Cache[Per-process quote and intraday caches]
    Cache -. Yahoo failure .-> Stale[Last cached quotes marked stale]
    Stale -. no warm cache .-> Mock[Synthetic fallback]

    subgraph Optional[Optional dedicated-server mode]
      Fastify[Fastify REST and SSE API] --> Feed[Yahoo quote feed service]
      Feed --> Shared[Shared evaluator and in-memory store]
      Redis[(Optional Redis)] -. optional cache .-> Shared
    end
```

## Data flow in the deployed web app

1. `useMarketStream` calls the session refresh path and refreshes while the browser tab is visible, approximately every three seconds.
2. The client requests `/api/stocks`, including any symbols in the current browser's watchlists.
3. `apps/web/src/lib/server/yahoo-feed.ts` maps catalog symbols to Yahoo tickers and calls Yahoo Finance for quotes. New symbols are resolved to `.NS` by default; explicit `.NS` and `.BO` suffixes are retained.
4. The feed requests Yahoo 5-minute chart bars for intraday data. It calculates volume-weighted average price from typical price `(high + low + close) / 3` weighted by bar volume, and uses chart closes for candle data and sparklines. Intraday results are cached for about 60 seconds; quote results for about 2.5 seconds within the server process.
5. The API returns ticks and feed-health metadata. The client applies local simulator state, creates or loads its browser-local session snapshot, and runs the shared anomaly evaluator.
6. The UI displays quote source and stale state, deltas from the selected baseline, and anomaly explanations.

The polling interval and local quote cache are application behavior, not a promise that Yahoo publishes a new quote every three seconds.

## Market-data semantics and limits

### Yahoo Finance is the upstream provider

The app uses `yahoo-finance2` for quote, chart, and search requests. It is not connected directly to an NSE/BSE exchange feed. Yahoo response fields may be delayed, cached, incomplete, or unavailable. When the exchange is closed, the latest returned price is generally from the most recent available session. This project does not guarantee exchange-grade real-time delivery or execution prices.

The default catalog is 18 configured NSE equities in `packages/shared/src/catalog.ts`. Search calls Yahoo Finance, filters results for Indian equity tickers with `.NS` or `.BO` suffixes, and requests their quote prices before returning results. The user can add a discovered result to a browser-local watchlist; the app then requests its quote like other watched symbols.

### Fields derived or unavailable

- Price, previous close, day change, volume, day high/low, and 52-week range are sourced from Yahoo quote responses.
- Session VWAP and candle VWAP values are calculated from Yahoo intraday bars. They are not separately supplied exchange VWAP values.
- Intraday chart history and initial sparkline points come from Yahoo 5-minute chart bars when available.
- Bid and ask are passed through only when Yahoo supplies positive values. When either is missing, spread is reported as zero/unavailable; the evaluator should not infer spread compression from missing quotes.
- The `avgVolume30d`/volume ratio fields depend on Yahoo's returned average-volume field and are contextual indicators, not a reconstructed 30-day intraday-volume model.

### Fallbacks and simulated data

`getMarketQuotes` uses a short-lived in-process cache for quotes. On an upstream quote failure, it returns a warm cache marked stale when one exists. With no warm cache, it returns generated synthetic fallback ticks and marks the feed source as `SYNTHETIC_MOCK_FEED`. Intraday history can also fall back to generated candles if Yahoo returns no usable chart data. The browser has a fallback path if the API itself cannot be reached; that path uses cached browser ticks when present and otherwise shared synthetic fixtures.

The evaluator's shock and network-chaos controls intentionally generate hypothetical values and failure states. These are test data, not exchange observations. Audit records can therefore reflect live-observed triggers or simulator-triggered events; inspect the source/context before interpreting a simulator session as market history.

## Time Travel

The web history route (`/api/history`) requests Yahoo chart data per symbol and picks a bar at or before the target historical time. It uses 5-minute bars for periods under one day and daily bars for one day or longer, then returns the bar-derived benchmark values and actual selected benchmark timestamp. Since bars exist only during trading sessions and provider retention varies, the selected point may not represent the exact requested wall-clock time. If a symbol has no returned bars, it may have no historical benchmark for that request. Time Travel is therefore based on available historical bars, not a synthetic mathematical price curve when real bars are returned.

The separate optional Fastify API includes its own simulation service. Its time-travel behavior should not be assumed to use the same Yahoo historical-route path as the default Next.js app.

## Anomaly evaluation

Shared domain code in `packages/shared` evaluates quote ticks against a `SessionSnapshot`. Signals include price movement from the baseline, volume ratio, day-range breaches, VWAP deviation, and spread conditions when usable bid/ask data exists. The evaluator produces a score, severity/reasons, and the Attention Desk selection. The same shared logic is used by the app and simulator UI, helping keep display and evaluation rules aligned.

An anomaly is an application heuristic. It is not an exchange alert, prediction, or trading recommendation. A fallback tick or simulator shock can produce a valid evaluator result that does not describe an actual market move.

## Persistence and caching

### Browser-local state

In the default web mode, `apps/web/src/lib/local-store.ts` uses `localStorage` for watchlists, the session baseline (`T0`), preferences, last ticks, audit logs, active shocks, and chaos settings. This persists across reloads in the same browser profile, but does not synchronize between devices or users. A newly added stock is benchmarked at its current known quote when available.

### Server-side quote cache

The Next.js Yahoo feed keeps short-lived quote and intraday caches in process memory. These caches are ephemeral, may be isolated by serverless instance, and do not form a durable or globally shared cache. Despite legacy health labels and simulator wording, the default Vercel quote cache is not Redis.

### Optional Fastify storage

`apps/api` contains the separate Fastify service, REST endpoints, an SSE tick route, and in-memory store abstractions. Redis support is optional in that service. PostgreSQL/Prisma configuration exists in the repository but is not required by the default Next.js application. The existence of these optional integrations does not mean the live Vercel app uses a shared database or Redis.

## HTTP endpoints in the Next.js app

| Route | Purpose |
| --- | --- |
| `GET /api/stocks?symbols=...` | Catalog plus requested symbols; Yahoo quotes and feed-health metadata |
| `GET /api/stocks/search?q=...` | Search Yahoo for NSE/BSE equities and enrich with returned quote prices |
| `GET /api/stocks/:symbol` | Stock detail response, including quote and intraday history |
| `GET /api/history?minutesAgo=...&symbols=...` | Historical bar-derived baselines for Time Travel |
| `GET /api/health` | Feed and app health information |

Watchlists, session snapshots, anomaly settings, and simulation actions are primarily handled in the browser in default mode. The optional Fastify API exposes its own REST and SSE routes; it is separately configured.

## Repository boundaries

```text
packages/shared/     Common data types, ticker catalog, evaluator, and synthetic fixtures
apps/web/            Next.js UI, Next.js API routes, Yahoo feed, browser storage
apps/api/            Optional Fastify service, REST/SSE routes, and server-side store
```

`@pulsemark/shared` contains the core stock/session types and anomaly logic consumed by both apps. Yahoo integration is kept in server-side code under `apps/web/src/lib/server` so provider calls and API keys (if later added) do not belong in browser bundles.

## Optional Fastify SSE deployment

When `NEXT_PUBLIC_USE_EXTERNAL_API=true` and `NEXT_PUBLIC_API_URL` is configured, the web client can use the Fastify service for API requests and SSE streaming. That mode uses `apps/api` routes and feed-service behavior, which are distinct from the deployed Vercel default. It should be configured and verified separately; this document does not imply that Vercel is proxying to a VM or that the production app is currently using SSE.

## Operational guidance

- Treat feed-health source and stale indicators as part of the displayed data, especially after upstream errors.
- Treat Yahoo quote timestamps and chart-bar timestamps as provider data times; the API response timestamp alone is not proof of a fresh exchange update.
- Do not use simulator mode for market reporting.
- Expect caches and browser state to be instance/browser-local in default mode.
- Network availability, Yahoo throttling, symbol support, and exchange hours affect data availability.
