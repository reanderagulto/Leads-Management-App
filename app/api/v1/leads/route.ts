import { createClient } from "@supabase/supabase-js";
import { hashKey, leadSchema, originAllowed } from "../../../../lib/leads";

const MAX_BYTES = 32_768;
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-API-Key, Idempotency-Key",
};

export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });

async function readLimited(req: Request) {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of req.body ?? []) {
    size += chunk.length;
    if (size > MAX_BYTES) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function POST(req: Request) {
  // service role: server only, bypasses RLS, so website_id comes from the key alone
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
  let website_id: string | null = null;
  let api_key_id: string | null = null;

  async function reply(status: number, message: string, data?: object) {
    const { error } = await db.from("api_logs").insert({
      website_id, api_key_id, endpoint: "/api/v1/leads", request_method: "POST",
      response_status: status, error_message: status < 400 ? null : message,
    });
    if (error) console.error("api_logs", error.message);
    return Response.json({ success: status < 400, message, ...(data && { data }) }, { status, headers: CORS });
  }

  try {
    const key = req.headers.get("x-api-key");
    if (!key) return reply(401, "Invalid API key.");
    const { data: k, error: keyError } = await db
      .from("api_keys")
      .select("id, website_id, status, expires_at, websites(status, deleted_at, domain)")
      .eq("key_hash", hashKey(key))
      .maybeSingle();
    if (keyError) throw keyError;
    if (!k || k.status !== "active" || (k.expires_at && new Date(k.expires_at) <= new Date()))
      return reply(401, "Invalid API key.");

    website_id = k.website_id;
    api_key_id = k.id;
    const site = k.websites as unknown as { status: string; deleted_at: string | null; domain: string };
    if (site.status !== "active" || site.deleted_at) return reply(403, "Website integration is inactive.");
    if (!originAllowed(req.headers.get("origin"), site.domain)) return reply(403, "Origin not allowed.");

    const { data: allowed, error: limitError } = await db.rpc("hit_rate_limit", { p_key: k.id, p_max: 60 });
    if (limitError) throw limitError;
    if (!allowed) return reply(429, "Too many requests. Try again in a minute.");

    const body = await readLimited(req);
    if (body === null) return reply(413, "Payload too large.");
    let raw: Record<string, unknown>;
    try {
      // Postgres rejects NUL characters
      raw = JSON.parse(body, (_, v) => (typeof v === "string" ? v.replaceAll("\u0000", "") : v));
    } catch {
      return reply(400, "Body must be valid JSON.");
    }
    // honeypot: pretend success so bots learn nothing
    if (raw?._gotcha) return reply(200, "Lead submitted successfully.");

    const parsed = leadSchema.safeParse(raw);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return reply(422, `${issue.path.join(".") || "body"}: ${issue.message}`);
    }
    const { tracking, ...lead } = parsed.data;
    const idempotency_key = req.headers.get("idempotency-key")?.slice(0, 200) || null;

    let { data: row, error } = await db
      .from("leads")
      .insert({ ...lead, tracking_data: tracking, raw_payload: raw, website_id, idempotency_key })
      .select("id, created_at")
      .single();
    if (error?.code === "23505" && idempotency_key) {
      ({ data: row, error } = await db
        .from("leads")
        .select("id, created_at")
        .match({ website_id, idempotency_key })
        .single());
    }
    if (error || !row) throw error;

    const { error: usedError } = await db.from("api_keys").update({ last_used_at: new Date().toISOString() }).eq("id", k.id);
    if (usedError) console.error("last_used_at", usedError.message);
    return reply(201, "Lead submitted successfully.", { lead_id: row.id, created_at: row.created_at });
  } catch (e) {
    console.error(e);
    return reply(500, "Something went wrong. Please retry.");
  }
}
