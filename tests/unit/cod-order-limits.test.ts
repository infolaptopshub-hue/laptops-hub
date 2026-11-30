import assert from "node:assert/strict";
import { codOrderLimitKeys, codOrderLimits, COD_DEFAULT_PER_IP, COD_DEFAULT_PER_PHONE } from "../../src/lib/commerce/cod-order-limits";

// Defaults when unset or invalid (never zero, never negative, never NaN: that would block every customer).
assert.deepEqual(codOrderLimits({}), { perPhone: COD_DEFAULT_PER_PHONE, perIp: COD_DEFAULT_PER_IP });
for (const bad of ["0", "-3", "abc", "", " ", "2.5", "1e3"]) {
  assert.deepEqual(codOrderLimits({ COD_ORDER_LIMIT_PER_PHONE_HOUR: bad, COD_ORDER_LIMIT_PER_IP_HOUR: bad }), {
    perPhone: COD_DEFAULT_PER_PHONE,
    perIp: COD_DEFAULT_PER_IP,
  });
}
assert.deepEqual(codOrderLimits({ COD_ORDER_LIMIT_PER_PHONE_HOUR: "2", COD_ORDER_LIMIT_PER_IP_HOUR: " 500 " }), { perPhone: 2, perIp: 500 });
// The per-IP cap stays generous by default (shared mobile addresses).
assert.ok(COD_DEFAULT_PER_IP >= 20 && COD_DEFAULT_PER_PHONE >= 3);

// Keys are hashed (no phone or IP in the bucket table), stable, and distinct per phone/IP.
const a = codOrderLimitKeys("923001234567", "203.0.113.7");
assert.match(a.phone, /^cod:phone:[0-9a-f]{32}$/);
assert.match(a.ip ?? "", /^cod:ip:[0-9a-f]{32}$/);
assert.ok(!a.phone.includes("923001234567") && !(a.ip ?? "").includes("203.0.113.7"));
assert.deepEqual(codOrderLimitKeys("923001234567", "203.0.113.7"), a);
assert.notEqual(codOrderLimitKeys("923001234568", "203.0.113.7").phone, a.phone);
assert.notEqual(codOrderLimitKeys("923001234567", "203.0.113.8").ip, a.ip);
// Unknown IP: only the phone limit applies.
assert.equal(codOrderLimitKeys("923001234567", null).ip, null);

console.log("cod-order-limits: all assertions passed");
