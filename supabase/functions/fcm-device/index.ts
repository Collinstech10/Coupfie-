import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, DELETE, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!["POST", "DELETE"].includes(req.method)) {
    return Response.json({ error: "Method not allowed" }, { status: 405, headers: cors });
  }

  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return Response.json({ error: "Authentication required" }, { status: 401, headers: cors });
  }

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) {
    return Response.json({ error: "Server configuration unavailable" }, { status: 500, headers: cors });
  }

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: "Invalid session" }, { status: 401, headers: cors });
  }

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (req.method === "DELETE") {
    let token = "";
    try { token = String((await req.json()).token ?? "").trim(); } catch { /* invalid body */ }
    if (token.length < 20 || token.length > 4096) {
      return Response.json({ error: "A valid device token is required" }, { status: 400, headers: cors });
    }
    const query = admin.from("fcm_device_tokens").delete().eq("user_id", user.id).eq("token", token);
    const { error } = await query;
    if (error) return Response.json({ error: "Could not remove device token" }, { status: 500, headers: cors });
    return Response.json({ ok: true }, { headers: cors });
  }

  let payload: Record<string, unknown>;
  try { payload = await req.json(); } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400, headers: cors });
  }
  const token = typeof payload.token === "string" ? payload.token.trim() : "";
  const platform = payload.platform === "ios" ? "ios" : payload.platform === "android" ? "android" : "";
  if (token.length < 20 || token.length > 4096 || !platform) {
    return Response.json({ error: "Valid token and platform are required" }, { status: 400, headers: cors });
  }

  const { data: profile } = await admin.from("profiles").select("couple_id").eq("id", user.id).maybeSingle();
  const now = new Date().toISOString();
  const { error } = await admin.from("fcm_device_tokens").upsert({
    user_id: user.id,
    couple_id: profile?.couple_id ?? null,
    token,
    platform,
    updated_at: now,
    last_seen_at: now,
  }, { onConflict: "token" });

  if (error) return Response.json({ error: "Could not register this device" }, { status: 500, headers: cors });
  return Response.json({ ok: true }, { headers: cors });
});
