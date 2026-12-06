# 34 — Backup custody and recurring recovery

Two kinds of backup work together:

| Kind | What it holds | Who runs it | Where it lives |
|---|---|---|---|
| **Full backup** (doc 23 §2) | roles, schema, all data, Auth and Storage schemas, migration ledger, Storage objects, product images; restore-tested in Postgres 17; gpg AES-256 | an engineer, before migrations and ownership transfers, and monthly | encrypted archive → client storage (owner copies it) |
| **Daily logical backup** (new, §2) | every business table + staff identities (no passwords), encrypted to the owner's public key; incremental copy of Storage media | the store's own hosting, every night via Hostinger cron | the Hostinger account, outside the website folder |

Neither depends on the developer's computer once the owner holds the files and keys.

## 1. Current verified recovery points

| Backup | sha256 (`.tar.gpg`) | Restore test |
|---|---|---|
| `2026-12-02-pre-migration` | `29182e54d6e883697200cba229258cf03d935cd5eebebeb4de158843e4476ed7` | PASS (doc 23 §2c) |
| `2026-12-02-final` (with 964 images) | `ad089c71e2043b0cc90b18bf384c47da931d625f2c47683ca9a85ab6990ca4f4` | PASS: 36 tables identical, `save_product_edit` present, genuine order restored |

They live on the developer workstation (`D:/LaptopsHub-Backups/`) **until the owner copies them** (§4). Keep the newest
verified full backup until the owner has decrypted a copy on their own computer.

## 2. Daily logical backup — `/api/cron/backup`

**Mechanism:**
- Code: `src/lib/backup/logical-backup.ts` and `src/app/api/cron/backup/route.ts`, unit-tested in `tests/unit/logical-backup.test.ts`.
- Export: all 38 business tables are paged in deterministic PK order (`1000` rows/page). `rate_limit_buckets` is
  excluded because it only holds temporary counters. Staff identities come from the Auth API.
  - **Snapshot consistency limit:** because `/api/cron/backup` exports table-by-table over REST (not inside a single
    `pg_dump --single-transaction` snapshot), schedule it during low-traffic hours (`21:40 UTC` / `02:40 PKT`) and
    continue taking full `pg_dump` backups before migrations and transfers.
- Encryption: gzip, then AES-256-GCM, with the key wrapped by the owner's **RSA-4096 public key**.
  - The hosting account holds only the public key (`preflight-env.mjs` refuses `BACKUP_DIR`/`BACKUP_PUBLIC_KEY` in build
    envs and refuses any `PRIVATE KEY` marker at runtime), so a stolen copy of the server cannot read the backups.
  - Integrity: a GCM tag plus the sha256 of the plaintext.
- Storage: `BACKUP_DIR`, which must be absolute and outside the app and `public_html`, otherwise the job refuses to run.
  Files are named `lh-db-YYYY-MM-DD.lhbk`, written atomically and size-checked (`*.part` cleaned up on error).
  An overlap lockfile (`backup.lock`, 15-minute stale expiry) returns HTTP `409 backup_in_progress` if a concurrent run
  is active. `last-backup.json` records the outcome (counts, size, time).
- Retention:
  - 14 daily, 8 weekly (Sundays) and 6 monthly (the 1st);
  - about 28 files, roughly 1–3 MB each at today's data size;
  - files the job did not create are never deleted.
- `?media=1`: incremental copy of the Storage bucket (product photos are public, so they are not encrypted) with path
  traversal validation (`safeMediaDest`), `updated_at` + byte-size freshness check, download size check, SHA256
  verification on content-addressed `products/<sha256>/original.<ext>` files, and `.part` cleanup on failure. It works
  within a 70-second budget per call and resumes on the next call.
- Failure: HTTP 503 and one email a day to the staff alert address. Without configuration: 503
  `backup_not_configured`, and nothing is written.

**Restore** (`scripts/backup/logical-backup-tool.mts`, any computer with Node 20+):
1. `decrypt --key backup-private.pem --in lh-db-….lhbk --out data.json`. The passphrase comes from `LH_BACKUP_PASSPHRASE`.
2. `to-sql --in data.json --out restore.sql`.
3. Create a **new** disposable database from `supabase/migrations` (never hosted production), run
   `SET lh.allow_logical_restore = 'yes';`, and then run `psql -f restore.sql`.
   - The script fails closed unless **all four** hold: `lh.allow_logical_restore = 'yes'` is set in the session,
     `public.orders` is empty, `public.products` is empty, and `public.system_keepalive` has no `ping_count > 0` —
     so it cannot overwrite an active production database even if it has zero orders.
   - Staff then sign in with "Forgot password".
4. Storage objects: upload the `media/` folder to the bucket. Paths are unchanged.

**What it does not cover (use the full backup):**
- roles and grants;
- Auth password hashes and sessions;
- Supabase project settings (Auth redirect URLs, SMTP, API keys);
- Hostinger environment variables (doc 05);
- DNS (export the zone from hPanel → DNS).

### Activation (engineering + owner)

1. Done when the release carrying the route is live (§5).
2. **Owner key** (one time, on the owner's own computer, or engineering does it and hands over both items):
   `LH_BACKUP_PASSPHRASE='…' npx tsx scripts/backup/logical-backup-tool.mts keygen --out <folder>`. Keep
   `backup-private.pem` and the passphrase in the password manager, **never on the server**.
3. Engineering adds `BACKUP_DIR` and `BACKUP_PUBLIC_KEY` (the public key is not a secret) to the Hostinger env, using the
   full-save procedure (doc 05 §6), and restarts the app.
4. Engineering adds a Hostinger cron at 21:40 UTC (02:40 PKT), which calls
   `/api/cron/backup?media=1` with the cron secret file. This uses the same pattern as the keepalive cron (doc 08).
5. Proof:
   - a `.lhbk` file appears;
   - a decrypt on another computer reproduces the table counts;
   - `to-sql` into a fresh local database matches the counts.

## 3. Recommended policy (owner)

| When | Action |
|---|---|
| Daily (automatic) | logical backup + media copy (§2) |
| Monthly, first week | download the newest `.lhbk` from hPanel File Manager and upload it to the business Google Drive recovery folder (it is already encrypted; steps in doc 40 §9.1); every 3 months an engineer test-decrypts one copy |
| Before any database migration, provider change or ownership transfer | full backup (doc 23 §2) by an engineer, restore-tested |
| Quarterly | an engineer restores the newest full backup into a scratch database and compares counts |
| Supabase Pro (paid, optional) | adds daily platform backups and point-in-time recovery; consider when order volume grows |

Hostinger's own account backups (hPanel → Files → Backups) also copy the files, including `BACKUP_DIR`. They are
a second copy, not a replacement.

## 4. Custody hand-over checklist (owner)

- [ ] Copy `2026-12-02-final/lh-backup-2026-12-02-final.tar.gpg` to client storage; compare its sha256 with §1.
- [ ] Put the passphrase from `KEY-lh-backup-2026-12-02-final.txt` into the password manager.
- [ ] On the owner's computer, decrypt the archive once (`gpg -d …`) to prove that the key works. Then delete the decrypted copy.
- [ ] Only then: engineering deletes the workstation's KEY files and the superseded `.first-pass` archive. The
      encrypted archives can stay as a second copy, or be deleted when the owner says so.
- [ ] Daily backups: the owner holds `backup-private.pem` and its passphrase. The test decrypt of the first daily file passed.

## 5. Status

| Item | Verdict |
|---|---|
| Full backups 2026-12-02 (2), restore-tested | PASS |
| Full backup 2026-12-04 (with PR #139), restore-tested | PASS |
| Client custody of the full backup | **OWNER OPERATION** (§4) |
| Daily logical backup: code, unit tests & 4-way isolated restore drill | PASS (`logical-backup.test.ts` + `hostinger-preflight.test.ts` wired into `test:unit`; 2026-12-04 4-way `keygen → export → decrypt → to-sql → psql` drill: refused on missing session flag [exit 3], active `ping_count > 0` [exit 3], and non-empty `products` [exit 3]; restored all 38 tables identically on disposable DB [exit 0]) |
| Daily logical backup: live same-host schedule on Hostinger | **PASS** — activated 2026-12-04; `c1fdffe` deployed, env configured, cron `40 21 * * *` created (UID `mfSbEBSAyp`); first backup `lh-db-2026-12-04.lhbk` (196KB) verified |
| Independent off-site recurring backup copy | **OWNER OPERATION** — same-host Hostinger storage alone is not off-site; monthly download + test decrypt (§3) or client off-site sync required |
| Monthly download + test decrypt | OWNER OPERATION |

## 6. Activation record

**Activated: 2026-12-04**

| Step | Evidence |
|------|----------|
| Route deployed | `/api/health` → `c1fdffe6da99dc7a978cf3487f06c391eae7a64f` |
| Environment configured | `BACKUP_DIR=/home/u272872974/lh-backups`, `BACKUP_PUBLIC_KEY` (base64 RSA-4096 public key) |
| Cron created | `40 21 * * *` → `/api/cron/backup?media=1`, UID `mfSbEBSAyp` |
| First backup | `lh-db-2026-12-04.lhbk` (196,541 bytes) containing 235 products, 964 media records, 2 orders, 2 auth users |
| Media copy | Started: 200 files copied in first run (incomplete within 70s budget; resumes on next scheduled run) |
| Retention | 1 file kept, 0 removed (expected: first run) |

**Test commands used:**

```bash
# Manual test backup (no media)
curl -H "Authorization: Bearer $CRON_SECRET" "https://www.laptopshub.pk/api/cron/backup?source=test"

# Manual test backup with media
curl -H "Authorization: Bearer $CRON_SECRET" "https://www.laptopshub.pk/api/cron/backup?media=1&source=test"
```

**Owner TODO:**
- [x] Download first `.lhbk` file from hPanel File Manager (`/home/u272872974/lh-backups/`) — done 2026-12-06, restored successfully
- [ ] Test decrypt using `npx tsx scripts/backup/logical-backup-tool.mts decrypt --key backup-private.pem --in lh-db-2026-12-04.lhbk --out data.json`
- [ ] Monthly: download newest backup + test decrypt
