# PulseMark Security Policy

## Reporting a vulnerability

Please do not disclose suspected vulnerabilities in a public issue, pull request, discussion, or social post. Send a private report through GitHub's **Report a vulnerability** flow for this repository, if it is enabled. If that option is unavailable, email the project contact listed in [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) and include `PulseMark security report` in the subject.

Include, where possible:

- The affected component and deployment mode (default Next.js app or optional Fastify API).
- A concise description of the impact and the conditions needed to reproduce it.
- Safe reproduction steps or a minimal proof of concept, with redacted request and response examples.
- Any relevant version, commit, environment, and logs with secrets and personal data removed.

Please give the maintainer a reasonable opportunity to investigate and prepare a fix before sharing details publicly. Do not access or modify other users' data, disrupt a live deployment, or test against systems you do not own or have permission to assess. The project is maintained on a best-effort basis; a response or fix timeline is not guaranteed.

## Supported scope

Reports are most useful when they affect the current source in this repository, including:

- The Next.js application and its `/api/*` routes.
- The optional Fastify REST and SSE service and its integrations.
- Shared package logic where an issue creates a security impact.
- Build, configuration, or deployment instructions that could expose a deployed instance.

The live Yahoo Finance service and other third-party providers are outside PulseMark's control. Report vulnerabilities in those services to their respective maintainers. Do not report market-data inaccuracies, simulated scenarios, or provider outages as security vulnerabilities unless they create a separate security impact.

## Security-relevant deployment notes

PulseMark has two deployment paths. Their security characteristics differ:

- **Default web app:** Next.js API routes fetch market data server-side. Watchlists, settings, session baselines, and audit history are stored in the current browser's `localStorage` by default. This state is not account-authenticated or synchronized across devices.
- **Optional Fastify API:** This separate service exposes REST and SSE endpoints for external API mode. The current service does not implement user authentication or authorization. Its CORS configuration accepts and reflects arbitrary origins while enabling credentials. Treat it as a development or trusted-network service unless you put it behind suitable access controls and configure a restrictive origin policy for your deployment.
- **Simulator endpoints:** The optional Fastify `/api/chaos/*` endpoints intentionally modify simulated feed state. Do not expose them to untrusted clients; the current API does not provide authentication or role checks for these routes.
- **Storage integrations:** Redis and PostgreSQL/Prisma are optional for the Fastify deployment. Protect their credentials and network access independently. The default web app does not require either service.
- **Environment variables:** Treat `DATABASE_URL`, `REDIS_URL` (or `UPSTASH_REDIS_URL`), and any deployment credentials as secrets. Keep them out of source control, logs, browser code, screenshots, and issue reports. Any `NEXT_PUBLIC_*` variable is shipped to browser clients and must not contain a secret.
- **Market data:** Yahoo Finance is a third-party source, and responses can be delayed, cached, unavailable, or replaced by clearly marked fallback/synthetic data. PulseMark is not a direct exchange feed and does not execute trades.

These notes describe the repository's current implementation, not a guarantee that every deployment is secure. Operators who expose the optional API should review access controls, CORS, TLS termination, network exposure, logging, database permissions, and dependency updates for their environment.

## Secrets and data in reports

Do not attach unredacted `.env` files, API keys, database URLs, Redis URLs, session contents, or personal data. If a credential may have been exposed, revoke or rotate it first and report the exposure privately. Removing a secret from a later commit does not invalidate a credential already published in Git history.

## Dependency vulnerabilities

For a vulnerability in a dependency used by PulseMark, report the affected package and version privately as described above. Where possible, include the advisory identifier and the smallest supported upgrade or mitigation. Avoid opening a public upgrade PR before the issue can be coordinated if it would reveal an exploitable vulnerability.
