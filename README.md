<div align="center">

# ⚡ PulseMark

### Smart Market Watchlist & Event-Driven Temporal Change Engine

*A market watchlist and anomaly-monitoring dashboard for Indian equities, built to compare quotes with saved session baselines and surface notable changes.*

<br/>

[![Next.js](https://img.shields.io/badge/Next.js-14_App_Router-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.4-blue?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)
[![Fastify](https://img.shields.io/badge/Fastify-4.x-black?style=for-the-badge&logo=fastify)](https://fastify.dev/)
[![Optional Server-Sent Events](https://img.shields.io/badge/Optional_Streaming-SSE-brightgreen?style=for-the-badge)](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events)
[![Prisma](https://img.shields.io/badge/Prisma-ORM-2D3748?style=for-the-badge&logo=prisma)](https://www.prisma.io/)
[![Optional Redis](https://img.shields.io/badge/Optional_Cache-Redis-red?style=for-the-badge&logo=redis)](https://redis.io/)
[![Yahoo Finance](https://img.shields.io/badge/Data_Feed-Yahoo_Finance-purple?style=for-the-badge)](https://finance.yahoo.com/)
[![Status](https://img.shields.io/badge/Build-Passing_%26_Verified-success?style=for-the-badge)](https://github.com/Khushi1310-nayak/PulseMark)

<br/>

<p align="center">
  <a href="https://pulse-mark-web.vercel.app"><b>🌐 Live Web App (Vercel)</b></a> &nbsp;•&nbsp;
  <a href="http://136.116.1.206/api/health"><b>📡 Optional API Health</b></a> &nbsp;•&nbsp;
  <a href="./ARCHITECTURE.md"><b>🏛️ Architecture & System Design</b></a>
</p>

</div>

---

# 📖 Overview

Standard stock watchlists act as dumb tabular spreadsheets: dumping raw green/red daily numbers that force traders to mentally remember where an equity stood hours or days ago.

If a stock opens $+3\%$ at 9:15 AM and stays completely flat for the rest of the day, a standard broker watchlist displays $+3\%$ in green—masking the fact that nothing has happened for four hours. Conversely, if a stock was quiet all morning and suddenly collapses $-2\%$ in ten minutes on $4\times$ volume, the daily change shows only $-1\%$, failing to convey the sudden flash breakdown.

**PulseMark** replaces visual spreadsheet scanning with an **Event-Driven Change Engine**. 

When a user returns after minutes, hours, or days, PulseMark computes multi-dimensional deltas against a saved session snapshot ($T_0$), scores anomalies across price trajectory, volume, range breaches, and VWAP deviation, and groups items into an **Attention Desk**.

**Market data note:** Quotes and chart bars are requested from Yahoo Finance; PulseMark is not connected directly to an NSE/BSE exchange feed. Yahoo data may be delayed, cached, or unavailable. The app polls every 3 seconds, but that does not guarantee a new upstream quote every 3 seconds. The feed status identifies live responses, stale cached quotes, and synthetic fallback data.

---

# ✨ Core Features

* 🎯 **Temporal Delta Diffing ($T_0$ vs $T_{\text{now}}$):**  
  Measures price, volume, and volatility displacement relative to the user's saved session snapshot rather than an arbitrary midnight clock.

* ⚡ **Top Deck Attention Desk:**  
  Automatically promotes equities with anomalous movements into a high-visibility deck with clear, natural-language rationale chips (`Volume: 3.5x normal`, `Broke Day's Resistance`, `Delta: +₹42 since logout`).

* 📊 **High-Density Watchlist Matrix:**  
  Tabular terminal view with micro-flashing on quote refresh (Emerald `#10B981` / Rose `#F43F5E`), smooth Catmull-Rom cubic Bézier trend splines, 52-week range bars, and instant search filtering.

* 🛡️ **Market Data Fallbacks:**  
  Yahoo Finance quotes are primary. In the Vercel app, a warm in-process cache is returned as stale on quote failures; if no cached quotes exist, synthetic fallback data is marked as simulated. Redis is only part of the optional Fastify service, not the default Vercel quote cache.

* 🔬 **Asset Deep Dive & Financial Spline Canvas (`/stock/[symbol]`):**  
  Side-by-side session comparison matrix, continuous Catmull-Rom cubic spline trajectory with dual X (Timeline) & Y (Price) coordinate axes, interactive crosshair scrubbing, baseline $T_0$ reference guideline, and threshold audit logs.

* 🎛️ **Interactive Anomaly Heuristic Playground (`/docs`):**  
  Real-time quantitative simulation sandbox with live sliders and instant one-click scenario presets (*Institutional Squeeze, Flash Breakdown, Quiet Session*).

* 🏛️ **Architecture Canvas & Interactive ADRs (`/docs`):**  
  Click-to-inspect pipeline visualizer covering Yahoo Finance, server-side caching, polling, and client-side anomaly evaluation. Fastify/SSE is an optional deployment mode.

* 🧪 **Evaluator & Scenario Simulator (`?demo=evaluator`):**  
  Historical Time Travel uses available Yahoo Finance chart bars; volatility shocks and network dropouts are intentionally simulated test scenarios.

* 💾 **Browser-Local Session Persistence:**  
  Watchlists, session snapshots, settings, and audit logs persist in the current browser's `localStorage`. In optional external API mode, the session tracker can send an exit snapshot with `navigator.sendBeacon`.

* 🚀 **Zero-Config Web App:**  
  The Next.js app runs without a database or Redis. The separate Fastify API includes optional Redis and Prisma integrations.

---

# 🏗 System Architecture

> 📘 **For the complete in-depth architectural guide, mathematical models, state machines, and sequence workflows, see [ARCHITECTURE.md](ARCHITECTURE.md).**

```mermaid
graph TD
    Client["Client Browser (Next.js 14 App Router)"]

    subgraph AppServer ["Next.js 14 Web App (Vercel or :3000)"]
        Pages["App Router (/ , /docs, /stock/[symbol])"]
        Hooks["3s Polling & Session Hooks (useMarketStream)"]
        Routes["Next.js API Routes (/api/stocks, /api/history)"]
        UI["Attention Desk & High-Density Watchlist"]
    end

    subgraph OptionalAPI ["Optional Fastify API (:3001)"]
        StreamRouter["SSE Distributor (/api/stream/ticks)"]
        DeltaEngine["Multi-Factor Anomaly Evaluator"]
        SessionStore["In-Memory Store / Optional Redis and Prisma"]
    end
    
    subgraph IngestionPipeline ["Yahoo Finance Data and Fallbacks"]
        YahooFeed["Yahoo Finance Quotes and Chart Bars"]
        WarmCache["In-Process Quote Cache (stale on failure)"]
        MockGen["Synthetic Fallback (when cache is cold)"]
    end

    YahooFeed --> WarmCache
    WarmCache -. Cold cache / provider failure .-> MockGen

    Client -- "GET /api/stocks (3s polling)" --> Routes
    Routes --> YahooFeed
    Client -. Optional external API mode .-> StreamRouter
    Pages --> Hooks --> UI
    StreamRouter --> DeltaEngine --> SessionStore
```

---

# 💻 System Modules

## ⚡ Attention Desk

The dynamic executive deck at the top of the terminal. It filters out market noise and elevates only those assets whose multi-factor composite anomaly score crosses the activation threshold ($\ge 35$). Each card displays:
- Composite Anomaly Score badge (out of 100)
- Latest returned quote and delta since the saved session baseline ($T_0$)
- Specific trigger rationale pills (e.g., `Delta: +4.2% since logout`, `Volume: 3.5x normal`, `VWAP Divergence > 1.5%`)
- Direct deep-dive navigation to the stock's audit trail.

## 📊 Watchlist Matrix & Multi-List Tabs

High-performance, tabular equity deck supporting multiple watchlists (*Tech & Heavyweights, Banking & Financials, Auto & Industrials*). Features:
- Quote-refresh micro-animations (green/red flash)
- Intraday sparklines seeded from Yahoo 5-minute closes when available
- Day range progress meters and 52-week high/low boundaries
- Watchlist management drawer to create and rename lists, and search Yahoo Finance for NSE/BSE equities to add.

## 🔬 Asset Deep-Dive (`/stock/[symbol]`)

Comprehensive single-stock diagnostic page containing:
- **Session Baseline Matrix:** Side-by-side audit of price, volume, VWAP, and available spread between your saved session baseline ($T_0$) and current quote.
- **Continuous Financial Spline Canvas:** Catmull-Rom cubic Bézier curve tracing available intraday 5-minute bars, with interactive crosshair, $T_0$ reference guideline, and volume histogram. Synthetic fallback candles may be used if Yahoo chart data is unavailable.
- **Threshold Audit Log:** Browser-local history of qualifying anomaly triggers, including triggers created while using the simulator.

## 🎛️ Quantitative Anomaly Playground (`/docs`)

An interactive mathematical sandbox where users and evaluators can adjust sliders to test the multi-factor scoring engine:
- Price Delta vs. Session Baseline ($\pm 6\%$)
- Volume Surge Multiplier ($0.2\times$ to $5.0\times$)
- Session Range Breaches (Day High / Day Low pierced)
- Intraday VWAP Divergence ($> 1.5\%$)
- Quick Scenario Presets: *Default (+2.4% Surge)*, *Institutional Squeeze (+4.2%)*, *Flash Breakdown (-3.8%)*, and *Quiet Session (0.4%)*.

## 🧪 Evaluator & Scenario Simulator (`?demo=evaluator`)

A purpose-built scenario testing drawer to stress-test PulseMark across diverse market conditions:
- **Session Time-Travel:** Compare against available historical Yahoo Finance bars for selected elapsed periods. The chosen bar may differ from the exact requested time because data exists only for trading sessions and supported intervals.
- **Volatility Injection:** Instantly shock any stock with artificial price moves ($\pm 4\%$) or aggressive volume bursts ($3.5\times$).
- **Network Chaos:** Toggle simulated feed failures and stale/synthetic states. These controls affect simulator state and do not represent actual exchange outages.

## 💾 Session Tracker & Browser Persistence

Maintains session continuity across tab switches and browser destruction:
- Default mode stores watchlists, settings, audit logs, and session snapshots in this browser's `localStorage`; data does not sync across devices.
- The session tracker sends a heartbeat. In default mode, the exit snapshot is committed locally; `navigator.sendBeacon` is used only in optional external API mode.
- The Fastify API has a `text/plain` parser for beacon requests in that optional mode.

---

# 🛠 Tech Stack

| Category | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend Framework** | Next.js 14 (App Router, Server Components) | High-performance terminal UI and client routing |
| **Web API** | Next.js App Router API routes | Default quote, search, history, and health endpoints used by the Vercel app |
| **Optional Backend** | Fastify 4.x (Node.js) | Separate REST and Server-Sent Events (SSE) service for external API mode |
| **Programming Language**| TypeScript 5.4 (Strict Mode) | End-to-end type safety across shared packages and apps |
| **Styling & Design** | Vanilla CSS + Tailwind CSS | Custom dark terminal design system (`#070A0F`), glassmorphism |
| **Motion & Animation** | Framer Motion & Lucide Icons | Fluid attention card promotions and interactive UI controls |
| **Default Update Method** | Visibility-aware browser polling (3 seconds) | Refreshes quotes through the Next.js API routes |
| **Optional Streaming** | Server-Sent Events (SSE) | Tick stream from the separate Fastify service |
| **Persistence** | Browser `localStorage` in default mode | Watchlists, session baselines, settings, and audit history stay in that browser |
| **Optional Storage** | PostgreSQL + Prisma; Redis | Integrations for the separate Fastify API when configured |
| **Market Data Feed** | Yahoo Finance 2 | Third-party quote, chart, and search data for NSE/BSE symbols; may be delayed or unavailable |
| **Monorepo Architecture**| NPM Workspaces | Modular codebase (`@pulsemark/shared`, `@pulsemark/api`, `@pulsemark/web`) |

---

# 🔌 Developer REST & SSE API Reference

The default Vercel app serves the Next.js endpoints below. The Fastify-only endpoints are available when the web client is configured for optional external API mode.

### Default Next.js API Routes

| Endpoint | Method | Description |
| :--- | :---: | :--- |
| `/api/stocks?symbols=...` | `GET` | Yahoo Finance quotes for the catalog and requested symbols, with feed-source and stale metadata. |
| `/api/stocks/search?q=...` | `GET` | Search Yahoo Finance and return matching NSE/BSE equities with quote prices. |
| `/api/stocks/:symbol` | `GET` | Stock quote and intraday history for the detail page. |
| `/api/history?minutesAgo=...&symbols=...` | `GET` | Historical Yahoo chart-bar benchmarks for Time Travel. |
| `/api/health` | `GET` | Feed source and health information. |

### Optional Fastify REST & SSE API

| Endpoint | Method | Description |
| :--- | :---: | :--- |
| `/api/stream/ticks` | `GET` (SSE) | Server-Sent Events endpoint streaming unified initial snapshots and real-time tick broadcasts. |
| `/api/health` | `GET` | System health check returning latency, feed provider status, and circuit breaker health. |
| `/api/watchlists` | `GET` / `POST` | Retrieve all watchlists or create a new custom watchlist. |
| `/api/watchlists/:id` | `PUT` / `DELETE` | Update watchlist name/description or delete a watchlist. |
| `/api/watchlists/:id/items` | `POST` | Add a new stock ticker to a watchlist (anchors benchmark price at $T_{\text{add}}$). |
| `/api/watchlists/:id/items/:symbol` | `DELETE` | Remove a stock ticker from a watchlist. |
| `/api/session/snapshot` | `GET` / `POST` | Retrieve or save a session benchmark; beacon persistence applies only in external API mode. |
| `/api/session/heartbeat` | `POST` | 30-second heartbeat to update session liveness timestamp. |
| `/api/session/settings` | `GET` / `PUT` | Retrieve or update quantitative anomaly sensitivity thresholds. |
| `/api/stocks` | `GET` | List supported equities and current prices. |
| `/api/stocks/:symbol` | `GET` | Deep dive diagnostics for a single stock: $T_0$ delta, 40-candle history, and audit log. |
| `/api/chaos/inject-volatility` | `POST` | Force an artificial price shock ($\pm\%$) and volume multiplier for evaluator testing. |
| `/api/chaos/time-travel` | `POST` | Optional Fastify simulator time travel; the default web app uses historical bars through `/api/history` and falls back to synthetic baselines if historical data is unavailable. |
| `/api/chaos/network` | `POST` | Simulate exchange disconnection and trigger circuit breaker fallback. |
| `/api/chaos/reset` | `POST` | Reset all chaos modifications and restore live exchange state. |

---

# 📸 Screenshots

## 🏠 Main Terminal Dashboard & Attention Desk

![Main Terminal Dashboard](assets/screenshots/dashboard_overview.png)

## 📊 High-Density Watchlist Matrix & 30M Trend Splines

![Watchlist Matrix](assets/screenshots/watchlist_matrix.png)

## 🔬 Single Asset Deep-Dive & Continuous Financial Spline Canvas

![Stock Deep Dive](assets/screenshots/stock_deep_dive.png)

## 🧪 Evaluator Chaos Studio & Session Time Travel

![Evaluator Studio](assets/screenshots/evaluator_studio.png)

## 🎛️ Quantitative Anomaly Heuristic Playground

![Heuristic Playground](assets/screenshots/heuristic_playground.png)

## 🏛️ Interactive Architecture & Pipeline Canvas

![Architecture Canvas](assets/screenshots/docs_architecture.png)

## 📡 Live Telemetry & Feed Source

![Footer Telemetry](assets/screenshots/footer_telemetry.png)

---

# 🚀 Getting Started

The default Next.js app uses browser `localStorage` for user state and needs no database or Redis. The optional Fastify API uses in-memory storage by default and can connect to Redis or PostgreSQL when configured.

## 1. Clone the Repository

```bash
git clone https://github.com/Khushi1310-nayak/PulseMark.git
cd PulseMark
```

## 2. Install Dependencies

```bash
npm install
```

## 3. Configure Environment Variables (Optional)

Create a `.env` file in the root directory (or copy from `.env.example`):

```env
# SERVER PORTS
PORT=3001
HOST=0.0.0.0
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_USE_EXTERNAL_API=false
# Set true only when using the separate Fastify API:
# USE_EXTERNAL_API=true

# DATABASE (OPTIONAL - Defaults to in-memory store if unset)
# DATABASE_URL="postgresql://user:password@localhost:5432/pulsemark"

# REDIS CACHE (OPTIONAL - Defaults to in-memory cache if unset)
# REDIS_URL="redis://localhost:6379"

# LOGGING
LOG_LEVEL=info
```

## 4. Build Monorepo Packages

```bash
npm run build
```

## 5. Run in Development Mode

Run the Next.js app for the default Vercel-style experience:

```bash
npm run dev:web
```

Open [http://localhost:3000](http://localhost:3000). The web app uses its own Next.js API routes and fetches Yahoo Finance data server-side.

To run the optional Fastify API alongside the web app, use another terminal and configure the frontend for external API mode:

```bash
# Terminal 1: Start Fastify API (Port 3001)
npm run dev:api

# Terminal 2: Start Next.js Frontend (Port 3000)
# Set USE_EXTERNAL_API=true, NEXT_PUBLIC_USE_EXTERNAL_API=true,
# and NEXT_PUBLIC_API_URL=http://localhost:3001
npm run dev:web
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## 6. Run Automated Tests & Market Feed Audit

The workspace scripts run the shared evaluator tests, API checks, and the web lint command. The API suite also queries Yahoo Finance, so its market-data checks require network access and can be affected by provider throttling or availability:

```bash
# Execute monorepo test suite across all packages
npm test
```

### Market Data Fields
| Field | Source / Calculation | Notes |
| :--- | :--- | :--- |
| **Price, day change, volume, day range, 52-week range** | Yahoo Finance quote response | Third-party data; may be delayed, cached, or missing. |
| **Intraday candles and initial sparkline** | Yahoo Finance 5-minute chart bars | Synthetic fallback candles may appear when chart data is unavailable. |
| **VWAP** | Calculated from Yahoo 5-minute bars | Uses typical price weighted by bar volume; not a separate exchange VWAP field. |
| **Bid, ask, spread** | Yahoo quote response when supplied | Missing bid/ask is treated as unavailable; PulseMark does not invent a spread. |
| **Time Travel benchmark** | Historical Yahoo chart bars when available | Uses the nearest available bar, not necessarily the exact requested wall-clock time; the client retains a generated fallback baseline if history is missing or the request fails. |

---

# 🚢 Production Deployment

The live web app is deployed on Vercel with Next.js API routes. The repository also contains Dockerfiles and an optional Fastify API for a separate self-hosted deployment; that deployment path must be configured independently.

### Running with PM2 (Recommended for Production / VM)

```bash
npm install -g pm2
npm run build

pm2 start npm --name pulsemark-api -- run start:api
pm2 start npm --name pulsemark-web -- run start:web
pm2 save
pm2 startup
```

### Running Directly with Node

```bash
# Terminal 1: Start Production API Server
npm run start:api

# Terminal 2: Start Production Web App
npm run start:web
```

### Reverse Proxy Configuration (Nginx)

When serving behind Nginx, disable response buffering for the SSE streaming route to ensure instant delivery of tick frames:

```nginx
location /api/stream/ {
    proxy_pass http://127.0.0.1:3001;
    proxy_http_version 1.1;
    proxy_set_header Connection '';
    proxy_buffering off;
    proxy_cache off;
    chunked_transfer_encoding off;
}
```

---

# 🔮 Future Roadmap

- 📱 **Mobile Application Companion:** Native React Native/Expo app with lock-screen widgets for instant Attention Desk count.
- 🔔 **Multi-Channel Push Alerts:** WebPush, Telegram, and Discord webhooks when an equity triggers a Tier-1 anomaly score ($\ge 70$).
- 📈 **Options & Derivative Greeks Delta:** Incorporate Implied Volatility (IV) spikes and Open Interest (OI) buildup into the composite scoring formula.
- 🏢 **Direct Broker Execution:** One-click bracket order placement via Zerodha Kite, Groww, and Upstox API integration.

---

# 🤝 Contributing

Contributions are welcome! Fork the repository, create a feature branch, and submit a pull request.

1. Fork the Project
2. Create your Feature Branch (`git checkout -b feature/AmazingFeature`)
3. Commit your Changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the Branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

---

# 📄 License

This project is licensed under the MIT License.

---

# 👩‍💻 Author

## **Manisa Nayak**

🎓 Student | Full-Stack Developer | AI Product Builder

Passionately building scalable full-stack applications, intelligent telemetry systems, and delightful developer experiences.

### Connect with Me

- **GitHub:** [@Khushi1310-nayak](https://github.com/Khushi1310-nayak)
- **LinkedIn:** [Manisa Nayak](https://www.linkedin.com/in/manisa-nayak-185bb5378/)

---

<div align="center">
<br/>

⭐ If you found PulseMark interesting or useful, please consider giving it a **Star** on GitHub!

</div>
