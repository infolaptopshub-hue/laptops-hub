#!/usr/bin/env node
/**
 * Rehost product photos from the Shopify CDN into the store's own Supabase Storage (bucket `cms-media`, prefix
 * `products/`). Doc 32 is the runbook. Idempotent and resumable: objects are content-addressed (sha256), rows already
 * moved are no longer Shopify URLs, and downloads are cached in the state directory.
 *
 *   node scripts/media/rehost-product-media.mjs --state <dir> [--apply] [--scope approved|all] [--limit N]
 *        [--confirm-production <ref>] [--include-code-presets]
 *   node scripts/media/rehost-product-media.mjs --state <dir> --verify [--confirm-production <ref>]
 *   node scripts/media/rehost-product-media.mjs --state <dir> --rollback <manifest.json> [--confirm-production <ref>]
 *
 * Env: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (never printed).
 * Without --apply nothing is uploaded or changed (dry run: download, validate, hash, plan).
 * Only the row's url + technical metadata change (origin 'rehosted', source_provider 'shopify', health, type, size).
 * id, product, variant, position, is_primary, alt, approval and rights_note are untouched, so order, primary image,
 * variant links, descriptions and rights status are preserved. The row update is conditional on the old URL still
 * being there (a concurrent merchant edit wins; the row is reported, not overwritten).
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import {
  BUCKET, MAX_BYTES, eligible, isAllowedRedirectTarget, isShopifySource, objectPaths, publicUrl, sha256, sniffImage, targetGuard,
} from "./rehost-lib.mjs";

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const APPLY = flag("--apply");
const SCOPE = opt("--scope", "approved");
const LIMIT = Number(opt("--limit", "0")) || Infinity;
const STATE = opt("--state");
const ROLLBACK = opt("--rollback");
const VERIFY = flag("--verify");
const FAIL_PATHS = (process.env.REHOST_FAIL_UPLOAD_MATCH || "").trim(); // test hook: simulate an upload failure

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
if (!STATE) die("--state <dir> is required (keep it outside Git)");
if (!URL_ || !KEY) die("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
let target;
try {
  target = targetGuard(URL_, opt("--confirm-production"));
} catch (e) {
  die(e.message);
}
const sb = createClient(URL_, KEY, { auth: { persistSession: false } });
const RUN = new Date().toISOString().replace(/[:.]/g, "-");
fs.mkdirSync(path.join(STATE, "cache"), { recursive: true });
const journalPath = path.join(STATE, "journal.jsonl");
const log = (ev) => fs.appendFileSync(journalPath, JSON.stringify({ at: new Date().toISOString(), run: RUN, ...ev }) + "\n");

function die(msg) {
  console.error(`rehost: ${msg}`);
  process.exit(2);
}

const ALLOWED_ORIGIN = new URL(URL_).origin;

async function readCappedBody(res, maxBytes) {
  const len = Number(res.headers.get("content-length") || "0");
  if (len > maxBytes) throw new Error(`too_large ${len}`);
  if (!res.body) return Buffer.alloc(0);
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new Error(`too_large ${total}`);
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, total);
}

async function fetchOnce(initialUrl) {
  let cur = initialUrl;
  for (let hop = 0; hop <= 3; hop++) {
    if (!isAllowedRedirectTarget(cur, ALLOWED_ORIGIN, !target.hosted)) {
      throw new Error(`blocked_url ${cur}`);
    }
    const r = await fetch(cur, { signal: AbortSignal.timeout(30000), redirect: "manual" });
    if (r.status >= 300 && r.status < 400) {
      await r.body?.cancel().catch(() => undefined);
      const loc = r.headers.get("location");
      if (!loc) throw new Error(`redirect_missing_location ${r.status}`);
      cur = new URL(loc, cur).toString();
      continue;
    }
    if (r.status === 404 || r.status === 410) {
      await r.body?.cancel().catch(() => undefined);
      return { status: r.status };
    }
    if (!r.ok) {
      await r.body?.cancel().catch(() => undefined);
      throw new Error(`HTTP ${r.status}`);
    }
    const buf = await readCappedBody(r, MAX_BYTES);
    return { status: r.status, buf, type: r.headers.get("content-type") || "" };
  }
  throw new Error("too_many_redirects");
}

async function fetchRetry(url, tries = 3) {
  let last;
  for (let i = 1; i <= tries; i++) {
    try {
      return await fetchOnce(url);
    } catch (e) {
      last = e;
      if (/^(blocked_url|too_large|too_many_redirects)/.test(String(e?.message || ""))) {
        return { status: 0, error: String(e.message) };
      }
      await new Promise((res) => setTimeout(res, 500 * i * i));
    }
  }
  return { status: 0, error: String(last?.message || last) };
}

/** Download (or reuse the cached copy keyed by URL), validate signature + decode, hash. */
async function obtain(url) {
  const urlKey = sha256(Buffer.from(url)).slice(0, 32);
  const cached = fs.readdirSync(path.join(STATE, "cache")).find((f) => f.startsWith(urlKey + "."));
  let buf;
  if (cached) buf = fs.readFileSync(path.join(STATE, "cache", cached));
  else {
    const r = await fetchRetry(url);
    if (!r.buf) return { ok: false, reason: r.status ? `http_${r.status}` : `network: ${r.error}` };
    buf = r.buf;
  }
  if (buf.length > MAX_BYTES) return { ok: false, reason: `too_large ${buf.length}` };
  const kind = sniffImage(buf);
  if (!kind) return { ok: false, reason: "not_an_allowed_image" };
  const sharp = (await import("sharp")).default;
  let meta;
  try {
    meta = await sharp(buf).metadata();
    await sharp(buf).stats(); // forces a full decode: a truncated/corrupt file fails here
  } catch (e) {
    return { ok: false, reason: `corrupt: ${String(e.message || e).slice(0, 80)}` };
  }
  if (!cached) fs.writeFileSync(path.join(STATE, "cache", `${urlKey}.${kind.ext}`), buf);
  return { ok: true, buf, kind, hash: sha256(buf), width: meta.width, height: meta.height, hasAlpha: !!meta.hasAlpha };
}

async function upload(p, body, contentType) {
  if (FAIL_PATHS && p.includes(FAIL_PATHS)) return { ok: false, reason: "simulated_upload_failure" };
  for (let i = 1; i <= 3; i++) {
    const { error } = await sb.storage.from(BUCKET).upload(p, body, { contentType, upsert: false, cacheControl: "31536000" });
    if (!error) return { ok: true, created: true };
    const msg = String(error.message || error);
    if (/exists|duplicate/i.test(msg)) return { ok: true, created: false };
    if (i === 3) return { ok: false, reason: `upload: ${msg.slice(0, 120)}` };
    await new Promise((res) => setTimeout(res, 800 * i));
  }
}

/** Re-read through the public URL: the original must hash identically; derivatives must be WebP. */
async function verifyObject(url, expectHash) {
  const r = await fetchRetry(url, 2);
  if (!r.buf) return `public_read_${r.status || r.error}`;
  if (expectHash) return sha256(r.buf) === expectHash ? null : "checksum_mismatch";
  return sniffImage(r.buf)?.mime === "image/webp" ? null : "derivative_not_webp";
}

async function storeAsset(a) {
  const sharp = (await import("sharp")).default;
  const paths = objectPaths(a.hash, a.kind.ext);
  const up = await upload(paths.original, a.buf, a.kind.mime);
  if (!up.ok) return { ok: false, reason: up.reason };
  for (const d of paths.derived) {
    const webp = await sharp(a.buf, { animated: a.kind.ext === "gif" })
      .resize({ width: d.width, withoutEnlargement: true })
      .webp({ quality: 82, alphaQuality: 100 })
      .toBuffer();
    const u = await upload(d.path, webp, "image/webp");
    if (!u.ok) return { ok: false, reason: u.reason };
  }
  const bad = (await verifyObject(publicUrl(URL_, paths.original), a.hash)) ||
    (await verifyObject(publicUrl(URL_, paths.derived[0].path)));
  if (bad) return { ok: false, reason: bad };
  return { ok: true, url: publicUrl(URL_, paths.original), created: up.created };
}

async function allRows() {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from("product_media")
      .select("id, product_id, variant_id, url, alt, position, is_primary, approval, origin, source_provider, health_status, content_type, width, height")
      .order("id").range(from, from + 999);
    if (error) die(`read product_media: ${error.message}`);
    out.push(...data);
    if (data.length < 1000) return out;
  }
}

function codePresetUrls() {
  const src = fs.readFileSync("src/lib/content/homepage-image-presets.ts", "utf8");
  return [...new Set(src.match(/https:\/\/cdn\.shopify\.com\/[^"'`\s]+/g) || [])];
}

async function migrate() {
  const rows = (await allRows()).filter((r) => eligible(r, SCOPE)).slice(0, LIMIT);
  const report = { mode: APPLY ? "apply" : "dry-run", scope: SCOPE, hosted: target.hosted, rows: rows.length, uniqueSources: 0, uniqueFiles: 0, bytes: 0, moved: 0, objectsCreated: 0, objectsReused: 0, skippedConcurrent: 0, failed: [] };
  const manifest = { run: RUN, bucket: BUCKET, supabase: target.hosted ? target.ref : "local", entries: [], codePresets: [] };
  const byUrl = new Map();
  for (const r of rows) (byUrl.get(r.url) || byUrl.set(r.url, []).get(r.url)).push(r);
  report.uniqueSources = byUrl.size;
  const hashes = new Map(); // hash -> stored result (dedupe across different source URLs)
  for (const [url, group] of byUrl) {
    const a = await obtain(url);
    if (!a.ok) {
      report.failed.push({ url, rows: group.length, reason: a.reason });
      log({ ev: "fail", url, reason: a.reason });
      continue;
    }
    if (!hashes.has(a.hash)) report.bytes += a.buf.length;
    if (!APPLY) {
      hashes.set(a.hash, { ok: true });
      continue;
    }
    let stored = hashes.get(a.hash);
    if (!stored) {
      stored = await storeAsset(a);
      hashes.set(a.hash, stored);
      if (stored.ok) stored.created ? report.objectsCreated++ : report.objectsReused++;
    }
    if (!stored.ok) {
      report.failed.push({ url, rows: group.length, reason: stored.reason });
      log({ ev: "fail", url, reason: stored.reason });
      continue;
    }
    for (const r of group) {
      const { data, error } = await sb.from("product_media").update({
        url: stored.url, origin: "rehosted", source_provider: "shopify", health_status: "ok",
        last_checked_at: new Date().toISOString(), content_type: a.kind.mime, width: a.width, height: a.height,
      }).eq("id", r.id).eq("url", url).select("id");
      if (error) {
        report.failed.push({ url, id: r.id, reason: `db: ${error.message}` });
        continue;
      }
      if (!data?.length) {
        report.skippedConcurrent++;
        log({ ev: "skip_changed", id: r.id, url });
        continue;
      }
      report.moved++;
      const entry = { id: r.id, product_id: r.product_id, old: { url, origin: r.origin, source_provider: r.source_provider, health_status: r.health_status, content_type: r.content_type, width: r.width, height: r.height }, new_url: stored.url, sha256: a.hash, bytes: a.buf.length };
      manifest.entries.push(entry);
      log({ ev: "moved", ...entry });
    }
  }
  report.uniqueFiles = hashes.size;
  if (flag("--include-code-presets")) {
    for (const url of codePresetUrls()) {
      const a = await obtain(url);
      if (!a.ok) {
        report.failed.push({ url, preset: true, reason: a.reason });
        continue;
      }
      const stored = APPLY ? (hashes.get(a.hash) || (await storeAsset(a))) : { ok: true };
      if (APPLY && stored.ok) hashes.set(a.hash, stored);
      manifest.codePresets.push({ old_url: url, new_url: stored.url || null, sha256: a.hash, ok: stored.ok, reason: stored.reason });
    }
  }
  report.codePresets = manifest.codePresets.length;
  if (APPLY && (manifest.entries.length || manifest.codePresets.length)) {
    const mf = path.join(STATE, `manifest-${RUN}.json`);
    fs.writeFileSync(mf, JSON.stringify(manifest, null, 1));
    // A copy beside the media, in the client's own storage (recoverable without this workstation).
    await sb.storage.from(BUCKET).upload(`products/_manifests/${RUN}.json`, Buffer.from(JSON.stringify(manifest)), { contentType: "application/json", upsert: false });
    report.manifest = mf;
  }
  console.log(JSON.stringify(report, null, 1));
  return report.failed.length ? 1 : 0;
}

/** Every rehosted row: 200 + allowed image signature; and no Shopify URL left in scope. */
async function verify() {
  const rows = await allRows();
  const rehosted = rows.filter((r) => r.origin === "rehosted");
  const failed = [];
  for (const r of rehosted) {
    const res = await fetchRetry(r.url, 2);
    if (!res.buf || !sniffImage(res.buf)) failed.push({ id: r.id, url: r.url, status: res.status });
  }
  const remaining = rows.filter((r) => isShopifySource(r.url)).length;
  const report = { rows: rows.length, rehosted: rehosted.length, rehostedFailing: failed.length, stillOnShopify: remaining, failed: failed.slice(0, 20) };
  console.log(JSON.stringify(report, null, 1));
  return failed.length ? 1 : 0;
}

/** Restores the old URL + metadata for every manifest row still pointing at the rehosted copy. Objects are kept. */
async function rollback() {
  const manifest = JSON.parse(fs.readFileSync(ROLLBACK, "utf8"));
  let restored = 0, skipped = 0;
  for (const e of manifest.entries) {
    if (!APPLY) {
      restored++;
      continue;
    }
    const { data, error } = await sb.from("product_media").update({ ...e.old, last_checked_at: new Date().toISOString() })
      .eq("id", e.id).eq("url", e.new_url).select("id");
    if (error || !data?.length) skipped++;
    else restored++;
    log({ ev: "rollback", id: e.id, ok: !error && !!data?.length });
  }
  console.log(JSON.stringify({ mode: APPLY ? "apply" : "dry-run", entries: manifest.entries.length, restored, skipped }, null, 1));
  return 0;
}

// exitCode, not process.exit(): exiting with fetch sockets still open aborts Node on Windows (libuv assertion).
process.exitCode = ROLLBACK ? await rollback() : VERIFY ? await verify() : await migrate();
