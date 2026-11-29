/**
 * Every storefront page has an explicit `@after` page (the slot after the footer), and there is no root catch-all in
 * the slot. A root `@after/[...rest]` attaches to every URL including `/admin/*`, and the webpack build's strict route
 * matching then drops all admin pages (Hostinger build, 2026-11-29). See src/components/storefront/no-after-footer.tsx.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve("src/app/(storefront)");
const slot = path.join(root, "@after");

function pages(dir: string, base = ""): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) {
      if (!base && e.name.startsWith("@")) continue; // other slots
      out.push(...pages(path.join(dir, e.name), rel));
    } else if (e.name === "page.tsx") out.push(base);
  }
  return out;
}

const routes = pages(root);
const slotPages = new Set(pages(slot));
assert.ok(routes.length > 10, "storefront pages found");
for (const r of routes) assert.ok(slotPages.has(r), `missing src/app/(storefront)/@after/${r || "."}/page.tsx`);
for (const r of slotPages) assert.ok(routes.includes(r), `@after/${r}/page.tsx has no storefront page`);
assert.ok(fs.existsSync(path.join(slot, "default.tsx")), "@after/default.tsx (full loads of unmatched URLs)");
assert.ok(
  !fs.readdirSync(slot).some((n) => /^\[\[?\.\.\./.test(n)),
  "no root catch-all in @after (it leaks onto /admin/* under strict route matching)",
);
console.log(`after-slot-coverage: ${routes.length} storefront routes covered`);
