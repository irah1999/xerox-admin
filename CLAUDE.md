# CLAUDE.md (common for frontend + backend)

Project: Xerox Admin & Job Announcements Portal. Full spec: [PLAN.md](PLAN.md) (single source of truth, keep it updated).

## Repo / branch layout
- `develop` (this branch): monorepo. `backend/` = CodeIgniter 4 API, `frontend/` = React + Vite + Tailwind, `database/schema.sql`, `deploy/`, `scripts/`.
- `main-backend`: only the contents of `backend/` (CI4 files at repo root).
- `main-frontend`: only the contents of `frontend/` (Vite/React files at repo root).
- `main`: build output only (frontend dist + `api/` backend prod build + `.htaccess`). Never edit by hand; generate with `scripts/build.sh`.
- Sync split branches from develop: `git subtree split -P backend -b main-backend` / `-P frontend -b main-frontend` (then push).

## Conventions
- Conventional commits (`feat:`, `fix:`, `docs:`, `chore:`).
- Never commit `.env`, `vendor/`, `node_modules/`, uploads.
- API envelope: `{ success, data, meta, message, errors }`, base `/api/v1`.
- DB: MySQL 8, database `sample-admin`, schema only via `database/schema.sql`.

## Backend (backend/)
- PHP 8.2+, CodeIgniter 4. Thin controllers in `app/Controllers/Api/{Admin,Public}`, helpers in `app/Libraries`, filters in `app/Filters`.
- Run: `composer install && cp .env.example .env && php spark serve` (port 8080). Use `127.0.0.1` as DB host in `.env` when not using the default socket.
- Always validate server-side, whitelist sort columns, use Query Builder only, bump `CacheVersion` on public-data changes.

## Frontend (frontend/)
- React 19 + TS (strict, `erasableSyntaxOnly`, `import type`), Vite 8, Tailwind 4, TanStack Query, RHF + Zod.
- Run: `npm install && npm run dev` (port 5173, `/api` proxied to :8080). Check: `npx tsc -p tsconfig.app.json --noEmit && npm run build`.
- Theme tokens are CSS variables in `src/index.css`; use semantic classes (`bg-card`, `text-muted`, ...).
