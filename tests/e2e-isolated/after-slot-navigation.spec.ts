/**
 * The `@after` slot (the homepage "Visit our store" map after the footer) across direct loads and client-side
 * navigation, on the ISOLATED stack. Added 2026-11-30 when the root `@after/[...rest]` catch-all was replaced by one
 * explicit empty page per storefront route (needed for the webpack build used on Hostinger). Read-only: page loads,
 * clicks and one staff sign-in; nothing is saved.
 *
 * Checks: the map is on the homepage (and the staff homepage preview) only, exactly once, after the single site
 * footer; it never lingers after a soft navigation; back/forward restore the right state; no 404s; the header stays
 * sticky; the preview stays staff-only.
 */
import { expect, test, type Page } from "@playwright/test";
import fs from "fs";
import { assertLocalOnly } from "../../scripts/lib/local-only.mjs";

const fx = JSON.parse(fs.readFileSync(".isolated/fixture.json", "utf8"));

test.beforeAll(async () => {
  await assertLocalOnly("@after slot navigation");
});

const maps = (page: Page) => page.locator('[data-testid="store-map"]').count();

/** One site footer, no 404 text, and the map (when expected) exactly once AFTER that footer. */
async function expectChrome(page: Page, mapExpected: boolean) {
  await expect(page.locator("body > footer")).toHaveCount(1);
  await expect(page.getByText(/page (could not be|not) found/i)).toHaveCount(0);
  await expect.poll(() => maps(page)).toBe(mapExpected ? 1 : 0);
  if (mapExpected) {
    const after = await page.evaluate(() => {
      const f = document.querySelector("body > footer")!;
      const m = document.querySelector('[data-testid="store-map"]')!;
      return !!(f.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(after, "map renders after the footer").toBe(true);
  }
}

/** Marks the document; a soft (client) navigation keeps the mark, a full reload loses it. */
const mark = (page: Page) => page.evaluate(() => ((window as unknown as { __soft: number }).__soft = 1));
const stillSoft = (page: Page) => page.evaluate(() => (window as unknown as { __soft?: number }).__soft === 1);

async function clickLink(page: Page, selector: string) {
  const href = await page.evaluate((sel) => {
    const a = document.querySelector(sel) as HTMLAnchorElement | null;
    if (!a) return null;
    a.click(); // Next <Link> handles the click event: client-side navigation
    return a.getAttribute("href");
  }, selector);
  expect(href, `link ${selector}`).toBeTruthy();
  return href!;
}

const HOME_LINK = 'a[aria-label="Laptops HUB home"]';
const COLLECTION_LINK = 'main a[href^="/collections/"]';
const PDP_LINK = 'main a[href^="/products/"]';

test.describe("direct loads", () => {
  for (const [path, map] of [
    ["/", true],
    ["/collections/all", false],
    ["/search?q=dell", false],
    ["/cart", false],
  ] as const) {
    test(`${path}: map ${map ? "once, after the footer" : "absent"}`, async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      await expectChrome(page, map);
    });
  }

  test("product page: no map", async ({ page }) => {
    await page.goto("/collections/all");
    const href = await page.locator(PDP_LINK).first().getAttribute("href");
    const res = await page.goto(href!);
    expect(res?.status()).toBe(200);
    await expectChrome(page, false);
  });

  test("an unknown URL is a 404 without the map", async ({ page }) => {
    const res = await page.goto("/no-such-page-qa");
    expect(res?.status()).toBe(404);
    await expect.poll(() => maps(page)).toBe(0);
  });

  test("homepage preview is staff-only (anonymous: 404, no map)", async ({ page }) => {
    const res = await page.goto("/preview/homepage?v=default");
    expect(res?.status()).toBe(404);
    await expect.poll(() => maps(page)).toBe(0);
  });

  test("admin pages build and load (the old root catch-all dropped them from webpack builds)", async ({ page }) => {
    const res = await page.goto("/admin/login");
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    await expect.poll(() => maps(page)).toBe(0);
  });
});

test.describe("client-side navigation", () => {
  test("home → collection → home → PDP → home: the map follows the route, never lingers", async ({ page }) => {
    await page.goto("/");
    await expectChrome(page, true);
    await mark(page);

    await clickLink(page, COLLECTION_LINK);
    await page.waitForURL(/\/collections\//);
    await expectChrome(page, false);

    await clickLink(page, HOME_LINK);
    await page.waitForURL((u) => u.pathname === "/");
    await expectChrome(page, true);

    await clickLink(page, PDP_LINK);
    await page.waitForURL(/\/products\//);
    await expectChrome(page, false);

    await clickLink(page, HOME_LINK);
    await page.waitForURL((u) => u.pathname === "/");
    await expectChrome(page, true);
    expect(await stillSoft(page), "all of the above were client-side navigations").toBe(true);
  });

  test("collection → home (start away from home)", async ({ page }) => {
    await page.goto("/collections/all");
    await expectChrome(page, false);
    await mark(page);
    await clickLink(page, HOME_LINK);
    await page.waitForURL((u) => u.pathname === "/");
    await expectChrome(page, true);
    expect(await stillSoft(page)).toBe(true);
  });

  test("phone: back and forward restore the right map state", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expectChrome(page, true);
    await clickLink(page, COLLECTION_LINK);
    await page.waitForURL(/\/collections\//);
    await expectChrome(page, false);
    await page.goBack();
    await page.waitForURL((u) => u.pathname === "/");
    await expectChrome(page, true);
    await page.goForward();
    await page.waitForURL(/\/collections\//);
    await expectChrome(page, false);
    await page.goBack();
    await clickLink(page, PDP_LINK);
    await page.waitForURL(/\/products\//);
    await expectChrome(page, false);
    await page.goBack();
    await page.waitForURL((u) => u.pathname === "/");
    await expectChrome(page, true);
  });

  test("header stays sticky at the top after scrolling, on home and on a collection", async ({ page }) => {
    for (const path of ["/", "/collections/all"]) {
      await page.goto(path);
      await page.mouse.wheel(0, 2500);
      await page.waitForTimeout(300);
      const h = await page.evaluate(() => {
        const el = document.querySelector("header") as HTMLElement;
        return { pos: getComputedStyle(el).position, top: el.getBoundingClientRect().top };
      });
      expect(["sticky", "fixed"], `${path} header position`).toContain(h.pos);
      expect(Math.abs(h.top), `${path} header top after scroll`).toBeLessThanOrEqual(60);
    }
  });
});

test.describe.serial("staff homepage preview", () => {
  test("preview ↔ homepage: the preview shows its own map once; leaving it leaves one map", async ({ page }) => {
    await page.goto("/admin/login");
    await page.getByLabel("Email").fill(fx.staff.owner.email);
    await page.getByLabel("Password").fill(fx.staff.owner.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/admin(\?|$|\/(?!login))/);

    // Normal homepage → preview (client-side, through Next's router).
    await page.goto("/");
    await expectChrome(page, true);
    await mark(page);
    const pushed = await page.evaluate(() => {
      const r = (window as unknown as { next?: { router?: { push: (h: string) => void } } }).next?.router;
      if (!r) return false;
      r.push("/preview/homepage?v=default");
      return true;
    });
    if (!pushed) await page.goto("/preview/homepage?v=default");
    await page.waitForURL(/\/preview\/homepage/);
    await expectChrome(page, true);

    // Preview → normal homepage.
    await clickLink(page, HOME_LINK);
    await page.waitForURL((u) => u.pathname === "/");
    await expectChrome(page, true);

    // Direct load of the preview as staff.
    const res = await page.goto("/preview/homepage?v=default");
    expect(res?.status()).toBe(200);
    await expectChrome(page, true);
    await page.context().clearCookies();
  });
});
