"use client";
import { useState } from "react";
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
import { db, statuses } from "@/lib/data";

const cols = [
  ["name", "Name"],
  ["email", "Email"],
  ["phone", "Phone"],
  ["siteName", "Website"],
  ["source", "Source"],
  ["inquiry", "Inquiry"],
  ["date", "Submitted"],
  ["status", "Status"],
] as const;
const Pick = ({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
}) => (
  <select
    aria-label={label}
    className="field"
    value={value}
    onChange={(e) => onChange(e.target.value)}
  >
    <option value="">{label}</option>
    {options.map((o) => (
      <option key={o}>{o}</option>
    ))}
  </select>
);
// leading = + - @ would run as a formula in a spreadsheet
const cell = (v: string) =>
  `"${(/^[=+\-@]/.test(v) ? "'" + v : v).replaceAll('"', '""')}"`;

export default function Leads() {
  const { leads, all, days, site, setStatus } = useStore();
  const [f, setF] = useState({ q: "", status: "", source: "", inquiry: "" });
  const [sort, setSort] = useState<{
    key: (typeof cols)[number][0];
    dir: number;
  }>({ key: "date", dir: -1 });
  const [page, setPage] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [id, setId] = useState("");
  const [note, setNote] = useState("");
  const [notes, setNotes] = useState<string[]>([]);
  const [toast, setToast] = useState("");

  const rows = leads
    .filter(
      (l) =>
        l.date >= since(days) &&
        `${l.name} ${l.email} ${l.message}`
          .toLowerCase()
          .includes(f.q.toLowerCase()) &&
        (!f.status || l.status === f.status) &&
        (!f.source || l.source === f.source) &&
        (!f.inquiry || l.inquiry === f.inquiry),
    )
    .sort((a, b) => a[sort.key].localeCompare(b[sort.key]) * sort.dir);
  const pages = Math.max(1, Math.ceil(rows.length / 12));
  const at = Math.min(page, pages - 1);
  const shown = rows.slice(at * 12, at * 12 + 12);
  // selection only counts rows that the current filters still show
  const selected = picked.filter((p) => rows.some((r) => r.id === p));
  const lead = all.find((l) => l.id === id);
  const filter = (k: keyof typeof f) => (v: string) => {
    setF({ ...f, [k]: v });
    setPage(0);
  };
  const say = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(""), 3000);
  };

  const change = async (ids: string[], s: string) =>
    say(
      (await setStatus(ids, s))
        ? `Status set to ${s}`
        : "Some leads were not updated. Check your permission and retry.",
    );
  async function open(leadId: string) {
    setId(leadId);
    setNote("");
    setNotes([]);
    const { data, error } = await db()
      .from("lead_notes")
      .select("note")
      .eq("lead_id", leadId)
      .order("created_at");
    if (error) say("Could not load notes");
    else setNotes(data.map((n) => n.note));
  }
  async function addNote() {
    const sb = db();
    const {
      data: { user },
    } = await sb.auth.getUser();
    const { error } = await sb
      .from("lead_notes")
      .insert({ lead_id: id, user_id: user!.id, note: note.trim() });
    if (error) return say("Note not saved. Check your permission and retry.");
    setNotes((n) => [...n, note.trim()]);
    setNote("");
  }

  function exportCsv() {
    const csv = [
      cols.map((c) => c[1]),
      ...rows.map((r) => cols.map((c) => r[c[0]])),
    ]
      .map((r) => r.map(cell).join(","))
      .join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `leads-${site || "all"}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    say(`Exported ${rows.length} leads`);
  }

  return (
    <>
      <Head title="Lead management">
        <button className="primary" onClick={exportCsv} disabled={!rows.length}>
          Export CSV
        </button>
      </Head>
      <div className="flex flex-wrap gap-2">
        <input
          aria-label="Search name, email or message"
          placeholder="Search name, email or message"
          className="field w-80"
          value={f.q}
          onChange={(e) => filter("q")(e.target.value)}
        />
        <SitePick />
        <Pick
          label="All statuses"
          value={f.status}
          options={statuses}
          onChange={filter("status")}
        />
        <Pick
          label="All sources"
          value={f.source}
          options={[...new Set(all.map((l) => l.source).filter(Boolean))]}
          onChange={filter("source")}
        />
        <Pick
          label="All inquiry types"
          value={f.inquiry}
          options={[...new Set(all.map((l) => l.inquiry).filter(Boolean))]}
          onChange={filter("inquiry")}
        />
        <Days />
        {selected.length > 0 && (
          <Pick
            label={`Set ${selected.length} selected to…`}
            value=""
            options={statuses}
            onChange={(s) => {
              change(selected, s);
              setPicked([]);
            }}
          />
        )}
      </div>
      <div className="grid items-start gap-4 xl:grid-cols-[1fr_24rem]">
        <section className="card overflow-x-auto p-5">
          <table className="w-full">
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    aria-label="Select this page"
                    checked={
                      shown.length > 0 &&
                      shown.every((l) => picked.includes(l.id))
                    }
                    onChange={(e) =>
                      setPicked(e.target.checked ? shown.map((l) => l.id) : [])
                    }
                  />
                </th>
                {(
                  [
                    ["name", "Lead"],
                    ["siteName", "Website"],
                    ["source", "Source"],
                    ["status", "Status"],
                    ["date", "Received"],
                  ] as const
                ).map(([key, label]) => (
                  <th
                    key={key}
                    aria-sort={
                      sort.key === key
                        ? sort.dir > 0
                          ? "ascending"
                          : "descending"
                        : undefined
                    }
                  >
                    <button
                      className="cursor-pointer"
                      onClick={() =>
                        setSort({ key, dir: sort.key === key ? -sort.dir : 1 })
                      }
                    >
                      {label}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((l) => (
                <tr key={l.id} className={l.id === id ? "bg-accent/10" : ""}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Select ${l.name}`}
                      checked={picked.includes(l.id)}
                      onChange={(e) =>
                        setPicked(
                          e.target.checked
                            ? [...picked, l.id]
                            : picked.filter((p) => p !== l.id),
                        )
                      }
                    />
                  </td>
                  <td>
                    <button
                      className="cursor-pointer text-left"
                      onClick={() => open(l.id)}
                    >
                      <b className="block">{l.name}</b>
                      <span className="text-mute">{l.email || l.phone}</span>
                    </button>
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
          {!rows.length && (
            <p className="p-8 text-center text-mute">
              No leads match. Clear a filter or choose a longer date range.
            </p>
          )}
          <div className="flex items-center justify-end gap-2 pt-4">
            <span className="mr-auto text-mute">
              {rows.length} leads, page {at + 1} of {pages}
            </span>
            <button
              className="btn"
              disabled={at === 0}
              onClick={() => setPage(at - 1)}
            >
              Previous
            </button>
            <button
              className="btn"
              disabled={at >= pages - 1}
              onClick={() => setPage(at + 1)}
            >
              Next
            </button>
          </div>
        </section>
        <aside aria-label="Lead details" className="card space-y-3 p-6">
          {!lead ? (
            <p className="text-mute">Select a lead to see its details.</p>
          ) : (
            <>
              <h2 className="text-2xl">{lead.name}</h2>
              <State status={lead.status} />
              <dl className="grid grid-cols-[7rem_1fr] gap-y-2 break-all">
                {Object.entries({
                  Email: lead.email,
                  Phone: lead.phone,
                  Website: lead.siteName,
                  Form: lead.form,
                  Source: lead.source,
                  Inquiry: lead.inquiry,
                  Page: lead.page,
                  "Page source": lead.pageSource,
                  Received: new Date(lead.at).toLocaleString(),
                  ...lead.extra,
                }).map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-mute">{k}</dt>
                    <dd>
                      {typeof v === "object" ? JSON.stringify(v) : String(v)}
                    </dd>
                  </div>
                ))}
              </dl>
              <h3 className="font-semibold">Message</h3>
              <p>{lead.message || "No message"}</p>
              <h3 className="font-semibold">Notes</h3>
              {notes.map((n, i) => (
                <p key={i} className="border-l-2 border-accent pl-3">
                  {n}
                </p>
              ))}
              <textarea
                aria-label="New note"
                className="field h-20 w-full py-2"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <label className="block">
                Status{" "}
                <select
                  className="field"
                  value={lead.status}
                  onChange={(e) => change([lead.id], e.target.value)}
                >
                  {statuses.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <div className="flex gap-2">
                <button
                  className="primary"
                  disabled={lead.status === "Contacted"}
                  onClick={() => change([lead.id], "Contacted")}
                >
                  Mark as contacted
                </button>
                <button
                  className="btn"
                  disabled={!note.trim()}
                  onClick={addNote}
                >
                  Add note
                </button>
              </div>
            </>
          )}
        </aside>
      </div>
      <p
        role="status"
        className={toast ? "card fixed bottom-4 right-4 px-4 py-2" : "sr-only"}
      >
        {toast}
      </p>
    </>
  );
}
