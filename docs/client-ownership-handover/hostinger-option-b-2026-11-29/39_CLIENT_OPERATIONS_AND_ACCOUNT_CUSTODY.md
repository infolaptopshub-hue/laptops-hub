# 39 — Running Laptops HUB: operations, accounts and emergencies (client guide)

Written for the owner and any future developer. No Claude Code, Cursor or original developer is needed to follow it.
Day-to-day Admin steps with screenshots: `docs/LAPTOPS_HUB_ADMIN_MERCHANT_HANDBOOK.md` and
`docs/client-ownership-handover/36_MERCHANT_WALKTHROUGH_GUIDE.md`.

## 1. Daily merchant work (Admin: https://www.laptopshub.pk/admin)

| Task | Where in Admin | Notes |
|---|---|---|
| Sign in / out, reset password | `/admin/login` → "Forgot password" | Staff are invited under Settings → Staff (owner/admin) |
| Products, prices, stock, variants | Products → product | One Save; if someone else changed the same field first, you are told and nothing is overwritten |
| Product photos | Products → product → Media | Upload JPEG/PNG/WebP/GIF ≤ 5 MB; set primary, order, description; confirm rights (owner/admin) |
| CSV import / export | Products → Import / Export | |
| Collections | Collections | Delete only when hidden; built-in collections cannot be deleted |
| Discounts | Discounts | One storewide campaign at a time; the storefront and checkout update together |
| Shipping and COD fees | Settings → Shipping | Today Rs 360 + Rs 50 COD |
| Orders | Orders → order | Confirm → Ship (carrier + tracking) → Delivered → record **cash actually received**. Cancellations and returns from the same page; corrections leave an audit trail |
| Inquiries, reviews, testimonials, blog, pages, navigation, homepage/theme | the matching Admin section | Theme: edit a draft, preview, publish, restore earlier versions |
| Notifications | Settings → Notifications | Recipients, customer emails Off/Test/On, inquiry alerts, wording, "Send test"; the latest 15 deliveries with status and error. A failed order message: open the order → "Retry sending" |
| Activity log | Activity | Who changed what |

**Pages still hidden** (they return 404, are not in menus and are not in the sitemap, so ordering is unaffected):
- Why Laptops HUB (`why-laptops-hub`);
- How to choose a laptop (`how-to-choose`);
- Condition guide (`condition-guide`);
- Using comparison (`comparison-guide`);
- Order inquiries (`order-inquiries`).

To publish one: Admin → Pages → write your own text → Publish. Engineering will not write business claims for you.

## 2. Recommended notification settings (your decision; engineering changes nothing without you)

- Staff order alerts: **On**, to one or two business addresses you control (not a personal or developer address).
- Inquiry alerts: **On**, if you want inquiries handled the same day.
- Customer order emails: first **Test** (copies go to staff only); check one; then **On**.
- After any change, press **Send test**.
- Failed messages show in the Notifications delivery list. The system retries them automatically (Hostinger cron every
  10 minutes); you can also open the order and press "Retry sending". Duplicates are prevented.
- DMARC (optional, improves inbox placement): add TXT `_dmarc.laptopshub.pk` = `v=DMARC1; p=none; rua=mailto:<your
  business address>`. Use `p=none` first: it only reports. Do not use `quarantine`/`reject` until the reports show
  that every legitimate sender passes, including the CRM and any mailbox provider.

## 3. Accounts the business must own (custody matrix)

| Service | Required final state | Today | Action to remove developer dependence |
|---|---|---|---|
| Hostinger (hosting, DNS zone, cron, env) | client account | client | Two-factor on; remove any developer login; keep billing current |
| WebSouls (domain `laptopshub.pk`) | client | client | Renewal date in calendar; nameservers athena/apollo `.dns-parking.com` — **do not change** |
| Supabase project `xvmmjkrkgznnakcobmww` | client organization | developer organization | Transfer A (doc 29 §E) → doc 30 §A |
| GitHub `laptops-hub` | client account/organization | developer account | Transfer B → doc 30 §B; plan choice doc 35 §3 |
| Resend (email) | client | **owner to confirm** whose account holds it | If developer-owned: client creates a Resend account, adds `send.laptopshub.pk`, publishes the DNS records Resend shows (in Hostinger DNS, beside the existing ones), creates an API key, engineering saves it in the Hostinger env (full save) and redeploys, "Send test" passes — **then** the old key is revoked and the old domain entry removed |
| Google Search Console | client owner | Domain property verified by DNS TXT (keep that TXT record) | Add the business Google account as Owner; remove others |
| Merchant Admin | client owner login | owner account exists | Owner signs in, then removes staff who should not have access |
| Backups | client storage + keys | developer workstation | doc 34 §4 |
| Monitoring alerts | client inbox | GitHub alerts go to the developer | doc 35 §5 |
| Production release approval | client | developer is reviewer | After transfer: Settings → Environments → production → reviewers = client |
| Product media | client Storage | Shopify CDN | doc 32 §5 decision |
| CRM `app.laptopshub.pk` | unchanged | client | not touched by this project |
| Vercel (rollback only) | deleted after 2026-12-14 | developer | doc 35 §7 |

## 4. Removing developer access (only after each replacement works)

1. Supabase:
   - after the transfer is verified, remove the developer from the organization;
   - rotate the service key, save it in the Hostinger env (full save) and redeploy;
   - reset the database password.
2. GitHub: after the transfer is verified, remove the developer as collaborator or reviewer; rotate `CRON_SECRET` (doc 35 §4).
3. Hostinger: remove any developer access and revoke API tokens you did not create.
4. Resend: as in §3.
5. Delete the workstation copies of backups and keys after your test decrypt (doc 34 §4).

**Never remove the last working administrator** of any service. Add yours first, sign in with it, then remove the old one.

## 5. Routine

| Frequency | Check |
|---|---|
| Daily | Orders; inquiries; staff alert email arrives |
| Weekly | Admin → Notifications: no failed messages; `https://www.laptopshub.pk/api/health` says `"ok":true` |
| Monthly | Download the newest daily backup and test-decrypt it (doc 34 §3); Supabase → Usage (database, storage, egress within Free limits); Hostinger → resource usage; GitHub → Actions green; make one small commit so scheduled workflows stay enabled |
| Before expiry | Domain renewal (WebSouls), Hostinger plan, `HOSTINGER_API_TOKEN` expiry, certificates auto-renew (Hostinger), check 30 days before 2027-01-22 |

Supabase Free limits: 500 MB database, 1 GB storage, 5 GB + 5 GB cached egress a month, shared by every project
in the organization. A Free project can be paused after a period of inactivity. The keepalive jobs reduce that risk;
they do not remove it.

## 6. Emergencies

| Situation | You can do | Needs a developer |
|---|---|---|
| Website down | Check `/api/health`; hPanel → Websites → Node.js app → Restart; check Hostinger status page | Redeploy the previous bundle (doc 24 §6) |
| Admin login fails | "Forgot password"; another owner/admin resets your role | Supabase Auth settings (redirect URLs) |
| Checkout fails | Admin → Settings: COD enabled, a shipping zone active; try a quote | Logs (hPanel → runtime logs), database function errors |
| **Supabase paused** | Supabase dashboard → project `xvmmjkrkgznnakcobmww` → **Restore/Resume**; wait until it shows Healthy; open the home page and `/admin/login`; within 1 hour check that the keepalive counter moves again (doc 28) | If it will not resume: restore from backup into a new project (doc 23/34) and update the env |
| Database keys changed | — | New keys into the Hostinger env (full save), redeploy |
| Emails stop | Notifications → Send test; Resend dashboard → domain status | API key/DNS fixes |
| DNS fails | hPanel → DNS: records for `@`, `www`, `app` must point to `45.130.228.253`; WebSouls nameservers must be athena/apollo | Diagnosis across resolvers (doc 27) |
| Certificate expired | hPanel → SSL → reinstall/renew | — |
| Product images missing | Admin → product → Media shows which photos fail | Media tool `--verify` / `--rollback` (doc 32) |
| Deployment failed | Do nothing: the old bundle keeps serving; rerun the workflow | Read the job log, fix, re-release |
| Security incident | Change passwords; revoke `HOSTINGER_API_TOKEN` in hPanel; remove unknown staff | Rotate service key + cron secret (doc 35 §4); review audit log |
| Data restore needed | — | Restore into a **new** database, never over newer orders (doc 23 §5, doc 34 §2) |

Complex software needs maintenance: dependency and security updates, provider changes and Next.js upgrades
should be done by a qualified developer at least every few months.
