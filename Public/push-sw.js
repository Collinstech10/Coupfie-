self.addEventListener("push", event => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }

  event.waitUntil((async () => {
    const url = data.url || "/chat";
    await self.registration.showNotification(data.title || "Coupfie", {
      body: data.body || "You have a new update.",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: data.tag || "coupfie-update",
      renotify: true,
      requireInteraction: data.kind === "call",
      vibrate: data.kind === "call" ? [250, 100, 250, 100, 250] : [120, 60, 120],
      data: { url, kind: data.kind || "message" },
      actions: data.kind === "call"
        ? [{ action: "open", title: "Answer" }, { action: "dismiss", title: "Dismiss" }]
        : [{ action: "open", title: "Open Coupfie" }]
    });
  })());
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  if (event.action === "dismiss") return;
  const target = new URL(
    (event.notification.data && event.notification.data.url) || "/chat",
    self.location.origin
  ).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if ("focus" in client) {
        await client.focus();
        if ("navigate" in client) await client.navigate(target);
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
