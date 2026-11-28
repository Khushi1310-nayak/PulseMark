# 📋 Product Requirements Document (PRD) - PulseMark

**Product Name:** PulseMark  
**Tagline:** Smart Market Watchlist & Event-Driven Temporal Change Engine  
**Repository:** [https://github.com/Khushi1310-nayak/PulseMark.git](https://github.com/Khushi1310-nayak/PulseMark.git)  
**Version:** 1.0.0 (Current Implementation Reference)  
**Target Markets:** Indian Equities (NSE), Quantitative Traders, Active Market Participants  

---

## 1. Executive Summary & 100-Word Pitch

> Standard stock watchlists show daily changes but do not preserve the user's own comparison point. **PulseMark** compares Yahoo Finance quote data with a saved session baseline ($T_0$), scores price movement, volume, range, VWAP, and available spread signals, and groups notable changes into an **Attention Desk**.

The default Vercel app is a Next.js application. Its browser polls same-origin API routes about every three seconds while the tab is visible; those routes request quote and chart data from Yahoo Finance. Yahoo is a third-party provider, not a direct NSE/BSE exchange feed, and polling cannot guarantee that the provider publishes a new quote on each request. When the exchange is closed, the latest available provider data may be from an earlier session. The repository also contains an optional Fastify REST/SSE service for dedicated deployments.

---

## 2. Problem Statement & User Pain Points

### Inherent Flaws of Traditional Stock Watchlists

1. **Naive Daily Percentage Change:**  
   Traditional tools display $\Delta P = \frac{P_{\text{current}} - P_{\text{prevClose}}}{P_{\text{prevClose}}}$. If a stock opened $+3\%$ at 9:15 AM and drifts sideways all day, it shows $+3\%$ green, masking the reality that nothing has happened for 4 hours. Conversely, if a stock was flat all morning and suddenly drops $-2\%$ in 10 minutes, the daily change shows only $-1\%$, failing to highlight the sudden flash move.

2. **The "Cognitive Memory Tax":**  
   Traders must constantly remember: *"Where was Tata Motors when I stepped away for lunch?"* or *"Did Reliance cross its morning resistance while I was in a meeting?"* Human memory degrades across session intervals, leading to missed trades or delayed risk management.

3. **Alert Fatigue & Noise Overload:**  
   Simple price threshold alerts either trigger incessantly on minor noise or fail to trigger when volume explodes without immediate price movement (a classic institutional accumulation pattern).

4. **No Separation of Urgent vs. Normal Market Action:**  
   Traders are forced to visually scan 30–50 rows of identical-looking ticker tables to discover which asset actually demands immediate intervention.

---

## 3. Goals & Success Criteria

### Primary Product Goals

- **Zero Mental Tracking:** Compare market changes with a saved session snapshot ($T_0$), not only an arbitrary midnight clock.
- **Instant Attention Surfacing:** Surface equities exhibiting anomalous behavior into an elevated "Attention Desk" with plain-English rationales.
- **Responsive Updates:** Refresh quotes about every three seconds while the browser tab is visible. This is the app polling interval, not a guarantee of upstream quote freshness.
- **Fallback Behavior:** Show stale cached or synthetic data with feed status when Yahoo Finance requests fail; do not present fallback data as observed market quotes.
- **Zero-Friction Evaluation:** Run the default web app without a database or Redis. Watchlists and session state persist in the current browser's `localStorage`; the separate Fastify API can optionally use Redis and Prisma/PostgreSQL.

---

## 4. User Personas

| Persona | Description | Key Need | PulseMark Solution |
| :--- | :--- | :--- | :--- |
| **Active Day Trader** | Monitors 10–20 high-beta Indian equities (Nifty 50) throughout market hours. | Needs awareness of intraday volume changes or VWAP breaks. | Attention Desk ranks quote-based anomalies and shows trigger chips; quote freshness depends on Yahoo Finance. |
| **Session Returner** | Steps away from terminal for meetings, lunch, or client calls (15m to 4h). | Wants to compare current quotes with a prior point. | Browser-local session snapshot ($T_0$) is compared with the latest returned quotes. |
| **Swing Investor** | Checks terminal once or twice a day or across multi-day weekends. | Needs a comparison across daily sessions without clutter. | Time Travel uses available Yahoo historical bars and may use generated fallback values when history is missing. |
| **Quantitative Evaluator** | Reviews system heuristics, architecture, and resilience under extreme market stress. | Needs interactive parameter tuning and chaos injection to verify edge cases. | `/docs` Heuristic Playground & Evaluator Chaos Drawer (`?demo=evaluator`). |

---

## 5. Core Concepts & Mathematical Formulation

### 5.1 Temporal Session Baseline ($T_0$)

In the default web app, PulseMark stores the session snapshot ($T_0$) in the current browser's `localStorage`. If no prior snapshot exists, it creates an opening baseline from available quote data. On `beforeunload`, the latest known ticks are committed locally. This does not sync across browsers or devices, and the default web app does not submit the snapshot to a server using `sendBeacon`.

The optional Fastify external API mode can send a best-effort exit snapshot using `navigator.sendBeacon`. Browser unload delivery is not guaranteed. A snapshot contains:

- Baseline Price ($P_{T_0}$)
- Cumulative Volume ($V_{T_0}$)
- Benchmark Intraday VWAP ($\text{VWAP}_{T_0}$)
- Day High / Low extremes at departure

### 5.2 Multi-Factor Anomaly Scoring Algorithm

Every quote is evaluated by the deterministic shared scoring function across price, volume, range, VWAP, and spread signals. Sensitivity thresholds are configurable; the values below describe the default evaluator configuration.

$$\text{Composite Score} = \min\left(100, S_{\text{price}} + S_{\text{volume}} + S_{\text{range}} + S_{\text{vwap}} + S_{\text{spread}}\right)$$

#### Factor 1: Price Delta vs. Session Baseline (Price Delta, Max 45 pts)

$$\Delta P_{\text{percent}} = \left|\frac{P_{\text{current}} - P_{T_0}}{P_{T_0}}\right| \times 100$$

- **Absolute delta $\ge 3.0\%$:** +45 pts (Critical movement)
- **Absolute delta $\ge 1.5\%$ and $< 3.0\%$:** +30 pts (High-severity shift)
- **Absolute delta $< 1.5\%$:** 0 pts

#### Factor 2: Volume Surge vs. Yahoo Average Volume (Volume Ratio, Max 35 pts)

$$\text{Ratio}_{\text{vol}} = \frac{V_{\text{current}}}{\bar{V}_{\text{Yahoo average daily volume}}}$$

- **Ratio $\ge 3.0\times$:** +35 pts (Critical volume spike)
- **Ratio $\ge 2.0\times$ and $< 3.0\times$:** +25 pts (High volume spike)
- **Ratio $< 0.4\times$ with nonzero volume:** +10 pts (Volume compression)

The web feed uses Yahoo Finance's returned average daily volume field (three-month average when supplied); it does not calculate a 30-day intraday volume profile.

#### Factor 3: Session and 52-Week Range Signals

- **Price above the benchmark day high:** +25 pts (Resistance breakout)
- **Price below the benchmark day low:** +30 pts (Support breakdown)
- **Within 0.5% of the 52-week high:** +15 pts
- **Within 0.5% of the 52-week low:** +20 pts

#### Factor 4: VWAP Divergence (VWAP Divergence, Max 15 pts)

$$\text{Div}_{\text{vwap}} = \left|\frac{P_{\text{current}} - \text{VWAP}}{\text{VWAP}}\right| \times 100$$

- **Absolute divergence $\ge 1.8\%$ at default sensitivity:** +15 pts. The threshold is 1.5 times the default 1.2% sensitivity setting.

In the web app, VWAP is calculated from available Yahoo 5-minute bars using typical price weighted by bar volume; it is not a separate exchange VWAP response field.

#### Factor 5: Bid/Ask Spread (Max 10 pts)

- **Spread below 4 basis points:** +5 pts (spread narrowing)
- **Spread above 30 basis points:** +10 pts (spread widening)
- **Bid or ask unavailable:** No spread signal is scored. The web feed does not infer a spread when Yahoo omits either quote.

#### Decision Rule

An equity is automatically elevated to the **Attention Desk** if its score reaches the configured threshold, or it has a critical-severity reason:

$$\text{Composite Score} \ge 35 \quad \text{or} \quad \exists r: r.\text{severity} = \text{critical}$$

---

## 6. System Architecture & Component Breakdown

PulseMark is a monorepo with shared evaluation logic, a Next.js app and API routes as the default Vercel deployment, and an optional Fastify REST/SSE service for dedicated deployments:

```mermaid
graph TD
    subgraph MarketData ["Third-Party Market Data"]
        Yahoo["Yahoo Finance Quotes, Search, and Chart Bars"]
    end

    subgraph DefaultWeb ["Default Next.js App (Vercel)"]
        Routes["Next.js API Routes"]
        Cache["Per-Instance Quote and Chart Cache"]
        Fallback["Stale Cache or Marked Synthetic Fallback"]
        Yahoo --> Routes --> Cache
        Cache -. Provider failure .-> Fallback
    end

    subgraph Client ["Browser UI"]
        Next["Next.js 14 App Router"]
        Hooks["useMarketStream: visible-tab 3s polling"]
        LocalStore["localStorage: watchlists, T0, settings, audit"]
        Evaluator["Shared Anomaly Evaluator"]
        AttentionDeskUI["Attention Desk (Framer Motion)"]
        WatchlistUI["Watchlist Table (Micro-Flashes)"]
        DeepDiveUI["Asset Deep Dive (/stock/[symbol])"]
        DocsPlayground["Heuristic Playground (/docs)"]
        Routes --> Hooks
        Fallback --> Hooks
        Hooks --> Evaluator --> AttentionDeskUI
        Evaluator --> WatchlistUI
        Evaluator <--> LocalStore
        Next --> DeepDiveUI
        Next --> DocsPlayground
    end

    subgraph OptionalAPI ["Optional Fastify Service"]
        Fastify["Fastify REST API and SSE"]
        FastifyStore["In-Memory Store; Optional Redis / Prisma"]
        Fastify --> FastifyStore
        Fastify --> Yahoo
        Hooks -. Optional external API mode .-> Fastify
    end
```

---

## 7. What Was Built (Comprehensive Implementation Inventory)

### 7.1 Shared Core Engine (`@pulsemark/shared`)

- **Type-Safe Domain Contracts:** `StockTick`, `SessionSnapshot`, `MeaningfulChange`, `SensitivityConfig`, `StockHistoricalCandle`, `AuditLogEntry`.
- **Pure Functional Evaluator:** Fully deterministic `evaluateStockAnomaly()` function that executes without DOM or Node dependencies, ensuring identical scoring on client and server.
- **Sensitivity Thresholds:** Configurable thresholds supporting User, Aggressive, Moderate, and Conservative profiles.

### 7.2 Optional Fastify API (`@pulsemark/api`)

- **Fastify 4.x Server:** Separate Node.js server binding to `0.0.0.0:3001` with REST, CORS, and SSE routes. It is not required by the default Vercel deployment.
- **Yahoo Quote Feed and Fallbacks:** Fetches Yahoo Finance quotes; can use Redis stale snapshots when configured, in-memory last-known ticks, and synthetic market data when no cache is available.
- **Server-Sent Events (SSE):** `/api/stream/ticks` broadcasts snapshots and updates in optional dedicated-server mode. SSE is not the default web app's update path.
- **Session Beacon Support:** The optional API accepts session snapshot requests; browser `sendBeacon` delivery is best-effort, not guaranteed.
- **Optional Persistence:** Uses in-memory storage by default, with Redis and Prisma/PostgreSQL integrations when configured.
- **Historical Candlestick Engine:** Fetches 5-minute Yahoo Finance chart bars and can return structured synthetic candles when chart data is unavailable.

### 7.3 Client Change Engine (`@pulsemark/web`)

- **Next.js 14 App Router:** Server-side rendered shell with responsive client-side terminal grid and dark glassmorphic styling (`#070A0F`).
- **Attention Desk:** Dynamic top deck displaying critical anomaly cards with color-coded severity badges, trigger rationale pills, and price delta statistics.
- **High-Density Watchlist Matrix:**
  - Quote-refresh micro-flashes (Emerald `#10B981` on uptick, Rose `#F43F5E` on downtick); the 3-second polling interval does not guarantee upstream data changes.
  - Yahoo 5-minute close sparklines when chart history is available, 52-week range bars, volume ratios, and search/filter inputs.
  - Starts with 18 configured NSE equities; Yahoo search can return additional NSE/BSE equity symbols. Watchlists are stored in browser `localStorage`.
- **Stock Deep-Dive Page (`/stock/[symbol]`):**
  - Side-by-side comparison matrix: browser-local session baseline ($T_0$) vs. latest returned quote.
  - Interactive canvas chart from Yahoo 5-minute bars when available; synthetic fallback candles can appear when Yahoo history is unavailable.
  - Safe history handling to avoid invalid chart values.
  - Browser-local audit history of qualifying anomaly triggers; simulator actions can also create entries.
- **Interactive Documentation (`/docs`):**
  - **Interactive Anomaly Heuristic Playground:** Real-time multi-factor simulator with live sliders and instant scenario presets (Institutional Squeeze, Flash Breakdown, Quiet Session).
  - **Architecture & Pipeline Visualizer:** Interactive pipeline canvas with click-to-inspect detail cards; describes polling and optional Fastify/SSE.
  - **Architectural Decision Records (ADRs):** Technical explanations of streaming, storage, and session behavior.
  - **Data Contracts & Formulas:** Full mathematical specification and JSON payloads.
- **Evaluator Chaos Studio (`?demo=evaluator`):**
  - Time Travel: Requests historical Yahoo bars for selected elapsed periods, and retains generated fallback baselines for symbols or requests without usable bars.
  - Volatility injection: Trigger artificial $\pm 4\%$ price spikes or $3.5\times$ volume surges.
  - Network chaos: Apply simulated stale-feed or synthetic states for evaluator scenarios; these do not represent actual exchange outages.
- **Session Liveness & Footer Telemetry:**
  - 30-second heartbeat updates session activity; in default mode it touches browser-local state, and in external API mode it calls Fastify.
  - Round-trip health ping display with feed-source indicators for live, stale, or synthetic responses.
  - Browser-local watchlists, session baselines, settings, audit history, last ticks, and simulator state; no cross-device synchronization by default.

---

## 8. Non-Functional & Production Requirements

1. **Latency & Update Behavior:**
   - Local evaluator target: < 1ms per stock.
   - Default web client polls about every 3 seconds while visible. Yahoo Finance controls upstream quote freshness; the polling interval is not a real-time data guarantee.
   - Optional Fastify SSE mode broadcasts on its server-side feed loop.
2. **Reliability & Fault Tolerance:**
   - On Yahoo Finance quote failures, the web app returns warm in-process cached quotes marked stale, or synthetic fallback data when no cache is available. Fallback state must be distinguishable from a successful provider response.
   - Optional Fastify mode can use Redis stale cache and synthetic fallback. Neither mode guarantees 100% uptime or uninterrupted upstream market data.
   - The optional Fastify SSE client reconnects after disconnects; the default web app resumes polling when the tab becomes visible.
3. **Memory Management:**
   - SSE connections cleanly unsubscribe listeners and clear keep-alive intervals on browser disconnect (`request.raw.on('close')`), preventing memory leaks.
4. **Environment Normalization:**
   - API endpoints and client hooks feature strict URL normalization (`.replace(/\/api\/?$/, '').replace(/\/+$/, '')`), eliminating trailing slash or double `/api/api` errors across reverse proxies.

---

## 9. Future Product Roadmap

- 📱 **Mobile Native Companion:** Flutter / React Native app with biometric lock and lock-screen widget showing Attention Desk count.
- 🔔 **WebPush & Telegram Alerts:** Serverless webhook triggers sending immediate push notifications when a Tier-1 anomaly triggers while offline.
- 📈 **Options & Derivative Greeks Delta:** Extend scoring to Implied Volatility (IV) crush and Open Interest (OI) buildup anomalies.
- 🏢 **Multi-Broker Integration:** Native OAuth connectivity to Zerodha Kite, Groww, and Upstox for automated bracket-order execution directly from the Attention Desk.

---

## 10. Document Sign-Off

- **Product Architect:** Manisa Nayak  
- **Status:** Implementation Reference  
- **Deployment Status:** Default web app uses Vercel/Next.js API routes; Fastify REST/SSE is an optional separate deployment. Yahoo data and fallback availability depend on the provider and runtime.  
