# Xerox Admin & Job Announcements Portal

Admin panel (Tickets, Announcements, Reports, Settings) + public TN Govt exam/job announcements site with WhatsApp contact integration.

**Stack:** Next.js 16 (App Router, React 19, TypeScript, Tailwind CSS v4) · Supabase (PostgreSQL, Auth, Storage, RLS)

## Branches

| Branch | Content |
|--------|---------|
| `master` | **Next.js + Supabase** full-stack app (active) |
| `develop` | Legacy monorepo (`frontend/` Vite + `backend/` CodeIgniter 4 + MySQL) |

## 1. Database & Storage (Supabase)

Schema and RLS policies live in [supabase/migrations/0001_initial_schema.sql](supabase/migrations/0001_initial_schema.sql) (mirrored in [database/schema.sql](database/schema.sql)):

- Tables: `admins`, `refresh_tokens`, `login_attempts`, `media`, `tickets`, `ticket_payments`, `announcements`, `audit_logs`, `settings`
- Storage bucket: `announcements` (public read, authenticated admin write, 2 MB limit)
- Atomic RPCs (`SECURITY INVOKER`): `create_ticket_with_payment`, `update_ticket_safe`, `add_ticket_payment`, `remove_ticket_payment`, `soft_delete_ticket`, `get_tickets_report_totals`, `record_admin_login`

Default seeded admin: **hari@gmail.com / hari@123** (temporary — change it in *Settings* after first login).

## 2. Run locally

```bash
npm install
cp .env.example .env.local   # fill NEXT_PUBLIC_SUPABASE_URL & NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
npm run dev
```

- Public site: <http://localhost:3000/>
- Admin: <http://localhost:3000/admin/login>

## 3. Checks & Production Build

```bash
npm run typecheck
npm run lint
npm run build
npm run start
```
