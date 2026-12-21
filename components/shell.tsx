"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { Menu, Moon } from "lucide-react";
import {
  DAY,
  TODAY,
  db,
  load,
  type Lead,
  type Site,
  type Key,
} from "@/lib/data";

type Store = {
  leads: Lead[];
  all: Lead[];
  sites: Site[];
  keys: Key[];
  me: Awaited<ReturnType<typeof load>>["me"];
  site: string;
  setSite: (s: string) => void;
  days: number;
  setDays: (d: number) => void;
  reload: () => Promise<void>;
  setStatus: (ids: string[], s: string) => Promise<boolean>;
};
const Ctx = createContext<Store>(null!);
export const useStore = () => useContext(Ctx);
export const since = (days: number) =>
  new Date(TODAY - (days - 1) * DAY).toISOString().slice(0, 10);
export const ago = (at: string) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(at)) / 60000));
  return m < 60
    ? `${m} min ago`
    : m < 1440
      ? `${Math.floor(m / 60)} hr ago`
      : new Date(at).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        });
};
export const Dot = ({ id }: { id: string }) => {
  const s = useStore().sites.find((x) => x.id === id);
  return (
    <span className="inline-flex items-center gap-2">
      <i className="size-2.5 rounded-sm" style={{ background: s?.color }} />
      {s?.name ?? "Archived site"}
    </span>
  );
};
const tones: Record<string, string> = {
  New: "#3b82f6",
  Contacted: "#d97706",
  Qualified: "#16a34a",
  active: "#16a34a",
  inactive: "#d97706",
  Converted: "#0d9488",
  Unqualified: "#dc2626",
};
export const State = ({ status }: { status: string }) => (
  <span className="inline-flex items-center gap-1.5">
    <i
      className="size-2 rounded-full"
      style={{ background: tones[status] ?? "#64748b" }}
    />
    {status === "active" ? "Active" : status === "inactive" ? "Paused" : status}
  </span>
);
export const Head = ({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) => (
  <div className="flex flex-wrap items-center gap-2">
    <h1 className="mr-auto text-4xl">{title}</h1>
    {children}
  </div>
);
export const Days = () => {
  const { days, setDays } = useStore();
  return (
    <select
      aria-label="Date range"
      className="primary"
      value={days}
      onChange={(e) => setDays(+e.target.value)}
    >
      {[7, 30, 90].map((d) => (
        <option key={d} value={d}>
          Last {d} days
        </option>
      ))}
    </select>
  );
};
export const SitePick = () => {
  const { sites, site, setSite } = useStore();
  return (
    <select
      aria-label="Website"
      className="field"
      value={site}
      onChange={(e) => setSite(e.target.value)}
    >
      <option value="">All websites</option>
      {sites.map((s) => (
        <option key={s.id} value={s.id}>
          {s.name}
        </option>
      ))}
    </select>
  );
};
const nav = [
  ["/", "Dashboard"],
  ["/leads", "Lead management"],
  ["/websites", "Site manager"],
] as const;
const short = ["Dashboard", "Leads", "Websites"];

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const auth = path === "/login" || path === "/reset";
  const [data, setData] = useState<Awaited<ReturnType<typeof load>>>();
  const [error, setError] = useState("");
  useEffect(() => {
    if (!auth) load().then(setData, (e) => setError(e.message));
  }, [auth]);
  const [site, setSite] = useState("");
  const [days, setDays] = useState(30);
  const [open, setOpen] = useState(false);
  const all = data?.leads ?? [];
  const sites = data?.sites ?? [];
  const title = nav.find(([href]) => href === path)?.[1];
  const reload = async () => setData(await load());
  const setStatus = async (ids: string[], status: string) => {
    const { data: done, error } = await db()
      .from("leads")
      .update({ status: status.toLowerCase() })
      .in("id", ids)
      .select("id");
    // RLS skips rows you may not edit without raising an error
    const saved = new Set(done?.map((r) => r.id));
    setData(
      (d) =>
        d && {
          ...d,
          leads: d.leads.map((l) => (saved.has(l.id) ? { ...l, status } : l)),
        },
    );
    return !error && saved.size === ids.length;
  };
  const scoped = site ? all.filter((l) => l.site === site) : all;

  if (auth) return children;
  if (error)
    return (
      <p role="alert" className="p-8">
        Could not load your data: {error}. Reload to try again.
      </p>
    );
  if (!data)
    return (
      <p role="status" className="p-8 text-mute">
        Loading…
      </p>
    );

  return (
    <Ctx.Provider
      value={{
        leads: scoped,
        all,
        sites,
        keys: data.keys,
        me: data.me,
        site,
        setSite,
        days,
        setDays,
        reload,
        setStatus,
      }}
    >
      <div className="flex min-h-screen">
        {open && (
          <button
            aria-label="Close menu"
            className="fixed inset-0 z-10 bg-black/40 md:hidden"
            onClick={() => setOpen(false)}
          />
        )}
        <aside
          className={`fixed inset-y-0 z-20 flex w-60 shrink-0 flex-col gap-1 bg-side p-3 text-white md:sticky md:top-0 md:h-screen ${open ? "" : "max-md:hidden"}`}
        >
          <p className="mb-5 px-3 pt-2 font-serif text-xl font-semibold">
            Leaddesk
          </p>
          {nav.map(([href], i) => (
            <Link
              key={href}
              href={href}
              onClick={() => setOpen(false)}
              aria-current={path === href ? "page" : undefined}
              className="rounded-xl px-3 py-2.5 hover:bg-white/5 aria-[current]:bg-white/10 aria-[current]:font-semibold"
            >
              {short[i]}
            </Link>
          ))}
          <p className="mt-auto px-3 pb-2">
            {data.me.full_name || data.me.email}
            <br />
            <button
              className="cursor-pointer underline opacity-70"
              onClick={async () => {
                await db().auth.signOut();
                location.assign("/login");
              }}
            >
              Sign out
            </button>
          </p>
        </aside>
        <div className="min-w-0 flex-1">
          <header className="flex items-center gap-3 border-b border-line bg-card px-6 py-3 text-mute">
            <button
              className="btn md:hidden"
              aria-label="Open menu"
              onClick={() => setOpen(true)}
            >
              <Menu size={16} />
            </button>
            <span className="mr-auto">Workspace / {title}</span>
            <button
              className="btn"
              aria-label="Toggle dark mode"
              onClick={() => document.documentElement.classList.toggle("dark")}
            >
              <Moon size={16} />
            </button>
          </header>
          <main className="space-y-4 p-6">{children}</main>
        </div>
      </div>
    </Ctx.Provider>
  );
}
