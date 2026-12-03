#!/bin/sh
# Starts the production images on a throwaway network and checks that they serve pages,
# with the same restrictions as compose.prod.yaml: read-only root filesystem, no Linux
# capabilities, no privilege escalation. No model is called: the configured provider is a
# local endpoint that never receives a request.
# Usage: scripts/smoke-images.sh [image prefix, default kompri] [tag, default latest]
set -eu
prefix=${1:-kompri}
tag=${2:-latest}
run=smoke-$$
net=$run-net
hardening="--read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges"

cleanup() {
  docker rm -f "$run-db" "$run-api" "$run-web" >/dev/null 2>&1 || true
  docker network rm "$net" >/dev/null 2>&1 || true
}
trap cleanup EXIT
fail() {
  echo "smoke: $1" >&2
  for c in api web; do docker logs "$run-$c" 2>&1 | tail -20 >&2 || true; done
  exit 1
}

docker network create "$net" >/dev/null
docker run -d --name "$run-db" --network "$net" --network-alias postgres \
  -e POSTGRES_USER=kompri -e POSTGRES_PASSWORD=smoke -e POSTGRES_DB=kompri \
  postgres:18.6-alpine >/dev/null
db=postgresql://kompri:smoke@postgres:5432/kompri?schema=public

# Migrations and seed run from the tools image. Without KOMPRI_CONTENT_KEY the seed refuses
# production, so it runs in development mode here: only the images are under test.
# shellcheck disable=SC2086 # $hardening holds several options on purpose.
docker run --rm --network "$net" $hardening -e DATABASE_URL="$db" -e NODE_ENV=development \
  "$prefix-tools:$tag" sh -c \
  'node --import tsx src/wait-for-database.ts && node_modules/.bin/prisma migrate deploy && node --import tsx src/seed.ts' \
  || fail 'migration or seed failed'

# shellcheck disable=SC2086
docker run -d --name "$run-api" --network "$net" --network-alias api $hardening \
  -e DATABASE_URL="$db" -e WEB_URL=http://localhost:3000 \
  -e MAIL_TRANSPORT=smtp -e SMTP_URL=smtp://mail.invalid:25 \
  -e LLM_EXAMINER_PROVIDER=ollama -e LLM_EXAMINER_MODEL=unused \
  -e LLM_TUTOR_PROVIDER=ollama -e LLM_TUTOR_MODEL=unused \
  -e LLM_CONTENT_GENERATION_PROVIDER=mock \
  "$prefix-api:$tag" >/dev/null
# shellcheck disable=SC2086
docker run -d --name "$run-web" --network "$net" $hardening \
  --tmpfs /app/apps/web/.next/cache:uid=1000,gid=1000 \
  -e API_URL=http://api:3001 -e WEB_URL=http://localhost:3000 \
  "$prefix-web:$tag" >/dev/null

for c in api web; do
  user=$(docker exec "$run-$c" id -u)
  [ "$user" != 0 ] || fail "$c runs as root"
done

fetch() { docker exec "$run-web" wget -q -O - "http://127.0.0.1:3000$1"; }
for i in $(seq 1 60); do
  status=$(docker inspect -f '{{.State.Health.Status}}' "$run-web")
  [ "$status" = healthy ] && break
  [ "$i" = 60 ] && fail "web is $status"
  sleep 2
done
fetch / | grep -q 'Kompri' || fail 'home page'
fetch /competences/js-basics | grep -q 'JavaScript' || fail 'skill page'
fetch /recherche?q=promesse | grep -q 'leçon' || fail 'search through the API'
docker exec "$run-web" sh -c 'touch /app/x' 2>/dev/null && fail 'web filesystem is writable'
echo 'smoke: api and web images serve pages as non-root on a read-only filesystem'
