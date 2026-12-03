/**
 * Daily encrypted logical backup of the store's business data (doc 34). Runs on the store's own hosting through
 * `/api/cron/backup`, so it needs neither the developer's workstation nor any new account.
 *
 * - Export: every business table (service role, paged, stable order) + Auth user identities (no password hashes:
 *   the Auth API never exposes them, so restored staff reset their password).
 * - Encryption: gzip, then AES-256-GCM with a random key wrapped by the owner's RSA public key (RSA-OAEP-SHA256).
 *   The server only holds the PUBLIC key: a copy of the hosting account cannot read a backup. The private key stays
 *   with the owner (password manager / offline).
 * - Retention: 14 daily, 8 weekly (Sundays), 6 monthly (1st) files.
 *
 * This complements, not replaces, the full `pg_dump` backup procedure (doc 23 §2): that one also carries schema,
 * roles, grants and platform tables; restore of a logical backup goes onto a database built from the migrations.
 */
import { constants, createCipheriv, createDecipheriv, createHash, publicEncrypt, privateDecrypt, randomBytes } from "crypto";
import path from "path";
import { gunzipSync, gzipSync } from "zlib";

/** FK-safe insertion order. `rate_limit_buckets` is deliberately excluded (ephemeral counters). */
export const BACKUP_TABLES: { table: string; order: string }[] = [
  { table: "shipping_zones", order: "id" },
  { table: "store_settings", order: "key" },
  { table: "discount_campaigns", order: "id" },
  { table: "products", order: "id" },
  { table: "product_variants", order: "id" },
  { table: "product_media", order: "id" },
  { table: "product_badges", order: "product_id" },
  { table: "product_reviews", order: "id" },
  { table: "collections", order: "id" },
  { table: "collection_products", order: "collection_id,product_id" },
  { table: "reels", order: "id" },
  { table: "reel_products", order: "reel_id,product_id" },
  { table: "articles", order: "id" },
  { table: "article_revisions", order: "id" },
  { table: "content_pages", order: "id" },
  { table: "content_page_revisions", order: "id" },
  { table: "content_slug_redirects", order: "from_slug" },
  { table: "faq_entries", order: "id" },
  { table: "store_testimonials", order: "id" },
  { table: "theme_templates", order: "id" },
  { table: "theme_versions", order: "id" },
  { table: "theme_publications", order: "template_key" },
  { table: "cms_media_assets", order: "id" },
  { table: "orders", order: "id" },
  { table: "order_items", order: "id" },
  { table: "order_addresses", order: "id" },
  { table: "order_events", order: "id" },
  { table: "fulfillments", order: "id" },
  { table: "cod_collections", order: "id" },
  { table: "cod_collection_adjustments", order: "id" },
  { table: "inventory_ledger", order: "id" },
  { table: "notification_outbox", order: "id" },
  { table: "admin_memberships", order: "id" },
  { table: "import_jobs", order: "id" },
  { table: "merchant_snapshots", order: "id" },
  { table: "audit_logs", order: "id" },
  { table: "contact_inquiries", order: "id" },
  { table: "system_keepalive", order: "id" },
];

type Row = Record<string, unknown>;
type PageResult = { data: Row[] | null; error: { message: string } | null };
/** The slice of the Supabase client the export needs (kept narrow so tests can fake it). */
export type ExportClient = {
  from(table: string): { select(cols: string): { order(col: string, o: { ascending: boolean }): unknown } };
  auth: { admin: { listUsers(p: { page: number; perPage: number }): Promise<{ data: { users: Row[] } | null; error: { message: string } | null }> } };
};

export type LogicalBackup = {
  format: "laptops-hub-logical-backup";
  version: 1;
  createdAt: string;
  release: string | null;
  counts: Record<string, number>;
  tables: Record<string, Row[]>;
  authUsers: Row[];
};

const PAGE = 1000;

export async function exportLogical(client: ExportClient, opts: { now?: Date; release?: string | null } = {}): Promise<LogicalBackup> {
  const tables: Record<string, Row[]> = {};
  const counts: Record<string, number> = {};
  for (const { table, order } of BACKUP_TABLES) {
    const rows: Row[] = [];
    for (let from = 0; ; from += PAGE) {
      let q = client.from(table).select("*") as unknown as { order(c: string, o: { ascending: boolean }): typeof q; range(a: number, b: number): Promise<PageResult> };
      for (const col of order.split(",")) q = q.order(col, { ascending: true });
      const { data, error } = await q.range(from, from + PAGE - 1);
      if (error) throw new Error(`${table}: ${error.message}`);
      rows.push(...(data || []));
      if (!data || data.length < PAGE) break;
    }
    tables[table] = rows;
    counts[table] = rows.length;
  }
  const authUsers: Row[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`auth users: ${error.message}`);
    const users = data?.users || [];
    for (const u of users) {
      authUsers.push({
        id: u.id, email: u.email ?? null, phone: u.phone ?? null, created_at: u.created_at ?? null,
        email_confirmed_at: u.email_confirmed_at ?? null, user_metadata: u.user_metadata ?? {}, app_metadata: u.app_metadata ?? {},
      });
    }
    if (users.length < 200) break;
  }
  counts["auth.users"] = authUsers.length;
  return { format: "laptops-hub-logical-backup", version: 1, createdAt: (opts.now || new Date()).toISOString(), release: opts.release ?? null, counts, tables, authUsers };
}

const MAGIC = "LHBK1\n";

/** gzip + AES-256-GCM; the AES key is wrapped with the RSA public key. Header line is JSON (no secrets). */
export function encryptBackup(plain: Buffer, publicKeyPem: string): Buffer {
  const key = randomBytes(32);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(gzipSync(plain, { level: 9 })), cipher.final()]);
  const wrapped = publicEncrypt({ key: publicKeyPem, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, key);
  const header = {
    alg: "RSA-OAEP-256+A256GCM+gzip",
    wrappedKey: wrapped.toString("base64"),
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    plainSha256: createHash("sha256").update(plain).digest("hex"),
  };
  return Buffer.concat([Buffer.from(MAGIC + JSON.stringify(header) + "\n"), body]);
}

/** Inverse of encryptBackup. Throws on a wrong key, tampering (GCM tag) or a checksum mismatch. */
export function decryptBackup(file: Buffer, privateKeyPem: string): Buffer {
  if (file.subarray(0, MAGIC.length).toString() !== MAGIC) throw new Error("not a Laptops HUB backup file");
  const nl = file.indexOf(10, MAGIC.length);
  const header = JSON.parse(file.subarray(MAGIC.length, nl).toString());
  const key = privateDecrypt({ key: privateKeyPem, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, Buffer.from(header.wrappedKey, "base64"));
  const d = createDecipheriv("aes-256-gcm", key, Buffer.from(header.iv, "base64"));
  d.setAuthTag(Buffer.from(header.tag, "base64"));
  const plain = gunzipSync(Buffer.concat([d.update(file.subarray(nl + 1)), d.final()]));
  if (createHash("sha256").update(plain).digest("hex") !== header.plainSha256) throw new Error("checksum mismatch");
  return plain;
}

/** Backup file name for a UTC day. */
export function backupName(d: Date): string {
  return `lh-db-${d.toISOString().slice(0, 10)}.lhbk`;
}

/** Which backup files to keep: newest 14 days, Sundays for 8 weeks, the 1st of the month for 6 months. */
export function retained(names: string[], today: Date): Set<string> {
  const keep = new Set<string>();
  const day = 86_400_000;
  const t0 = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  for (const n of names) {
    const m = /^lh-db-(\d{4})-(\d{2})-(\d{2})\.lhbk$/.exec(n);
    if (!m) {
      keep.add(n); // never delete anything that is not ours
      continue;
    }
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    const age = Math.round((t0 - t) / day);
    const dow = new Date(t).getUTCDay();
    if (age < 0 || age < 14 || (dow === 0 && age < 56) || (+m[3] === 1 && age < 186)) keep.add(n);
  }
  return keep;
}

/** Resolves a media mirror destination inside `root`, rejecting any path traversal segment. */
export function safeMediaDest(root: string, key: string): string {
  const base = path.resolve(root);
  const parts = key.split("/").filter((s) => s.length > 0);
  if (!parts.length || parts.some((s) => s === "." || s === ".." || s.includes("\\"))) {
    throw new Error(`unsafe media path: ${key}`);
  }
  const dest = path.resolve(base, ...parts);
  if (!dest.startsWith(base + path.sep)) throw new Error(`unsafe media path: ${key}`);
  return dest;
}

/** Reads BACKUP_DIR / BACKUP_PUBLIC_KEY. The directory must be absolute, outside the app and outside public_html. */
export function backupConfig(env: Record<string, string | undefined> = process.env, cwd = process.cwd()) {
  const dir = (env.BACKUP_DIR || "").trim();
  const raw = (env.BACKUP_PUBLIC_KEY || "").trim();
  if (!dir || !raw) return { ok: false as const, reason: "backup_not_configured" };
  if (!path.isAbsolute(dir)) return { ok: false as const, reason: "backup_dir_not_absolute" };
  const rel = path.relative(path.resolve(cwd), path.resolve(dir));
  if (!rel.startsWith("..") && !path.isAbsolute(rel)) return { ok: false as const, reason: "backup_dir_inside_app" };
  if (/public_html/i.test(dir)) return { ok: false as const, reason: "backup_dir_public" };
  const pem = raw.includes("BEGIN PUBLIC KEY") ? raw.replace(/\\n/g, "\n") : Buffer.from(raw, "base64").toString("utf8");
  if (/PRIVATE KEY/i.test(pem) || !pem.includes("BEGIN PUBLIC KEY")) return { ok: false as const, reason: "backup_key_invalid" };
  return { ok: true as const, dir, pem };
}

const Q = "$lhjson$";
function sqlLiteral(json: unknown): string {
  const s = JSON.stringify(json);
  if (s.includes(Q)) throw new Error("data contains the SQL quote marker");
  return `${Q}${s}${Q}::jsonb`;
}

/** Generates psql restore script with fail-closed disposable-DB and empty-store guards. */
export function toSql(b: LogicalBackup): string {
  if (b.format !== "laptops-hub-logical-backup" || b.version !== 1) throw new Error("unknown backup format");
  const out: string[] = [
    `-- Laptops HUB logical restore of backup taken ${b.createdAt}. Target: a NEW/disposable database built from supabase/migrations.`,
    `-- Before running, verify the target is disposable/new (NEVER hosted production) and run: SET lh.allow_logical_restore = 'yes';`,
    "\\set ON_ERROR_STOP on",
    "begin;",
    [
      "do $$ begin",
      "  if coalesce(current_setting('lh.allow_logical_restore', true), '') <> 'yes' then raise exception 'refusing restore: verify disposable/new target and run SET lh.allow_logical_restore = ''yes'' first'; end if;",
      "  if exists (select 1 from public.orders) then raise exception 'target already has orders: restore only into a new, empty database'; end if;",
      "  if exists (select 1 from public.products) then raise exception 'target already has products: restore only into a fresh disposable database'; end if;",
      "  if exists (select 1 from public.system_keepalive where ping_count > 0) then raise exception 'target has active keepalive history (ping_count > 0): refusing to overwrite an active database'; end if;",
      "end $$;",
    ].join("\n"),
    "set local session_replication_role = replica;",
    `insert into auth.users (instance_id, id, aud, role, email, phone, created_at, updated_at, email_confirmed_at, raw_user_meta_data, raw_app_meta_data, encrypted_password)
select '00000000-0000-0000-0000-000000000000', (u->>'id')::uuid, 'authenticated', 'authenticated', u->>'email', nullif(u->>'phone', ''),
  coalesce((u->>'created_at')::timestamptz, now()), now(), (u->>'email_confirmed_at')::timestamptz, coalesce(u->'user_metadata', '{}'), coalesce(u->'app_metadata', '{}'), ''
from jsonb_array_elements(${sqlLiteral(b.authUsers)}) u on conflict (id) do nothing;`,
    `truncate ${BACKUP_TABLES.map((t) => `public.${t.table}`).join(", ")};`,
  ];
  for (const { table } of BACKUP_TABLES) {
    const rows = b.tables[table];
    if (!rows) throw new Error(`backup has no table ${table}`);
    if (rows.length) out.push(`insert into public.${table} select * from jsonb_populate_recordset(null::public.${table}, ${sqlLiteral(rows)});`);
  }
  out.push("commit;");
  out.push(`select ${BACKUP_TABLES.map((t) => `(select count(*) from public.${t.table}) as ${t.table}`).join(", ")};`);
  return out.join("\n") + "\n";
}
