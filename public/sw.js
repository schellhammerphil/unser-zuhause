const cache = "uz-" + BUILD;
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(cache)
      .then((c) => c.addAll(FILES))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("uz-") && k !== cache)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (
    u.origin === location.origin &&
    e.request.method === "GET" &&
    FILES.includes(u.pathname)
  )
    e.respondWith(caches.match(u.pathname).then((x) => x || fetch(e.request)));
});
self.addEventListener("push", (e) => {
  const payload = e.data?.json() || {};
  e.waitUntil(
    self.registration.showNotification("Unser Zuhause", {
      body: String(payload.message || "Neue Erinnerung"),
      icon: "/192.png",
      ...(typeof payload.tag === "string" ? { tag: payload.tag } : {}),
    }),
  );
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow("/"));
});
