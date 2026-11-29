# Xerox Admin & Job Announcements Portal: Full Project Plan

**Client:** Xerox / Online Service Shop (applies to TN Govt exam and job forms for customers)
**Stack:** React (Vite) + CodeIgniter 4 (latest stable 4.x, PHP 8.2+) + MySQL 8
**Repo:** https://gitlab.com/harikrishnan.y/xerox-admin.git (branch: `main`)

---

## 1. Project Overview

Two applications in one monorepo:

| App | Users | Purpose |
|-----|-------|---------|
| **Admin Panel** (`/admin`) | Shop owner/staff (login only, no signup) | Manage Tickets, Announcements, Reports |
| **Public Announcements Site** (`/`) | Public visitors | Browse latest TN Govt exam/job announcements, click to WhatsApp the shop to apply |

**Business flow:** Admin posts a new exam/job announcement (image + title + description) → it appears on the public site → customer taps the card → WhatsApp opens with a prefilled message tagging that announcement → shop applies on their behalf → admin creates a Ticket (customer name, application no, amounts) → Reports for accounting.

---

## 2. Scope & Requirements Summary

### 2.1 Admin Panel
- **Login only** (username + password). No signup. **Single admin account only** (no staff accounts).
- Default (temporary) admin is seeded from `.env` (see 6.0). Admin can change username/password later from the **Settings** page.
- Layout: left **sidebar** (Tickets, Announcements, Report, **Settings**), **top bar** with **Dark / Light mode toggle**, profile icon + login details (name, last login time) + logout.

### 2.2 Tickets (CRUD + DataTable)
| Field | Rule |
|-------|------|
| Name* | text, max 25 |
| Mobile No* | numeric only, exactly 10 digits (Indian mobile: starts 6-9) |
| Application No* | alphanumeric, max 52, **unique** |
| Total amount* | numeric, prefix `Rs.` / ₹, max 1,00,000 |
| Advance amount | numeric, max 1,00,000, must be <= Total |
| Balance amount | auto = Total - Advance (readonly), max 1,00,000 |
| Address | textarea, max 250 |
| Date | defaults to today, date picker |

DataTable: page size limit (10/25/50/100), global search, column sort (order by), filters (date range, balance pending / cleared, amount range), Add / Edit / Delete (soft delete with confirm dialog).

### 2.3 Announcements (CRUD + DataTable)
| Field | Rule |
|-------|------|
| Image* | JPEG / JPG / PNG / GIF, max 2 MB, validated by MIME + content |
| Title* | max 25 |
| Description | Textarea, max **500** |

> ✅ **Decision:** Description limit is **500 characters** (confirmed). Kept as a config constant (`ANNOUNCEMENT_DESC_MAX = 500`) so it can still be changed without code changes. Show a live character counter (`123/500`) in the form.

Same DataTable features (limit, search, order, filter by date / status).

### 2.4 Reports
- Full Tickets data export in **XLSX, CSV, XLS**.
- Date-wise filter (From / To, presets: Today, Yesterday, Last 7 days, This month, Custom), search, preview in a professional DataTable, totals summary (Total, Advance, Balance), then Download.

### 2.5 Settings (new page, sidebar item 4)
Single page with two cards:

**A. Login Details**
| Field | Rule |
|-------|------|
| Username* | max 100 (default is the email `hari@gmail.com`) |
| Current password* | required to confirm any change |
| New password | optional, min 8, show/hide eye icon, strength meter |
| Confirm new password | must match |

Update button → on success, all old refresh tokens are revoked and the admin is asked to login again.

**B. WhatsApp Number**
| Field | Rule |
|-------|------|
| WhatsApp Number* | 10 digit Indian mobile (`+91` shown as fixed prefix), numeric only |

Behaviour: input is **read-only** with the saved number + **Edit** button → click Edit → input becomes editable and **Save** + **Cancel** buttons appear → Save validates and stores to `settings` table → toast "WhatsApp number updated". This number is used by the public site WhatsApp redirect (cache is cleared immediately on save).

### 2.6 Theme (Dark / Light mode)
- Toggle button (sun/moon icon) in the **top bar**, with options **System / Light / Dark**.
- Saved in `localStorage` (`theme`), applied before first paint (no white flash), default = system preference.
- Implemented with Tailwind `dark:` class + CSS variables (shadcn/ui tokens) so all pages, tables, modals and the public site follow it.

### 2.7 Public Announcements Website
- **Top hero slider**: latest 5 announcements (autoplay, swipe, arrows, dots, "Newly Updated" badge).
- Below: **card grid**, latest first, **infinite scroll** (10 per load, cursor based).
- **Search bar** (title / description) with debounce.
- Click slide/card → opens **WhatsApp** (`wa.me`) with prefilled message including the announcement title + link.
- Fully responsive, fast, SEO friendly (meta tags, Open Graph for sharing).

---

## 3. Architecture

```
xerox-admin/
├── backend/                 # CodeIgniter 4
│   ├── app/
│   │   ├── Config/
│   │   ├── Controllers/Api/{Admin,Public}/
│   │   ├── Models/
│   │   ├── Services/        # business logic (TicketService, ExportService, ImageService)
│   │   ├── Filters/         # AuthFilter, RateLimitFilter, CorsFilter, SecurityHeaders
│   │   ├── Validation/
│   │   ├── Libraries/
│   │   ├── Database/{Migrations,Seeds}/
│   │   └── Commands/        # admin:create, admin:reset-password
│   ├── tests/
│   ├── writable/
│   └── public/uploads/      # processed images only
├── frontend/                # React + Vite (single app, two route groups)
│   └── src/
│       ├── app/             # router, providers
│       ├── features/{auth,tickets,announcements,reports,public}/
│       ├── components/ui/
│       ├── lib/ (axios, queryClient, utils)
│       └── styles/
├── docs/                    # API docs (OpenAPI), ER diagram
├── docker-compose.yml       # optional local dev
├── PLAN.md
└── README.md
```

**Pattern:** Controller (thin) → Service (logic) → Model (DB). All responses are JSON in one envelope:
```json
{ "success": true, "data": {}, "meta": {}, "message": "", "errors": {} }
```

### 3.1 Frontend Tech
| Need | Choice |
|------|--------|
| Build | Vite + React 18 + TypeScript |
| Routing | React Router v6 (lazy-loaded routes) |
| Data fetching/cache | TanStack Query (stale-while-revalidate, infinite query for public feed) |
| Tables | TanStack Table (server-side pagination/sort/filter) |
| Forms | React Hook Form + Zod (same rules as backend) |
| UI | Tailwind CSS + shadcn/ui (Radix) + lucide icons |
| Slider | Swiper |
| Animations | Framer Motion (subtle, 60fps) |
| Toasts | Sonner |
| Date picker | react-day-picker |
| HTTP | Axios (cookies, interceptors) |

### 3.2 Backend Tech
- CodeIgniter 4 (latest stable), PHP 8.2+, Composer
- `phpoffice/phpspreadsheet` for XLSX/XLS, native streaming for CSV
- `firebase/php-jwt` for tokens
- GD/Imagick for image re-encoding + WebP/thumbnail
- Redis (preferred) or File cache driver
- PHPUnit for tests

---

## 4. Database Design (MySQL 8, InnoDB, utf8mb4_unicode_ci)

All schema via **CI4 Migrations** (never manual SQL). Seeders for the first admin (dev only).

### 4.1 Tables

**`admins`**
| Column | Type | Notes |
|--------|------|-------|
| id | BIGINT UNSIGNED PK AI | |
| username | VARCHAR(50) | UNIQUE |
| name | VARCHAR(100) | display name |
| password_hash | VARCHAR(255) | Argon2id |
| is_active | TINYINT(1) DEFAULT 1 | |
| last_login_at | DATETIME NULL | shown in top bar |
| last_login_ip | VARBINARY(16) NULL | |
| failed_attempts | TINYINT UNSIGNED DEFAULT 0 | |
| locked_until | DATETIME NULL | |
| created_at / updated_at | DATETIME | |

**`refresh_tokens`**
| id PK | admin_id FK→admins.id (CASCADE) | token_hash CHAR(64) UNIQUE | user_agent | ip | expires_at | revoked_at | created_at |
Index: `(admin_id)`, `(expires_at)`.

**`login_attempts`** (audit/throttle)
| id | username | ip | success | created_at | Index `(ip, created_at)`, `(username, created_at)` |

**`tickets`**
| Column | Type | Notes |
|--------|------|-------|
| id | BIGINT UNSIGNED PK | |
| name | VARCHAR(25) NOT NULL | |
| mobile_no | CHAR(10) NOT NULL | |
| application_no | VARCHAR(52) NOT NULL | UNIQUE |
| total_amount | DECIMAL(10,2) NOT NULL | CHECK 0 <= x <= 100000 |
| advance_amount | DECIMAL(10,2) DEFAULT 0 | CHECK 0 <= x <= 100000 |
| balance_amount | DECIMAL(10,2) DEFAULT 0 | CHECK 0 <= x <= 100000 |
| address | VARCHAR(250) NULL | |
| ticket_date | DATE NOT NULL | |
| created_by | BIGINT UNSIGNED FK→admins.id (RESTRICT) | |
| updated_by | BIGINT UNSIGNED FK→admins.id (SET NULL) | |
| created_at / updated_at | DATETIME | |
| deleted_at | DATETIME NULL | soft delete |

Indexes:
- `UNIQUE uq_tickets_application_no (application_no)`
- `idx_tickets_date (ticket_date, deleted_at)` (reports & date filters)
- `idx_tickets_mobile (mobile_no)`
- `idx_tickets_name (name)` (prefix search)
- `idx_tickets_created_by (created_by)`
- `idx_tickets_balance (balance_amount)` (pending filter)
- CHECK constraints: `advance_amount <= total_amount`, `balance_amount = total_amount - advance_amount`

> Application No unique among **non-deleted** rows: use a generated column `app_no_active = IF(deleted_at IS NULL, application_no, NULL)` with UNIQUE index, so a deleted ticket's number can be reused.

**`media`** (uploaded files, separate table so announcements join to it)
| id | disk_path | original_name | mime | size_bytes | width | height | thumb_path | webp_path | created_by FK→admins | created_at |

**`announcements`**
| Column | Type | Notes |
|--------|------|-------|
| id | BIGINT UNSIGNED PK | |
| slug | VARCHAR(120) UNIQUE | for SEO/share link |
| title | VARCHAR(25) NOT NULL | |
| description | VARCHAR(500) NULL | max 500 |
| media_id | BIGINT UNSIGNED FK→media.id (RESTRICT) | |
| is_published | TINYINT(1) DEFAULT 1 | |
| published_at | DATETIME NOT NULL | sort key for public feed |
| created_by / updated_by | FK→admins.id | |
| created_at / updated_at / deleted_at | DATETIME | |

Indexes:
- `idx_ann_feed (is_published, deleted_at, published_at DESC, id DESC)` (**keyset pagination** covering index)
- `FULLTEXT ft_ann_search (title, description)`
- `UNIQUE (slug)`, `idx_ann_media (media_id)`, `idx_ann_created_by (created_by)`

**`audit_logs`**
| id | admin_id FK | action (create/update/delete/login/export) | entity | entity_id | old_values JSON | new_values JSON | ip | created_at | Index `(entity, entity_id)`, `(admin_id, created_at)` |

**`settings`** (key/value)
| key (PK) | value | e.g. `whatsapp_number`, `shop_name`, `whatsapp_message_template` |

### 4.2 Relationships
```
admins 1───* tickets (created_by, updated_by)
admins 1───* announcements (created_by, updated_by)
admins 1───* media
media  1───* announcements
admins 1───* refresh_tokens | audit_logs
```

### 4.3 Migration order
1. admins → 2. refresh_tokens → 3. login_attempts → 4. media → 5. tickets → 6. announcements → 7. audit_logs → 8. settings → 9. indexes/check constraints (if separated).
Each migration has proper `down()`. Seeder: `AdminSeeder` (dev only; production uses `php spark admin:create`).

---

## 5. API Design (versioned `/api/v1`)

### 5.1 Auth (admin)
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/auth/login` | username + password → sets httpOnly cookies |
| POST | `/auth/refresh` | rotate refresh token |
| POST | `/auth/logout` | revoke tokens, clear cookies |
| GET | `/auth/me` | profile + last login (top bar) |

### 5.2 Tickets (auth required)
| Method | Endpoint |
|--------|----------|
| GET | `/tickets?page=&limit=&search=&sort=&order=&date_from=&date_to=&balance=pending|cleared&min=&max=` |
| POST | `/tickets` |
| GET | `/tickets/{id}` |
| PUT | `/tickets/{id}` |
| DELETE | `/tickets/{id}` (soft) |

### 5.3 Announcements (auth required)
| Method | Endpoint |
|--------|----------|
| GET | `/announcements?page=&limit=&search=&sort=&order=&status=` |
| POST | `/announcements` (multipart) |
| GET | `/announcements/{id}` |
| POST | `/announcements/{id}` with `_method=PUT` (multipart edit) |
| DELETE | `/announcements/{id}` |

### 5.4 Reports (auth required)
| Method | Endpoint |
|--------|----------|
| GET | `/reports/tickets?date_from=&date_to=&search=&page=&limit=` (preview + totals) |
| GET | `/reports/tickets/export?format=xlsx|xls|csv&date_from=&date_to=&search=` (file stream) |

### 5.5 Settings (auth required)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/settings` | username, whatsapp number |
| PUT | `/settings/credentials` | `username`, `current_password`, `new_password`, `confirm_password` |
| PUT | `/settings/whatsapp` | `whatsapp_number` (10 digits) |

- Credentials update requires correct `current_password`; username must stay unique; revokes all refresh tokens; audit-logged.
- WhatsApp update bumps the public cache version.

### 5.6 Public (no auth, rate-limited, cached)
| Method | Endpoint |
|--------|----------|
| GET | `/public/announcements/featured` (latest 5 for slider) |
| GET | `/public/announcements?limit=10&cursor=<opaque>&search=` (infinite scroll) |
| GET | `/public/announcements/{slug}` |
| GET | `/public/config` (whatsapp number, shop name) |

**Cursor pagination:** cursor = base64(`published_at|id`). Query: `WHERE (published_at, id) < (?, ?) ORDER BY published_at DESC, id DESC LIMIT 11` (fetch 11 to know `has_more`). No OFFSET, so it stays fast and has no duplicates even when new items are added.

---

## 6. Feature Implementation Details

### 6.0 Default Admin Seed (single account)
- Seeder `AdminSeeder` reads from `.env` (**not hard-coded in source code**):
  ```
  ADMIN_SEED_USERNAME=hari@gmail.com
  ADMIN_SEED_PASSWORD=hari@123
  ```
- Seeder runs only if the `admins` table is empty, and stores the password as an **Argon2id hash**.
- Only **one** admin row exists. No create-admin API, no signup route.
- ⚠️ `hari@123` is weak. It is a **temporary** credential: change it from Settings on first login, and in production set a strong value in `.env` before seeding. Optional: `must_change_password` flag forces the change screen on first login.
- Forgot password: CLI only: `php spark admin:reset-password`.

### 6.1 Auth Flow
1. `POST /auth/login` → validate → check lock → verify Argon2id → issue **access JWT (15 min)** + **refresh token (7 days, random 64 bytes, stored as SHA-256 hash)**.
2. Both in **httpOnly, Secure, SameSite=Strict cookies** (JS cannot read them → XSS-safe).
3. Axios interceptor: on 401 → call `/auth/refresh` once → retry; if fails → redirect to login.
4. Refresh **rotation**: every refresh revokes old token; reuse of a revoked token revokes the whole family.
5. **CSRF:** double-submit token header (`X-CSRF-Token`) for state-changing requests.
6. Brute force: 5 failed attempts → lock 15 min; IP rate limit 10 login req / 10 min; generic error message ("Invalid credentials").

### 6.2 Tickets Form Behaviour
- Mobile: `inputMode=numeric`, strip non-digits, maxLength 10.
- Amount inputs: `Rs.` prefix adornment, numeric only, clamp to 100000, 2 decimals.
- Balance: auto-calculated and readonly; validation error if Advance > Total.
- Date: default today (IST), date picker.
- Duplicate Application No → friendly inline error from 422 response.
- Optimistic UI + toast on success; confirm dialog on delete.

### 6.3 Announcement Image Pipeline
1. Validate: extension whitelist (`jpg, jpeg, png, gif`), real MIME via `finfo`, `getimagesize()`, max 2 MB, max 4000x4000 px.
2. **Re-encode** with GD/Imagick (strips EXIF/GPS and any embedded payloads).
3. Generate: original (optimised), **WebP** version, **thumbnail 400px** for cards, **1200px** for slider.
4. Random filename (`bin2hex(random_bytes(16))`), stored in `public/uploads/YYYY/MM/`. Never use the user's filename for storage.
5. Nginx: no PHP execution in `/uploads`, `X-Content-Type-Options: nosniff`.
6. On replace/delete: remove old files (queued cleanup, spark command).

### 6.4 Reports & Export
- Preview table via server-side pagination + summary totals (SUM of total/advance/balance).
- Export streamed in **chunks of 1000 rows** (no memory blowups): CSV via `fputcsv` stream with UTF-8 BOM (Excel/Tamil text friendly); XLSX/XLS via PhpSpreadsheet writer with styled header, auto column width, number formats, totals row.
- **CSV/Excel formula injection protection:** values starting with `= + - @` are prefixed with `'`.
- Audit log entry for every export.

### 6.5 Public Site UX
- **Hero slider:** latest 5, Swiper with autoplay (5s), pause on hover, lazy images, "NEW" badge for items < 48h, gradient overlay with title + "Contact Us" (WhatsApp) button.
- **Feed:** responsive grid (1 / 2 / 3 / 4 cols), card with thumbnail, title, description, posted "x hours ago", Apply button.
- **Infinite scroll:** `IntersectionObserver` sentinel + TanStack `useInfiniteQuery`, skeleton loaders, "You're all caught up" end state, retry on error.
- **Search:** debounced 400 ms, resets cursor, highlights, empty state illustration.
- **WhatsApp link:**
  ```
  https://wa.me/91XXXXXXXXXX?text=<urlencoded message>
  Message: "Vanakkam 🙏 I want to apply for: {title}. Link: {site}/a/{slug}"
  ```
  Number & template are read from `settings` (admin-editable later), URL-encoded properly.
- **SEO:** page title, meta description, Open Graph image per announcement (`/a/{slug}`) so WhatsApp share previews show the image. Consider a tiny server-rendered OG endpoint in CI4 for crawlers.
- Tamil + English friendly: load **Noto Sans Tamil** + Inter via font-display: swap.

### 6.6 Admin UI Design
- Collapsible sidebar (icons + labels, active highlight), mobile drawer.
- Top bar: page title, profile avatar dropdown (name, username, last login, Logout).
- Light theme with refined palette, optional dark mode; consistent spacing, 8px grid, rounded-xl cards, soft shadows.
- DataTables: sticky header, column visibility, row hover, skeleton loading, empty states, keyboard accessible.
- Modals/drawers for forms with inline validation.
- Smooth transitions (150-250 ms), no layout shift.

---

## 7. Caching Strategy

| Layer | What | How |
|-------|------|-----|
| **Server cache (Redis / CI4 cache)** | Public featured list (TTL 5 min), public feed page 1 (TTL 2 min), config (TTL 1 hr), per-search results (TTL 60s) | Key versioning: `ann:v{N}:...`; **bump N on any announcement create/update/delete** = instant invalidation |
| **HTTP cache** | Public GET | `Cache-Control: public, max-age=60, stale-while-revalidate=300` + **ETag / 304** |
| **Static/Images** | `/uploads`, JS/CSS (hashed filenames) | `Cache-Control: public, max-age=31536000, immutable` |
| **CDN (optional)** | Cloudflare in front | Cache images/assets, DDoS protection |
| **Client** | TanStack Query | `staleTime` 60s for public feed; admin lists refetch on mutation (invalidate) |
| **DB** | Query cache not used (MySQL 8); rely on indexes | Slow query log enabled |
| **Admin APIs** | `Cache-Control: no-store` | Never cached |

---

## 8. Security Checklist

**Authentication & Session**
- [ ] Argon2id password hashing; new password min 8 chars (letters + number + symbol recommended). Default seeded password is **temporary** and must be changed after first deploy
- [ ] JWT in httpOnly+Secure+SameSite=Strict cookies, refresh rotation, revoke on logout
- [ ] Account lockout + IP rate limiting on login
- [ ] No signup route exists at all; admin created via `php spark admin:create`
- [ ] Optional: TOTP 2FA (phase 2)

**Input / Output**
- [ ] Server-side validation of **every** field (CI4 Validation) mirroring frontend rules
- [ ] Query Builder / prepared statements only (no raw string SQL) → SQL injection safe
- [ ] Output escaping (React escapes by default; no `dangerouslySetInnerHTML`)
- [ ] Mass assignment protection (`$allowedFields` in models)
- [ ] Sort/order params whitelisted (never pass directly into ORDER BY)

**Transport & Headers**
- [ ] HTTPS everywhere, HSTS
- [ ] CSP, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`
- [ ] Strict CORS: only the frontend origin, `credentials: true`
- [ ] CSRF protection on mutating requests

**Uploads**
- [ ] MIME + extension + image-decoding validation, re-encode, random names, size limits, no script execution in uploads dir

**Infrastructure**
- [ ] `.env` never committed; secrets (JWT key, DB password) only in env
- [ ] `CI_ENVIRONMENT=production`, debug off, errors logged not displayed
- [ ] DB user with least privilege (no DROP/ALTER in runtime user; separate migration user)
- [ ] Rate limiting on public API (60 req/min/IP) via filter + Nginx `limit_req`
- [ ] Composer/npm audit in CI, dependency updates
- [ ] Audit logs for logins, create/update/delete, exports
- [ ] Daily DB backup (mysqldump → off-site), tested restore
- [ ] `fail2ban`, firewall (only 80/443/SSH-key)

---

## 9. Performance

- Server-side pagination everywhere; never load full tables to the browser.
- Covering/composite indexes (section 4) + `EXPLAIN` review on all list queries.
- Keyset pagination on the public feed.
- WebP + thumbnails + `loading="lazy"` + `srcset`; hero image priority loaded.
- Vite code splitting (admin routes and public routes in separate chunks), gzip/brotli.
- Target Lighthouse: Performance 90+, Accessibility 95+, SEO 95+ (public site).
- PHP OPcache enabled, PHP-FPM tuned, Redis cache.

---

## 10. Testing & Quality

| Type | Tooling | Coverage |
|------|---------|----------|
| Backend unit/feature | PHPUnit (CI4 FeatureTestTrait) | Auth, validation rules, CRUD, cursor pagination, export |
| Frontend unit | Vitest + Testing Library | forms, utils |
| E2E | Playwright | login → create ticket → export; create announcement → shows on public site → WhatsApp link |
| Static analysis | PHPStan (level 6+), PHP-CS-Fixer, ESLint, Prettier, TypeScript strict | CI |
| Security | `composer audit`, `npm audit`, OWASP ZAP baseline scan | pre-release |

---

## 11. Deployment

- **Server:** Ubuntu 22.04/24.04 VPS, Nginx, PHP 8.2/8.3-FPM, MySQL 8, Redis, Certbot (Let's Encrypt).
- **Domains:** `example.com` (public + React build), `example.com/admin` (admin), `api.example.com` (CI4 `public/` as web root). Same site-parent domain so SameSite cookies work.
- **Process:** `git pull` → `composer install --no-dev -o` → `php spark migrate` → `npm ci && npm run build` → reload php-fpm. CI/CD via GitLab CI (`.gitlab-ci.yml`: lint → test → build → deploy via SSH).
- **Env files:** `.env.example` committed; real `.env` only on server.
- **Monitoring:** Nginx/PHP logs rotation, uptime monitor (UptimeRobot), error tracking (Sentry optional).

---

## 12. Development Roadmap

| Phase | Tasks | Est. |
|-------|-------|------|
| **0. Setup** | Repo, monorepo structure, CI4 + Vite scaffolds, ESLint/Prettier, `.env.example`, Docker compose, GitLab CI skeleton | 1 day |
| **1. Database** | All migrations, FKs, indexes, seeders, `admin:create` command, models | 1-2 days |
| **2. Auth** | Login/refresh/logout/me, filters, lockout, rate limit, security headers, login page UI, protected routes, layout shell (sidebar + top bar) | 2-3 days |
| **3. Tickets** | API CRUD + validation + filters; React DataTable + form (create/edit/delete) | 3 days |
| **4. Announcements (admin)** | Upload pipeline, API CRUD; admin DataTable + form with image preview | 3 days |
| **5. Reports** | Preview API, export (CSV/XLS/XLSX), date presets, totals, UI | 2 days |
| **5b. Settings & Theme** | Settings API + page (credentials, WhatsApp edit/save), dark/light toggle across all pages | 1-2 days |
| **6. Public site** | Public API + cache, hero slider, infinite feed, search, WhatsApp integration, SEO/OG | 3-4 days |
| **7. Hardening** | Caching tuning, security review, performance pass, accessibility, Tamil font QA | 2 days |
| **8. Testing & Deploy** | Test suites, E2E, production deploy, backups, handover docs | 2-3 days |

**Total:** about 3.5-4 weeks for one developer.

---

## 13. Validation Rules (shared reference)

| Field | Backend (CI4) rule | Frontend (Zod) |
|-------|-------------------|----------------|
| ticket.name | `required\|max_length[25]\|regex_match[/^[\p{L}\p{N} .'-]+$/u]` | string 1-25 |
| ticket.mobile_no | `required\|exact_length[10]\|regex_match[/^[6-9][0-9]{9}$/]` | regex |
| ticket.application_no | `required\|max_length[52]\|regex_match[/^[A-Za-z0-9\-\/\\_.]+$/]` + unique check | regex `^[A-Za-z0-9\-/\\_.]{1,52}$` |
| ticket.total_amount | `required\|decimal\|greater_than[0]\|less_than_equal_to[100000]` | number 1..100000 |
| ticket.advance_amount | `permit_empty\|decimal\|less_than_equal_to[100000]` + custom `<= total` | number 0..100000, refine |
| ticket.balance_amount | computed server-side (client value ignored) | readonly |
| ticket.address | `permit_empty\|max_length[250]` | max 250 |
| ticket.ticket_date | `required\|valid_date[Y-m-d]` | date, default today |
| ann.title | `required\|max_length[25]` | 1-25 |
| ann.description | `permit_empty\|max_length[500]` | max 500 |
| settings.username | `required\|max_length[100]\|is_unique[admins.username,id,{id}]` | string 1-100 |
| settings.new_password | `permit_empty\|min_length[8]\|max_length[72]` + matches confirm | min 8, match |
| settings.whatsapp_number | `required\|exact_length[10]\|regex_match[/^[6-9][0-9]{9}$/]` | regex |
| ann.image | `uploaded\|is_image\|mime_in\|ext_in[jpg,jpeg,png,gif]\|max_size[2048]` | type + size check |

---

## 14. Git Workflow

```bash
git init
git remote add origin https://gitlab.com/harikrishnan.y/xerox-admin.git
git checkout -b main
git add PLAN.md
git commit -m "docs: add full project plan"
git push -u origin main
```
- Branching later: `main` (protected, production) ← `develop` ← `feature/*`.
- Conventional commits (`feat:`, `fix:`, `docs:`, `chore:`).
- `.gitignore`: `.env`, `vendor/`, `node_modules/`, `writable/*` (keep `.gitkeep`), `public/uploads/*`, build outputs.

---

## 15. Acceptance Checklist (Definition of Done)

- [ ] Admin can only log in; no signup route exists; only one admin account
- [ ] Default login (`hari@gmail.com`) works from `.env` seed and is stored hashed
- [ ] Sidebar has Tickets, Announcements, Report, Settings; top bar has theme toggle + profile icon + login details
- [ ] Settings: username/password update works (needs current password); WhatsApp number Edit/Save works and reflects on public site
- [ ] Dark / Light mode works on every page with no flash on reload
- [ ] Tickets and Announcements: full CRUD with limit, search, order-by, filters
- [ ] All field limits enforced both on frontend and backend
- [ ] Reports download correct data in XLSX, XLS, CSV with date filters
- [ ] Public page: top-5 slider, infinite scroll (10 per load), search, WhatsApp redirect works on mobile + desktop
- [ ] New announcement appears at the top of public site within the cache TTL (or instantly through cache version bump)
- [ ] All security checklist items implemented; OWASP ZAP baseline clean
- [ ] Lighthouse scores met; UI polished on mobile / tablet / desktop
- [ ] Migrations run clean on fresh DB; backups verified
- [ ] README with setup, env vars, deploy steps

---

## 16. Decisions & Open Questions

**Confirmed**
- Announcement description max = 500 characters
- Single admin login only (no staff accounts)
- Settings page with login update + WhatsApp number (Edit / Save)
- Dark / Light mode toggle in top bar

**Still open (non-blocking)**
1. Shop WhatsApp number + preferred prefilled message text? (number editable later in Settings; default message: "Vanakkam 🙏 I want to apply for: {title}")
2. Ticket status (Applied / Pending / Completed) and print receipt (phase 2)?
3. Tamil language UI toggle for the public site?
4. Domain name, hosting preference (VPS vs shared)?
