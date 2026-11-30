# 12 — Performance and Hostinger resource evidence

## 1. Measured (off the shared server)

**App process at runtime** (glibc 2.28, staging config, light traffic):

| Measure | Value |
|---|---|
| `next-server` RSS (`next start`) | about 200 MB |
| Standalone `server.js` | 366 MB for the whole container (Node plus page cache), 14 tasks/threads |
| Hostinger's own figure | one Next.js app uses about 10–11 threads; `www` and the apex each run their own process. NPROC is 120 for the whole account, PHP included. |

**Local response times** (container on the workstation, no network distance; **not** comparable to production):

| Page | Time to first byte |
|---|---|
| Home | 0.05–0.25 s |
| Collection | 0.27–1.34 s (first hit compiles data caches) |
| PDP | 0.17 s |
| Search | 0.21–0.25 s |

**Build cost** (2 CPU / 3 GB cap):

| Step | Cost |
|---|---|
| `npm ci` | 1 m 24 s, 310 MB |
| `next build --webpack` with WASM SWC | 6 m 30 s – 8 m 32 s, about 150% CPU, about 1.0 GB peak |

The Vercel baseline (doc 35, mobile lab medians) is LCP 4.35–4.63 s, set by hydration rather than by the server.
Hostinger cannot improve it.

## 2. Hostinger account resources

| Item | Status |
|---|---|
| CPU / RAM / NPROC / entry processes / I/O during the 2 builds (16:23–16:28 UTC) | **NOT AVAILABLE**: hPanel only; needs the owner's sign-in (doc 19) |
| Same during the slowdown 16:33–17:11 UTC | **NOT AVAILABLE** (doc 19) |
| Shared sites' time to first byte during the builds | CRM worst 2.47 s (baseline 0.60–1.94 s); both sites recovered |
| Steady-state cost of a running Next app on the account | **NOT TESTED in hPanel** (owner sign-in). Off-server: the same bundle idles at 190–370 MB and 14–22 tasks in the capped container. On Hostinger: no restarts or errors in `runtime-logs`; shared sites unchanged (doc 19 §7). |
| Staging response times on Hostinger (workstation, 2026-11-29) | TTFB 0.35–0.51 s on 11 routes; 20 requests 4-parallel: average 0.44 s, max 0.49 s, all 200; image optimiser 0.35–0.61 s (doc 04 §6.3) |

## 3. Not yet measured (needs one working staging deploy, low impact only)

- **Time to first byte and Lighthouse from Pakistan:** Hostinger Singapore vs Vercel `sin1`. 3 runs each, no load
  testing.
- **hPanel graphs:** the account's CPU, RAM and NPROC with the Next app idle and during 20 sequential page views.
- **Cold start** after Hostinger stops an idle app (first-request delay).
- **Process restarts and runtime errors:** `hosting nodejs runtime-logs`.

**Rule:** no concurrent load tests on the shared account. At most 1 request at a time, while the CRM and
easequran.org are watched.
