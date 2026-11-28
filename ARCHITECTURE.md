# 🏛️ PulseMark Architecture & Engineering Guide

> **System Architecture, Component Topology, and Engineering Design Decisions**  
> *A technical guide to PulseMark's Yahoo Finance data flow, session comparisons, anomaly scoring, and fallback behavior.*

---

## 📑 Table of Contents

1. [High-Level System Architecture](#1-high-level-system-architecture)
2. [Monorepo Structure & Code Boundaries](#2-monorepo-structure--code-boundaries)
3. [Data Ingestion & Fallback Paths](#3-data-ingestion--fallback-paths)
4. [The Event-Driven Anomaly Engine (Mathematical Model)](#4-the-event-driven-anomaly-engine-mathematical-model)
5. [Multi-Temporal Baseline Architecture (T₀)](#5-multi-temporal-baseline-architecture-t₀)
6. [Optional Real-Time Streaming Engine: SSE Architecture](#6-optional-real-time-streaming-engine-sse-architecture)
7. [Client-Side Reactive State & Tick Diffing](#7-client-side-reactive-state--tick-diffing)
8. [High-Performance Catmull-Rom Canvas Renderer](#8-high-performance-catmull-rom-canvas-renderer)
9. [Session Lifecycle & Browser Persistence](#9-session-lifecycle--browser-persistence)
10. [Production Infrastructure & Deployment Topology](#10-production-infrastructure--deployment-topology)

---

## 1. High-Level System Architecture

The default Vercel app uses **Next.js API routes** and visibility-aware browser polling. The browser requests quotes about every three seconds; the server-side Yahoo Finance integration supplies quote and chart data, and the shared evaluator scores changes against browser-local session baselines. The repository also contains a separate **Fastify REST/SSE service** for optional dedicated-server deployments; it is not the default Vercel data path.

```mermaid
flowchart TD
    subgraph External ["Third-Party Market Data"]
        YF["Yahoo Finance Quotes, Search, and Chart Bars"]
    end

    subgraph WebApp ["Default Next.js App and API Routes"]
        WebAPI["/api/stocks, /api/history, /api/stocks/search"]
        Cache["Per-Process Quote and Intraday Cache"]
        Fallback["Stale Cached Quotes or Synthetic Fallback"]
        YF --> WebAPI --> Cache
        Cache -. On quote failure .-> Fallback
    end

    subgraph ClientApp ["PulseMark Next.js Browser UI"]
        useMarketStream["useMarketStream Hook - 3s Visible-Tab Polling"]
        DiffEngine["Ref-Based Micro Flash Engine - Green and Red Transition"]
        AttentionDeskUI["Attention Desk - Top Priority Cards"]
        WatchlistUI["High-Density Watchlist Matrix - 30M Splines and 52W Bars"]
        CanvasChart["Catmull-Rom Spline Canvas - Retina 2x Normalizer"]
        LocalStore["Browser localStorage - T0, Watchlists, and Audit Logs"]

        WebAPI -->|JSON quote responses| useMarketStream
        Fallback --> useMarketStream
        useMarketStream --> DiffEngine
        DiffEngine --> AttentionDeskUI
        DiffEngine --> WatchlistUI
        useMarketStream --> CanvasChart
        DiffEngine <--> LocalStore
    end

    subgraph OptionalAPI ["Optional Fastify Service"]
        Fastify["Fastify REST and SSE API"]
        OptionalStore["In-Memory Store; Optional Redis / Prisma"]
        Fastify --> OptionalStore
    end
```

---

## 2. Monorepo Structure & Code Boundaries

PulseMark uses **NPM Workspaces** to separate shared domain logic, the default Next.js application, and the optional Fastify API.

```text
PulseMark/
├── packages/
│   └── shared/                  # Zero-dependency, pure isomorphic domain logic
│       ├── src/
│       │   ├── types.ts         # Canonical data models (StockTick, SessionSnapshot, etc.)
│       │   ├── evaluator.ts     # Pure mathematical anomaly scoring engine
│       │   └── index.ts         # Unified package entrypoint
│       └── test-evaluator.ts    # Unit tests for anomaly evaluation logic
│
├── apps/
│   ├── api/                     # Optional Fastify 4.x REST and SSE server
│   │   ├── src/
│   │   │   ├── services/
│   │   │   │   ├── feed.service.ts   # Yahoo quote ingestion and fallback handling
│   │   │   │   ├── delta.service.ts  # T0 benchmark calculations & time travel
│   │   │   │   └── mock.service.ts   # Brownian motion simulation engine
│   │   │   ├── routes/          # REST & SSE route handlers
│   │   │   ├── lib/             # Store abstractions (Prisma, Redis, Memory)
│   │   │   └── server.ts        # Server bootstrap & CORS configuration
│   │   └── test-suite.ts        # 18-equity NSE quote audit & integration tests
│   │
│   └── web/                     # Next.js 14 App Router terminal interface and API
│       ├── src/
│       │   ├── app/             # Pages and Next.js API routes
│       │   ├── components/      # UI components (Attention Desk, Canvas Chart, etc.)
│       │   ├── hooks/           # Polling and session hooks
│       │   └── lib/             # Server integration and browser localStorage
│       │       ├── server/      # Yahoo Finance integration and per-process cache
│       │       └── local-store.ts # Browser persistence
│       └── tailwind.config.ts   # Custom dark terminal design tokens
```

### Architectural Contract: Pure Core Isolation
- **`@pulsemark/shared`** has **zero external runtime dependencies**. It imports neither React nor Fastify nor Node APIs.
- The same anomaly scoring function (`evaluateStockAnomaly`) is used by the **optional Fastify API** and inside the **documentation playground (`/docs`)** to power client-side simulations.
- This eliminates logic drift between backend calculations and frontend visualizers.

---

## 3. Data Ingestion & Fallback Paths

The default Next.js feed keeps the dashboard available when Yahoo Finance is unavailable. Its quote cache is process-local; it is not Redis and is not shared between Vercel instances.

```mermaid
flowchart TD
    Yahoo["Yahoo Finance quote request"] --> Success{"Valid quote response?"}
    Success -->|Yes| Fresh["Return quote; refresh instance-local cache"]
    Success -->|No| Warm{"Warm cached quote available?"}
    Warm -->|Yes| Stale["Return cached quote marked stale"]
    Warm -->|No| Synthetic["Return synthetic fallback marked simulated"]
```

### Fallback Paths:
1. **Primary - Yahoo Finance:** The Next.js feed requests quote data for the 18-symbol default catalog plus any requested watchlist symbols. Yahoo Finance is a third-party data provider, not a direct NSE/BSE exchange connection. Quotes may be delayed, cached, incomplete, or unavailable.
2. **Warm quote cache:** On quote-request failure, the server returns available cached quotes with stale metadata. The cache lives in process memory, so it may not be shared between serverless instances and disappears when an instance is recycled.
3. **Synthetic fallback:** If there is no warm cache, shared generated market data is returned and the feed source is marked `SYNTHETIC_MOCK_FEED`. Intraday chart history can also use generated fallback candles when Yahoo returns no usable bars.

The optional Fastify service has a separate feed/cache implementation and can use Redis when configured. Its Redis fallback behavior does not describe the default Vercel app.

For the Next.js feed, successful quote responses are cached for about 2.5 seconds and intraday chart data for about 60 seconds within an instance. These short-lived caches reduce repeated Yahoo requests; they are not a durable or globally shared market-data store.

---

## 4. The Event-Driven Anomaly Engine (Mathematical Model)

Unlike standard watchlists that show only simple 24-hour percentage changes ($P_t - P_{\text{prevClose}}$), PulseMark computes a **multi-dimensional composite score** benchmarked against your prior session state ($T_0$).

$$\text{Anomaly Score} = \min\left(100, \sum_{i=1}^{5} w_i \cdot \phi_i\right)$$

```mermaid
flowchart TD
    Tick["Live Quote (T_now)"]
    T0["Session Baseline (T0)"]

    subgraph Dimensions ["5 Anomaly Evaluator Dimensions"]
        D1["φ_price: Price Shift vs T0 (|ΔP| ≥ 1.5% to 3.0%)"]
        D2["φ_vol: Volume Surge Multiplier (V_ratio ≥ 2.0x to 3.5x)"]
        D3["φ_range: Session Range Breach (Support / Resistance)"]
        D4["φ_vwap: Intraday VWAP Divergence (|ΔVWAP| ≥ 1.2%)"]
        D5["φ_spread: Order Book Spread Compression / Widening"]
    end

    Tick --> Dimensions
    T0 --> Dimensions

    Dimensions --> Sum["Composite Anomaly Score (0 to 100)"]

    Sum --> Check{"Score ≥ 35 OR Critical Reason?"}
    Check -->|YES| AttentionDesk["🔥 Attention Desk (Priority Deck Promotion)"]
    Check -->|NO| NormalTrading["📋 Normal Trading (Standard Watchlist View)"]
```

### Dimension Details:
- **Price Shift ($\phi_{\text{price}}$):** Detects sudden dislocations between what the trader last saw and where the equity is currently trading.
- **Volume Spike ($\phi_{\text{vol}}$):** Uses Yahoo's returned volume and average daily volume fields to form a ratio. The quote provider's average is a three-month field when supplied, not a locally calculated 30-day intraday profile.
- **Range Breakout/Breakdown ($\phi_{\text{range}}$):** Detects when an asset breaks outside the session day high (resistance) or day low (support).
- **VWAP Divergence ($\phi_{\text{vwap}}$):** Compares the quote with VWAP calculated from available Yahoo 5-minute bars using typical price weighted by bar volume.
- **Spread Conditions ($\phi_{\text{spread}}$):** Evaluated only when positive bid and ask values are available. Yahoo may omit these fields for NSE quotes; missing values are treated as unavailable rather than replaced with a synthetic spread.

---

## 5. Multi-Temporal Baseline Architecture (T₀)

A key part of PulseMark is the **Session Reference Anchor ($T_0$)**, saved in the current browser's local storage in default web mode.

### How $T_0$ Decouples from Midnight (00:00 AM)
Traditional brokers calculate percentage change from yesterday's closing price at 3:30 PM. But if a trader logged in at 11:00 AM, stepped away, and returned at 2:00 PM, yesterday's close is irrelevant. What matters is: **"What changed during the 3 hours I was away?"**

```mermaid
flowchart TD
    subgraph TraditionalBroker ["Traditional Broker 24H Daily Clock"]
        direction TB
        TPrev["Yesterday 3:30 PM Close"]
        TNowOld["Current Market Time"]
        TPrev -->|Fixed Midnight Baseline| TNowOld
        NoteOld["Fails to show what happened while you were away!"]
    end

    subgraph PulseMarkAnchor ["PulseMark Session Reference Baseline (T0)"]
        direction TB
        TDepart["Session Snapshot Saved (T0)"]
        AwayDesk["Time Between Saved Snapshot and Next Quote"]
        TReturn["User Returns to Desk (T_now)"]
        TDepart --> AwayDesk --> TReturn
        TReturn -->|Delta vs saved T0| IsolatedShift["Highlights Changes Since the Saved Baseline"]
    end
```

### Handling Mid-Session Additions (Edge-Case Protection)
If a user adds a new ticker to their watchlist at 1:00 PM while their session baseline was anchored earlier:
- **The Problem:** The stock might have moved 4% between 9:15 AM and 1:00 PM, causing the engine to falsely flag a critical anomaly the second it is added.
- **The Architectural Fix:** When a ticker is added, the app anchors its $T_0$ to the current quote supplied to the add operation when available. This avoids comparing a newly added stock against a baseline from before it was watched.

### Historical Time Travel
The default web app requests historical Yahoo chart bars through `/api/history`. It uses 5-minute bars for periods shorter than one day and daily bars for one day or longer. The selected benchmark is the nearest available bar at or before the target point, so it can differ from the requested wall-clock time, especially outside exchange hours. The client starts with a generated fallback baseline and overlays returned historical bars; when history is missing or the request fails, the result can contain synthetic values for those symbols.

---

## 6. Optional Real-Time Streaming Engine: SSE Architecture

The default Vercel application does **not** use SSE; the browser polls its Next.js API routes about every three seconds while the tab is visible. The repository's optional Fastify API provides an SSE route for a dedicated-server setup when external API mode is configured.

```mermaid
sequenceDiagram
    autonumber
    actor Browser as Trader Browser
    participant Fastify as Optional Fastify API
    participant Feed as Fastify Feed Service

    Browser->>Fastify: GET /api/stream/ticks (Accept: text/event-stream)
    Fastify-->>Browser: 200 OK (text/event-stream)
    Fastify-->>Browser: Initial snapshot
    
    loop Every 2.5 Seconds
        Feed->>Fastify: Yahoo quote batch
        Fastify->>Fastify: Evaluate Anomalies against Active T0
        Fastify-->>Browser: Tick batch (ticks, evaluations, and feed health)
    end

    loop Every 30 Seconds
        Browser->>Fastify: POST /api/session/heartbeat
        Fastify-->>Browser: 200 OK (Keep-Alive Timestamp Renewed)
    end
```

### Architectural Decision Record (ADR): Polling by Default; SSE is Optional
- **Default Vercel path:** Visibility-aware 3-second polling of the Next.js API routes keeps the deployed web app self-contained and avoids requiring a separate streaming service.
- **Optional Fastify path:** SSE supports one-way tick delivery when a dedicated Fastify API is deployed and the frontend is explicitly configured to use it.
- **Provider freshness:** Neither polling nor SSE controls how often Yahoo Finance updates its upstream quote data.
- **Reconnection:** In external API mode, the browser `EventSource` reconnects after an SSE connection error; ordinary web mode resumes polling when the tab becomes visible.
- **Commands and persistence:** The Fastify REST endpoints handle commands in that optional mode. The default web app keeps user state in browser `localStorage`.

---

## 7. Client-Side Reactive State & Tick Diffing

To render micro-animations (green/red flashing) without triggering massive React component re-renders across the entire watchlist, PulseMark implements **Ref-Based Tick Diffing**:

```typescript
// use-market-stream.ts
const prevPricesRef = useRef<Record<string, number>>({});

// When tick arrives:
if (prevPrice !== undefined && prevPrice !== t.price) {
  const dir = t.price > prevPrice ? 'up' : 'down';
  triggerPriceFlash(t.symbol, dir); // 500ms CSS transition
}
prevPricesRef.current[t.symbol] = t.price;
```

### Key Performance Benefits:
1. **Isolated Micro-Flashes:** Only the individual table cell or card that changed color triggers a paint operation.
2. **Historical seed and current point:** The initial sparkline is seeded from the latest Yahoo 5-minute closes when available. Subsequent polling refreshes the latest value; fallback points may be synthetic if provider data is unavailable.

---

## 8. High-Performance Catmull-Rom Canvas Renderer

PulseMark implements a **custom HTML5 Canvas Catmull-Rom cubic spline renderer** ([apps/web/src/components/stock-chart.tsx](apps/web/src/components/stock-chart.tsx)). Its input is Yahoo Finance 5-minute OHLCV bars when available; if Yahoo returns no usable history, the route can return generated fallback candles. The chart therefore reflects provider history only when the feed returns it.

```mermaid
flowchart TD
    Data["Raw 40-Candle Price History (Open, High, Low, Close, Volume)"]
    Retina["High-DPI Coordinate Normalizer (ctx.scale)"]
    
    subgraph SplinePipeline ["Catmull-Rom Spline Drawing Pipeline"]
        CP["Compute Tangent Control Points: CP1 and CP2"]
        Curve["ctx.bezierCurveTo: C1 Continuous Smooth Curve"]
        Grad["Volumetric Linear Gradient Fill (Emerald / Rose)"]
        CP --> Curve --> Grad
    end

    subgraph OverlayPipeline ["Interactive Canvas Overlays"]
        Guideline["Floating T0 Session Baseline Guideline"]
        Crosshair["Interactive Hover Crosshair and Price Pill"]
        VolumeHist["Intraday Volume Histogram (Bottom 18%)"]
    end

    Data --> Retina
    Retina --> SplinePipeline
    Retina --> OverlayPipeline
```

### Mathematical Advantages of Catmull-Rom Splines:
- **Zero Overshoot:** Unlike standard cubic splines that can wildly overshoot stock high/low extremes, Catmull-Rom curves pass strictly through every control point.
- **Continuous Tangents ($C^1$ Continuity):** Velocity remains smooth across all inflection points, producing clean, organic financial curves that reflect momentum.

---

## 9. Session Lifecycle & Browser Persistence

In the default Next.js mode, watchlists, session snapshots ($T_0$), settings, last ticks, audit logs, and simulator state are stored in the current browser's `localStorage`. This survives reloads in that browser profile but does not sync to other browsers or devices. The default mode does not send session snapshots to a server on unload.

The optional Fastify external API mode can use **`navigator.sendBeacon`** to submit an exit snapshot:

```mermaid
sequenceDiagram
    autonumber
    actor Trader as Trader
    participant Browser as Browser
    participant Local as Browser localStorage
    participant API as Optional Fastify Session Receiver

    Trader->>Browser: Closes browser in default web mode
    Browser->>Local: Commit latest known snapshot locally
    opt External API mode is enabled
        Trader->>Browser: Closes browser with Fastify configured
        Browser->>API: navigator.sendBeacon(/api/session/snapshot, payload)
        API->>API: Parse and store snapshot using configured API store
    end
```

### Fastify Custom Content-Type Parser:
The Fastify API includes a `text/plain` parser for beacon payloads:
```typescript
// server.ts
fastify.addContentTypeParser('text/plain', { parseAs: 'string' }, (req, body, done) => {
  try {
    const json = JSON.parse(body as string);
    done(null, json);
  } catch {
    done(null, body);
  }
});
```
Browser unload delivery is best-effort; `sendBeacon` does not guarantee that a server receives or stores every payload.

---

## 10. Production Infrastructure & Deployment Topology

The deployed web app uses Vercel's Next.js runtime and same-origin API routes. The Fastify API can be deployed separately for users who explicitly configure external API mode. It is not a required backend for the Vercel app.

```mermaid
flowchart TD
    TraderClient["Trader Client Browser"]

    subgraph Vercel ["Default Vercel Deployment"]
        NextApp["Next.js UI and API Routes"]
        QuoteCache["Instance-local Yahoo quote and chart cache"]
        NextApp --> QuoteCache
    end

    subgraph OptionalServer ["Optional Dedicated Fastify Deployment"]
        FastifyServer["Fastify REST and SSE API"]
        Nginx["Optional Nginx Reverse Proxy"]
        RedisInstance["Optional Redis"]
        Nginx --> FastifyServer
        FastifyServer -. When configured .-> RedisInstance
    end

    subgraph MarketData ["Third-Party Market Data"]
        Yahoo["Yahoo Finance Quotes and Chart Bars"]
    end

    Browser["Trader Browser"] -->|HTTPS and 3s polling| NextApp
    Browser -. Optional external API mode .-> FastifyServer
    QuoteCache --> Yahoo
    FastifyServer --> Yahoo
```

### Default Next.js Data Routes:
| Route | Purpose |
| :--- | :--- |
| `GET /api/stocks` | Yahoo quote fields for the default catalog and requested symbols; includes feed source and stale status. |
| `GET /api/stocks/search?q=...` | Yahoo search filtered to NSE/BSE equity symbols and enriched with returned quote prices. |
| `GET /api/stocks/:symbol` | Stock quote and intraday chart response. |
| `GET /api/history` | Historical Yahoo chart bars used for Time Travel baselines. |
| `GET /api/health` | App and feed-health response. |

### Deployment and Data Notes:
- The browser polls about every three seconds while visible. This is not a guarantee that Yahoo publishes a new quote every three seconds.
- Yahoo Finance is a third-party provider, not a direct exchange feed; its values can be delayed, cached, or unavailable.
- Quote and intraday caches are in-process and ephemeral on the Next.js server. They are not a shared Vercel cache or Redis.
- Watchlists and session state are browser-local by default. No cross-device sync is configured by these routes.
- Anomaly simulator shocks and network-chaos states are generated test scenarios, not market observations.
