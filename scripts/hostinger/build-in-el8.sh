#!/bin/bash
# Option B, path B: build the Hostinger bundle OFF the shared server, on the same glibc (2.28) as Hostinger.
# Run INSIDE almalinux:8, e.g. from the repo root:
#
#   git archive --format=tar <commit> | tar -x -C <src-dir>
#   docker run --rm --cpus 2 --memory 3g -e BUILD_COMMIT=<commit> \
#     -v <src-dir>:/src:ro -v <env-file>:/env:ro -v <out-dir>:/out -v lh-node22:/opt/node \
#     almalinux:8 bash /src/scripts/hostinger/build-in-el8.sh
#
# <env-file> holds the PUBLIC build-time values only (NEXT_PUBLIC_*, SITE_URL, SITE_PRELAUNCH, APP_DEPLOY_ENV).
# A PRODUCTION bundle must be built with APP_DEPLOY_ENV=production (HSTS is fixed at build time, doc 11 §7).
# Server secrets (service key, Resend, cron) never go in it: they are set in hPanel on the production site only.
# Output: <out-dir>/bundle.zip (+ MANIFEST.json inside, sha256 printed). Deploy with deploy-archive.mjs.
set -euo pipefail
NODE_VER=v22.23.5
if [ ! -x /opt/node/bin/node ] || [ "$(/opt/node/bin/node -v)" != "$NODE_VER" ]; then
  rm -rf /opt/node/* && curl -fsSL "https://nodejs.org/dist/${NODE_VER}/node-${NODE_VER}-linux-x64.tar.xz" -o /tmp/node.tar.xz
  tar -xJf /tmp/node.tar.xz -C /opt/node --strip-components=1
fi
export PATH=/opt/node/bin:$PATH
echo "== $(cat /etc/redhat-release) | $(ldd --version | head -1) | node $(node -v) npm $(npm -v) | $(uname -m)"
if grep -qiE '^(SUPABASE_SERVICE_ROLE_KEY|RESEND_API_KEY|CRON_SECRET)=' /env; then echo "refusing: server secret in build env"; exit 1; fi
rm -rf /app && mkdir -p /app && cp -a /src/. /app/ && cd /app
# A build for the production Supabase project must satisfy the launch contract (launch mode, canonical host,
# browser COD flag, no secrets): scripts/hostinger/preflight-env.mjs. Local/isolated builds are not checked.
if grep -q '^NEXT_PUBLIC_SUPABASE_URL=.*xvmmjkrkgznnakcobmww' /env; then node scripts/hostinger/preflight-env.mjs --phase build /env; fi
sha256sum package-lock.json
npm ci --no-audit --no-fund 2>&1 | tail -1
set -a; . /env; set +a
export NEXT_OUTPUT=standalone NEXT_TELEMETRY_DISABLED=1
start=$(date +%s)
npm run build:hostinger > /out/build.log 2>&1 || { tail -40 /out/build.log; exit 1; }
echo "build ok in $(( $(date +%s) - start ))s"
node scripts/hostinger/package-standalone.mjs /out/bundle
rm -f /out/bundle.zip
/usr/libexec/platform-python - <<'PY'
import os, zipfile
root = "/out/bundle"
with zipfile.ZipFile("/out/bundle.zip", "w", zipfile.ZIP_DEFLATED) as z:
    for d, _, files in os.walk(root):
        for f in sorted(files):
            p = os.path.join(d, f)
            z.write(p, os.path.relpath(p, root))
PY
sha256sum /out/bundle.zip && ls -l /out/bundle.zip
