# 09 — Notifications and reliability on Hostinger

## 1. How notifications work today (unchanged by Option B)

**The sequence:**
1. An order or contact message is saved, and a `notification_outbox` row is written **in the same request**.
2. The request finishes. `after()` then attempts delivery through Resend's REST API (no SDK, no SMTP).
3. If that attempt fails or never runs, the cron endpoint `/api/cron/notifications` claims pending or failed rows
   with `claim_notifications()` (atomic, with an attempts cap) and retries them. Each send carries a Resend
   idempotency key.
4. Rows that stop retrying show in **Admin → Unsent notifications**, with **Retry sending**.

**Isolated tests already covering this** (fake Resend on :4599):
- `tests/isolated/outbox-reliability.test.ts`: 13/13 (`docs/ISOLATED_TESTS.md`);
- the notifications e2e specs in the full suite.

## 2. What changes on Hostinger

| Aspect | Vercel | Hostinger | Effect |
|---|---|---|---|
| `after()` | runs after the response in the function | runs in the long-running Node process | same, unless the process restarts mid-attempt (deploy, idle stop) |
| Retry scheduler | Vercel Cron daily + GitHub every ~15 min (in practice hours apart) | **Hostinger cron every 30 min (primary)**; GitHub keepalive as monitor (doc 08) | worst-case staff alert delay is about 30 min instead of up to a day |
| Outbound HTTPS to `api.resend.com` | yes | yes (outgoing connections allowed; only inbound WebSockets and local ports are restricted) | **NOT TESTED** on Hostinger: staging has no Resend key on purpose |
| 120 s request limit | — | cron call processes at most 25 messages | fits |

## 3. Acceptance (status: NOT TESTED on Hostinger)

All of these use the isolated stack or the owner's own test, never a customer.

| # | Check | How | Status |
|---|---|---|---|
| 1 | Outbox written with the order, in one transaction | isolated suite (COD specs) | covered by the suite: doc 04 §5 |
| 2 | `after()` delivery on a Node server (not serverless) | isolated suite runs `next start`: the same model as Hostinger | covered: doc 04 §5 |
| 3 | Delivery when `after()` is lost | isolated `outbox-reliability` (claim + retry) | 13/13 (existing) |
| 4 | No duplicate email when two schedulers overlap | `claim_notifications()` atomic claim + idempotency key; isolated test | existing PASS |
| 5 | Resend reachable from Hostinger | after cut-over: **Settings → Notifications → Send test** to the staff mailbox | NOT TESTED |
| 6 | Cron on Hostinger delivers a deliberately delayed alert | owner sends a contact message during a planned restart; alert arrives within 30 min | NOT TESTED |
| 7 | Failure surfaces to staff | **Admin → Unsent notifications** after a forced failure (isolated) | existing PASS |

## 4. Rules

- No customer email is sent to test.
- The "Send test" button sends to the staff mailbox only.
- No production orders are created to test notifications. The first real order follows doc 37 (supervised).
