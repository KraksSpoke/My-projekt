// Tickbox push worker (Cloudflare, free plan).
// It knows ONLY when a phone has reminders due, never what they say. Once a minute it sends an empty Web Push to
// phones with a due time; the app's service worker then finds the text on the phone itself and shows it.
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST, OPTIONS" };
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export async function vapidJwt(env, aud) {
  const key = await crypto.subtle.importKey("jwk", JSON.parse(env.VAPID_PRIVATE_JWK), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const head = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(head + "." + body));
  return head + "." + body + "." + b64u(sig);   // WebCrypto already returns the raw r||s signature JWT wants
}

const push = async (env, endpoint) => fetch(endpoint, {
  method: "POST",
  headers: { Authorization: `vapid t=${await vapidJwt(env, new URL(endpoint).origin)}, k=${env.VAPID_PUBLIC_KEY}`, TTL: "3600", Urgency: "high" },
});

export default {
  // The app tells us a phone's full list of upcoming reminder times (replaces the old list).
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (req.method !== "POST" || new URL(req.url).pathname !== "/sync") return new Response("not found", { status: 404, headers: CORS });
    let b; try { b = await req.json(); } catch { return new Response("bad json", { status: 400, headers: CORS }); }
    const endpoint = b && b.sub && b.sub.endpoint, times = b && b.times;
    if (typeof endpoint !== "string" || endpoint.length > 1000 || !endpoint.startsWith("https://") || !Array.isArray(times) || times.length > 200 || !times.every(Number.isFinite))
      return new Response("bad input", { status: 400, headers: CORS });
    await env.DB.batch([
      env.DB.prepare("DELETE FROM reminders WHERE endpoint = ?").bind(endpoint),
      ...times.map((at) => env.DB.prepare("INSERT INTO reminders (endpoint, at) VALUES (?, ?)").bind(endpoint, Math.floor(at))),
    ]);
    return new Response("ok", { headers: CORS });
  },

  // Wakes every minute (the fastest Cloudflare allows), then waits for the exact second of each reminder due in the next minute.
  async scheduled(_e, env) {
    const now = Date.now();
    await env.DB.prepare("DELETE FROM reminders WHERE at < ?").bind(now - 24 * 3600e3).run();   // too old to matter
    const { results } = await env.DB.prepare("SELECT endpoint, at FROM reminders WHERE at <= ? ORDER BY at LIMIT 40").bind(now + 60000).all();   // 40: the free plan allows ~50 outgoing requests per run
    for (const { endpoint, at } of results) {
      const wait = at - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));   // waiting costs no CPU time
      let res; try { res = await push(env, endpoint); } catch { continue; }   // try again next minute
      if (res.status === 404 || res.status === 410) await env.DB.prepare("DELETE FROM reminders WHERE endpoint = ?").bind(endpoint).run();   // phone unsubscribed
      else if (res.ok) await env.DB.prepare("DELETE FROM reminders WHERE endpoint = ? AND at <= ?").bind(endpoint, at).run();
    }
  },
};
