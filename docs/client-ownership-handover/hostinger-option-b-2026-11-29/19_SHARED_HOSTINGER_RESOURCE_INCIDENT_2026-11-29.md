# 19 — Shared Hostinger slowdown during Option B staging (2026-11-29)

**Status: OPEN. Cause: UNKNOWN.** The account's Resource Usage graphs (hPanel) have not been reviewed yet, because
hPanel needs the owner's sign-in. **No further build runs on the Hostinger account until they are.**

## 1. What was measured

**Method:** a script on the engineering workstation fetched `https://app.laptopshub.pk/` (the CRM) and
`https://easequran.org/` (another business on the same account), one after the other, every ~20 s.
- `curl`, 30 s limit, home page only, read-only.
- Window: **16:22:36 → 17:12:23 UTC**.
- **There was no control site** (for example a Vercel or Google URL) in the same loop. That is a gap: without a
  control, a problem on the workstation's own connection cannot be ruled out.

| Site | Samples | Failed (no HTTP response) | Slow (HTTP 200, time to first byte > 5 s) | Worst time to first byte |
|---|---|---|---|---|
| `app.laptopshub.pk` (CRM) | 97 | 9 | 4 | 10.3 s |
| `easequran.org` | 97 | 8 | 2 | 18.9 s |
| **Total** | **194** | **17** | **6** | — |

**Failures by duration:**
- 2 failed in under 0.01 s (no connection at all);
- 13 after 7–22 s;
- 2 at the 30 s limit.

**Before and after:**
- **Baseline** (5 samples per site, 16:20 UTC, before anything was built): time to first byte 0.60–1.94 s.
- **During the staging builds** (16:23–16:28): worst 2.47 s (CRM, during `npm install` of build 2).
- **Problem window:** **16:33:50 → 17:11:23 UTC**. Every one of the 23 bad samples is inside it.
- **From 17:11:56:** normal again (0.54–0.81 s).
- **Re-check 2026-11-29 19:02 UTC**, one request each, with controls: CRM 0.65 s, easequran 0.74 s,
  `www.laptopshub.pk` (Vercel) 1.38 s, google.com 0.92 s.

## 2. Timeline of engineering actions on the account

| UTC | Action |
|---|---|
| 16:22:41 | Website `jovial-lightcyan-crab-43.hostingersite.com` created (empty) |
| 16:23:44 → 16:24:57 | Build 1: `npm install` (about 60 s), then failed at `next build` (native SWC needs glibc 2.29) |
| 16:26:29 → 16:27:53 | Build 2: `npm install`, then failed at route validation |
| after 16:28 | **Nothing.** No build, no Node.js process (neither build succeeded, so no app was started), no upload. |
| 16:33:50 | First bad sample |
| 17:11:23 | Last bad sample |

## 3. What is confirmed and what is not

| Statement | Status |
|---|---|
| The CRM and easequran.org were slow or unreachable from the workstation at times between 16:33 and 17:11 | **Confirmed** (log) |
| Both are on Hostinger: the CRM at `45.130.228.253`; easequran.org resolves to a Hostinger IPv6 address | Confirmed (DNS) |
| The account's server is `sg-nme-web1235.main-hosting.eu` (CloudLinux 8, Singapore) | Confirmed (`hosting php info` for the CRM) |
| Engineering ran work on the account during the bad window | **No**: builds ended at 16:27:53, 6 minutes before the first bad sample, and no app process existed |
| The two builds pushed the CRM's time to first byte up while they ran | **Partly**: one sample at 2.47 s, still inside the baseline range |
| Hostinger reported an incident for this server | **No entry found** on statuspage.hostinger.com (2026-11-29 19:05 UTC). The only Nov 29 entry is a Brazil server, 09:30–10:26. |
| The cause was server overload on the account (CPU, memory, entry processes, I/O) | **UNKNOWN**: needs hPanel → Resource usage for 16:30–17:15 UTC |
| The cause was the workstation's network | **Possible**: the two sub-0.01 s failures look like a local connection problem, but there was no control site |
| A delayed effect of the builds (for example LVE limits, or the 60 s `npm install` filling caches or I/O) | **Possible**; not proven either way |

## 4. What the owner is asked to do (read-only)

> The full, precise checklist with pass/fail thresholds is now **doc 20**.

1. Sign in to hPanel in the app's browser pane (or your own browser).
2. Open **Websites → app.laptopshub.pk → Advanced → Resource usage** (or the account-level **Resource usage** page).
3. Set the range to **Nov 29, 16:00–17:30 UTC** (21:00–22:30 Pakistan time).
4. Engineering reads, and you screenshot:
   - CPU;
   - physical memory;
   - entry processes;
   - number of processes;
   - I/O;
   - IOPS;
   - "faults" or limit hits.

## 5. Decision rule (applies before any further Hostinger build)

| What the graphs show | Next step |
|---|---|
| Any limit hit (CPU, RAM, processes, I/O) **during the builds** 16:23–16:28 | The shared plan cannot build this app safely next to the CRM. **No more builds on the account**, whether staging or production. Option B on this plan → NO-GO (doc 18). |
| Limits hit **16:33–17:11** with nothing of ours running | A neighbour or a platform event; not caused by us. Ask Hostinger support. Builds stay paused until support answers. |
| No limit hit at all | The slowdown was not on the account (network or Hostinger edge). **One** further staging build is allowed, with the corrective actions below. |
| Graphs not available for that time | Cause stays UNKNOWN. Treat it as the first row: no more builds without an owner decision. |

## 6. Corrective actions already taken, and those required for any next build

**Taken:**
- No build since 16:28.
- The build problems are reproduced and fixed **off the server**: webpack/WASM build in an AlmaLinux 8 (glibc 2.28)
  container capped at 2 CPU / 3 GB (doc 03, doc 04).
- The next Hostinger build, if allowed, is expected to succeed on the first attempt.

**Required for any next build:**
- **One build only**, at a quiet hour.
- The monitor includes a **control site**.
- **Abort rule:** if 2 consecutive CRM samples have a time to first byte above 5 s, or 1 sample fails, delete the
  staging website.
  - Deleting stops its build and its process.
  - It does not touch the CRM.
- Watch hPanel Resource usage live during the build, with the owner or by the owner.
- **No production DNS change** and **no Supabase transfer request** come from this; both stay gated (docs 06, 13).

## 7. Path B staging deploys, 2026-11-29 (after this report was written)

**Why a deploy went ahead without the hPanel graphs:** the owner's mandate of 2026-11-29 said: if the graphs cannot be
obtained, record the gap and use conservative criteria.
- hPanel still asks for the owner's sign-in. **The graphs remain unreviewed and the original cause remains UNKNOWN.**
- The criteria applied were:
  1. no compile on the server (path B);
  2. the full local suite passed;
  3. the bundle was scanned for secrets;
  4. a stable 25-minute baseline;
  5. a rollback was ready;
  6. a 30-second monitor ran, with abort rules.

**What ran on the shared server:** two deploys, at 23:11:40 and 23:39:03 UTC. Each was a 9-second pipeline:
- unzip;
- `npm install` of zero packages;
- a no-op build script;
- publish and restart.

That is about 1/60 of the work of the failed builds at 16:23–16:28 (`npm install` of 461 packages plus a webpack
build).

**Monitor, 21:54–23:40 UTC** (one request per site every 30 s):

| Site | Samples | Non-200 | Average | Max |
|---|---|---|---|---|
| `app.laptopshub.pk` (CRM) | 181 | 0 | 1.08 s | 1.54 s |
| `easequran.org` | 181 | 0 | 0.97 s | 1.29 s |
| `www.laptopshub.pk` (control, Vercel) | 181 | 0 | 0.53 s | 1.51 s |
| staging | 181 | 0 | 0.74 s | 1.29 s |

**No alert, and no change during either deploy window.** The same held during a 20-request check on staging.

**What this shows and what it does not:**
- A path B deploy and a running Next.js app did not visibly affect the two live sites over about 30 minutes.
- It does **not** show the account's CPU, RAM or process headroom. It does **not** explain the 16:33–17:11 slowdown.
- **Gate 4 of doc 17** (24 h of graphs) still needs the owner's hPanel view.

**Path A (building on the server) stays forbidden on this account.**

## 8. hPanel readings for the 29 Nov window (2026-11-30)

During 21:33–22:11 PKT the account was near idle: CPU ≤ 1 %, memory ≤ 25 MB, ≤ 10 processes, I/O 103 KB/s at
21:20 (the build window) and 1 KB/s after. The slowdown was not this account's limits. Likely a server-wide or
neighbour event (unproven). Full table: doc 20 §5.
