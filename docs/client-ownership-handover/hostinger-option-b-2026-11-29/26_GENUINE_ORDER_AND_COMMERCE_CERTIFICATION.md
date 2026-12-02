# 26 — Genuine production order and commerce certification

Status: **PREPARED — WAITING FOR THE OWNER.** Live commerce is **not certified** until one genuine order placed by
the owner (or a real customer the owner names) has passed every check in §3. A quote response or a test fixture does
not count.

## 1. Live commercial configuration (read from production, 2026-11-30 ~16:57 UTC)

| Setting | Value | Source |
|---|---|---|
| COD ordering | **enabled** (`store_settings.cod_checkout.enabled = true`, owner mandate 2026-11-18) | production DB, read-only |
| Discount | "Storewide 5% Off" — percent 5, scope storewide, **active** | `discount_campaigns` |
| Shipping zone | "All Over PK", active, delivery **Rs 360**, COD fee **Rs 50**, no free-delivery threshold | `shipping_zones` |
| Release | `57a5808` (`/api/health`) | Hostinger |

Server quote (`POST /api/checkout/quote`, Lahore/Punjab, Dell 5400 × 1): list Rs 49,000 → items **Rs 46,550**
(savings Rs 2,450) + delivery **Rs 360** + COD **Rs 50** = **Rs 46,960**. The checkout page shows the same figures
in the browser before submission (doc 25 §2).

## 2. Protections already proven (isolated stack, never production)

| Protection | Evidence |
|---|---|
| Server-authoritative pricing (client prices ignored) | isolated suite, COD integrity specs |
| Duplicate-submission protection (idempotency key) | isolated suite |
| Abuse limit: 5 orders / phone / hour, 30 / IP / hour → 429 + `Retry-After` | `tests/unit/cod-order-limits.test.ts`; local run 200, 200, 429; other phone 200 |
| Stock and availability gate | isolated suite, `test:inventory:orders` |
| Staff alert + recovery (outbox) | isolated suite, `notification-retry` |

## 3. The genuine order (owner)

Owner chooses: product and variant, the customer's real name, phone, address, and whether the order will be
fulfilled or cancelled afterwards (a cancellation is a normal merchant action on a real order, not a fake record).

| # | Check | How | Result |
|---|---|---|---|
| 1 | Correct product/variant, discount, Rs 360, Rs 50, final amount | checkout page before submit = admin order detail | NOT TESTED |
| 2 | Exactly one order | Admin → Orders; DB count +1 | NOT TESTED |
| 3 | Inventory behaviour | variant stock / ledger entry as configured | NOT TESTED |
| 4 | Customer confirmation page + order tracking | `/order/...`, `/track-order` with phone | NOT TESTED |
| 5 | Staff email (Resend) | inbox of the configured recipient; outbox row `sent` | NOT TESTED |
| 6 | Admin visibility and fulfilment workflow | status changes + COD collection record by the owner | NOT TESTED |
| 7 | Second click / reload does not create a second order | observe during the same session | NOT TESTED |

Engineering watches the database and logs during the order (read-only) and records the order number here and in
the ledger (private details stay out of this public repository).

## 4. First genuine order on Hostinger — verified read-only (2026-12-01)

A genuine COD order was placed on production at **15:43:38 UTC**. Engineering did not create, change or submit it.
Customer details, the order number and the tracking token are deliberately not recorded here (public repository).

| Check | Result |
|---|---|
| Exactly one order | **PASS**: 1 order created on 2026-12-01; no duplicate (one idempotency key, one `order_placed` event, one outbox row) |
| Items, products, variants | **PASS**: 2 lines, both active products, existing variants. Title, SKU and handle snapshots are stored on each line (historical record) |
| Prices and discount | **PASS**: list Rs 60,000 → Rs 57,000 and Rs 40,000 → Rs 38,000. "Storewide 5% Off" is recorded per line (`line_discount_paisa`, campaign id) and in the event meta (savings Rs 5,000) |
| Delivery and COD fee | **PASS**: delivery Rs 360 (once per order), COD fee Rs 50 |
| Cash due | **PASS**: Rs 95,000 + 360 + 50 = **Rs 95,410** (`total_due_paisa`); `amount_collected_paisa` 0; `payment_status` `unpaid_cod` |
| Inventory | **PASS (as configured)**: both variants are `untracked`, so no stock decrement and no ledger row is expected. The tracked-stock path is covered by the isolated suite (`p0-inventory-oversell`, owner acceptance steps 10–15) |
| Confirmation and tracking | **PASS**: the private confirmation page (tokenised link) returns 200 with `no-store` and `noindex`, and shows the order, both items and Rs 95,410 |
| Merchant dashboard | **PASS**: Admin → Orders lists the order as **New** with Rs 95,410 |
| Staff notification | **PASS**: outbox row `order_placed_cod`, `accepted` after 1 attempt. Resend reports **delivered** (from `orders@send.laptopshub.pk`, 1 staff recipient) |
| Customer email | Not sent: customer order emails are **Off** (owner decision, doc 31 §2) |
| Audit history | **PASS**: order event `order_placed` (placed, COD order created). Order status changes are recorded as order events when staff act |
| Re-verified 2026-12-02 01:30 UTC (after the migration) | Unchanged: status `placed`, `unpaid_cod`, list Rs 100,000 − Rs 5,000 = Rs 95,000 + 360 + 50 = Rs 95,410; 1 event; outbox `accepted`; Resend `delivered`; 2 orders in total. A live `/api/checkout/quote` for the same two variants returns exactly Rs 95,410 |
| Full order-desk workflow (simulated) | **PASS on the isolated stack**: owner acceptance steps 16–22 (confirm → pack → ship with carrier and tracking → out for delivery → delivered → record COD cash → accounting) in the clean run 22/22. This is simulated acceptance, not genuine fulfilment |
| Status transitions, delivery, cash | **NOT TESTED — owner**. Engineering does not confirm, ship, deliver or record cash on a real order. The owner processes it in Orders as it really happens (doc 36 steps 8–9); engineering then re-reads the events, `amount_collected_paisa` and the COD ledger |
