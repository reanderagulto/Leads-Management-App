"use client";
import Link from "next/link";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from "recharts";
import {
  Days,
  Dot,
  Head,
  SitePick,
  State,
  ago,
  since,
  useStore,
} from "@/components/shell";
import { DAY, TODAY } from "@/lib/data";

export default function Dashboard() {
  const { leads, sites, keys, days } = useStore();
  const now = leads.filter((l) => l.date >= since(days));
  const before = leads.filter(
    (l) => l.date >= since(days * 2) && l.date < since(days),
  ).length;
  const today = leads.filter((l) => l.date === since(1));
  const qualified = now.filter((l) => l.status === "Qualified").length;
  const trend = Array.from({ length: days }, (_, i) => {
    const d = new Date(TODAY - (days - 1 - i) * DAY).toISOString().slice(0, 10);
    return { day: d.slice(5), leads: now.filter((l) => l.date === d).length };
  });
  const bySite = sites.map((s) => ({
    ...s,
    n: now.filter((l) => l.site === s.id).length,
  }));
  const max = Math.max(1, ...bySite.map((s) => s.n));
  const metrics = [
    [
      `Total leads, ${days} days`,
      now.length,
      before
        ? `${(((now.length - before) / before) * 100).toFixed(1)}% vs prior`
        : "No prior data",
    ],
    [
      "New today",
      today.length,
      `${today.filter((l) => l.status === "New").length} awaiting reply`,
    ],
    [
      "Qualified",
      qualified,
      `${now.length ? Math.round((qualified / now.length) * 100) : 0}% of total`,
    ],
    [
      "Active websites",
      `${sites.filter((s) => s.status === "active").length} of ${sites.length}`,
      `${keys.filter((k) => k.status === "active").length} API keys`,
    ],
  ];
  return (
    <>
      <Head title="Dashboard">
        <SitePick />
        <Days />
      </Head>
      <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(([label, value, note], i) => (
          <div
            key={label}
            className={`card p-6 ${i ? "" : "!bg-side text-white"}`}
          >
            <dt>{label}</dt>
            <dd className="font-serif text-4xl font-semibold">{value}</dd>
            <dd className="opacity-70">{note}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <section className="card p-5">
          <h2>Lead submissions</h2>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={trend}>
              <CartesianGrid vertical={false} stroke="var(--line)" />
              <XAxis dataKey="day" stroke="var(--mute)" fontSize={12} />
              <Tooltip />
              <Area
                dataKey="leads"
                stroke="var(--accent)"
                strokeWidth={3}
                fill="var(--accent)"
                fillOpacity={0.12}
              />
            </AreaChart>
          </ResponsiveContainer>
        </section>
        <section className="card space-y-4 p-5">
          <h2>Leads by website</h2>
          {bySite.map((s) => (
            <div
              key={s.id}
              className="grid grid-cols-[8rem_1fr_3rem] items-center gap-2"
            >
              <span className="truncate">{s.name}</span>
              <span className="h-2 rounded bg-line">
                <span
                  className="block h-2 rounded"
                  style={{
                    width: `${(s.n / max) * 100}%`,
                    background: s.color,
                  }}
                />
              </span>
              <b>{s.n}</b>
            </div>
          ))}
        </section>
        <section className="card overflow-x-auto p-5">
          <div className="flex justify-between">
            <h2>Recent leads</h2>
            <Link href="/leads" className="text-mute">
              View all
            </Link>
          </div>
          <table className="w-full">
            <thead>
              <tr>
                <th>Lead</th>
                <th>Website</th>
                <th>Source</th>
                <th>Status</th>
                <th>Received</th>
              </tr>
            </thead>
            <tbody>
              {now.slice(0, 5).map((l) => (
                <tr key={l.id}>
                  <td>
                    <b>{l.name}</b>
                  </td>
                  <td>
                    <Dot id={l.site} />
                  </td>
                  <td>{l.source}</td>
                  <td>
                    <State status={l.status} />
                  </td>
                  <td>{ago(l.at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!now.length && (
            <p className="p-4 text-mute">
              No leads yet. Add a website and send one with its API key.
            </p>
          )}
        </section>
        <section className="card space-y-3 p-5">
          <div className="flex justify-between">
            <h2>Website overview</h2>
            <Link href="/websites" className="text-mute">
              Manage
            </Link>
          </div>
          {bySite.map((s) => (
            <div
              key={s.id}
              className="flex items-center gap-3 border-b border-line pb-3"
            >
              <span className="mr-auto">
                <Dot id={s.id} />
              </span>
              <State status={s.status} />
              <b>{s.n}</b>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
