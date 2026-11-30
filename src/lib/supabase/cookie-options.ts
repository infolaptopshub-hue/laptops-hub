/**
 * Auth-cookie attributes on top of @supabase/ssr's defaults (path "/", SameSite=Lax, 400-day max-age).
 *
 * `Secure` is added wherever the site is only ever served over HTTPS: self-hosted (Hostinger: `APP_DEPLOY_ENV` set)
 * and Vercel production/preview. Local and isolated test servers run on plain http://127.0.0.1, where a Secure
 * cookie would be dropped, so they keep the library default.
 *
 * `HttpOnly` stays off by design: staff sign in with the browser Supabase client (login form), which must read and
 * write the session cookie itself. Exposure is limited by SameSite=Lax, the CSRF origin check and the absence of
 * third-party scripts on admin pages (doc 11 §6.4 U6).
 */
export function serverAuthCookieOptions(env: Record<string, string | undefined> = process.env): { secure?: true } {
  const httpsOnly = Boolean(env.APP_DEPLOY_ENV) || env.VERCEL_ENV === "production" || env.VERCEL_ENV === "preview";
  return httpsOnly ? { secure: true } : {};
}

/** Browser side: Secure exactly when the page itself is HTTPS. */
export function browserAuthCookieOptions(protocol: string | undefined): { secure?: true } {
  return protocol === "https:" ? { secure: true } : {};
}
