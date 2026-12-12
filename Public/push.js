import { requireSupabase } from "./supabase";

// Public key (safe to ship in the app). The matching private key lives only in the database.
const VAPID_PUBLIC_KEY = "BNPOgqHCqy44JAeWhmIBiAhEtCaS5R5vV4hD2IiJnkSmEigndpns_axpPs0qhLfK_exZwQ3_RDJKFCdaK8uvuHo";

const toKey = base64 => {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  return Uint8Array.from(raw, char => char.charCodeAt(0));
};

const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

// "unsupported" | "ios-install" | "blocked" | "on" | "off"
export async function pushStatus() {
  if (!pushSupported()) return isIos() && !isStandalone() ? "ios-install" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  if (Notification.permission !== "granted") return "off";
  try {
    const registration = await navigator.serviceWorker.ready;
    return (await registration.pushManager.getSubscription()) ? "on" : "off";
  } catch {
    return "off";
  }
}

async function save(subscription) {
  const json = subscription.toJSON();
  const { error } = await requireSupabase().rpc("save_push_subscription", {
    p_endpoint: json.endpoint,
    p_p256dh: json.keys?.p256dh || "",
    p_auth: json.keys?.auth || "",
    p_user_agent: navigator.userAgent.slice(0, 200)
  });
  if (error) throw new Error(error.message || "Could not save notification settings.");
}

export async function enablePush() {
  if (!pushSupported()) throw new Error("This browser doesn't support notifications.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notifications are blocked. Allow them in your browser's site settings, then try again.");
  const registration = await navigator.serviceWorker.ready;
  const subscription = (await registration.pushManager.getSubscription())
    || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(VAPID_PUBLIC_KEY) });
  await save(subscription);
}

export async function disablePush() {
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return;
  await requireSupabase().from("push_subscriptions").delete().eq("endpoint", subscription.endpoint);
  await subscription.unsubscribe();
}

// Keeps the saved subscription fresh for people who already allowed notifications.
export async function syncPush() {
  try {
    if (!pushSupported() || Notification.permission !== "granted") return;
    const registration = await navigator.serviceWorker.ready;
    const subscription = (await registration.pushManager.getSubscription())
      || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(VAPID_PUBLIC_KEY) });
    await save(subscription);
  } catch {
    // Best effort only.
  }
}
