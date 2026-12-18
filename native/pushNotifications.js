import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";

let initialized = false;
const TOKEN_STORAGE_KEY = "coupfie-fcm-token";

/** Register native event handlers without showing a permission prompt. */
export async function initializeNativePushListeners() {
  if (!Capacitor.isNativePlatform() || initialized) return;
  initialized = true;

  if (Capacitor.getPlatform() === "android") {
    await PushNotifications.createChannel({
      id: "coupfie_calls",
      name: "Coupfie calls",
      description: "Incoming voice and video calls",
      importance: 5,
      visibility: 1,
      sound: "default",
      vibration: true
    }).catch(() => {});
  }

  await PushNotifications.addListener("registration", ({ value }) => {
    if (typeof value === "string" && value.length > 20) localStorage.setItem(TOKEN_STORAGE_KEY, value);
    window.dispatchEvent(new CustomEvent("coupfie:native-push-token", {
      detail: { token: value, platform: Capacitor.getPlatform() }
    }));
  });

  await PushNotifications.addListener("registrationError", error => {
    window.dispatchEvent(new CustomEvent("coupfie:native-push-error", {
      detail: { message: error?.error || "Push registration failed" }
    }));
  });

  await PushNotifications.addListener("pushNotificationReceived", notification => {
    window.dispatchEvent(new CustomEvent("coupfie:native-push-received", { detail: notification }));
  });

  await PushNotifications.addListener("pushNotificationActionPerformed", action => {
    const target = action.notification?.data?.url;
    if (typeof target === "string" && target.startsWith("/")) {
      window.dispatchEvent(new CustomEvent("coupfie:native-push-open", {
        detail: { url: target }
      }));
    }
  });
}

export async function requestNativePushPermission() {
  if (!Capacitor.isNativePlatform()) {
    throw new Error("Native push notifications are available in the Coupfie Android app.");
  }
  let permission = await PushNotifications.checkPermissions();
  if (permission.receive === "prompt") permission = await PushNotifications.requestPermissions();
  if (permission.receive !== "granted") throw new Error("Notification permission was not granted.");
  await PushNotifications.register();
}

export async function disableNativePushForAccount() {
  if (!Capacitor.isNativePlatform()) return;
  const { requireSupabase } = await import("../supabase");
  const token = localStorage.getItem(TOKEN_STORAGE_KEY) || "";
  if (!token) throw new Error("This device token is unavailable. Enable notifications again before disabling them.");
  const { error } = await requireSupabase().functions.invoke("fcm-device", {
    method: "DELETE",
    body: { token }
  });
  if (error) throw error;
  localStorage.removeItem(TOKEN_STORAGE_KEY);
}
