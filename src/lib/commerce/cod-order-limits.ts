import { createHash } from "crypto";

/**
 * Abuse limits for the anonymous COD order endpoint. The endpoint takes no cookies, so cross-site request forgery
 * gains nothing; the real risk is a script flooding the store with fake orders (and staff alert emails).
 *
 * - Per phone: a genuine customer rarely places more than a few orders an hour from one number.
 * - Per IP: generous, because Pakistani mobile networks put many customers behind one shared (CGNAT) address.
 *
 * Both are environment-tunable (positive integers); invalid or missing values use the defaults.
 */
export const COD_LIMIT_WINDOW_MS = 60 * 60 * 1000;
export const COD_DEFAULT_PER_PHONE = 5;
export const COD_DEFAULT_PER_IP = 30;

function positiveInt(raw: string | undefined, fallback: number): number {
  if (!raw || !/^\d+$/.test(raw.trim())) return fallback;
  const n = Number(raw.trim());
  return n >= 1 ? n : fallback;
}

export function codOrderLimits(env: Record<string, string | undefined> = process.env): { perPhone: number; perIp: number } {
  return {
    perPhone: positiveInt(env.COD_ORDER_LIMIT_PER_PHONE_HOUR, COD_DEFAULT_PER_PHONE),
    perIp: positiveInt(env.COD_ORDER_LIMIT_PER_IP_HOUR, COD_DEFAULT_PER_IP),
  };
}

const h = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 32);

/** Rate-limit bucket keys. Hashed: no phone number or IP address is stored in the bucket table. */
export function codOrderLimitKeys(phoneNormalized: string, ip: string | null): { phone: string; ip: string | null } {
  return { phone: `cod:phone:${h(phoneNormalized)}`, ip: ip ? `cod:ip:${h(ip)}` : null };
}
