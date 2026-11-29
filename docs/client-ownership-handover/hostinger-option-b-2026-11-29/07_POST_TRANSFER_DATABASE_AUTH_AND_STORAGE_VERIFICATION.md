# 07 — After the Supabase transfer: read-only verification checklist

**State: NOT TESTED.** The transfer has not happened.

**Rules for running it:**
- Every check below is read-only.
- Run it within an hour of the owner's "transferred" message.
- Mark each line PASS or FAIL. **Any FAIL means stop and report**: no repair attempts and no new project.

| # | Check | Command / action | Expected |
|---|---|---|---|
| 1 | Same project ref | Supabase dashboard → Project settings | `xvmmjkrkgznnakcobmww`, in the client organisation |
| 2 | Same API URL | `curl -sI https://xvmmjkrkgznnakcobmww.supabase.co/rest/v1/` (anon key in an `apikey` header from a file, never on screen) | `200`/`401` from Supabase, with an `sb-project-ref` header naming the same ref |
| 3 | Same region | dashboard | unchanged |
| 4 | Migrations | `supabase migration list --linked` | 45 local = 45 remote, none pending |
| 5 | Storefront reads | `curl -s -o /dev/null -w '%{http_code}' https://www.laptopshub.pk/`, plus `/collections/all`, one product page and `/sitemap.xml` | 200 each, products listed |
| 6 | Auth | the owner signs in at `/admin/login` | dashboard loads; same staff list |
| 7 | Password hashes kept | no reset email was needed for step 6 | the old password works |
| 8 | Storage | open a CMS image from **Admin → Media** in the browser | it loads (Supabase Storage URL unchanged) |
| 9 | RLS | anonymous `curl` of `/api/admin/orders` | 401 |
| 10 | Cross-site protection | cross-site `POST` to an admin API (Origin `https://example.com`) | 403 `forbidden_origin` |
| 11 | Keepalive | GitHub → Actions → `supabase-keepalive` → **Run workflow** | green, `mode=touch_keepalive` |
| 12 | Notification cron auth | GitHub → Actions → `notification-retry` → **Run workflow** | green |
| 13 | Orders intact | **Admin → Orders** count equals the pre-transfer count noted on the day | equal |
| 14 | Activity log | **Admin → Activity** | entries before the transfer are still there |
| 15 | Billing | dashboard → organisation billing | the plan the owner chose; no unexpected add-ons |

**Re-run checks 5, 6, 9 and 10 against Hostinger** once the Hostinger production site exists (doc 13). The project
is the same either way.
