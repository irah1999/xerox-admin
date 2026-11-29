# Xerox Admin & Job Announcements Portal

Admin panel (Tickets, Announcements, Reports, Settings) + public TN Govt exam/job announcements site with WhatsApp apply.
Full spec: [PLAN.md](PLAN.md).

**Stack:** React 19 (Vite, TS, Tailwind 4) · CodeIgniter 4 (PHP 8.2+) · MySQL 8

## Branches

| Branch | Content |
|--------|---------|
| `main` | **Release build only** — ready-to-host files (frontend build + `api/` backend + `schema.sql`) |
| `develop` | Full monorepo: `frontend/`, `backend/`, `database/`, `deploy/`, `scripts/` |
| `main-backend` | Backend source only (CodeIgniter 4) |
| `main-frontend` | Frontend source only (React/Vite) |

`main-backend` / `main-frontend` are split out of `develop` with `git subtree split`:

```bash
git subtree split -P backend  -b main-backend
git subtree split -P frontend -b main-frontend
```

## 1. Database

```bash
mysql -u root -p < database/schema.sql      # creates DB `sample-admin` + tables + seed
```

Seeded admin: **hari@gmail.com / hari@123** (temporary — change it in *Settings* after first login).

## 2. Run locally

```bash
# backend  (http://localhost:8080)
cd backend
composer install
cp .env.example .env        # set DB password, JWT_SECRET
php spark serve

# frontend (http://localhost:5173, /api is proxied to :8080)
cd frontend
npm install
npm run dev
```

- Public site: <http://localhost:5173/>
- Admin: <http://localhost:5173/admin/login>

`php spark admin:reset-password <new>` resets the admin password (CLI only, no forgot-password flow).

## 3. Build & host (`main` branch)

```bash
scripts/build.sh            # -> ./release  (frontend build + api/ + .htaccess + schema.sql)
```

Upload the contents of `main` (or `release/`) to the web root (Apache, PHP 8.2+, `mod_rewrite`):

```
/                  index.html, assets/, .htaccess      (React build)
/api/              CodeIgniter 4 (only api/public is web reachable)
/schema.sql        import once, then delete from the server
```

On the server:
1. Import `schema.sql` into MySQL.
2. `cp api/.env.example api/.env` and set:
   - `CI_ENVIRONMENT = production`
   - `app.baseURL = 'https://your-domain.com/api/'`
   - `app.allowedOrigins = 'https://your-domain.com'`, `app.siteURL = 'https://your-domain.com'`
   - `app.cookieSecure = true` (HTTPS required)
   - DB credentials, a long random `JWT_SECRET`
3. Make `api/writable` and `api/public/uploads` writable by the web server user.
4. Frontend and API **must share the same domain** (cookies are `SameSite=Strict`).

## Security notes
Argon2id passwords · JWT access (15 min) + rotating refresh token (7 d) in httpOnly cookies · CSRF double-submit header ·
login lockout + IP throttling · sort/order whitelists · image re-encoding (EXIF stripped) · CSV/Excel formula-injection guard ·
CORS allow-list · security headers · audit log.
