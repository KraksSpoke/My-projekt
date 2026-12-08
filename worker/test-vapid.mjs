// Checks that the signed token the worker makes is valid for the public key. Run: node test-vapid.mjs
import { webcrypto as c } from "node:crypto";
import assert from "node:assert";
globalThis.crypto ??= c;   // old Node has no global crypto; Workers always do
const { vapidJwt } = await import("./index.js");
const k = await c.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const env = { VAPID_PRIVATE_JWK: JSON.stringify(await c.subtle.exportKey("jwk", k.privateKey)), VAPID_SUBJECT: "https://example.com" };
const jwt = await vapidJwt(env, "https://web.push.apple.com");
const [h, b, s] = jwt.split(".");
assert.ok(await c.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, k.publicKey, Buffer.from(s, "base64url"), new TextEncoder().encode(h + "." + b)), "signature");
assert.equal(Buffer.from(s, "base64url").length, 64);
assert.equal(JSON.parse(Buffer.from(b, "base64url")).aud, "https://web.push.apple.com");
console.log("ok");

