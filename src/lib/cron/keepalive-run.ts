import { keepaliveGapSeconds } from "./keepalive-label";

/**
 * Outcome of one keepalive attempt. Only `touched` is a success: the heartbeat row was written and the returned
 * counter proves it advanced. A read that still works while the touch fails is NOT a keepalive (it may not count
 * as qualifying activity and hides a broken RPC), so it is reported as a failure.
 */
export type KeepaliveOutcome =
  | "touched"
  | "touch_unverified"
  | "read_only_fallback"
  | "db_unreachable"
  | "missing_credentials";

type Row = { last_ping_at?: string | null; last_source?: string | null; ping_count?: number | null } | null;
type Touched = { ok?: boolean; last_ping_at?: string; ping_count?: number; source?: string } | null;

export type KeepaliveDeps = {
  readPrevious: () => Promise<Row>;
  touch: () => Promise<{ data: Touched; error: { message?: string } | null }>;
  fallbackRead: () => Promise<{ error: { message?: string } | null }>;
};

export type KeepaliveReport = {
  ok: boolean;
  outcome: KeepaliveOutcome;
  mode: "touch_keepalive" | "store_settings_read" | "none";
  verified: boolean;
  ping_count: number | null;
  last_ping_at: string | null;
  source: string | null;
  previous_ping_at: string | null;
  previous_source: string | null;
  previous_ping_count: number | null;
  gap_seconds: number | null;
  error: string | null;
};

export async function runKeepalive(deps: KeepaliveDeps, now: Date = new Date()): Promise<KeepaliveReport> {
  const base = {
    ping_count: null,
    last_ping_at: null,
    source: null,
    previous_ping_at: null,
    previous_source: null,
    previous_ping_count: null,
    gap_seconds: null,
  } as const;

  let prev: Row = null;
  try {
    prev = await deps.readPrevious();
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/SERVICE_ROLE_KEY|not configured/i.test(msg)) {
      return { ...base, ok: false, outcome: "missing_credentials", mode: "none", verified: false, error: msg };
    }
    prev = null; // the touch below still decides
  }
  const previous = {
    previous_ping_at: prev?.last_ping_at ?? null,
    previous_source: prev?.last_source ?? null,
    previous_ping_count: typeof prev?.ping_count === "number" ? prev.ping_count : null,
    gap_seconds: keepaliveGapSeconds(prev?.last_ping_at ?? undefined, now),
  };

  let touchError: string | null = null;
  try {
    const { data, error } = await deps.touch();
    if (!error && data) {
      const count = typeof data.ping_count === "number" ? data.ping_count : null;
      const advanced =
        count !== null &&
        !!data.last_ping_at &&
        (previous.previous_ping_count === null ? count >= 1 : count > previous.previous_ping_count);
      return {
        ...base,
        ...previous,
        ok: advanced,
        outcome: advanced ? "touched" : "touch_unverified",
        mode: "touch_keepalive",
        verified: advanced,
        ping_count: count,
        last_ping_at: data.last_ping_at ?? null,
        source: data.source ?? null,
        error: advanced ? null : "heartbeat_counter_did_not_advance",
      };
    }
    touchError = error?.message || "touch_returned_no_row";
  } catch (e) {
    touchError = e instanceof Error ? e.message : "touch_threw";
  }

  let readError: string | null = null;
  try {
    readError = (await deps.fallbackRead()).error?.message ?? null;
  } catch (e) {
    readError = e instanceof Error ? e.message : "read_threw";
  }
  return {
    ...base,
    ...previous,
    ok: false,
    outcome: readError ? "db_unreachable" : "read_only_fallback",
    mode: readError ? "none" : "store_settings_read",
    verified: false,
    error: readError ? `${readError} (touch: ${touchError})` : `touch_failed: ${touchError}`,
  };
}
