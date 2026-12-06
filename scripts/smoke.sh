#!/usr/bin/env bash
# Canlı backend için duman testi. Kullanım: scripts/smoke.sh https://<alan>.up.railway.app
set -euo pipefail

if [ "$#" -ne 1 ]; then
  echo "Kullanım: $0 <BASE_URL>" >&2
  exit 2
fi
BASE_URL="${1%/}"

body_file="$(mktemp)"
trap 'rm -f "$body_file"' EXIT

# request <method> <path> [json]: sets $code and writes the body to $body_file; 000 = no connection
request() {
  local args=(-s -o "$body_file" -w '%{http_code}' --max-time 20 -X "$1")
  if [ "$#" -ge 3 ]; then
    args+=(-H 'Content-Type: application/json' -d "$3")
  fi
  code="$(curl "${args[@]}" "$BASE_URL$2" || true)"
  [ -n "$code" ] || code=000
}

fail() {
  echo "BAŞARISIZ: $1 (HTTP $code)" >&2
  exit 1
}

request GET /actuator/health
{ [ "$code" = "200" ] && grep -q '"UP"' "$body_file"; } || fail 'GET /actuator/health 200 ve "UP" dönmeli'

request GET /api/config
{ [ "$code" = "200" ] && grep -q 'minSupportedVersion' "$body_file"; } || fail "GET /api/config 200 ve minSupportedVersion dönmeli"

request GET /api/me
[ "$code" = "401" ] || fail "kimliksiz GET /api/me 401 dönmeli"

request POST /api/auth/dev '{"email":"smoke@example.com","name":"Smoke"}'
[ "$code" = "404" ] || [ "$code" = "401" ] || fail "POST /api/auth/dev 404 ya da 401 dönmeli (canlıda test girişi olmamalı)"

request GET /v3/api-docs
[ "$code" = "404" ] || fail "GET /v3/api-docs 404 dönmeli"

echo "OK"
