// Tickbox offline support.
// The app's own files load from the network first (so updates show at once) and fall back to the cache offline.
// Fonts and the Firebase library are cached once and reused. Sync traffic to Firebase is never touched here.
const CACHE = "tickbox-v4";
const FILES = ["./", "index.html", "firebase-config.js", "push-config.js","manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png"];
const CACHE_FIRST_HOSTS = ["www.gstatic.com", "fonts.googleapis.com", "fonts.gstatic.com", "cdn.jsdelivr.net"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// The push server sends an EMPTY push when a reminder is due. The texts were saved on this phone by the app (IndexedDB),
// so we find the due ones there and show them. Nothing readable ever passed through the server.
self.addEventListener("push", (e) => e.waitUntil((async () => {
  const db = await new Promise((ok, no) => {
    const r = indexedDB.open("tickbox-push", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => ok(r.result); r.onerror = no;
  });
  const store = (mode) => db.transaction("kv", mode).objectStore("kv");
  const items = await new Promise((ok) => { const g = store("readonly").get("due"); g.onsuccess = () => ok(g.result || []); g.onerror = () => ok([]); });
  const now = Date.now(), due = items.filter((i) => i.at <= now + 60000 && i.at > now - 600000);
  const opts = { icon: "icon-192.png", badge: "icon-192.png" };
  for (const i of due) await self.registration.showNotification(i.title, { ...opts, body: i.body, tag: i.tag });   // same tag as the app uses, so an open app doesn't double up
  if (due.length) { store("readwrite").put(items.filter((i) => !due.includes(i)), "due"); return; }
  // Nothing found. If the app is open it already showed the reminder; otherwise show a plain one (phones expect every push to be visible).
  const open = (await self.clients.matchAll({ type: "window" })).some((c) => c.visibilityState === "visible");
  if (!open) await self.registration.showNotification("Tickbox", { ...opts, tag: "tickbox-generic", body: (self.navigator.language || "").startsWith("da") ? "Du har en påmindelse" : "You have a reminder" });
})()));

// Tapping a reminder opens the app, or brings an open Tickbox window to the front
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) if ("focus" in c) return c.focus();
      return self.clients.openWindow(self.registration.scope);
    })
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);

  // The app's own files: network first, cache as fallback
  if (url.origin === self.location.origin) {
    e.respondWith(
      fetch(e.request)
        .then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return res; })
        .catch(() => caches.match(e.request).then((r) => r || (e.request.mode === "navigate" ? caches.match("index.html") : undefined)))
    );
    return;
  }

  // Fonts and the Firebase library: cache first
  if (CACHE_FIRST_HOSTS.includes(url.hostname)) {
    e.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const cached = await cache.match(e.request);
        if (cached) return cached;
        const res = await fetch(e.request);
        if (res.ok || res.type === "opaque") cache.put(e.request, res.clone());
        return res;
      })
    );
  }
  // Everything else (including Firebase sync) goes straight to the network
});
