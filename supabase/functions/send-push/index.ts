import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { importPKCS8, SignJWT } from "npm:jose@5.9.6";

let cachedGoogleToken: { value: string; expiresAt: number } | null = null;

async function getGoogleAccessToken() {
  if (cachedGoogleToken && cachedGoogleToken.expiresAt > Date.now() + 60_000) {
    return cachedGoogleToken.value;
  }

  const raw = Deno.env.get("FIREBASE_SERVICE_ACCOUNT");
  const projectId = Deno.env.get("FIREBASE_PROJECT_ID");
  if (!raw || !projectId) throw new Error("FCM server credentials are not configured");

  const account = JSON.parse(raw);
  if (!account.client_email || !account.private_key) {
    throw new Error("Firebase service account JSON is incomplete");
  }

  const key = await importPKCS8(String(account.private_key).replace(/\\n/g, "\n"), "RS256");
  const now = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({
    scope: "https://www.googleapis.com/auth/firebase.messaging",
  })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(account.client_email)
    .setSubject(account.client_email)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);

  const form = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion,
  });
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form,
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) {
    throw new Error("Google OAuth token exchange failed");
  }

  cachedGoogleToken = {
    value: data.access_token,
    expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000,
  };
  return cachedGoogleToken.value;
}

async function sendFcm(
  token: string,
  projectId: string,
  accessToken: string,
  title: string,
  body: string,
  url: string,
  ttlSeconds: number,
) {
  const response = await fetch(
    `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/messages:send`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: {
          token,
          notification: { title, body },
          data: { url, title, body, source: "coupfie" },
          android: {
            priority: "HIGH",
            ttl: `${ttlSeconds}s`,
            notification: {
              channel_id: "coupfie_calls",
              sound: "default",
              click_action: "FCM_PLUGIN_ACTIVITY",
            },
          },
        },
      }),
    },
  );
  const result = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, result };
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: cfg, error: configError } = await admin.from("push_config")
    .select("public_key, private_key, subject, webhook_secret").eq("id", 1).single();
  if (configError || !cfg || req.headers.get("x-webhook-secret") !== cfg.webhook_secret) {
    return new Response("forbidden", { status: 403 });
  }

  let record: Record<string, unknown>;
  try {
    const body = await req.json();
    record = body?.record;
    if (!record || typeof record !== "object") throw new Error("missing record");
  } catch {
    return Response.json({ error: "invalid payload" }, { status: 400 });
  }

  const eventType = String(record.__event_type ?? "message");
  const coupleId = String(record.couple_id ?? "");
  if (!coupleId) return Response.json({ sent: 0, reason: "missing couple" });

  let recipientIds: string[] = [];
  let title = "Coupfie";
  let body = "You have a new update.";
  let url = "/chat";
  let tag = `coupfie-${coupleId}`;

  if (eventType === "call") {
    const calleeId = String(record.callee_id ?? "");
    const callerId = String(record.caller_id ?? "");
    if (!calleeId || !callerId || record.status !== "ringing") return Response.json({ sent: 0, reason: "not a ringing call" });
    recipientIds = [calleeId];
    const { data: caller } = await admin.from("profiles").select("display_name").eq("id", callerId).maybeSingle();
    title = caller?.display_name || "Your partner";
    const audio = record.media_mode === "audio";
    body = `Incoming ${audio ? "voice" : "video"} call on Coupfie`;
    url = `/call?callId=${encodeURIComponent(String(record.id))}&media=${audio ? "audio" : "video"}`;
    tag = `call-${String(record.id)}`;
  } else if (eventType === "moment") {
    const requestedIds = Array.isArray(record.recipient_ids)
      ? record.recipient_ids.map(String).filter(Boolean)
      : [];
    if (requestedIds.length) {
      const { data: enabledMembers } = await admin.from("profiles")
        .select("id").in("id", requestedIds).eq("relationship_reminders_enabled", true);
      recipientIds = (enabledMembers || []).map(member => member.id);
    }
    title = String(record.title || "A Coupfie moment");
    body = String(record.body || "A special moment is coming up.");
    url = String(record.url || "/moments");
    tag = String(record.tag || `moment-${coupleId}`);
  } else {
    const { data: members } = await admin.from("profiles").select("id, display_name").eq("couple_id", coupleId);
    const senderId = String(record.sender_id ?? "");
    const sender = members?.find(m => m.id === senderId);
    recipientIds = (members ?? []).filter(m => m.id !== senderId).map(m => m.id);
    title = sender?.display_name || "Coupfie";
    const mediaType = String(record.media_type ?? "");
    const hasMedia = Boolean(record.media_path);
    const messageText = String(record.text ?? "").trim();
    body = hasMedia
      ? (mediaType.startsWith("video/") ? "Sent you a video" : "Sent you a photo") + (messageText ? `: ${messageText}` : "")
      : messageText || "Sent you a message";
    if (body.length > 140) body = body.slice(0, 137) + "...";
  }

  if (!recipientIds.length) return Response.json({ sent: 0, reason: "no recipient" });

  const [webResult, nativeResult] = await Promise.all([
    (async () => {
      const { data: subs, error } = await admin.from("push_subscriptions")
        .select("id, endpoint, p256dh, auth").in("user_id", recipientIds);
      if (error || !subs?.length) return { sent: 0, failed: 0, removed: 0 };
      webpush.setVapidDetails(cfg.subject, cfg.public_key, cfg.private_key);
      const payload = JSON.stringify({ title, body, url, tag, kind: eventType });
      const dead: string[] = [];
      const results = await Promise.all(subs.map(async sub => {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            payload,
            { TTL: eventType === "call" ? 45 : 3600, urgency: "high" },
          );
          return true;
        } catch (error) {
          const status = (error as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) dead.push(sub.id);
          return false;
        }
      }));
      if (dead.length) await admin.from("push_subscriptions").delete().in("id", dead);
      return {
        sent: results.filter(Boolean).length,
        failed: results.filter(ok => !ok).length,
        removed: dead.length,
      };
    })(),
    (async () => {
      const { data: devices, error } = await admin.from("fcm_device_tokens")
        .select("id, token").in("user_id", recipientIds);
      if (error || !devices?.length) return { sent: 0, failed: 0, removed: 0 };
      let accessToken: string;
      try {
        accessToken = await getGoogleAccessToken();
      } catch (error) {
        console.error("FCM auth failed:", error);
        return { sent: 0, failed: devices.length, removed: 0, error: "FCM credentials unavailable or invalid" };
      }
      const projectId = Deno.env.get("FIREBASE_PROJECT_ID")!;
      const ttl = eventType === "call" ? 45 : 3600;
      const results = await Promise.all(devices.map(async device => {
        const result = await sendFcm(device.token, projectId, accessToken, title, body, url, ttl);
        const errorCode = String(result.result?.error?.details?.[0]?.errorCode ?? result.result?.error?.status ?? "");
        if (!result.ok && ["UNREGISTERED"].includes(errorCode)) {
          await admin.from("fcm_device_tokens").delete().eq("id", device.id);
          return { ok: false, removed: true };
        }
        return { ok: result.ok, removed: false };
      }));
      return {
        sent: results.filter(result => result.ok).length,
        failed: results.filter(result => !result.ok).length,
        removed: results.filter(result => result.removed).length,
      };
    })(),
  ]);

  const sent = webResult.sent + nativeResult.sent;
  const failed = webResult.failed + nativeResult.failed;
  return Response.json({
    event: eventType,
    web: webResult,
    native: nativeResult,
    sent,
    failed,
    removed: webResult.removed + nativeResult.removed,
  }, { status: failed > 0 && sent === 0 ? 502 : 200 });
});
