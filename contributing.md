# Contributing to PulseMark

Thanks for your interest in improving PulseMark. Contributions to the web app, optional API, shared anomaly engine, documentation, and developer experience are welcome. Please read this guide together with the project [README](README.md), [architecture guide](ARCHITECTURE.md), and [Code of Conduct](CODE_OF_CONDUCT.md).

## Before you start

- Search existing issues and pull requests for related work. For a substantial change, open an issue first to agree on the scope.
- Keep changes focused and explain the user problem or engineering need they address.
- Do not include real credentials, private data, or generated build output in a change.
- For a suspected security vulnerability, follow [security.md](security.md) instead of opening a public issue.

## Project layout

PulseMark is an npm workspaces monorepo:

| Path | Responsibility |
| --- | --- |
| `packages/shared` | Runtime-independent TypeScript domain types, catalog, simulation helpers, and anomaly evaluation logic. Keep this package free of browser, React, Fastify, and Node-only dependencies. |
| `apps/web` | Next.js 14 App Router UI and the default same-origin API routes. The default app uses browser `localStorage` for watchlists, settings, session baselines, and audit history. |
| `apps/api` | Separate optional Fastify REST and SSE service. Redis and PostgreSQL/Prisma integrations are optional; this service is not required by the default web deployment. |

The web app obtains market data from Yahoo Finance through server-side routes. Data can be delayed, cached, missing, or unavailable; fallback and simulator values must remain clearly identified as such. PulseMark is not an exchange feed or a trading execution system.

## Set up locally

Use a supported Node.js version compatible with the project dependencies and npm workspaces.

```bash
git clone https://github.com/Khushi1310-nayak/PulseMark.git
cd PulseMark
npm install
npm run dev:web
```

Open `http://localhost:3000`. The default web app does not need a database or Redis. Copy `.env.example` to `.env` only if you need to configure the optional Fastify service or its integrations. Keep real values in ignored local environment files; never commit them.

To run the optional API, start it in another terminal with `npm run dev:api`. To have the web client use it, set `USE_EXTERNAL_API=true`, `NEXT_PUBLIC_USE_EXTERNAL_API=true`, and `NEXT_PUBLIC_API_URL` to the API URL as described in the README. Do not expose an unconfigured development API to the public internet.

## Issue assignment and pull request rules

Work on issues is maintainer-coordinated:

- Do not start work or open a pull request until a maintainer has assigned the issue to you. Comment on the issue to ask to work on it, then wait for the maintainer's assignment and any direction they provide. Claiming an issue in a comment is not an assignment.
- Each contributor may have at most **two open issues assigned to them at a time**. Finish or give up one of your assigned issues before asking for another. A maintainer may set a lower limit when needed.
- Open one focused pull request for an assigned issue, link it with `Closes #<issue-number>` when appropriate, and target the repository's default branch. Do not open duplicate, speculative, unrelated, or otherwise unnecessary pull requests.
- Keep the pull request open for maintainer review. Do not merge it, push directly to the default branch, or treat approval as permission to merge. A maintainer reviews, approves, and merges accepted contributions.
- Pull requests opened without a maintainer-assigned issue, or in breach of these rules, may be closed without review. Repeated or deliberate violations may result in the contributor being blocked from further participation in the repository.

These are project rules, and GitHub does not natively enforce the two-open-issue limit or require an issue to be assigned before a pull request is opened. Maintainers track assignments and enforce those parts of the process during review. The branch protection settings can require an approved pull request for changes to the default branch.

## Make a change

1. Fork the repository and create a branch from the current default branch. Use a descriptive name, such as `feature/watchlist-filter` or `fix/session-baseline`.
2. Make the smallest coherent change that solves the issue. Preserve the architecture boundaries above and update documentation when behavior or configuration changes.
3. Review the diff for accidental credentials, unrelated formatting changes, generated files, and claims that do not match the implementation.
4. Run the relevant checks listed below and include their results in your pull request. If a check cannot run, explain why.
5. Commit with a concise, imperative message, for example `Fix baseline initialization for added symbols`.
6. Push your branch and open a pull request against the default branch. Link the issue, describe the behavior before and after, note any configuration or migration impact, and include screenshots for visible UI changes where useful.

## Checks

Run checks from the repository root:

```bash
npm run build
npm test
```

`npm test` runs the workspace scripts: the shared evaluator tests, API test suite, and web lint command. The API suite also requests Yahoo Finance data, so its integration checks need network access and can fail or vary due to provider availability, throttling, or changing market data. Report provider-related failures distinctly from code failures. For a focused change, you may also run the relevant workspace script, such as `npm test --workspace=@pulsemark/shared` or `npm run lint --workspace=@pulsemark/web`.

## Design and review expectations

- **Shared logic:** Keep anomaly evaluation deterministic and reusable. Add or update focused evaluator cases when changing scoring, thresholds, or data contracts.
- **Data contracts:** Keep shared TypeScript types and API responses aligned. Handle missing quote fields as unavailable; do not invent exchange values or present synthetic values as live data.
- **Persistence:** Preserve browser-local behavior in the default web mode. Clearly call out any change that sends user state to a server or changes optional API persistence.
- **API modes:** Keep the default Next.js route path distinct from optional Fastify REST/SSE behavior. Document which mode a change affects.
- **Accessibility and UI:** Keep controls keyboard-operable, provide meaningful labels, and preserve clear loading, stale-feed, and simulated-data states.
- **Dependencies:** Avoid new runtime dependencies unless needed. Explain the reason and impact when adding one.
- **Security:** Validate untrusted input, avoid logging secrets or user data, and never add credentials to client-exposed `NEXT_PUBLIC_*` variables. See [security.md](security.md).

## Pull request process

Maintainers may ask for changes, clarification, or additional checks before merging. Keep discussion respectful and follow the [Code of Conduct](CODE_OF_CONDUCT.md). By submitting a contribution, you agree that it is provided under the repository's [MIT License](LICENSE).
