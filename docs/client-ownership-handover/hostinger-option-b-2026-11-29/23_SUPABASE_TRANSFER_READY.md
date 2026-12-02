# 23 — SUPABASE_TRANSFER_READY (2026-11-30)

**Status: READY FOR THE OWNER TO TRANSFER.** Engineering has taken and restore-tested a fresh backup. The transfer is
the owner's action; engineering does not start it.

## 1. Project

| Item | Value |
|---|---|
| Project ref (unchanged by a transfer) | `xvmmjkrkgznnakcobmww` |
| API URL (unchanged) | `https://xvmmjkrkgznnakcobmww.supabase.co` |
| Current organisation | `ueulxpdsqoxctaonswwm` (engineer) |
| Target | the client's organisation (owner confirms it exists, and that the owner is Owner of both) |
| Migrations | all applied: `supabase migration list --linked` shows local = remote, no pending row (2026-11-30) |

## 2. Fresh backup — taken and verified 2026-11-30 06:45–07:12 UTC

**Method.** All read-only:
- `supabase db dump --linked`: roles, schema, data (`--use-copy`), plus `--schema auth,storage` for the platform
  schemas. The CLI uses a temporary login role, so no password was typed.
- Storage objects and product images were downloaded over public HTTPS, one at a time.

**Contents** (counts only; no personal data in this repository):

| Part | What | Evidence |
|---|---|---|
| Roles | role settings (370 B) | `SHA256SUMS.txt` inside the archive |
| Schema | `public` schema: 39 tables, 39 with RLS, 52 policies, 34 functions, 13 triggers | equal to the migrations |
| Platform schemas | `auth` + `storage` definitions from production | used for the restore test |
| Data | 74 tables dumped; 36 have rows: 2 Auth users, 2 staff memberships (owner + admin, both active), 234 products, 235 variants, 964 product media rows, 16 collections, 13 content pages, 37 testimonials, 6 reels, 4 articles, 1 order, 1 shipping zone, 11 settings | `ROW_COUNTS.txt` inside the archive |
| Storage | bucket `cms-media` (public, 5 MB limit, images only): **1 object**, size verified | `STORAGE_MANIFEST.json` |
| Product images | **964 URLs, all on `cdn.shopify.com`**, all downloaded (705 unique files, 91 MB, sha256 each) | `SHOPIFY_MEDIA_MANIFEST.json` |

**Restore test (PASS).**
- Target: a throwaway `supabase/postgres 17.6.1.139` container.
- Restore: production `auth`/`storage` schemas first, then the documented single-transaction restore (doc 06 §3.1),
  run as the platform superuser. Exit code 0 in 3 s.
- **Row counts: all 36 non-empty tables identical** (0 mismatches).
- Security objects identical: RLS 39/39, 52 policies, 34 functions, 13 triggers.
- `touch_keepalive`, `create_cod_order`, `claim_notifications`, `consume_rate_limit` and `is_staff` are present.
- `touch_keepalive` executes as `service_role`.
- The container was deleted afterwards.

**Encryption and storage.**
- One file: `D:\LaptopsHub-Backups\2026-11-30-pre-transfer\lh-backup-2026-11-30.tar.gpg`.
  - 70.1 MB, GnuPG symmetric AES-256.
  - sha256 `9b5ae3ac16f1d6a3d223617aeb80733700dbbab85ca91a9a8838d544a9b634f9`.
- The passphrase is in a **separate** file, `D:\LaptopsHub-Backups\KEY-lh-backup-2026-11-30.txt`. It was never
  printed.
- Decryption was verified: the decrypted archive hash equals the original
  (`1ff1b3b5…35a7`).
- The unencrypted dumps were deleted afterwards.
- Nothing was committed: the repository is public.

**Owner action:**
1. Copy the `.gpg` file to your own storage (for example Google Drive or an external disk).
2. Put the passphrase in your password manager.
3. Then delete the KEY file from the workstation.

Until you do this, the backup sits on the engineer's workstation only: **PARTIAL off-site**.

**Decrypt** (any machine with GnuPG):

```sh
gpg -d lh-backup-2026-11-30.tar.gpg > lh-backup.tar
```

**Restore:** doc 06 §3.1. Restore into the same project only on your written instruction (doc 14).

### 2b. Final pre-transfer backup — taken and verified 2026-11-30 16:50–17:16 UTC (supersedes §2 as the latest)

Same read-only method as §2 (`supabase db dump --linked`: roles, schema, data `--use-copy`, `auth`+`storage`
schemas; storage objects and product images over public HTTPS, one at a time).

| Part | Result |
|---|---|
| Data | 36 non-empty tables: 2 Auth users, 2 staff, 234 products, 235 variants, 964 product media rows, 16 collections, 13 content pages, 37 testimonials, 6 reels, 4 articles, **1 order**, 1 shipping zone, 11 settings, 1 active discount (`ROW_COUNTS.txt`) |
| Storage | `cms-media`: 1 object, size + md5 verified |
| Product images (Shopify CDN) | **964/964 URLs downloaded** (704 unique files, 91 MB, sha256 each). One URL timed out on the first pass and succeeded on retry; none unavailable |
| Restore test | throwaway `supabase/postgres 17.6.1.139`; production `auth`/`storage` definitions loaded first (the image's own are older: `audit_log_entries.ip_address`), then roles + schema + data in one transaction: exit 0, 2 s. **All 36 tables identical**; RLS 39/39, 52 policies, 34 functions, 13 triggers; `touch_keepalive`, `create_cod_order`, `claim_notifications`, `consume_rate_limit`, `is_staff` present. Container deleted |
| Encryption | `D:\LaptopsHub-Backups\2026-11-30-final\lh-backup-2026-11-30-final.tar.gpg`, 70.1 MB, GnuPG AES-256, sha256 `38ac6fc7847575a450f5b061594742d307ad59e340c5ff9b7725de88d6cccda9`; decrypted archive hash = original (`6598baee…6c6a`); plaintext deleted |
| Passphrase | separate file `D:\LaptopsHub-Backups\KEY-lh-backup-2026-11-30-final.txt`, never printed or committed |

These image files are a **backup copy only**: production still serves product photos from `cdn.shopify.com`
(finding below). No production media URL was changed.

Owner: copy the `.gpg` file to client-controlled storage and the passphrase into a password manager, then delete
the KEY file from the workstation. Until then the backup is **PARTIAL off-site**.

### Finding: product images depend on Shopify's CDN

Every product photo URL points at `cdn.shopify.com`, not Supabase Storage. If the old Shopify store is closed or
its files are deleted, the catalogue loses its images, whatever the host.
- The 964 images are now in the backup.
- Moving them into `cms-media` is a separate, owner-approved data change. It would rewrite 964 `product_media`
  rows. **Not done.**
- Decision D-B8 (doc 18).

## 2c. Backups of 2026-12-02 (migration `20261201160000`)

Both are outside Git under `D:/LaptopsHub-Backups/`. Each is encrypted with gpg AES256 and has a separate KEY file
(the owner moves the passphrase to a password manager, then deletes the KEY file).

| Backup | When | Contents | Restore test | sha256 (`.tar.gpg`) |
|---|---|---|---|---|
| `2026-12-02-pre-migration/lh-backup-2026-12-02-pre-migration.tar.gpg` (316,248 bytes) | Before the migration | role, schema, data, auth/storage schemas, ledger, storage 1/1 | exit 0; 36 tables identical; 39/39/52/34/13; genuine order restored | `29182e54d6e883697200cba229258cf03d935cd5eebebeb4de158843e4476ed7` |
| `2026-12-02-final/lh-backup-2026-12-02-final.tar.gpg` (70,190,389 bytes) | After the migration | the above + ledger with `20261201160000` + **964/964 product images** (91.4 MB) | exit 0; 36 tables identical; 39/39/52/**35**/13; `save_product_edit` present; genuine order restored (Rs 95,410) | `ad089c71e2043b0cc90b18bf384c47da931d625f2c47683ca9a85ab6990ca4f4` |

Superseded and safe to delete: `2026-12-02-pre-migration/*.first-pass.tar.gpg.bak` and its `KEY-…first-pass.txt` (a run
with wrong paths whose storage and restore steps failed). Never restore an older backup over newer genuine orders
(doc 23 §5).

## 3. Transfer prerequisites (owner)

1. The client's Supabase organisation exists, and you are **Owner** in both organisations.
2. **Plan:**
   - Free keeps the 7-day inactivity pause risk (LB-15).
   - Pro removes it, but is billed to the client's organisation.
   - The choice is the owner's.
3. Read the dashboard's transfer page (Project settings → General → Transfer project). It lists anything that
   blocks the move, such as integrations or GitHub connections.
4. Pick a quiet hour and freeze admin edits for 30 minutes. A transfer does not change the URL, keys or data.
   Supabase documents a short possible interruption.

## 4. Transfer (owner) and verification (engineering, immediately after)

**Owner:** move `xvmmjkrkgznnakcobmww` to the client's organisation, then tell engineering "transferred at HH:MM".

**Engineering then checks** (doc 07; read-only):

| Check | Expected |
|---|---|
| Project ref and URL | unchanged |
| Organisation | the client's |
| Status | `ACTIVE_HEALTHY` |
| Row counts | equal to §2 (new orders since then only add rows) |
| Auth users, staff memberships | 2 and 2, owner sign-in works |
| Storage | `cms-media` object present |
| RLS, policies, functions | 39 / 52 / 34 |
| API keys | unchanged (the app keeps working without an env change) |
| Auth redirect URLs | still include `https://www.laptopshub.pk` |
| App | home, PDP, `/admin` sign-in, keepalive `outcome=touched` |

**Stop rule:** any mismatch stops the Hostinger cut-over until it is explained.

## 5. Rollback

- **The transfer itself:** the owner can transfer the project back. Data is never copied, so nothing is lost.
- **Data loss** (never expected from a transfer): restore §2 into a new throwaway project first, compare, then
  decide with the owner. **Never restore over newer genuine orders** (doc 14).

## 6. Status: SUPABASE ORGANIZATION TRANSFER — DEFERRED BY OWNER (2026-11-30)

The owner has decided to transfer the project later, as a separate handover milestone (**milestone B**). No transfer
has been attempted. The project remains in organisation `ueulxpdsqoxctaonswwm` for now. On 2026-11-30 at 08:18 UTC
the live Management API showed it `ACTIVE_HEALTHY` in that organisation, as expected.

This is **not** a defect and **not** a blocker for the Hostinger production launch (**milestone A**):
- the Hostinger site uses this same project, with the same URL, keys, database, Auth and Storage;
- nothing about the organisation affects the application.

**When the owner transfers later:**
1. Refresh the backup (§2 procedure) if orders or data have changed.
2. The owner transfers.
3. Run the §4 checks, plus organisation, integrations, permissions, plan and application connectivity.

The keepalive (Hostinger cron + GitHub) keeps working across the move: it calls the application, not the
organisation.
