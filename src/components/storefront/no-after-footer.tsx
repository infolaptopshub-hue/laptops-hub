/**
 * The `@after` slot (after the footer) for every non-home storefront route: nothing. It stops the homepage map from
 * lingering on client-side navigation.
 *
 * One explicit `@after/<route>/page.tsx` per storefront route re-exports this. A root catch-all
 * (`@after/[...rest]`) is not used: its base path is `/`, so Next attaches it to every URL, `/admin/*` included, and the
 * webpack build's strict route matching then drops every admin page (UnmatchedAppPagesError, Hostinger build
 * 2026-11-29). A new storefront route needs its own one-line `@after` file; `tests/unit/after-slot-coverage.test.ts`
 * fails until it has one.
 */
export default function NoAfterFooter() {
  return null;
}
