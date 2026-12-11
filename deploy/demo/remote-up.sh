#!/usr/bin/env bash
# Brings the Ops demo up on the VPS, run by .github/workflows/deploy-demo.yml:
#   bash /opt/ops-demo/remote-up.sh ghcr.io/<org>/<repo>:demo-<sha>
# Touches only /opt/ops-demo, the ops-demo container and the demo's own Caddy block.
set -euo pipefail
DIR=/opt/ops-demo
IMAGE=${1:?give the image}
SUDO=""; [ "$(id -u)" = 0 ] || SUDO="sudo -n"
cd "$DIR"

# A session secret made once on the server and kept there.
[ -f .env ] || printf 'OPS_DEMO_SESSION_SECRET=%s\n' "$(openssl rand -hex 32)" > .env
chmod 600 .env

docker pull "$IMAGE" >/dev/null
# A demo starts fresh on every deploy, so a newer sample always loads (the demo desk loads only into an empty store).
OPS_IMAGE="$IMAGE" docker compose --env-file .env down -v || true
OPS_IMAGE="$IMAGE" docker compose --env-file .env up -d --force-recreate app

ok=""
for _ in $(seq 1 45); do
  if curl -fsS -o /dev/null http://127.0.0.1:3342/sign-in; then ok=1; break; fi
  sleep 2
done
if [ -z "$ok" ]; then
  echo "ops-demo-app did not answer. Last 40 log lines:" >&2
  docker logs --tail 40 ops-demo-app >&2 || true
  exit 1
fi
echo "ops-demo-app is answering on 127.0.0.1:3342"

# Caddy: add the demo's block once. Backup first, validate, and put the backup back if it does not validate.
CF=/etc/caddy/Caddyfile
if ! grep -q '^ops-preview.career141.com' "$CF"; then
  STAMP=$(date -u +%Y%m%dT%H%M%SZ)
  $SUDO cp "$CF" "$CF.bak-before-ops-demo-$STAMP"
  { printf '\n'; cat Caddyfile; } | $SUDO tee -a "$CF" >/dev/null
  if ! $SUDO caddy validate --config "$CF" --adapter caddyfile >/dev/null 2>&1; then
    $SUDO cp "$CF.bak-before-ops-demo-$STAMP" "$CF"
    echo "The Caddy config did not validate with the demo block; the old one is back, nothing reloaded." >&2
    exit 1
  fi
  $SUDO systemctl reload caddy
  echo "Caddy: demo block added and reloaded (backup $CF.bak-before-ops-demo-$STAMP)"
fi
echo "$(date -u +%FT%TZ) $IMAGE" >> history.log
