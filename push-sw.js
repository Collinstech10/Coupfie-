// Extra service-worker code for message notifications. Loaded by the generated sw.js.
self.addEventListener("push", event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data ? event.data.text() : "" }; }
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    // If Coupfie is already open and in front, the in-app chat shows the message.
    if (windows.some(client => client.visibilityState === "visible" && client.focused)) return;
    await self.registration.showNotification(data.title || "Coupfie", {
      body: data.body || "",
      icon: "/icon-192.png",
      tag: data.tag || "coupfie-message",
      renotify: true,
      silent: false,
      vibrate: data.kind === "call" ? [400, 150, 400, 150, 700] : [120, 60, 120],
      requireInteraction: data.kind === "call",
      data: { url: data.url || "/chat", kind: data.kind || "message" }
    });
  })());
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/chat";
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if ("focus" in client) {
        await client.focus();
        try { if (new URL(client.url).pathname !== url && "navigate" in client) await client.navigate(url); } catch {}
        return;
      }
    }
    await self.clients.openWindow(url);
  })());
});
