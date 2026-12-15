import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.collinstech.coupfie",
  appName: "Coupfie",
  webDir: "dist",
  bundledWebRuntime: false,
  android: {
    allowMixedContent: false,
    useLegacyBridge: true
  },
  plugins: {
    PushNotifications: {
      presentationOptions: ["badge", "sound", "alert"]
    },
    CapacitorHttp: { enabled: true }
  }
};

export default config;
