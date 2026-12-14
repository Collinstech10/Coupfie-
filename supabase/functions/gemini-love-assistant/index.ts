import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  const apiKey = Deno.env.get("GEMINI_API_KEY");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!apiKey) return reply({ error: "Gemini is not connected yet. Add GEMINI_API_KEY to Supabase Edge Function secrets." }, 503);
  if (!supabaseUrl || !anonKey) return reply({ error: "Authentication service is not configured." }, 503);

  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return reply({ error: "Sign in to use the assistant." }, 401);

  try {
    const supabase = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const token = authorization.slice(7);
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) return reply({ error: "Your session expired. Sign in again." }, 401);

    const { data: profile, error: profileError } = await supabase
      .from("profiles").select("couple_id").eq("id", user.id).maybeSingle();
    if (profileError || !profile?.couple_id) return reply({ error: "Join your private couple space first." }, 403);

    const input = await req.json().catch(() => ({}));
    const prompt = typeof input?.prompt === "string" ? input.prompt.trim() : "";
    if (!prompt || prompt.length > 3000) return reply({ error: "Enter a prompt under 3,000 characters." }, 400);

    const system = [
      "You are Coupfie's warm, thoughtful relationship writing assistant.",
      "Help with sincere love notes, apologies, date ideas, conversation starters and kind ways to communicate.",
      "Never encourage coercion, surveillance, manipulation, threats, harassment, or violating consent.",
      "Do not diagnose relationships or claim to be a therapist. For danger or abuse, encourage trusted local support and immediate safety.",
      "Be concise, natural, emotionally intelligent, and avoid generic clichés. Never pretend to know private facts not supplied by the user.",
      "Return only the useful draft or suggestions. The user will review before sharing."
    ].join(" ");

    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.8, maxOutputTokens: 900 }
      })
    });

    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = result?.error?.message || "Gemini could not complete that request.";
      return reply({ error: message }, response.status >= 500 ? 502 : response.status);
    }
    const text = result?.candidates?.[0]?.content?.parts?.map((part: {text?: string}) => part.text || "").join("").trim();
    if (!text) return reply({ error: "Gemini returned an empty response. Try again." }, 502);
    return reply({ text });
  } catch (_error) {
    return reply({ error: "The assistant is temporarily unavailable. Please try again." }, 500);
  }
});