# 20 — Owner checklist: Hostinger capacity (hPanel), read-only

**Status of Hostinger capacity: HEADROOM CONFIRMED AT STAGING LOAD — COMMERCIAL PEAK UNPROVEN** (readings in §5, 2026-11-30).
- Only hPanel shows the account's CPU, memory and process use.
- The Hostinger CLI/API has no resource endpoint (doc 02).
- hPanel needs the owner's sign-in.

Until this checklist is done, capacity is **not** PASS, whatever the functional tests say.

**Time needed:** about 15 minutes.

**Rules:**
- Nothing on this page changes any setting. Look and take screenshots only.
- Do not click "Upgrade", "Restart", "Delete" or any build button.

## 1. Where to look

1. Sign in at `hpanel.hostinger.com`, in the Claude app's browser pane (engineering can then read the page with you)
   or in your own browser.
2. Open **Websites** and pick any site on the plan; the plan's limits are shared. Then go to **Advanced → Resource
   usage**. On some accounts it is **Hosting → Resource usage** at plan level.
3. Use the time-range picker. Times are shown in your browser's time zone: Pakistan is UTC + 5.

## 2. What to capture

| # | View | Time range (Pakistan time) | Why |
|---|---|---|---|
| A | CPU, physical memory, entry processes, number of processes, I/O, IOPS, **faults** | **Sun 29 Nov 21:00–22:30** (= 16:00–17:30 UTC) | the two failed builds (21:23–21:28) and the slowdown of the CRM and easequran.org (21:33–22:11) |
| B | the same graphs | **Mon 30 Nov 03:30–05:00** (= 22:30–00:00 UTC) | the two 9-second staging deploys (04:11 and 04:39) and the running app |
| C | the same graphs | **last 24 hours** (or the longest range offered) | steady state with the staging app running next to the CRM and easequran.org |
| D | the plan's **limits** (often shown as the top of each graph, or under "Plan details") | — | to compare peaks with limits |
| E | **Websites → jovial-lightcyan-crab-43.hostingersite.com → Node.js** (or Advanced → Node.js): status, memory and restarts if shown | now | the staging app's own use |

**Screenshot every graph with its axis visible.** If a graph shows a red bar, a "limit reached" marker or a
**faults** count above 0, hover it and capture the tooltip too.

## 3. How engineering will read it

| Measure | Plan limit (published, doc 02) | PASS for Option B production | FAIL |
|---|---|---|---|
| CPU | 2 cores | peaks below 70 % with staging running; no CPU faults | any CPU fault, or sustained above 90 % |
| Physical memory | 3 GB | peak below 2 GB with staging running (the app alone uses about 0.2–0.4 GB; production runs www + apex, so about twice that) | any memory fault |
| Entry processes | about 60 | peak below 30 | any EP fault (visitors get 508 errors) |
| Number of processes | about 120 | peak below 70 (each Next process uses about 11–14 tasks) | any NPROC fault |
| I/O and IOPS | plan limit | no faults | faults |
| Window A (Nov 29 build window) | — | no fault and no limit hit | a fault or limit hit during 21:23–21:28 PKT means builds on this plan are unsafe (they are already forbidden) |
| Window A (21:33–22:11 PKT slowdown) | — | — | limits hit with nothing of ours running = a neighbour or platform event; ask Hostinger support |

**Outcomes:**
- **All PASS:** capacity becomes VERIFIED for production on this plan (doc 17 gate 4).
- **Any FAIL:** Option B on this shared plan is **NO-GO**. Recommended alternative: stay on Vercel (Pro on a
  client-owned team) or a Hostinger VPS (doc 18 D-B3). The CRM and easequran.org keep the shared plan to themselves.
- **Graphs not offered for past dates:** do views B and C only, and keep staging running 24 h before reading C. The
  Nov 29 cause then stays UNKNOWN; record that in doc 19.

## 4. Concurrent CRM use

The CRM (`app.laptopshub.pk`) is the business-critical neighbour. During view C, note the hours when staff use the CRM
most. Engineering compares those hours against the graphs. A production storefront adds load exactly when customers
browse, which may overlap with CRM work hours.

## 5. After the review

Engineering records the readings and the verdict in doc 19 §8 and doc 17 gate 4. Engineering will not change
anything on the plan.

## 5. Readings, 2026-11-30

Readings taken 2026-11-30 in the owner's signed-in hPanel (Resources usage page, read-only; nothing clicked
except range selectors). Plan: Business Web Hosting, Singapore, 4 websites on the account.

| Metric | Plan limit | 7-day peak (2 h buckets) | 24 h peak (20 min buckets) | 29 Nov 21:00–22:20 PKT | Doc 20 threshold | Result |
|---|---|---|---|---|---|---|
| CPU | 100 % | 5 % (avg 1.1 %) | 5 % | ≤ 1 % | < 70 % | PASS |
| Memory | 3,072 MB | 169 MB | 169 MB | 25 / 17 / 11 MB | < 2 GB | PASS |
| Processes | 120 | 21 | 21 | 10 (21:20), 9, 1 | < 70 | PASS |
| I/O | 20,480 KB/s | 640 KB/s | 640 KB/s | 103 KB/s (21:20) | no fault | within limit |
| IOPS | 512 | 19 | 19 | 6 | no fault | within limit |
| PHP workers | 60 | 3 | 3 | 2 | — | within limit |
| Disk / inodes | 50 GB / 600,000 | 0.26 GB / 12,042 | — | — | — | PASS |
| Entry processes, faults | — | **not shown in this hPanel UI** | — | — | no fault | **NOT VISIBLE** |

The highest buckets fall in engineering's own staging deploy and probe periods.

**29 Nov slowdown (21:33–22:11 PKT):** the account was near idle (CPU ≤ 1 %, memory ≤ 25 MB, ≤ 10 processes). The
slowdown was **not** caused by this account reaching its limits. A server-wide or neighbour event is likely but
unproven; only Hostinger support can confirm it.

**Gentle guarded load (2026-11-30 05:58–06:02 UTC, staging only):** 2 virtual visitors with 1–3 s think time for
4 minutes (207 requests over catalogue, product, search and home pages). All 207 returned 200; p50 220 ms, p90 416 ms,
max 836 ms. The CRM and easequran.org were sampled every 15 s with an abort guard at 3 s: 30 samples, max 901 ms,
average 617 ms, no abort. This is a smoke check, **not** proof of peak commercial capacity.

**Capacity verdict: HEADROOM CONFIRMED AT STAGING LOAD — COMMERCIAL PEAK UNPROVEN.** Every measured metric is far
below its limit. Residual risks: fault and entry-process counters are not displayed, and real customer traffic has
not run on this account. A fourth website on the plan (`spry-firebrick-sparrow-48…`, created on 2026-11-29) was not
created by engineering; the owner should confirm what it is. It was not touched.
