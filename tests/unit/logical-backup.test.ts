import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { backupConfig, backupName, decryptBackup, encryptBackup, exportLogical, retained, safeMediaDest, toSql, BACKUP_TABLES, type ExportClient } from "../../src/lib/backup/logical-backup";

const { publicKey, privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
const other = generateKeyPairSync("rsa", { modulusLength: 2048, publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });

// Round trip; plaintext never appears in the file; wrong key and tampering fail.
const plain = Buffer.from(JSON.stringify({ customer: "Ali Raza", phone: "+923001234567", n: [1, 2, 3] }));
const file = encryptBackup(plain, publicKey);
assert.ok(!file.includes(Buffer.from("Ali Raza")));
assert.ok(!file.includes(Buffer.from("923001234567")));
assert.deepEqual(decryptBackup(file, privateKey), plain);
assert.throws(() => decryptBackup(file, other.privateKey));
const tampered = Buffer.from(file);
tampered[tampered.length - 5] ^= 0xff;
assert.throws(() => decryptBackup(tampered, privateKey));
assert.throws(() => decryptBackup(Buffer.from("hello"), privateKey), /not a Laptops HUB backup/);
// Each encryption uses a fresh key/IV.
assert.notDeepEqual(encryptBackup(plain, publicKey), encryptBackup(plain, publicKey));

// Names + retention: 14 daily, Sundays 8 weeks, 1st of month 6 months; foreign files kept.
assert.equal(backupName(new Date("2026-12-03T01:00:00Z")), "lh-db-2026-12-03.lhbk");
const today = new Date("2026-12-31T02:00:00Z");
const names: string[] = [];
for (let i = 0; i < 250; i++) names.push(backupName(new Date(today.getTime() - i * 86_400_000)));
names.push("notes.txt");
const keep = retained(names, today);
assert.ok(keep.has("lh-db-2026-12-31.lhbk") && keep.has("lh-db-2026-12-18.lhbk"));
assert.ok(!keep.has("lh-db-2026-12-16.lhbk")); // Wednesday, 15 days old
assert.ok(keep.has("lh-db-2026-11-08.lhbk")); // Sunday, < 8 weeks
assert.ok(!keep.has("lh-db-2026-10-25.lhbk")); // Sunday, > 8 weeks
assert.ok(keep.has("lh-db-2026-07-01.lhbk")); // 1st of month, < 6 months
assert.ok(!keep.has("lh-db-2026-05-01.lhbk"));
assert.ok(keep.has("notes.txt"));
assert.ok(keep.size < 40);

// Config: refuses missing, relative, in-app and public_html locations, and non-key values.
const b64 = Buffer.from(publicKey).toString("base64");
assert.equal(backupConfig({}, "/home/u/app").ok, false);
assert.equal((backupConfig({ BACKUP_DIR: "backups", BACKUP_PUBLIC_KEY: b64 }, "/home/u/app") as { reason: string }).reason, "backup_dir_not_absolute");
assert.equal((backupConfig({ BACKUP_DIR: "/home/u/app/backups", BACKUP_PUBLIC_KEY: b64 }, "/home/u/app") as { reason: string }).reason, "backup_dir_inside_app");
assert.equal((backupConfig({ BACKUP_DIR: "/home/u/public_html/b", BACKUP_PUBLIC_KEY: b64 }, "/home/u/app") as { reason: string }).reason, "backup_dir_public");
assert.equal((backupConfig({ BACKUP_DIR: "/home/u/lh-backups", BACKUP_PUBLIC_KEY: "bm90IGEga2V5" }, "/home/u/app") as { reason: string }).reason, "backup_key_invalid");
assert.equal((backupConfig({ BACKUP_DIR: "/home/u/lh-backups", BACKUP_PUBLIC_KEY: Buffer.from(privateKey).toString("base64") }, "/home/u/app") as { reason: string }).reason, "backup_key_invalid");
const ok = backupConfig({ BACKUP_DIR: "/home/u/lh-backups", BACKUP_PUBLIC_KEY: b64 }, "/home/u/app");
assert.ok(ok.ok && ok.pem.includes("BEGIN PUBLIC KEY"));

// Export pages through every table in a stable order and fails loudly on an error.
const calls: string[] = [];
const fake = (failOn?: string): ExportClient =>
  ({
    from(table: string) {
      const chain = {
        order(col: string) {
          calls.push(`${table}:${col}`);
          return chain;
        },
        async range(a: number) {
          if (table === failOn) return { data: null, error: { message: "boom" } };
          const total = table === "products" ? 1500 : 1;
          const n = Math.max(0, Math.min(1000, total - a));
          return { data: Array.from({ length: n }, (_, i) => ({ id: a + i })), error: null };
        },
      };
      return { select: () => chain };
    },
    auth: { admin: { listUsers: async () => ({ data: { users: [{ id: "u1", email: "o@example.com", encrypted_password: "x" }] }, error: null }) } },
  }) as unknown as ExportClient;
(async () => {
const out = await exportLogical(fake(), { now: new Date("2026-12-03T00:00:00Z") });
assert.equal(out.counts.products, 1500);
assert.equal(Object.keys(out.tables).length, BACKUP_TABLES.length);
assert.equal(out.authUsers.length, 1);
assert.equal((out.authUsers[0] as Record<string, unknown>).encrypted_password, undefined);
assert.ok(calls.includes("collection_products:collection_id") && calls.includes("collection_products:product_id"));
assert.ok(!Object.keys(out.tables).includes("rate_limit_buckets"));
await assert.rejects(exportLogical(fake("orders")), /orders: boom/);

// Media mirror path safety: rejects traversal outside root.
assert.ok(safeMediaDest("/home/u/lh-backups/media", "products/abc/original.jpg").endsWith("original.jpg"));
assert.throws(() => safeMediaDest("/home/u/lh-backups/media", "../../etc/passwd"), /unsafe media path/);
assert.throws(() => safeMediaDest("/home/u/lh-backups/media", "a\\..\\..\\b"), /unsafe media path/);

// Restore SQL fails closed without explicit session guard and on non-empty orders/products/keepalive.
const sql = toSql(out);
assert.match(sql, /current_setting\('lh\.allow_logical_restore', true\)/);
assert.match(sql, /exists \(select 1 from public\.orders\)/);
assert.match(sql, /exists \(select 1 from public\.products\)/);
assert.match(sql, /exists \(select 1 from public\.system_keepalive where ping_count > 0\)/);

console.log("logical-backup tests passed");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
