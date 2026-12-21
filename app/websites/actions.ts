"use server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { generateKey } from "../../lib/leads";

// runs as the signed-in user, so RLS decides who may do this
async function client() {
  const jar = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => jar.getAll() } },
  );
}

export async function createKey(website_id: string, name: string) {
  const sb = await client();
  const {
    data: { user },
  } = await sb.auth.getUser();
  const { key, key_prefix, key_hash } = generateKey();
  const { error } = await sb
    .from("api_keys")
    .insert({
      website_id,
      name: name.trim() || "Main",
      key_prefix,
      key_hash,
      created_by: user?.id,
    });
  return error
    ? { error: "Could not create the key. Check your permission." }
    : { key };
}

export async function createSite(name: string, domain: string) {
  const sb = await client();
  const { data, error } = await sb
    .from("websites")
    .insert({ name, domain })
    .select("id")
    .single();
  if (error)
    return {
      error:
        error.code === "23505"
          ? "That domain is already registered."
          : "Could not add the website. Only a superadmin can.",
    };
  return createKey(data.id, "Main");
}
