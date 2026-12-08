// Fake-database check of scheduled(): waits for the due time, pushes once, deletes the row. Run: node test-scheduled.mjs
import { webcrypto as c } from "node:crypto";
import assert from "node:assert";
globalThis.crypto ??= c;
const { default: w } = await import("./index.js");
const k = await c.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const env0 = { VAPID_PRIVATE_JWK: JSON.stringify(await c.subtle.exportKey("jwk", k.privateKey)), VAPID_SUBJECT: "https://example.com", VAPID_PUBLIC_KEY: "x" };
let rows = [{ endpoint: "https://push.test/a", at: Date.now() + 1500 }], deleted = [];
const stmt = (sql) => ({ bind: (...a) => ({
  run: async () => { if (sql.startsWith("DELETE FROM reminders WHERE endpoint = ? AND at")) { deleted.push(a); rows = rows.filter(r => !(r.endpoint === a[0] && r.at <= a[1])); } },
  all: async () => ({ results: rows.filter(r => r.at <= a[0]) }),
}) });
const sent = [];
globalThis.fetch = async (url) => { sent.push([url, Date.now()]); return { ok: true, status: 201 }; };
const t0 = Date.now();
await w.scheduled({}, { ...env0, DB: { prepare: stmt } });
assert.equal(sent.length, 1); assert.ok(sent[0][1] - t0 >= 1400, "waited for the due time"); assert.equal(rows.length, 0);
console.log("ok");
