# 16 — Running Laptops HUB on Hostinger (operations)

**This applies only after a production cut-over.**

## 1. Deploying a change

**Path B is preferred:** no build on the shared server.

1. Merge to `main` (CI green).
2. Build in the AlmaLinux 8 container, with the **production public env** (`NEXT_PUBLIC_SUPABASE_URL`, anon key,
   `SITE_URL`):
   `docker run --rm -v "$PWD:/src:ro" … almalinux:8` → `npm ci` → `NEXT_OUTPUT=standalone npm run build:hostinger`.
   The exact steps are in doc 04 §4.
3. `node scripts/hostinger/package-standalone.mjs`. It refuses env and key files and non-Linux bundles.
4. `hostinger up .hostinger-deploy --domain www.laptopshub.pk --type nodejs --app-type other --entry-file server.js`.
5. Smoke test: home, a collection, a PDP, `/admin/login`, `/sitemap.xml`. Check that the CRM still responds.

**Path A (build on Hostinger):**
- Framework Next.js; build command `npm run build:hostinger`; output `.next`.
- Each deploy runs `npm install` and a 7–9 minute WASM build on the shared server.
- Use it only at quiet hours, and only if doc 19 allowed it.

**Never:**
- edit files in `hbuilds/current` (lost on the next deploy);
- run more than one build at a time;
- upload a bundle built on Windows or macOS.

## 2. Logs and health

| Need | Command or place |
|---|---|
| Runtime errors | `hostinger hosting nodejs runtime-logs <domain>` (or hPanel → Node.js → Logs) |
| Build log | `hostinger hosting nodejs list-builds` / `build-logs <domain> <uuid>` |
| Restart | `hostinger hosting nodejs restart-application <domain>` |
| Resource use | hPanel → Resource usage (CPU, RAM, NPROC, entry processes, I/O) |
| External uptime | GitHub `supabase-keepalive` failures; free uptime monitor (doc 34 F) |

## 3. Routine

| Frequency | Task |
|---|---|
| Weekly | glance at hPanel resource usage; `runtime-logs` for errors; **Admin → Unsent notifications** |
| Monthly | `hostinger hosting nodejs list-vulnerabilities` (read-only); `npm audit` on the repository; patch through a PR, never on the server |
| After each deploy | smoke test (§1 step 5) |
| Before Dec 2030 | the plan renews 2030-08-11 (auto-renew on) |

## 4. Limits to respect (Hostinger documentation)

- **Requests:** 120 s per request.
- **No** inbound WebSockets, always-on workers or custom ports.
- **NPROC 120** for the whole account. Next uses about 10–11 threads per process, and `www` and the apex each run one.
- **On 503 or "too many processes":** check hPanel first. Do not raise anything by adding sites.
- **Scheduled maintenance:** Hostinger posts it on statuspage.hostinger.com. The server is in **Singapore**
  (`sg-nme-web1235`).
