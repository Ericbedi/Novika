// AfriBuilder COD - Service Worker PWA & Offline Cache
const CACHE_NAME = "afribuilder-v1";
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(["/", "/manifest.webmanifest"]);
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request).catch(() => {
        return caches.match(event.request);
      })
    );
  }
});

self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : {};
  const title = data.title || "Nouvelle commande";
  const options = {
    body: data.body || "Nouvelle mise à jour sur votre boutique COD",
    icon: data.icon || "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    tag: data.tag || "novika-order",
    renotify: true,
    // Reste affichée à l'écran jusqu'à ce que la personne la touche (et non effacée au bout de quelques secondes)
    requireInteraction: true,
    silent: false,
    vibrate: [200, 100, 200, 100, 200],
    data: data.url || "/app",
  };
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, options),
      // Si l'application est ouverte, elle joue aussi le son de commande
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
        list.forEach((c) => c.postMessage({ type: "ORDER_PUSH" }));
      }),
    ])
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data || "/app";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) { c.navigate(url).catch(() => {}); return c.focus(); }
      }
      return self.clients.openWindow(url);
    })
  );
});

// Prompt 06-L : Vidage du cache du service worker pour les pages et données privées
self.addEventListener("message", (event) => {
  if (event.data && event.data.action === "CLEAR_PRIVATE_CACHE") {
    event.waitUntil(
      caches.keys().then((keys) => {
        return Promise.all(
          keys.map((key) => {
            return caches.open(key).then((cache) => {
              return cache.keys().then((requests) => {
                return Promise.all(
                  requests.map((req) => {
                    const url = new URL(req.url);
                    if (
                      url.pathname.startsWith("/app") ||
                      url.pathname.startsWith("/api") ||
                      url.pathname.startsWith("/demarrer") ||
                      url.pathname.startsWith("/platform-admin")
                    ) {
                      return cache.delete(req);
                    }
                    return Promise.resolve();
                  })
                );
              });
            });
          })
        );
      })
    );
  }
});

// Le navigateur renouvelle parfois l'abonnement push. Sans ce gestionnaire, l'ancien endpoint est refusé
// (410), supprimé côté serveur, et les alertes ne reviennent qu'à l'ouverture de l'application.
// Ici le service worker enregistre le nouvel abonnement en arrière-plan.
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      const oldEndpoint = event.oldSubscription && event.oldSubscription.endpoint;
      let subscription = event.newSubscription;
      if (!subscription) {
        const key = event.oldSubscription && event.oldSubscription.options && event.oldSubscription.options.applicationServerKey;
        if (!key) return;
        subscription = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      }
      if (!oldEndpoint) return;
      await fetch(self.location.origin + "/api/push/renew", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oldEndpoint, subscription: subscription.toJSON() }),
        credentials: "omit",
      });
    })()
  );
});
