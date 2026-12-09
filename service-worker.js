self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {};
  }

  const title = typeof payload?.title === "string" ? payload.title.slice(0, 80) : "DSA Tracker";
  const options = {
    body: typeof payload?.body === "string" ? payload.body.slice(0, 240) : "All that matters is the next one.",
    icon: "/pwa-icon.svg",
    badge: "/pwa-icon.svg",
    tag: payload?.tag === "minimum-practice-test" ? "minimum-practice-test" : "minimum-practice-reminder",
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = new URL("/index.html", self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url === targetUrl && "focus" in client) return client.focus();
      }
      return self.clients.openWindow(targetUrl);
    }),
  );
});
