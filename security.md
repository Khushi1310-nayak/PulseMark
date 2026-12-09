# PulseMark Security Policy

## Report a vulnerability privately

**Do not open a public issue or PR for a security vulnerability.**

**GitHub private report** (if enabled) → **Maintainer investigation** → **Coordinated fix and disclosure**

If GitHub's **Report a vulnerability** option is unavailable, email the contact in [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) with the subject `PulseMark security report`. The project is maintained on a best-effort basis; a response or fix timeline is not guaranteed.

Include only what is needed to investigate:

- Affected component and mode: default Next.js app or optional Fastify API.
- Impact, conditions, and safe reproduction steps or a minimal proof of concept.
- Relevant version/commit and redacted request, response, or logs.

Give the maintainer time to investigate before public disclosure. Do not access or alter other users' data, disrupt live systems, or test systems without permission.

## What is in scope?

| In scope | Out of scope |
| --- | --- |
| Next.js app and `/api/*` routes | Yahoo Finance or other third-party services themselves |
| Optional Fastify REST/SSE API and its integrations | Market-data inaccuracies, simulated scenarios, or provider outages without a separate security impact |
| Shared logic, build/configuration, and deployment guidance when they create a security impact | Systems you do not own or have permission to test |

## Deployment security facts

| Area | Current behavior and guidance |
| --- | --- |
| Default web app | Watchlists, settings, baselines, and audit history use this browser's `localStorage`; there is no account authentication or cross-device sync by default. |
| Optional Fastify API | The current service has no authentication or authorization. CORS reflects arbitrary origins and enables credentials. Do not expose it publicly without access controls and a restrictive CORS policy. |
| `/api/chaos/*` | Simulator routes can change simulated feed state and have no role checks. Keep them away from untrusted clients. |
| Redis/PostgreSQL | Optional integrations for Fastify. Protect service access and credentials independently. |
| Secrets | Keep `DATABASE_URL`, `REDIS_URL`, `UPSTASH_REDIS_URL`, and deployment credentials out of Git, logs, screenshots, and reports. `NEXT_PUBLIC_*` values are visible to browser users. |
| Market data | Yahoo Finance may return delayed, cached, missing, unavailable, or synthetic fallback data. PulseMark is not a direct exchange feed and does not execute trades. |

These notes describe the repository's current implementation; deployment operators remain responsible for access controls, TLS, network exposure, logging, and database permissions.

## If a secret was exposed

**Revoke or rotate it first** → **Send a private report** → **Do not rely on deleting it from a later commit** (the value may remain in Git history).

For a dependency vulnerability, include the package name, affected version, advisory ID if available, and a suggested upgrade or mitigation. Coordinate privately if a public fix would expose an exploitable issue.
