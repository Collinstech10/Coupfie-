import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";

let initialized = false;

/**
 * Initializes native Android push listeners without prompting automatically.
 * Call requestNativePushPermission() only after the user enables notifications.
 */
export async function initializeNativePushListeners() {
  if (!Capacitor.isNativePlatform() || initialized) return;
  initialized = true;

  await PushNotifications.addListener("registration", ({ value }) => {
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
    window.dispatchEvent(new CustomEvent("coupfie:native-push-received", {
      detail: notification
    }));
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
  if (permission.receive === "prompt") {
    permission = await PushNotifications.requestPermissions();
  }

  if (permission.receive !== "granted") {
    throw new Error("Notification permission was not granted.");
  }

  await PushNotifications.register();
}
