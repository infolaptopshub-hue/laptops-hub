import assert from "node:assert/strict";
import { browserAuthCookieOptions, serverAuthCookieOptions } from "../../src/lib/supabase/cookie-options";

// HTTPS-only deployments mark the auth cookies Secure.
assert.deepEqual(serverAuthCookieOptions({ APP_DEPLOY_ENV: "production" }), { secure: true });
assert.deepEqual(serverAuthCookieOptions({ APP_DEPLOY_ENV: "staging" }), { secure: true });
assert.deepEqual(serverAuthCookieOptions({ VERCEL_ENV: "production" }), { secure: true });
assert.deepEqual(serverAuthCookieOptions({ VERCEL_ENV: "preview" }), { secure: true });
// Local / isolated http servers keep the library default (a Secure cookie would be dropped on http).
assert.deepEqual(serverAuthCookieOptions({}), {});
assert.deepEqual(serverAuthCookieOptions({ VERCEL_ENV: "development" }), {});
// Browser: follows the page's own protocol.
assert.deepEqual(browserAuthCookieOptions("https:"), { secure: true });
assert.deepEqual(browserAuthCookieOptions("http:"), {});
assert.deepEqual(browserAuthCookieOptions(undefined), {});
console.log("auth-cookie-options: ok");
