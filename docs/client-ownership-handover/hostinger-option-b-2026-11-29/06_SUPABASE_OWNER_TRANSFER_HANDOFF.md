# 06 — Supabase project transfer: owner handoff

## Status: SUPABASE_TRANSFER_READY — waiting for the owner

- **Who transfers:** the owner personally moves project `xvmmjkrkgznnakcobmww` from the current organisation to the
  client's Supabase organisation, in the Supabase dashboard.
- **Engineering's limits:** engineering did **not** start, accept or prepare the transfer in the dashboard. It did
  not choose an organisation, create a project or change any project setting.

## 1. Why this is safe for the app (Supabase's documented behaviour)

Moving a project between organisations is an ownership and billing change, not a database move:
- the project ref, region, URL and API keys stay the same;
- the database, Auth users and passwords, Storage objects, RLS policies, RPCs and migrations stay the same.

The application (Vercel today, Hostinger later) needs **no change** after the transfer.

**Check before starting, in the dashboard (the owner reads it, nobody guesses):**
- the target organisation's plan;
- whether the project's plan or add-ons change with the move;
- whether the dashboard offers a backup or warns about downtime.

Supabase's current rules for transfers are on its "Transfer project" page. The dashboard is the authority on the day.

## 2. Preconditions (all must be true before the owner clicks Transfer)

| # | Check | Who | State 2026-11-29 |
|---|---|---|---|
| 1 | The owner is an **Owner** of both the source and the target organisation | owner | not checked by engineering (dashboard only) |
| 2 | Target org plan decided (Free keeps the 2-project and pause rules; Pro adds daily backups) | owner (doc 34 B) | open decision |
| 3 | **Fresh logical backup taken, restore-verified and stored off-site** (§3, §3.1) | owner, or engineering with the owner present | procedure **rehearsed PASS 2026-11-30**; the real backup must be taken **on the day** |
| 4 | No migration pending: `supabase migration list --linked` shows all applied | engineering | none pending (2026-11-27); production schema = migrations (§3.1 R2, 2026-11-30) |
| 5 | Freeze window agreed: no admin edits, no theme publish, low-traffic hour | owner | to agree |
| 6 | The Hostinger cut-over is **not** happening the same day (one change at a time) | both | plan: transfer first, Hostinger later |

## 3. Backup gate (on the transfer day)

**Free plan: Supabase keeps no automatic backups.** Before the transfer, take a dump:
- **Method A (dashboard):** if the plan offers backups, download the latest.
- **Method B (CLI, from a trusted machine):**
  - `supabase db dump --linked -f lh-schema.sql`
  - `supabase db dump --linked --data-only -f lh-data.sql`
  - `supabase db dump --linked --role-only -f lh-roles.sql`
  - These are **read-only** commands. They need the database password, which the CLI asks for: type it there, never
    into chat.
- **Method C (admin):** **Settings → Backups → Create backup** exports store content and settings. It is not a full
  database dump.

**Storing it:**
- Keep the files encrypted (for example a password-protected archive) on the owner's own storage. Never commit them
  to Git (the repository is public).
- Write down the file sizes and the time.

**Gate:** no transfer without a dump taken that day and opened once to check it is not empty. If the dump fails,
**stop** (failed backup gate).

### 3.1 Restore procedure — rehearsed 2026-11-30 (PASS)

The restore was rehearsed **without any customer data leaving the database**:

| Rehearsal | Source | Target | Result |
|---|---|---|---|
| R1. Full round trip (roles + schema + data) | the **local** fixture database (same 45 migrations, fake data incl. `auth.users`) | throwaway container, same image as Supabase (`supabase/postgres 17.6.1.139`), with the platform `auth`/`storage`/`supabase_functions` schemas a hosted project already has | **PASS** in 14 s. Row counts identical on all 61 `public` + `auth` tables (1,273 rows). The only difference is `auth.schema_migrations`, which the dump deliberately omits (the hosted Auth service owns it). RLS on 39/39 tables, 52 policies, 34 functions, 13 triggers: identical. |
| R2. Production schema | `supabase db dump --linked` (schema only, **read-only**, no rows: 0 `INSERT`/`COPY`) | fresh throwaway container | **PASS**. 39 tables, 39 with RLS, 52 policies, 34 functions, equal to the migrations. `touch_keepalive`, `create_cod_order`, `claim_notifications`, `consume_rate_limit` present. |

Both throwaway databases and every dump file were deleted afterwards. No production data was read. The CLI's
`db dump --linked` uses a temporary login role, so no database password was needed or typed.

**The tested restore command** (Supabase's documented order; into the **same** project only on the owner's written
instruction — doc 14 — or into a throwaway database to check a backup):

```sh
psql "$TARGET_DB_URL" --single-transaction -v ON_ERROR_STOP=1   -f lh-roles.sql -f lh-schema.sql -c 'SET session_replication_role = replica' -f lh-data.sql
```

**What a database dump does NOT contain:**
- **Storage files.** The `cms-media` bucket (CMS images) is only listed in the database; the files themselves must be
  copied separately on the day (Dashboard → Storage → download, or
  `supabase storage cp -r ss:///cms-media ./cms-media --experimental --linked`, read-only).
- Project settings, Auth provider/SMTP settings, API keys, secrets. They are unchanged by a transfer; record them
  from the dashboard (names only, no values in chat).

**Transfer-day checklist (owner present):**
1. `supabase db dump --linked --role-only -f lh-roles.sql`, then the schema and `--data-only` dumps (§3 method B).
2. Copy the `cms-media` bucket.
3. **Verify the backup**: restore the three files into a throwaway local Supabase Postgres (the R1 procedure) and
   compare row counts with the dashboard's Table Editor counts for `orders`, `products`, `product_variants`,
   `admin_memberships`, `auth.users`. Then delete the throwaway database.
4. Encrypt the dump files and the bucket copy; store them on the owner's storage. Record the sizes, the time and the
   sha256 of each file in the transfer note.
5. Only then: transfer (§5).

## 4. What not to do

- Do not create a new project, or restore the dump into a new project "to be safe". That creates a second database
  and splits orders.
- Do not reset Auth or re-invite staff, change the region, rotate keys or run `supabase db push`, `db reset`,
  `migration repair` or any SQL as part of the transfer.
- Do not rotate keys "because the organisation changed": the keys do not change.
- Do not paste keys or database passwords into chat.
- If the dashboard shows an access problem, **stop and report it**. Do not "fix" it by creating anything.

## 5. Right after the transfer

The owner tells engineering "transferred at HH:MM". Engineering then runs the read-only checks in doc 07 and reports
PASS or FAIL for each line.

## 6. If the transfer fails or is refused

- Nothing in the app changes. The project keeps running in the old organisation.
- Record the exact dashboard message.
- Do not retry with a different organisation without the owner deciding.
