import { createBrowserClient } from "@supabase/ssr";

export const db = () =>
  createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
export const statuses = [
  "New",
  "Contacted",
  "Qualified",
  "Converted",
  "Unqualified",
  "Archived",
];
export const DAY = 86_400_000;
const manila = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" });
export const TODAY = Date.parse(manila.format(new Date()));
const colors = ["#2563eb", "#0d9488", "#d97706", "#9333ea", "#64748b"];
export type Site = {
  id: string;
  name: string;
  domain: string;
  color: string;
  status: string;
  canManage: boolean;
};
export type Key = {
  id: string;
  website_id: string;
  name: string;
  key_prefix: string;
  status: string;
  last_used_at: string | null;
};

// every query runs as the signed-in user, so RLS decides which rows come back
export async function load() {
  const sb = db();
  const {
    data: { user },
  } = await sb.auth.getUser();
  const [me, web, keys, roles] = await Promise.all([
    sb
      .from("profiles")
      .select("full_name, email, role")
      .eq("id", user!.id)
      .single(),
    sb
      .from("websites")
      .select("id, name, domain, status")
      .is("deleted_at", null)
      .order("name"),
    sb
      .from("api_keys")
      .select("id, website_id, name, key_prefix, status, last_used_at")
      .order("created_at"),
    sb
      .from("website_users")
      .select("website_id")
      .eq("user_id", user!.id)
      .eq("assigned_role", "admin"),
  ]);
  const failed = me.error ?? web.error ?? keys.error ?? roles.error;
  if (failed) throw failed;
  const sites: Site[] = web.data!.map((s, i) => ({
    ...s,
    color: colors[i % colors.length],
    canManage:
      me.data!.role === "superadmin" ||
      roles.data!.some((r) => r.website_id === s.id),
  }));
  const rows: any[] = [];
  const from = new Date(TODAY - 181 * DAY).toISOString();
  // shortcut: loads 180 days into the browser, move filtering and counts to SQL past about 10k leads
  for (let i = 0; ; i += 1000) {
    const { data, error } = await sb
      .from("leads")
      .select("*")
      .gte("submitted_at", from)
      .order("submitted_at", { ascending: false })
      .order("id")
      .range(i, i + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) break;
  }
  const leads = rows.map((l) => ({
    id: l.id as string,
    site: l.website_id as string,
    siteName: sites.find((s) => s.id === l.website_id)?.name ?? "Archived site",
    name: [l.first_name, l.last_name].filter(Boolean).join(" ") || "(no name)",
    email: (l.email ?? "") as string,
    phone: (l.phone ?? "") as string,
    source: (l.lead_source ?? "") as string,
    inquiry: (l.inquiry_type ?? "") as string,
    status: (l.status[0].toUpperCase() + l.status.slice(1)) as string,
    at: l.submitted_at as string,
    date: manila.format(new Date(l.submitted_at)),
    form: l.form_name as string,
    message: (l.message ?? "") as string,
    page: (l.page_url ?? "") as string,
    pageSource: (l.page_source ?? "") as string,
    extra: { ...l.tracking_data, ...l.custom_fields } as Record<
      string,
      unknown
    >,
  }));
  return { me: me.data!, sites, leads, keys: keys.data as Key[] };
}
export type Lead = Awaited<ReturnType<typeof load>>["leads"][number];
