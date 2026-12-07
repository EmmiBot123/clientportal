self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { notification: { title: "TraceSync", body: event.data.text() } };
  }

  const notif = payload.notification || {};
  const data = payload.data || {};
  const isCall = data.type === "incoming_call";
  const title = notif.title || data.title || (isCall ? "Incoming Call" : "TraceSync");
  const body = notif.body || data.body || "";

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: isCall ? `call-${data.projectId || "live"}` : `notif-${data.projectId || "general"}`,
      renotify: isCall,
      requireInteraction: isCall,
      data,
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      if (clients.length > 0) {
        return clients[0].focus();
      }
      return self.clients.openWindow("/");
    })
  );
});
