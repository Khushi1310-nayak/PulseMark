# Contributing to PulseMark

Thanks for helping improve PulseMark. Keep contributions focused and follow the [Code of Conduct](CODE_OF_CONDUCT.md). For vulnerabilities, use [security.md](security.md), not a public issue.

## Contributor workflow

**Open or find an issue** → **Comment to request it** → **Wait for maintainer assignment** → **Work in your fork** → **Open one linked PR** → **Wait for maintainer review and merge**

| Rule | What to do |
| --- | --- |
| Assignment first | Do not start work or open a PR until a maintainer assigns the issue to you. A claim comment is not an assignment. |
| Two issues max | Hold no more than **2 open assigned issues** at once. Finish or release an issue before requesting another. |
| One focused PR | Open one PR for the assigned issue. Link it with `Closes #<number>` when appropriate. Avoid duplicate, unrelated, or speculative PRs. |
| Maintainer merges | Keep the PR open for review. Do not merge it or push to the default branch. A maintainer approves and merges accepted work. |
| Rule violations | Unassigned or unnecessary PRs may be closed without review. Repeated or deliberate violations may result in being blocked from the repository. |

GitHub does not enforce the assignment requirement or two-issue limit automatically; maintainers track these manually. Branch protection can require PRs and reviews for the default branch.

## Project map

| Location | Owns |
| --- | --- |
| `packages/shared` | Runtime-independent TypeScript types, catalog, simulation, and anomaly evaluation. Keep browser, React, Fastify, and Node-only imports out. |
| `apps/web` | Next.js UI and default same-origin API routes. User state is browser-local by default. |
| `apps/api` | Optional Fastify REST/SSE service. Redis and PostgreSQL/Prisma are optional. |

Yahoo Finance data may be delayed, missing, cached, or unavailable. Keep synthetic fallback data clearly identified. PulseMark is not an exchange feed or trading execution system. See [README.md](README.md) and [ARCHITECTURE.md](ARCHITECTURE.md) for context.

## Set up and run checks

```bash
git clone https://github.com/Khushi1310-nayak/PulseMark.git
cd PulseMark
npm install
npm run dev:web
```

Open `http://localhost:3000`. The default web app needs no database or Redis. For the optional Fastify service, use `npm run dev:api`; see the README before enabling external API mode. Keep local secrets in ignored `.env` files.

Before opening a PR, run the relevant checks:

```bash
npm run build
npm test
```

The API test suite requests Yahoo Finance data and may be affected by network access, provider throttling, or availability. Mention any check you could not run.

## Pull request checklist

- [ ] The PR addresses your maintainer-assigned issue and targets the default branch.
- [ ] The change follows the project boundaries and keeps API types aligned.
- [ ] Missing and simulated market data remain distinguishable from live data.
- [ ] No credentials, personal data, or generated output were added.
- [ ] Relevant checks are complete; UI changes include a screenshot when useful.
- [ ] The description explains the change and any configuration or migration impact.

By contributing, you agree that your work is provided under the repository's [MIT License](LICENSE).
