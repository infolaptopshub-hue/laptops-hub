# 27 — Domain, DNS and TLS certification (2026-11-30)

Status: **WEBSITE ON HOSTINGER — PASS. NAMESERVERS athena/apollo — PUBLISHED 2026-11-30 19:10 UTC; INCIDENT RECOVERED (§4a–4b), CLOSURE CHECKS IN PROGRESS.**

## 1. Where things are

| Item | Value | Verified |
|---|---|---|
| Registrar | WebSouls (client account, `laptopshub.pk`, renews 2028-03-07, auto-renew on) | WebSouls client area, 2026-11-30 |
| Nameservers saved at WebSouls | `aurora.dns-parking.com`, `nebula.dns-parking.com` (Hostinger), saved 14:16 UTC | "Changes Saved Successfully" |
| `.pk` registry (PKNIC) delegation | still `ns1/ns2.vercel-dns.com` at the last check | `nslookup -type=NS laptopshub.pk root-e.pknic.pk`, every 5 min since 14:18 UTC |
| Website IP (apex, www) | `45.130.228.253` (Hostinger) since the 13:49 UTC cut-over (doc 24 §7) | authoritative + 1.1.1.1, 8.8.8.8, 9.9.9.9 |
| CRM `app` / `www.app` | `45.130.228.253`, unchanged | same |
| TLS | Let's Encrypt, SAN `laptopshub.pk` + `www.laptopshub.pk`, valid to 2027-01-22 | `openssl s_client` |

Hostinger's nameservers answer **only after** the registry publishes the delegation (they REFUSE the zone until
then; checked against `aurora`/`nebula` for both `laptopshub.pk` and `app.laptopshub.pk`). So the switch could not be
pre-tested end to end. This is the provider's design, not a fault.

## 2. Zone parity (Hostinger zone prepared before the switch)

The Hostinger zone was rebuilt to match the live Vercel zone record for record (2026-11-30 14:11 UTC). Hostinger's
defaults that would have changed behaviour were removed: CDN aliases for `@`/`www`/`app` (the site is served
directly, as tested), Hostinger MX + SPF on the apex and `autodiscover`/`autoconfig` (the domain has **no** inbound
mail today; adding MX would have created new mail routing). Backups of both zones: `D:\LaptopsHub-Backups\dns\`.

| Record | Vercel zone (before) | Hostinger zone (now) |
|---|---|---|
| `@` A | 45.130.228.253 | 45.130.228.253 |
| `www` A | 45.130.228.253 | 45.130.228.253 |
| `app` A, `www.app` A (CRM) | 45.130.228.253 | 45.130.228.253 |
| `@` TXT Google Search Console | `google-site-verification=t9Jn…` | same |
| `send.send` MX (Resend bounce) | 10 feedback-smtp.ap-northeast-1.amazonses.com | same |
| `send.send` TXT SPF | `v=spf1 include:amazonses.com ~all` | same |
| `resend._domainkey.send` TXT DKIM | `p=MIGf…` (218 chars) | identical (byte-compared) |
| `rsend.send` CNAME | send.forge.rmta.net | same |
| `@` CAA | letsencrypt.org, sectigo.com, pki.goog | same |
| `@` MX, DMARC | none | none (unchanged on purpose) |
| `*` wildcard | Vercel ALIAS | not copied (no service uses it) |
| `ftp` A | — | 45.130.228.253 (Hostinger default, same server, harmless) |

DNSSEC: no DS record is published for `laptopshub.pk` (none at the Vercel zone either), so the move cannot create a
DNSSEC SERVFAIL. Re-check with `nslookup -type=DS laptopshub.pk 1.1.1.1` after publication.

## 3. Website behaviour (live, normal DNS, no forced resolution)

| Check | Result |
|---|---|
| `http://laptopshub.pk/x?y` → `https://laptopshub.pk/x?y` → `https://www.laptopshub.pk/x?y` | 301 then 308, path + query kept |
| HSTS | `max-age=63072000` |
| Robots / canonical | `index, follow`; canonical `https://www.laptopshub.pk` |
| Sitemap | 279 URLs |
| Staging host | `noindex` (temporary-host guard) |
| CRM | 200 throughout (checked every 5 minutes) |

## 4. To finish (engineering, once PKNIC publishes)

1. `nslookup -type=NS laptopshub.pk root-e.pknic.pk` shows `aurora`/`nebula`.
2. Within minutes Hostinger starts answering: query `aurora.dns-parking.com` directly for `laptopshub.pk`,
   `www`, `app`, `send.send` MX/TXT, DKIM, CAA, the Google TXT. All must equal §2.
3. Public resolvers, the site, the CRM, Resend domain status ("verified") and Search Console (Domain property still
   verified) — then record the time here and in doc 22.

If public lookups fail after publication (SERVFAIL/REFUSED for more than ~30 minutes): §5, option 2.

### 4a. Observed after publication (2026-11-30)

| UTC | Observation |
|---|---|
| 16:11 | `root-e.pknic.pk` returns `aurora`/`nebula`. `root-c.pknic.pk` still returns `ns1/ns2.vercel-dns.com` at 16:37 (registry servers not yet consistent) |
| 16:15–16:37 | `aurora`/`nebula` still answer **REFUSED** for `laptopshub.pk`, `www` and `app`; `ns1/ns2.dns-parking.com` answer NXDOMAIN. Re-saving the zone in hPanel changed nothing. hPanel shows the records but no different nameserver pair (Domains → External domains lists `laptopshub.pk` and `app.laptopshub.pk`) |
| 16:37 | Split resolution: Google (8.8.8.8) and OpenDNS still resolve `www` to `45.130.228.253` (they reach the Vercel delegation); Cloudflare 1.1.1.1 returns SERVFAIL (`EDE 22/23: 172.64.52.197 REFUSED`). Visitors whose resolver follows the new delegation cannot reach the site or the CRM until Hostinger activates the zone |

**Root cause (Hostinger support, 2026-11-30):** `aurora`/`nebula` is the pair of another domain on the same account
(`easequran.org`). Hostinger assigned `laptopshub.pk` the pair **`athena.dns-parking.com` / `apollo.dns-parking.com`**,
which hPanel does not display for an external domain. The zone itself was correct the whole time.

| UTC (PKT = UTC+5) | Action / evidence |
|---|---|
| 16:45 (21:45) | Pre-check, direct queries to `athena` and `apollo`: authoritative SOA (`athena…`, `dns.hostinger.com`, serial 2026113007), NS = athena/apollo; apex, `www`, `app`, `www.app`, `ftp` A = `45.130.228.253`; no AAAA; `send.send` MX + SPF, `rsend.send` CNAME, DKIM `resend._domainkey.send`, Google TXT, CAA present |
| 16:45 | DNSSEC: no DS for `laptopshub.pk` at `.pk` (Google and Cloudflare DoH: empty answer, `pk.` SOA authority). Nothing to remove |
| 16:47:18 (21:47:18) | WebSouls → laptopshub.pk → Nameservers: `athena.dns-parking.com`, `apollo.dns-parking.com` (aurora/nebula removed, NS3–5 empty) → "Changes Saved Successfully" |
| 16:47 | Registry not yet updated: root-c = Vercel, root-e/root-s = aurora/nebula. Resolvers: 8.8.8.8, 9.9.9.9 resolve; 1.1.1.1, OpenDNS fail |

The zone was not reset or edited for this fix, and the Vercel zone stays as the emergency rollback (§5 option 2).

### 4b. Recovery (2026-11-30)

| UTC (PKT) | Evidence |
|---|---|
| 18:47 | WebSouls still shows athena/apollo (saved value intact); registry unchanged |
| **19:10 (00:10 next day)** | `root-e` and `root-s` publish **athena/apollo** (2 h 23 min after the save); `root-c`/`root-x` still answer with the original Vercel delegation, which also works |
| 19:11 | Cloudflare 1.1.1.1, Google 8.8.8.8, Quad9 9.9.9.9: `www` and `app` → `45.130.228.253`. OpenDNS still serving its cached failure (negative-cache TTL) |
| 19:13 | Through Google DoH: NS athena/apollo; SOA `athena…/dns.hostinger.com` serial 2026113007; apex/`www`/`app`/`www.app` A `45.130.228.253`; **no AAAA**; CAA letsencrypt.org, sectigo.com, pki.goog; Google TXT; DKIM `resend._domainkey.send`; `send.send` MX + SPF; **no DS** |
| 19:13 | Resend API: `send.laptopshub.pk` **verified** (ap-northeast-1) |

Outage window for visitors whose resolver followed the new delegation: about 16:11–19:10 UTC (partial; resolvers that
reached the Vercel delegation kept working). No data, order or configuration was lost; keepalive kept running from
Hostinger (ping_count 121 → 125 between 16:40 and 17:10).

Remaining to close: OpenDNS cache expiry, `root-c`/`root-x` publishing athena/apollo, Search Console property still
verified (owner's Google account), and 7 days stable before the Vercel zone is retired (§5).

### 4c. Follow-up readings (2026-12-01)

| UTC | Evidence |
|---|---|
| 07:29 | All 6 PKNIC servers (root-c, -e, -s, -x, -c1, -c2) delegate to **athena/apollo**. Cloudflare, Google, Quad9 resolve apex, `www`, `app`, `www.app` → `45.130.228.253`. TCP/53 to athena and apollo answers. No DS. TLS (Let's Encrypt to 2027-01-22), HSTS, apex 308, canonical, sitemap 279 — PASS |
| 08:20 | Same public checks PASS (pages 0.7–2.0 s) |
| 08:25 | **OpenDNS still SERVFAIL for laptopshub.pk only** — DoH `doh.opendns.com` rcode 2 for apex/`www`/`app`, while `pknic.net.pk` resolves (rcode 0). So OpenDNS can reach .pk; it holds a bad state for this one name, most likely a lame-delegation entry cached during the wrong-pair period |

What engineering could not test: IPv6 to athena/apollo (this workstation has no IPv6) and UDP to OpenDNS (this
network drops it generally; DoH was used instead). No nameserver change is warranted: the delegation is correct and
consistent everywhere else.

**Owner / support actions (no change to DNS):** (1) submit `laptopshub.pk` at cachecheck.opendns.com ("Refresh
Cache"; it has a CAPTCHA, so engineering cannot); (2) if it persists after that, ask Hostinger support whether
athena/apollo answer OpenDNS (AS36692) over IPv4 and IPv6, quoting the DoH rcode 2 evidence. Convergence is
declared only when OpenDNS answers `45.130.228.253`.

**14:26 UTC readings — confirmed facts:** TCP/53 to athena (172.64.52.164) and apollo (172.64.53.7) answers rcode 0
→ `45.130.228.253`; apollo also answers over UDP for all 4 names. NS, CAA (`letsencrypt.org`, `sectigo.com`,
`pki.goog`) and the Google TXT are present. Both nameservers publish AAAA (athena `2606:4700:52::ac40:34a4`, apollo
`2606:4700:5a::ac40:3507`). Cloudflare, Google and Quad9 resolve all 4 names. No DS and no DNSKEY (DNSSEC off,
consistent). **OpenDNS DoH still rcode 2 (SERVFAIL) for all 4 names.**

**Suspected (not proven):** athena UDP timeouts and OpenDNS UDP timeouts seen from this workstation come from its
lossy UDP path; OpenDNS keeps a cached lame-delegation state from the wrong-pair period. IPv6 reachability of the
nameservers is not testable here. No nameserver change made or recommended.

**15:58–16:00 UTC recheck — confirmed:**
- athena and apollo answer over **both UDP and TCP** for all 4 names, with NS, CAA and TXT intact. The earlier athena
  UDP timeouts did not recur, which supports the "workstation UDP path" suspicion.
- Google and Quad9 resolve all 4 names; Cloudflare resolves them too (one transient timeout).
- Website checks:
  - `www` 200;
  - apex 308 → `https://www.laptopshub.pk/`;
  - CRM `app` 200 (not modified);
  - HSTS `max-age=63072000`;
  - Let's Encrypt certificate valid to 2027-01-22.

**OpenDNS, partly recovered:**
- OpenDNS UDP now answers this workstation, but with SERVFAIL.
- OpenDNS DoH: **8 of 24 queries returned the correct `45.130.228.253` (TTL 300)**, and 16 returned SERVFAIL.
- Within one minute, `laptopshub.pk` and `www` alternated between correct and SERVFAIL.
- So different OpenDNS resolvers in its anycast pool hold different states. Some have already refreshed. This
  matches the cached-lame-delegation explanation (suspected, not proven) and is expected to finish converging on its
  own. The owner's cachecheck refresh can speed it up.
- Still **no nameserver change**.
- The ask to Hostinger support (IPv6 reachability of athena/apollo from AS36692) stays open until OpenDNS answers
  consistently; engineering cannot test IPv6 from this workstation.

**Final closure readings (2026-12-02 01:34–01:42 UTC) — confirmed:**
- **Registry:** all 6 `.pk` servers (root-c, -e, -s, -x, -c1, -c2) delegate to athena/apollo. root-s answered on a
  TCP retry.
- **Authoritative:** athena and apollo answer apex, `www`, `app` and `www.app` → `45.130.228.253` over UDP and TCP;
  NS, CAA and the Google TXT are intact; both publish AAAA.
- **Public resolvers:** Cloudflare, Google and Quad9 resolve all 4 names.
- **OpenDNS DoH: 24/24 correct** for apex/`www`, and `app`/`www.app` correct. OpenDNS has converged; its UDP still
  times out from this workstation (local path, as before).
- **TLS:** `laptopshub.pk`/`www` Let's Encrypt to 2027-01-22; `app` to 2027-01-23.
- **Redirects:** http → https 301; apex → www 308; HSTS 2 years.
- **Resend:** domain `send.laptopshub.pk` **verified** (API); DKIM `resend._domainkey.send`, SPF and the
  feedback MX at `send.send` are present.
- **Records:** CAA `letsencrypt.org`, `sectigo.com`, `pki.goog`; no DS/DNSKEY (DNSSEC off, consistent); no DMARC
  record (optional, owner).

**DNS verdict: PASS (converged).** The Hostinger support ask is no longer needed for OpenDNS. IPv6 reachability
stays untested from here.

## 5. Rollback (new architecture)

1. **Hostinger is authoritative and the site must go back to Vercel:** in hPanel → Domains → laptopshub.pk →
   DNS, change `@` and `www` A to Vercel (`76.76.21.21`) — leave `app`, `www.app`, Resend and the TXT/CAA records
   alone. TTL 300 s. Vercel stays deployable until the window below ends; orders live in Supabase, so none are lost.
2. **Hostinger DNS itself misbehaves:** WebSouls → Domains → laptopshub.pk → Nameservers → `ns1.vercel-dns.com`,
   `ns2.vercel-dns.com`. The Vercel zone still holds every record (including the two Hostinger A records), so the
   site and CRM keep working. Registry publication delay applies again (hours for `.pk`).
3. Deleting the Vercel A records is **no longer** a rollback once Hostinger is authoritative.

Do not delete the Vercel DNS zone or project before 2026-12-14 and not before §4 has been stable for 7 days.
