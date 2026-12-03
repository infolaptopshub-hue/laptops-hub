import { createHash, timingSafeEqual } from "crypto";
import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { emailConfigured, sendEmail } from "@/lib/notify/send-email";
import { backupConfig, backupName, encryptBackup, exportLogical, retained, safeMediaDest, type ExportClient } from "@/lib/backup/logical-backup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Daily encrypted business-data backup on the store's own hosting (doc 34). Called by the Hostinger cron with
 * `Authorization: Bearer $CRON_SECRET`.
 *
 * Needs BACKUP_DIR (absolute, outside the app directory, so it is never served) and BACKUP_PUBLIC_KEY (the owner's
 * RSA public key, PEM or base64 of the PEM). Without them: 503 `backup_not_configured`, nothing written.
 * `?media=1` also mirrors new Storage objects (public product photos, unencrypted) into BACKUP_DIR/media, within a
 * time budget; it resumes on the next call.
 * 200 only when the file was written, read back and its size checked. Failures alert the staff address once a day.
 */
const MEDIA_BUDGET_MS = 70_000;
const LOCK_STALE_MS = 15 * 60_000;

function acquireLock(dir: string): { acquired: true; lockPath: string } | { acquired: false } {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const lockPath = path.join(dir, "backup.lock");
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      fs.writeFileSync(lockPath, JSON.stringify({ at: new Date().toISOString(), pid: process.pid }), { flag: "wx", mode: 0o600 });
      return { acquired: true, lockPath };
    } catch (e) {
      if ((e as NodeJS.ErrnoException)?.code !== "EEXIST") throw e;
      try {
        const st = fs.statSync(lockPath);
        if (Date.now() - st.mtimeMs > LOCK_STALE_MS) {
          fs.rmSync(lockPath, { force: true });
          continue;
        }
      } catch {
        continue;
      }
      return { acquired: false };
    }
  }
  return { acquired: false };
}

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") || "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

async function alert(detail: string) {
  const to = process.env.STORE_NOTIFY_EMAIL;
  if (!emailConfigured() || !to) return;
  const day = new Date().toISOString().slice(0, 10);
  await sendEmail({
    to,
    subject: `[Laptops HUB] Daily backup failed (${day})`,
    text: `The daily Laptops HUB data backup did not complete.\n\nDetail: ${detail.slice(0, 400)}\n\nSee the backup guide (doc 34).`,
    idempotencyKey: `backup-fail-${day}`,
  }).catch(() => undefined);
}

async function mirrorMedia(sb: ReturnType<typeof createServiceClient>, dir: string, deadline: number) {
  const root = path.join(dir, "media");
  let copied = 0, present = 0, complete = true;
  const walk = async (prefix: string): Promise<boolean> => {
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await sb.storage.from("cms-media").list(prefix, { limit: 1000, offset, sortBy: { column: "name", order: "asc" } });
      if (error) throw new Error(`media list: ${error.message}`);
      for (const o of data || []) {
        if (Date.now() > deadline) return false;
        const key = prefix ? `${prefix}/${o.name}` : o.name;
        if (!o.id) {
          if (!(await walk(key))) return false; // a folder
          continue;
        }
        const dest = safeMediaDest(root, key);
        const expectedSize = Number(o.metadata?.size ?? -1);
        const remoteUpdatedMs = o.updated_at ? Date.parse(o.updated_at) : 0;
        if (fs.existsSync(dest)) {
          const st = fs.statSync(dest);
          if (st.size === expectedSize && (!remoteUpdatedMs || st.mtimeMs >= remoteUpdatedMs)) {
            present++;
            continue;
          }
        }
        const { data: blob, error: e } = await sb.storage.from("cms-media").download(key);
        if (e || !blob) throw new Error(`media download ${key}: ${e?.message}`);
        const buf = Buffer.from(await blob.arrayBuffer());
        if (expectedSize > 0 && buf.length !== expectedSize) {
          throw new Error(`media size mismatch ${key}: expected ${expectedSize}, got ${buf.length}`);
        }
        const hashMatch = /^products\/([0-9a-f]{64})\/original\.(?:jpg|png|webp|gif)$/i.exec(key);
        if (hashMatch && createHash("sha256").update(buf).digest("hex") !== hashMatch[1]) {
          throw new Error(`media sha256 mismatch ${key}`);
        }
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        const part = `${dest}.part`;
        try {
          fs.writeFileSync(part, buf);
          fs.renameSync(part, dest);
        } catch (err) {
          fs.rmSync(part, { force: true });
          throw err;
        }
        copied++;
      }
      if ((data || []).length < 1000) return true;
    }
  };
  complete = await walk("");
  return { copied, present, complete };
}

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ error: "cron_disabled" }, { status: 503 });
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const cfg = backupConfig();
  if (!cfg.ok) return NextResponse.json({ ok: false, error: cfg.reason }, { status: 503, headers: { "Cache-Control": "no-store" } });

  const lock = acquireLock(cfg.dir);
  if (!lock.acquired) {
    return NextResponse.json({ ok: false, error: "backup_in_progress" }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }

  const started = Date.now();
  let partPath: string | null = null;
  try {
    const sb = createServiceClient();
    const now = new Date();
    const data = await exportLogical(sb as unknown as ExportClient, { now, release: process.env.LH_RELEASE_COMMIT || null });
    const file = encryptBackup(Buffer.from(JSON.stringify(data)), cfg.pem);
    fs.mkdirSync(cfg.dir, { recursive: true, mode: 0o700 });
    const name = backupName(now);
    const dest = path.join(cfg.dir, name);
    partPath = `${dest}.part`;
    fs.writeFileSync(partPath, file, { mode: 0o600 });
    fs.renameSync(partPath, dest);
    partPath = null;
    if (fs.statSync(dest).size !== file.length) throw new Error("written size mismatch");

    const names = fs.readdirSync(cfg.dir).filter((n) => n.startsWith("lh-db-") && n.endsWith(".lhbk"));
    const keep = retained(names, now);
    const removed = names.filter((n) => !keep.has(n));
    for (const n of removed) fs.unlinkSync(path.join(cfg.dir, n));

    const media = new URL(request.url).searchParams.get("media") === "1" ? await mirrorMedia(sb, cfg.dir, started + MEDIA_BUDGET_MS) : null;
    const status = { ok: true, file: name, bytes: file.length, counts: data.counts, kept: keep.size, removed: removed.length, media, at: now.toISOString(), ms: Date.now() - started };
    fs.writeFileSync(path.join(cfg.dir, "last-backup.json"), JSON.stringify(status, null, 1), { mode: 0o600 });
    return NextResponse.json(status, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (partPath) fs.rmSync(partPath, { force: true });
    const detail = e instanceof Error ? e.message : String(e);
    await alert(detail);
    return NextResponse.json({ ok: false, error: "backup_failed", detail: detail.slice(0, 200) }, { status: 503, headers: { "Cache-Control": "no-store" } });
  } finally {
    fs.rmSync(lock.lockPath, { force: true });
  }
}
