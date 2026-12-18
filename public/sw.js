/* Korb – Service Worker: App-Shell-Cache, Offline-Start, Web-Push */
const CACHE = "korb-v3";
/** So lange wartet der Start aufs Netz, danach öffnet sich die gespeicherte App. */
const NAV_TIMEOUT_MS = 3500;
const SHELL = ["/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"];

const assetsIn = (html) => [...new Set(html.match(/\/_next\/static\/[^"'\s)\\]+/g) || [])];

/** Startseite und alle Dateien, die sie lädt, speichern – damit die App auch ohne Internet startet. */
async function storeApp(cache, res) {
  const html = await res.clone().text();
  // Erst die Dateien, dann die Seite: so passt die gespeicherte Seite immer zu ihren Dateien.
  await Promise.all(assetsIn(html).map((a) => cache.match(a).then((hit) => hit || cache.add(a)).catch(() => {})));
  await cache.put("/", res);
}

async function precacheApp(cache) {
  const res = await fetch("/", { cache: "no-store" });
  if (res.ok) await storeApp(cache, res);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => Promise.all([c.addAll(SHELL).catch(() => {}), precacheApp(c).catch(() => {})]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Nur eigene Dateien cachen – Supabase-Anfragen laufen immer live
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  // Seiten: zuerst Netzwerk. Ohne Netz – oder wenn es zu lange dauert – die gespeicherte App.
  if (req.mode === "navigate") {
    event.respondWith(navigate(event, req, url));
    return;
  }

  // Statische Assets (gehashte Dateinamen): Cache zuerst
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
            return res;
          }),
      ),
    );
  }
});

async function navigate(event, req, url) {
  const network = fetch(req).then((res) => {
    if (res.ok && url.pathname === "/") {
      const copy = res.clone();
      const store = caches.open(CACHE).then((c) => storeApp(c, copy)).catch(() => {});
      try {
        event.waitUntil(store);
      } catch {
        // Antwort kam schon aus dem Speicher – Speichern läuft trotzdem weiter
      }
    }
    return res;
  });
  const cached = await caches.match("/", { ignoreSearch: true });
  if (!cached) return network; // noch nie online gewesen: nur das Netz kann helfen
  const fallback = new Promise((resolve) => setTimeout(() => resolve(cached), NAV_TIMEOUT_MS));
  return Promise.race([network.catch(() => cached), fallback]);
}

self.addEventListener("push", (event) => {
  let data = { title: "Korb", body: "", tag: "korb", url: "/" };
  try {
    data = { ...data, ...event.data.json() };
  } catch {
    if (event.data) data.body = event.data.text();
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      tag: data.tag,
      renotify: true,
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      vibrate: [150, 80, 150],
      data: { url: data.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ("focus" in client) {
          client.navigate(target).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});
