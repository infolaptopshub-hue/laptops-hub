# 02 — Hostinger capability and resource baseline

**Sources:**
- The authenticated Hostinger CLI (read-only commands, 2026-11-29);
- `hosting php info` for the CRM website (read-only);
- Hostinger support articles;
- doc 38 (the earlier eligibility audit).

The account username and IDs are left out because the repository is public.

## 1. The server

| Item | Value | Evidence |
|---|---|---|
| Server | `sg-nme-web1235.main-hosting.eu` (Singapore) | `hosting php info app.laptopshub.pk`, "System" line |
| OS | **CloudLinux 8** (kernel `4.18.0-553…lve.el8`), with LVE per-account limits | same |
| glibc | **2.28** (the CloudLinux/RHEL 8 version). Next.js native SWC needs `GLIBC_2.29` and fails to load. | Hostinger build log 2026-11-29: `/lib64/libm.so.6: version 'GLIBC_2.29' not found` |
| Web server | LiteSpeed (PHP built `--enable-litespeed`) | phpinfo |
| Node.js versions offered | 18, 20, 22, 24 (staging uses 22) | `hosting nodejs update-build-settings --help` |
| Where builds run | **On the same account and server**: `/home/<account>/domains/<site>/hbuilds/source`; npm cache in `/home/<account>/.cache` | build log paths |
| Local ports | Hostinger blocks most local-port connections since 21–28 Sep 2026; this broke Turbopack helpers | [Hostinger: Next.js 16 Turbopack build errors](https://www.hostinger.com/support/how-to-fix-next-js-16-turbopack-build-errors-on-hostinger/) |
| Hostinger's guidance for Next.js ≥ 16.3.3 | "building with webpack is required" (`next build --webpack`) because of glibc | same article |

## 2. The plan (Unlimited Web Hosting, `hostinger_business_v5`)

| Resource | Limit | Notes |
|---|---|---|
| CPU | 2 cores (LVE) | shared by every site on the account |
| RAM | 3 GB (LVE) | shared by the CRM, easequran.org and any Node.js app, **including its build** |
| Processes / entry processes | about 120 / 60 (published plan limits) | Node.js apps and PHP share them |
| Disk / inodes | 50 GB / 600,000 | a Next.js `node_modules` is about 450 packages, roughly 60k+ files |
| Node.js apps | up to 5 | — |
| Request time limit | 120 s | the cron design stays under it (doc 08) |
| Inbound WebSockets / always-on workers | no | Laptops HUB needs neither |
| Cron | yes (none exist today) | doc 08 |
| Resource graphs | hPanel only. **No CLI/API command exists** for CPU/RAM/process history (checked every `hosting` command group). | needs the owner's hPanel sign-in |

## 3. Sites already on the account (must be protected)

| Site | What | Baseline (2026-11-29, before any build) |
|---|---|---|
| `app.laptopshub.pk` | Laptops HUB CRM (PHP 8.3) | home page time to first byte 0.60–1.85 s (5 samples) |
| `easequran.org` | another business (PHP + MySQL) | 0.71–1.94 s (5 samples) |
| `jovial-lightcyan-crab-43.hostingersite.com` | **Option B staging** (Node.js, created 2026-11-29). No app is running: both builds failed. | — |

## 4. Abort thresholds for any future work on the account

- **Before:** 5 samples per site plus one control site (not on Hostinger).
- **During:** sample every 15–20 s. Stop (delete the staging website) if:
  - any CRM or easequran request fails while the control succeeds; or
  - 2 consecutive samples have a time to first byte above 5 s.
- **hPanel Resource usage** watched live during any build. Stop on any CPU, RAM, process or I/O limit hit.
- **Never more than one build at a time.**

See doc 19 for what happened on 2026-11-29.
