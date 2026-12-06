# 40 - Final Client Delivery Package

**Project:** Laptops HUB
**Delivery date:** 2026-12-05
**Production URL:** https://www.laptopshub.pk
**Merchant admin:** https://www.laptopshub.pk/admin
**Production release:** `c1fdffe6da99dc7a978cf3487f06c391eae7a64f`

---

## 1. Delivery status

| Component | Status | Evidence |
|-----------|--------|----------|
| Production application | PASS | `/api/health` returns `ok:true` for `c1fdffe` |
| Supabase ownership | PASS | Project `xvmmjkrkgznnakcobmww` in client org `srhmkxfycqghnheoormp`, `ACTIVE_HEALTHY` |
| GitHub ownership | PASS | `infolaptopshub-hue/laptops-hub`; client account has admin |
| Daily backups | PASS | Scheduled run 2026-12-05 21:40:03 UTC wrote `lh-db-2026-12-05.lhbk` (196,541 bytes, `ok:true`); retrieved and restored 2026-12-06 (§4.4) |
| Keepalive | PASS | Counter 1,241 at 2026-12-06 07:30 UTC, advancing via Hostinger cron |
| Notification processing | PASS | Hostinger cron every 10 minutes; outbox 2 accepted, 0 pending/failed |
| Recovery package | PASS | Full archive (996 entries), complete media archive (2,845 files), daily archive and restore drill verified |
| Documentation PRs #140, #141 | PASS | #140 merged 2026-12-05T15:17:47Z (`543d7f0`); #141 merged (`e76fe16`) |

---

## 2. Account ownership matrix

| Service | Owner | Client access | Developer access | Action required |
|---------|-------|---------------|------------------|-----------------|
| Hostinger | Client (`u272872974`) | Full admin | None | None |
| WebSouls (domain) | Client | Full admin | None | None |
| DNS | Via Hostinger | Full | None | None |
| Supabase | Client org `srhmkxfycqghnheoormp` | `infolaptopshub@gmail.com` confirmed `Owner` via API (`mfa_enabled: false`) | `Developer` role via CLI | Client confirms dashboard sign-in & enables MFA |
| GitHub | `infolaptopshub-hue` | Admin | Collaborator (write, not admin) | `production` reviewer changed to `infolaptopshub-hue` 2026-12-06; remove collaborator after the stability window |
| Resend | Client account (to confirm) | Domain `send.laptopshub.pk` verified | Active key (`RESEND-FOR HOSTINGER`) has `full_access` | Client confirms account ownership & rotates to client `sending_access` key |
| Merchant admin | Client | Owner + Admin roles | None | Client confirms sign-in |
| Search Console | Business Gmail | To confirm | None | Optional client check |
| Backup storage | Client custody | Encrypted package copied to the business Google Drive 2026-12-06 (private folder, no keys) | Developer holds a local copy and the keys until handover | Client receives keys separately and runs one decrypt test |
| Monitoring | Not configured | - | - | Optional: UptimeRobot or similar |

---

## 3. Delivery package structure

The package is a standalone directory outside the Git worktree:

```
Laptops-HUB-Client-Delivery/
  00_START_HERE/                 README, acceptance register, consolidated client actions
  01_DOCUMENTATION/              Current handover, operations, security and recovery documents
  02_RECOVERY_ARCHIVES/          Full encrypted archive, complete encrypted media archive
  02_RECOVERY_ARCHIVES/MANIFESTS Release, storage and row-count manifests
  03_DAILY_BACKUPS/              Verified daily archive, server archive evidence, download instructions
  04_RELEASES_AND_DEPLOYMENT/    Production release artifact and deployment/rollback guide
  05_VERIFICATION_EVIDENCE/      Restore drill, health, CI, backup and ownership evidence
  06_CHECKSUMS_AND_MANIFESTS/    SHA-256 manifest for every delivered file
```

Passphrases, private keys and runtime credentials are **not** in this package. They are held in a separate credential custody directory with restrictive access, as required by doc 34.

---

## 4. Recovery assets

### 4.1 Full encrypted archive (database + referenced product images)

| Item | Value |
|------|-------|
| File | `lh-backup-2026-12-04-final.tar.gpg` |
| Size | 94,914,426 bytes |
| SHA-256 | `bad483c0055eae9bca5eecc2b1a89c90f339040ad48de0536bfa974d20174829` |
| Captured | 2026-12-04T17:08:16Z |
| Contents | Database schema, data, migration ledger, 964 referenced product images, storage manifest |
| Limitation | The 964 cached product images are the images referenced by the catalog. The archive does **not** contain every object in the Storage bucket. Use the complete media archive below for full Storage recovery. |

### 4.2 Complete encrypted media archive

| Item | Value |
|------|-------|
| File | `lh-media-2026-12-05-complete.tar.gpg` |
| Size | 131,312,166 bytes |
| SHA-256 | `f682d2999f4fc60b612a903ec5dda4ddc20a5994d26d6d89e1af6d662873cad3` |
| Exported | 2026-12-05T14:54Z |
| Contents | All 2,845 objects in the `cms-media` bucket plus `MEDIA_MANIFEST.json` |
| Verified | Decrypts to 2,845 files totalling 133,792,859 bytes, matching the production Storage inventory exactly |

### 4.3 Verified daily archive (local export, same format as server)

| Item | Value |
|------|-------|
| File | `lh-db-2026-12-05-verified.lhbk` |
| Size | 190,210 bytes |
| SHA-256 | `fcdc7d6e707cc8c9e8f0f074fd3661e3d99ff3c3bb1ac86690804430fddcdd97` |
| Created | 2026-12-05T11:16:33.727Z |
| Contents | 235 products, 964 media references, 2 orders, 2 auth users, 38 tables |

### 4.4 Actual server-generated daily archive

The server writes `lh-db-YYYY-MM-DD.lhbk` to `/home/u272872974/lh-backups/` at 21:40 UTC. A verified run on 2026-12-05 produced:

| Item | Value |
|------|-------|
| File | `lh-db-2026-12-05.lhbk` |
| Size | 196,539 bytes |
| Written | 2026-12-05T14:41:47.238Z (manual verification call) |
| Counts | 235 products, 964 media references, 2 orders, 2 auth users |
| Retention | 14 daily + 8 weekly + 6 monthly, maximum 28 archives |

**Retrieval status (2026-12-06): DONE.** The scheduled 21:40 UTC run on 2026-12-05 replaced the manual 14:41 UTC file of the same name (server record: `ok:true`, 196,541 bytes, media mirror 2,845/2,845). It was downloaded through hPanel File Manager (no public route, nothing moved into the web root), SHA-256 `7d905c58016eb04d321c0050e0a9e831c7c927aecbe9af5a07fea932d4924aa4`, decrypted, and restored into a disposable database: 235 products, 237 variants, 964 media, 2 orders (totals match production), 2 auth users, 2 admins, 0 orphans; both restore guards refused as designed. Private evidence: `05_VERIFICATION_EVIDENCE/SERVER_ARCHIVE_RESTORE_2026-12-06.md`.

### 4.5 Daily backup keys (credential custody, not in package)

| Item | Purpose |
|------|---------|
| `backup-private.pem` | Decrypts daily `.lhbk` files |
| `backup-public.pem` | Public key already configured on the server |
| Daily key passphrase | Unlocks the private key |
| Full archive passphrase | Decrypts `lh-backup-2026-12-04-final.tar.gpg` |
| Media archive passphrase | Decrypts `lh-media-2026-12-05-complete.tar.gpg` |

---

## 5. Restore verification

### 5.1 Isolated restore drill, 2026-12-05

The verified daily archive was restored into a fresh disposable PostgreSQL 17 database created inside the local Supabase development container. Production was not touched.

| Step | Result |
|------|--------|
| Decrypt `lh-db-2026-12-05-verified.lhbk` with the private key | PASS |
| Generate restore SQL with all safeguards | PASS (1,258,465 bytes) |
| Refuse restore without `lh.allow_logical_restore = 'yes'` | PASS |
| Refuse restore where products/orders already exist | PASS |
| Restore into fresh database | PASS |
| Row counts after restore | 235 products, 237 variants, 964 media, 2 orders, 2 auth users, 2 admins |
| Referential integrity | 0 orphan media rows, 0 orphan variants |
| Keepalive row restored | `ping_count = 1056` (value at backup time) |

Evidence: `05_VERIFICATION_EVIDENCE/RESTORE_DRILL_2026-12-05.md`.

### 5.2 Earlier four-way drill

Doc 35 section 8 records the earlier `keygen -> export -> decrypt -> to-sql -> psql` drill, including the three refusal safeguards and a successful restore of all 38 tables into an empty disposable database.

---

## 6. Automatic operations

| Operation | Schedule | Host | Status |
|-----------|----------|------|--------|
| Supabase keepalive | Every 30 minutes | Hostinger cron | Running |
| Notification processing | Every 10 minutes | Hostinger cron | Running |
| Daily encrypted backup + media mirror | 21:40 UTC | Hostinger cron | Running |
| Supplementary keepalive | Scheduled | GitHub Actions | Running |
| Notification retry | Scheduled | GitHub Actions | Running |
| Site health monitor | Hourly | GitHub Actions | Running |

Current keepalive counter: **1,096** at 2026-12-05 15:30 UTC (`hostinger-cron`).

---

## 7. Developer access disposition

| Platform | Access level | Purpose |
|----------|--------------|---------|
| GitHub | Collaborator: write, push, triage; **not admin**. Removed from `production` reviewers on 2026-12-06 (now `infolaptopshub-hue`) | Stabilization support |
| Supabase | `Developer` role in org `srhmkxfycqghnheoormp` (`infolaptopshub@gmail.com` is `Owner`) | Stabilization support |

Remove developer access when all of the following hold:

1. The client has verified independent admin access to Hostinger, Supabase and GitHub.
2. The client has received the recovery package and decrypted at least one archive.
3. Seven or more days of stable operation have passed.
4. The client authorizes removal.

Removal sequence: remove the GitHub collaborator, remove the Supabase organization member, and optionally rotate `CRON_SECRET` in coordination with the Hostinger cron configuration.

---

## 8. Deferred operations

### Shopify retirement

| Item | Value |
|------|-------|
| Earliest date | 2026-12-11 |
| Prerequisite | Seven days of stable image serving |
| Verification | Homepage and product pages contain zero Shopify CDN URLs |
| Responsible | Owner |

### Vercel retirement

| Item | Value |
|------|-------|
| Earliest date | 2026-12-14 |
| Prerequisite | Rollback capability no longer required |
| Current status | Available for emergency rollback only |
| Responsible | Owner |

---

## 9. Recovery instructions

### 9.1 Monthly off-site copy (client routine, no extra cost)

Done once for this delivery on 2026-12-06: the encrypted package is in the business Google Drive and was
downloaded back, rejoined and decrypted successfully. That was a one-time copy. The daily Hostinger backups stay
on Hostinger unless someone copies them. Each month (first week):

1. Sign in to hPanel → Websites → laptopshub.pk → Files → File Manager → `lh-backups`.
2. Right-click the newest `lh-db-YYYY-MM-DD.lhbk` → Download. It is already encrypted.
3. Check that the downloaded size equals the size shown in File Manager.
4. Upload it to the Google Drive folder `Laptops HUB Recovery Package 2026-12-06 (encrypted, no keys)` (or a sibling
   folder `Laptops HUB Monthly Backups`). Never put passphrases or the private key in Drive.
5. Every three months, have an engineer decrypt one monthly copy (§9.2) to prove the key still works.

Product images change rarely. After large catalogue changes, an engineer should make a new encrypted media archive
(same method as `lh-media-2026-12-05-complete.tar.gpg`). No Google credentials are stored on Hostinger, and
nothing here needs a paid service.

### 9.2 Decrypt a daily archive

```bash
# Node.js 20+ and the repository checkout
npx tsx scripts/backup/logical-backup-tool.mts decrypt \
  --key /path/to/backup-private.pem \
  --in lh-db-2026-12-05.lhbk \
  --out backup-data.json
```

Set `LH_BACKUP_PASSPHRASE` to the daily key passphrase before running, or enter it when prompted.

### 9.3 Restore into a disposable database

```bash
npx tsx scripts/backup/logical-backup-tool.mts to-sql \
  --in backup-data.json \
  --out restore.sql
```

In `psql` connected to a **new, empty** database built from `supabase/migrations`:

```sql
SET lh.allow_logical_restore = 'yes';
\i restore.sql
```

The restore SQL refuses to run against a database that already has products, orders or keepalive history.

### 9.4 Restore the complete media archive

```bash
gpg --decrypt lh-media-2026-12-05-complete.tar.gpg | tar -xf -
```

The archive contains `files/<storage key>` and `MEDIA_MANIFEST.json`. Upload the files back to the `cms-media` bucket preserving paths, then compare object count and SHA-256 values with the manifest.

### 9.5 Manual deployment and rollback

The production release artifact is `lh-release-c1fdffe6da99.zip`. Deployment and rollback steps are in `04_RELEASES_AND_DEPLOYMENT/DEPLOYMENT_AND_ROLLBACK.md` and doc 24.

---

## 10. Client actions required

These are the only actions that cannot be performed by the developer account.

| # | Action | Priority |
|---|--------|----------|
Updated 2026-12-06. Done: server archive retrieved and restored; encrypted package in the business Google Drive and
verified by download, rejoin, SHA-256 and decryption; Resend ownership (sole member `infolaptopshub@gmail.com`) and
verified domain confirmed; Admin Owner session confirmed; GitHub `production` reviewer changed.

| # | Action | Priority |
|---|--------|----------|
| 1 | Receive the credential folder from the developer in person (USB) and put the four recovery secrets into the business password manager (see `README_CREDENTIAL_CUSTODY.md` in that folder) | Required |
| 2 | Turn on two-step login for the business GitHub account (`infolaptopshub-hue`); Resend sign-in uses it | Required |
| 3 | Turn on MFA for the Supabase owner account (Account → Security) | Required |
| 4 | Resend: create a `sending_access` key for `send.laptopshub.pk`, put it in Hostinger `RESEND_API_KEY`, restart, then tell engineering to verify and revoke the old full-access keys | Recommended |
| 5 | Confirm you can sign in to `/admin` yourself (password known to you) | Required |
| 6 | Send the acceptance reply (doc `40_HANDOVER_ACKNOWLEDGEMENT_AND_DELIVERY_MESSAGE.md`) | Required |
| 8 | Verify Search Console access | Optional |
| 9 | Set up independent uptime monitoring | Optional |
| 10 | Remove developer access after stabilization | Optional |

---

## 11. Acceptance acknowledgment

By acknowledging this delivery, the client confirms:

- Receipt of the documentation and recovery package.
- Access to the production systems listed in section 2.
- Responsibility for ongoing operations, renewals and monitoring.
- That future maintenance and feature development are subject to a separate agreement.

Technical handover is complete when:

- [x] The server daily archive has been downloaded and verified (2026-12-06).
- [x] The encrypted package is in client storage (business Google Drive, verified 2026-12-06).
- [ ] The credential folder is in client custody.
- [ ] Passphrases and private keys are in the client password manager.
- [ ] Platform access is verified.
- [x] PR #140 is merged (and #141, #142).
- [ ] This acknowledgment is confirmed.

---

*Prepared: 2026-12-05*
*Production release: `c1fdffe6da99dc7a978cf3487f06c391eae7a64f`*
*Repository: github.com/infolaptopshub-hue/laptops-hub*
