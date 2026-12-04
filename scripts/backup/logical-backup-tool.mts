/**
 * Owner / developer tool for the daily encrypted logical backups (doc 34). Runs on any computer with Node 20+:
 *
 *   npx tsx scripts/backup/logical-backup-tool.mts keygen --out <dir>
 *       Creates backup-public.pem (goes into the hosting env as BACKUP_PUBLIC_KEY) and backup-private.pem, encrypted
 *       with a passphrase read from LH_BACKUP_PASSPHRASE. Keep the private key and passphrase OFF the server.
 *   npx tsx scripts/backup/logical-backup-tool.mts decrypt --key backup-private.pem --in lh-db-2026-12-03.lhbk --out data.json
 *   npx tsx scripts/backup/logical-backup-tool.mts to-sql --in data.json --out restore.sql
 *       SQL for psql against a NEW database built from supabase/migrations. It refuses to run where orders exist,
 *       so it can never overwrite newer genuine orders. Staff sign in again with "Forgot password".
 *   npx tsx scripts/backup/logical-backup-tool.mts export --pub backup-public.pem --out file.lhbk
 *       Same export the server runs, from this computer (uses NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY).
 */
import fs from "node:fs";
import path from "node:path";
import { generateKeyPairSync } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { decryptBackup, encryptBackup, exportLogical, toSql, type ExportClient, type LogicalBackup } from "../../src/lib/backup/logical-backup";

const [cmd, ...rest] = process.argv.slice(2);
const opt = (n: string) => (rest.includes(n) ? rest[rest.indexOf(n) + 1] : undefined);
const need = (n: string) => opt(n) ?? fail(`${n} is required`);
function fail(m: string): never {
  console.error(`backup-tool: ${m}`);
  process.exit(2);
}

if (path.basename(process.argv[1] || "") === "logical-backup-tool.mts") {
  if (cmd === "keygen") {
    const dir = need("--out");
    const pass = process.env.LH_BACKUP_PASSPHRASE || fail("set LH_BACKUP_PASSPHRASE (12+ characters)");
    if (pass.length < 12) fail("passphrase too short");
    const { publicKey, privateKey } = generateKeyPairSync("rsa", {
      modulusLength: 4096,
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem", cipher: "aes-256-cbc", passphrase: pass },
    });
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(`${dir}/backup-public.pem`, publicKey);
    fs.writeFileSync(`${dir}/backup-private.pem`, privateKey, { mode: 0o600 });
    console.log(`wrote ${dir}/backup-public.pem and ${dir}/backup-private.pem (BACKUP_PUBLIC_KEY = base64 of the public file:)`);
    console.log(Buffer.from(publicKey).toString("base64"));
  } else if (cmd === "decrypt") {
    const pem = fs.readFileSync(need("--key"), "utf8");
    const pass = process.env.LH_BACKUP_PASSPHRASE;
    const { createPrivateKey } = await import("node:crypto");
    const key = createPrivateKey({ key: pem, format: "pem", passphrase: pass }).export({ type: "pkcs8", format: "pem" }).toString();
    const plain = decryptBackup(fs.readFileSync(need("--in")), key);
    fs.writeFileSync(need("--out"), plain, { mode: 0o600 });
    const b = JSON.parse(plain.toString()) as LogicalBackup;
    console.log(JSON.stringify({ createdAt: b.createdAt, release: b.release, counts: b.counts }));
  } else if (cmd === "to-sql") {
    const b = JSON.parse(fs.readFileSync(need("--in"), "utf8")) as LogicalBackup;
    fs.writeFileSync(need("--out"), toSql(b), { mode: 0o600 });
    console.log(`wrote ${opt("--out")}`);
  } else if (cmd === "export") {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL || fail("NEXT_PUBLIC_SUPABASE_URL missing");
    const sb = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY || fail("SUPABASE_SERVICE_ROLE_KEY missing"), { auth: { persistSession: false } });
    const data = await exportLogical(sb as unknown as ExportClient);
    fs.writeFileSync(need("--out"), encryptBackup(Buffer.from(JSON.stringify(data)), fs.readFileSync(need("--pub"), "utf8")), { mode: 0o600 });
    console.log(JSON.stringify({ out: opt("--out"), counts: data.counts }));
  } else {
    fail("usage: keygen | decrypt | to-sql | export (see the header of this file)");
  }
}
