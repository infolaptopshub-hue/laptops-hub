import { sumLinePricing, type DiscountCampaign } from "./pricing";

export type ServerQuoteTotals = {
  subtotalPaisa: number;
  merchandiseSavingsPaisa?: number;
  shippingPaisa: number;
  codFeePaisa: number;
  totalDuePaisa: number;
};

export type CheckoutSummary = {
  /** Items at list price (before the automatic campaign). */
  listPaisa: number;
  /** Automatic campaign savings on the items. */
  savingsPaisa: number;
  /** Items after the campaign: what the customer pays for the merchandise. */
  itemsPaisa: number;
  /** True until the server quote has answered: the figures are a browser estimate, not the final amount. */
  provisional: boolean;
};

/**
 * Item figures for the checkout summary. Before the server quote, the browser estimates with the same campaign
 * engine (`priceWithCampaign`) the quote and the order RPC use, so the customer sees the discounted price from
 * the start. Once the quote answers, its server-priced figures replace the estimate. Never used to price an order.
 */
export function checkoutItemSummary(
  lines: { unitPricePaisa: number; quantity: number }[],
  campaign: DiscountCampaign | null | undefined,
  quote: ServerQuoteTotals | null,
  now = new Date(),
): CheckoutSummary {
  if (quote) {
    const savings = Math.max(0, quote.merchandiseSavingsPaisa ?? 0);
    return { listPaisa: quote.subtotalPaisa + savings, savingsPaisa: savings, itemsPaisa: quote.subtotalPaisa, provisional: false };
  }
  const s = sumLinePricing(
    lines.map((l) => ({ listPaisa: l.unitPricePaisa, quantity: l.quantity })),
    campaign,
    now,
  );
  return { listPaisa: s.subtotalListPaisa, savingsPaisa: s.discountPaisa, itemsPaisa: s.subtotalSellingPaisa, provisional: true };
}
