#!/usr/bin/env bash
# Builds the deployable release into ./release  (this is what goes to the `main` branch)
#   release/            <- frontend build (index.html, assets/) + .htaccess
#   release/api/        <- CodeIgniter 4 backend (vendor included, no dev deps, no .env)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$ROOT/release}"

echo "==> Frontend build"
(cd "$ROOT/frontend" && { [ -d node_modules ] || npm ci; } && npm run build)

echo "==> Assembling $OUT"
rm -rf "$OUT" && mkdir -p "$OUT/api"
cp -r "$ROOT/frontend/dist/." "$OUT/"
cp "$ROOT/deploy/web.htaccess" "$OUT/.htaccess"

echo "==> Backend (production deps)"
rsync -a --exclude '.env' --exclude 'vendor' --exclude 'tests' --exclude '.git' --exclude '.gitignore' \
      --exclude 'writable/cache/*' --exclude 'writable/logs/*' --exclude 'writable/session/*' --exclude 'writable/debugbar/*' \
      --exclude 'public/uploads/*' "$ROOT/backend/" "$OUT/api/"
mkdir -p "$OUT/api/public/uploads" "$OUT/api/writable/"{cache,logs,session,debugbar,uploads}
cp "$ROOT/backend/public/uploads/.htaccess" "$OUT/api/public/uploads/.htaccess"
for d in cache logs session debugbar; do touch "$OUT/api/writable/$d/.gitkeep"; done
touch "$OUT/api/public/uploads/.gitkeep"
cp "$ROOT/deploy/api.htaccess" "$OUT/api/.htaccess"
cp "$ROOT/backend/.env.example" "$OUT/api/.env.example"
cp "$ROOT/database/schema.sql" "$OUT/schema.sql"
(cd "$OUT/api" && composer install --no-dev --optimize-autoloader --no-interaction --quiet)
rm -f "$OUT/api/composer.lock" "$OUT/api/phpunit.dist.xml"

echo "==> Done: $OUT"
