import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const auth = req.headers.get("Authorization");
  if (!auth) return new Response("Unauthorized", { status: 401 });

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return new Response("Server configuration error", { status: 500 });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: expired, error } = await admin.from("secret_media")
    .select("id,object_path").lte("expires_at", new Date().toISOString()).limit(500);
  if (error) {
    console.error("Expired media lookup failed", error.message);
    return Response.json({ error: "Could not inspect expired media" }, { status: 500 });
  }
  if (!expired?.length) return Response.json({ deleted: 0 });

  let deleted = 0;
  for (const row of expired) {
    const { error: storageError } = await admin.storage.from("couple-secrets").remove([row.object_path]);
    if (storageError) {
      console.error("Storage deletion failed", row.id, storageError.message);
      continue;
    }
    const { error: rowError } = await admin.from("secret_media").delete().eq("id", row.id);
    if (rowError) {
      console.error("Metadata deletion failed", row.id, rowError.message);
      continue;
    }
    deleted++;
  }
  return Response.json({ deleted, scanned: expired.length });
});
