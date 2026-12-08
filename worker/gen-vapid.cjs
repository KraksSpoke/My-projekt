// Makes the key pair that proves to the phone makers that the pushes come from you. Run once: node gen-vapid.js
const { subtle } = require("crypto").webcrypto;
const b64u = (b) => Buffer.from(b).toString("base64url");
(async () => {
  const k = await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  console.log("OFFENTLIG NØGLE (til wrangler.toml og push-config.js):\n" + b64u(await subtle.exportKey("raw", k.publicKey)));
  console.log("\nPRIVAT NØGLE (hemmelig! kun til: npx wrangler secret put VAPID_PRIVATE_JWK):\n" + JSON.stringify(await subtle.exportKey("jwk", k.privateKey)));
})();
