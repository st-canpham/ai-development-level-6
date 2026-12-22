# Travel Map Planner

Plan trips on a map: place suggestions, trending places, ordered routes, quick check-in and social sharing.

> **Status:** early scaffold. The monorepo, tooling and quality gates are in place; the product features are being built one OpenSpec change at a time (route ordering first). Mobile apps come later, so every business rule is exposed through the HTTP API.

The repo is also a lab for the company "AI-Driven Development" playbook (currently at Level 6). [CLAUDE.md](CLAUDE.md) is the full development guide for people and agents.

## Tech stack

| Area       | Choice                                                               |
| ---------- | -------------------------------------------------------------------- |
| Web        | Next.js 16 (App Router), React 19, Tailwind CSS v4, shadcn/ui        |
| API        | NestJS 11, Zod (`nestjs-zod`), Swagger                               |
| Database   | PostgreSQL 17 + PostGIS, Drizzle ORM                                 |
| Maps       | VietMap (MapLibre map in the web app, search and routes behind the API's port) |
| Monorepo   | pnpm workspaces + Turborepo, TypeScript                              |
| Quality    | ESLint, Prettier, Vitest, Stryker, OpenSpec, Lefthook, GitHub Actions |

## Repository layout

```
apps/web/          Next.js app: UI, VietMap map (MapLibre), share pages. No domain logic.
apps/api/          NestJS API: use cases, validation, auth, VietMap API calls.
packages/core/     Pure domain logic (route order, check-in, trending, suggestions).
packages/shared/   Zod schemas + types for every HTTP request/response.
packages/db/       Drizzle schema, migrations and createDb() (PostgreSQL + PostGIS).
packages/config/   Shared ESLint and tsconfig presets.
openspec/          Specs (current behavior) and change proposals.
scripts/           Worktree, spec-check and label tooling.
```

## Prerequisites

- **Node.js 22** (see `.nvmrc`) and **pnpm 10** through Corepack: `corepack enable pnpm`. npm is not used in this repo.
- **Docker**, for PostgreSQL + PostGIS (and the devcontainer).
- **gitleaks**, used by the pre-commit hook: `brew install gitleaks` (the devcontainer installs it).
- **VietMap tilemap key** (optional), created in the VietMap console (maps.vietmap.vn), restricted to `localhost` referrers. Without it the map page shows a notice and nothing is billed. The map page asks the browser for your position to centre the map; the position is never sent to our api or stored (the map tiles around it are still requested from VietMap). `apps/api` uses `FakeMapProvider` (fixed seed places, no network) unless `MAP_PROVIDER=vietmap` is set, which needs `VIETMAP_API_KEY` and spends VietMap quota; production refuses `fake`.

## Setup

### Option A: devcontainer (recommended)

The devcontainer runs builds, tests, dev servers and the Claude Code agent in a sandbox, next to a PostGIS container.

1. On the host, load the SSH key you use for GitHub into the ssh-agent. VS Code forwards the host agent into the container, so `git push` works only with keys loaded there:
   ```sh
   ssh-add --apple-use-keychain ~/.ssh/<your-key>   # macOS
   ssh -T git@github.com                            # check
   ```
2. Open the repo in VS Code and run **Dev Containers: Reopen in Container**. The first start installs dependencies, builds the packages and migrates the database.
3. Create the env files and, if you have one, fill in the VietMap tilemap key (see [Environment variables](#environment-variables)).
4. Run `pnpm dev`.

### Option B: on the host

```sh
corepack enable pnpm
pnpm install                     # also installs the Lefthook git hooks
pnpm services:up                 # PostGIS on 127.0.0.1:5432
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
# optional: fill in NEXT_PUBLIC_VIETMAP_TILEMAP_KEY
pnpm build                       # build packages before the apps use them
pnpm --filter @travel/db db:migrate
pnpm dev
```

Stop the database with `pnpm services:down`.

### Environment variables

| File                  | Variable                    | Default                                          |
| --------------------- | --------------------------- | ------------------------------------------------ |
| `apps/api/.env`       | `PORT`                      | `3001`                                           |
|                       | `CORS_ORIGIN`               | `http://localhost:3000`                          |
|                       | `DATABASE_URL`              | `postgres://travel:travel@localhost:5432/travel` |
|                       | `MAP_PROVIDER`              | `fake` (seed places, no network); `vietmap` needs `VIETMAP_API_KEY` and is required in production |
|                       | `VIETMAP_API_KEY`           | VietMap services key, server side only; empty in local dev |
| `apps/web/.env.local` | `NEXT_PUBLIC_API_BASE_URL`  | `http://localhost:3001`                          |
|                       | `NEXT_PUBLIC_VIETMAP_TILEMAP_KEY` | VietMap tilemap key, public: restrict it by HTTP referrer |

The database credentials are local throwaway values. Never commit env files other than `.env.example`, and never give the web app the VietMap services key. Use your own dev keys inside the VietMap free allowance, never the production keys.

### Check that it runs

| URL                            | What                                        |
| ------------------------------ | ------------------------------------------- |
| http://localhost:3000          | Web app                                     |
| http://localhost:3001/docs     | API Swagger UI                              |
| http://localhost:3001/health   | Health check: `db: up` (503 if the DB is down) |

## Commands

Run from the repo root.

```sh
pnpm dev             # web, api and package watchers
pnpm build           # build packages, then apps
pnpm lint            # ESLint, zero warnings allowed
pnpm typecheck
pnpm test            # Vitest in every workspace + script tests
pnpm format          # Prettier + ESLint --fix
pnpm spec:check      # validate OpenSpec specs and requirement rules
pnpm test:mutation   # Stryker mutation tests (fails under 70%)
pnpm --filter @travel/api test   # one workspace
```

## Contributing

The full rules are in [CLAUDE.md](CLAUDE.md). In short:

- **One task, one branch, one worktree.** `pnpm wt:new feat/<name>` creates `.claude/worktrees/feat-<name>` with its own ports and database; `pnpm wt:list` shows them and `pnpm wt:remove <folder>` cleans up after merge.
- **Plan or spec first.** Behavior changes start as an OpenSpec proposal with `REQ-<issue>-<n>` requirements; tests are written before the implementation.
- **Commits** follow Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`). Git hooks run Prettier, ESLint and gitleaks before commit, typecheck and tests before push.
- **Pull requests** use the template, carry one `type:`, one `priority:` and one `status:` label, and need green CI (lint, typecheck, test, build, gitleaks, semgrep, dependency-review, spec, mutation) plus one approval. Add the `claude-review` label to get an AI review in PR comments.
