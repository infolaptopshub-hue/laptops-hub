import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { emailConfigured, sendEmail } from "@/lib/notify/send-email";
import { runKeepalive } from "@/lib/cron/keepalive-run";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function alertKeepaliveFailure(detail: string) {
  const to = process.env.STORE_NOTIFY_EMAIL;
  if (!emailConfigured() || !to) return { sent: false as const, reason: "notify_not_configured" };
  const day = new Date().toISOString().slice(0, 10);
  const result = await sendEmail({
    to,
    subject: `[Laptops HUB] Supabase keepalive failed (${day})`,
    text:
      "The Laptops HUB keepalive check could not write its database heartbeat.\n\n" +
      `Detail: ${detail.slice(0, 400)}\n\n` +
      "If the Supabase Free project is paused, resume it from the Supabase dashboard " +
      "(project xvmmjkrkgznnakcobmww), then verify home + /admin/login.\n" +
      "This alert is rate-limited to roughly one email per calendar day.",
    idempotencyKey: `keepalive-fail-${day}`,
  });
  return result.ok ? { sent: true as const, id: result.id } : { sent: false as const, reason: result.error };
}

/**
 * Lightweight genuine database activity for Supabase Free inactivity protection.
 * Requires Authorization: Bearer $CRON_SECRET (same as notification cron).
 * 200 only when the heartbeat row was written and its counter advanced (`outcome: "touched"`); every other outcome
 * (read-only fallback, unverified touch, unreachable database, missing credentials) is 503 so no monitor reports green.
 * Does NOT guarantee the project will never pause — only reduces inactivity risk.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "cron_disabled" }, { status: 503 });
  const given = Buffer.from(request.headers.get("authorization") || "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const source = (new URL(request.url).searchParams.get("source") || "cron").slice(0, 80);
  let sb: ReturnType<typeof createServiceClient> | null = null;
  const client = () => (sb ??= createServiceClient());

  const report = await runKeepalive({
    readPrevious: async () => {
      const { data } = await client()
        .from("system_keepalive")
        .select("last_ping_at, last_source, ping_count")
        .eq("id", 1)
        .maybeSingle();
      return data;
    },
    touch: async () => {
      const { data, error } = await client().rpc("touch_keepalive", { p_source: source });
      return { data, error };
    },
    fallbackRead: async () => {
      const { error } = await client().from("store_settings").select("key").limit(1);
      return { error };
    },
  });

  if (report.ok) return NextResponse.json(report, { headers: { "Cache-Control": "no-store" } });

  const alert = report.outcome === "missing_credentials" ? null : await alertKeepaliveFailure(`${report.outcome}: ${report.error}`);
  return NextResponse.json({ ...report, alert }, { status: 503, headers: { "Cache-Control": "no-store" } });
}
