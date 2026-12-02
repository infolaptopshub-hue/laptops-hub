# 33 — Deployment automation (GitHub → Hostinger)

Status 2026-12-02: **PARTIAL.** Build, checksums, approval gate, manual deploy and rollback are proven. One-click release
is **BLOCKED** only by the missing `HOSTINGER_API_TOKEN` environment secret, which only the owner can create.

## 1. What exists (`.github/workflows/hostinger-release.yml`, `scripts/hostinger/`)

| Requirement | State | Evidence |
|---|---|---|
| Linux x64 build matching Hostinger (AlmaLinux 8, glibc 2.28) | PASS | `build-in-el8.sh` in an `almalinux:8` container; releases `c722685`, `2ebfa78`, `773a1fe` built this way |
| Next.js webpack + WASM SWC, standalone package, native `sharp` for el8, dependency-free root | PASS | `package-standalone.mjs`; health checks of live releases |
| No compilation on the shared server | PASS | The server only unpacks the bundle (doc 24) |
| Artifact sha256 + `RELEASE.json` manifest | PASS | Every build-only run; bundles kept 30 days |
| Server secrets kept out of the build | PASS | `build-in-el8.sh` refuses a build env that contains `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY` or `CRON_SECRET`; `preflight-env.mjs` refuses a server secret in any `NEXT_PUBLIC_` variable. Server secrets exist only in the Hostinger runtime env |
| Trigger | PASS | `workflow_dispatch` only; never on pull requests, so no untrusted code reaches the token |
| Approval | PASS | Job runs in environment `production` (required reviewers + branch policy); `main` protected (`quality` check, PR, no force-push) |
| Hostinger CLI integrity | PASS | Pinned download checked against `HOSTINGER_CLI_SHA256` |
| Deploy + health wait | Proven by hand | `deploy-archive.mjs` (same script the workflow calls) deployed `c722685`; the workflow waits until `/api/health` shows the commit |
| Release mode end to end | **BLOCKED** | `HOSTINGER_API_TOKEN` absent (secret list shows only `HOSTINGER_USERNAME`) |
| Rollback | PASS | Redeploy a kept bundle (doc 24 §6); available `c722685`, `2ebfa78`, `773a1fe` (to 2026-12-31 / 2027-01-01) |

## 2. Owner instruction (do this yourself; never paste the token into chat, email or a document)

1. hPanel → profile menu → **Account → API** (or Account settings → API tokens) → **Generate token**. Name it
   `laptops-hub-github-release`. Choose an **expiry** (e.g. 1 year) and note the renewal date. Copy the token once.
2. GitHub → repository **laptops-hub** → Settings → **Environments → production → Environment secrets → Add secret**.
   Name: `HOSTINGER_API_TOKEN`. Value: the token. Save.
3. Tell engineering "token added". Engineering then runs build-only, approves, runs release for the current
   commit, and records the result here (§3).

**Risk:** Hostinger API tokens are not limited to one website; this token can manage the whole hosting account.
- It is therefore only an *environment* secret, released to the job after a reviewer approves it.
- The workflow cannot be started from a pull request.
- Rotate it yearly and when anyone with repository admin access leaves.
- Revoke it in hPanel if GitHub access is ever compromised.

## 3. Verification once the token exists (engineering)

1. Run build-only. Then check the artifact's sha256 and `RELEASE.json`.
2. Run release mode for the same commit and approve it.
3. The job deploys and waits until `/api/health` reports the commit.
4. Check the storefront, `/admin/login`, a COD quote, `robots.txt` and the sitemap, and that `app.laptopshub.pk` still answers 200.
5. Check that the keepalive counter advances and that the notifications cron returns ok.
6. Confirm that the previous bundle is still downloadable (rollback).

| Step | Result |
|---|---|
| (pending the token) | |
