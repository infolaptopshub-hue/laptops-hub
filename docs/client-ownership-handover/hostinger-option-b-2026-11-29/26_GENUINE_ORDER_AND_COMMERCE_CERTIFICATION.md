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
