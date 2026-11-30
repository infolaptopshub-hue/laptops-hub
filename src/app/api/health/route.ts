import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Release = { commit: string | null; packagedAt: string | null };

let cached: Release | null = null;

/** The release identity written by scripts/hostinger/package-standalone.mjs (absent on dev/Vercel builds). */
function release(): Release {
  if (cached) return cached;
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(process.cwd(), "RELEASE.json"), "utf8")) as Partial<Release>;
    const commit = typeof raw.commit === "string" && /^[0-9a-f]{7,40}$/.test(raw.commit) ? raw.commit : null;
    const packagedAt = typeof raw.packagedAt === "string" ? raw.packagedAt.slice(0, 40) : null;
    cached = { commit, packagedAt };
  } catch {
    cached = { commit: null, packagedAt: null };
  }
  return cached;
}

/**
 * Public liveness + release identity for deploy verification and monitoring. No database call, no secrets:
 * the commit is public (public repository). Never cached by browsers or proxies.
 */
export function GET() {
  return NextResponse.json({ ok: true, ...release() }, { headers: { "Cache-Control": "no-store" } });
}
