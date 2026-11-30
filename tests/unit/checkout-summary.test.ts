import assert from "node:assert/strict";
import { checkoutItemSummary } from "../../src/lib/commerce/checkout-summary";
import type { DiscountCampaign } from "../../src/lib/commerce/pricing";

const storewide5: DiscountCampaign = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Storewide 5% Off",
  description: "",
  kind: "percent",
  value: 5,
  scope: "storewide",
  status: "active",
  startsAt: null,
  endsAt: null,
  announcement: "",
  showAnnouncement: false,
  codeRequired: false,
};

// Before the quote: the discounted estimate, labelled provisional (the production example: Rs 49,000 list).
const est = checkoutItemSummary([{ unitPricePaisa: 4_900_000, quantity: 1 }], storewide5, null);
assert.deepEqual(est, { listPaisa: 4_900_000, savingsPaisa: 245_000, itemsPaisa: 4_655_000, provisional: true });

// Quantity and several lines.
const multi = checkoutItemSummary(
  [
    { unitPricePaisa: 4_900_000, quantity: 2 },
    { unitPricePaisa: 1_000_000, quantity: 1 },
  ],
  storewide5,
  null,
);
assert.equal(multi.listPaisa, 10_800_000);
assert.equal(multi.itemsPaisa, 4_655_000 * 2 + 950_000);
assert.equal(multi.savingsPaisa, multi.listPaisa - multi.itemsPaisa);

// No campaign, a disabled campaign or a code-only campaign: no estimated discount.
assert.equal(checkoutItemSummary([{ unitPricePaisa: 4_900_000, quantity: 1 }], null, null).savingsPaisa, 0);
assert.equal(checkoutItemSummary([{ unitPricePaisa: 4_900_000, quantity: 1 }], { ...storewide5, status: "disabled" }, null).itemsPaisa, 4_900_000);
assert.equal(checkoutItemSummary([{ unitPricePaisa: 4_900_000, quantity: 1 }], { ...storewide5, codeRequired: true }, null).savingsPaisa, 0);

// Once the server quote answers, its figures win, even if the browser's campaign copy is stale (no double discount).
const q = checkoutItemSummary([{ unitPricePaisa: 4_900_000, quantity: 1 }], storewide5, {
  subtotalPaisa: 4_900_000,
  merchandiseSavingsPaisa: 0,
  shippingPaisa: 36_000,
  codFeePaisa: 5_000,
  totalDuePaisa: 4_941_000,
});
assert.deepEqual(q, { listPaisa: 4_900_000, savingsPaisa: 0, itemsPaisa: 4_900_000, provisional: false });
const q2 = checkoutItemSummary([], null, { subtotalPaisa: 4_655_000, merchandiseSavingsPaisa: 245_000, shippingPaisa: 36_000, codFeePaisa: 5_000, totalDuePaisa: 4_696_000 });
assert.deepEqual(q2, { listPaisa: 4_900_000, savingsPaisa: 245_000, itemsPaisa: 4_655_000, provisional: false });

// Empty cart.
assert.deepEqual(checkoutItemSummary([], storewide5, null), { listPaisa: 0, savingsPaisa: 0, itemsPaisa: 0, provisional: true });

console.log("checkout-summary: all assertions passed");
