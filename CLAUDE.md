# CLAUDE.md

Project: Xerox Admin & Job Announcements Portal (`master` branch: Next.js 16 + Supabase).

## Stack & Layout
- Next.js 16 App Router (`src/app/`), React 19, TypeScript (strict), Tailwind CSS v4, TanStack Query v5, React Hook Form + Zod v4.
- Supabase: PostgreSQL + Row Level Security (RLS) + Supabase Auth (`@supabase/ssr`) + Supabase Storage (`announcements` bucket).
- Protected admin routes: `src/proxy.ts` (`getClaims()`) + `src/app/admin/(protected)/layout.tsx` (`requireAdmin()` via `getUser()` + `public.admins`) + per-route `requireAdmin()` in `src/app/api/admin/**`.

## Commands
- `npm run dev` — local dev server on `:3000`
- `npm run typecheck` — `tsc --noEmit`
- `npm run lint` — `oxlint`
- `npm run build` — production Next.js build

## Conventions
- Never commit `.env.local` or database passwords.
- Always enforce server-side validation and RLS (`SECURITY INVOKER` RPCs for multi-step transactions).
- Theme tokens live in `src/app/globals.css`; use semantic classes (`bg-card`, `text-muted`, etc.).
