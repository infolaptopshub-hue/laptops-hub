import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { publicWriteBlockedResponse } from "@/lib/security/public-write-guard";
import { processOutbox, RETRIES_STOPPED } from "@/lib/notify/outbox";
import { createServiceClient } from "@/lib/supabase/server";
import { runNotificationsCron, type KeepaliveResult } from "@/lib/cron/notifications-run";
import { notificationsKeepaliveLabel } from "@/lib/cron/keepalive-label";
import { runKeepalive } from "@/lib/cron/keepalive-run";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function touchKeepaliveIndependent(label: string): Promise<KeepaliveResult> {
  let sb: ReturnType<typeof createServiceClient> | null = null;
  const client = () => (sb ??= createServiceClient());
  const r = await runKeepalive({
    readPrevious: async () =>
      (await client().from("system_keepalive").select("last_ping_at, last_source, ping_count").eq("id", 1).maybeSingle()).data,
    touch: async () => {
      const { data, error } = await client().rpc("touch_keepalive", { p_source: label });
      return { data, error };
    },
    fallbackRead: async () => ({ error: (await client().from("store_settings").select("key").limit(1)).error }),
  });
  // Only a verified heartbeat write is ok; a read-only fallback is reported as a failure (never a false green).
  return { ok: r.ok, mode: r.mode, outcome: r.outcome, ping_count: r.ping_count ?? undefined, error: r.error ?? undefined };
}

/**
 * Safety-net delivery of pending/failed notifications (Vercel Cron sends `Authorization: Bearer $CRON_SECRET`).
 * Keepalive runs independently of outbox processing so a notification failure cannot skip DB activity.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "cron_disabled" }, { status: 503 });
  const blocked = publicWriteBlockedResponse();
  if (blocked) return blocked;
  const given = Buffer.from(request.headers.get("authorization") || "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { status, body } = await runNotificationsCron({
    touchKeepalive: () => touchKeepaliveIndependent(notificationsKeepaliveLabel(request.url)),
    processOutbox: () => processOutbox({ limit: 25 }),
    countNeedsAttention: async () => {
      const sb = createServiceClient();
      const { count, error } = await sb
        .from("notification_outbox")
        .select("id", { count: "exact", head: true })
        .eq("status", "failed")
        .like("last_error", `%${RETRIES_STOPPED}`);
      if (error) throw new Error(`needs-attention count failed: ${error.message}`);
      return count ?? 0;
    },
  });

  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
