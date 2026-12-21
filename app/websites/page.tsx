"use client";
import { useRef, useState } from "react";
import { Head, State, since, useStore } from "@/components/shell";
import { db } from "@/lib/data";
import { createKey, createSite } from "./actions";

const host = (v: string) =>
  v
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0];

export default function Websites() {
  const { all, sites, keys, me, reload } = useStore();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [id, setId] = useState("");
  const [secret, setSecret] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const site = sites.find((s) => s.id === id);
  const isSuper = me.role === "superadmin";
  const open = (next: string) => {
    setId(next);
    setSecret("");
    setMsg("");
    dialog.current?.showModal();
  };

  async function run(task: () => Promise<{ error?: string; key?: string }>) {
    setBusy(true);
    setMsg("");
    try {
      const r = await task();
      if (r.key) setSecret(r.key);
      setMsg(r.error ?? "Saved.");
      await reload();
    } catch {
      setMsg("Something went wrong. Please retry.");
    }
    setBusy(false);
  }
  // RLS skips rows without an error, so require one row back
  async function update(
    table: "websites" | "api_keys",
    row: string,
    values: object,
  ) {
    const { data, error } = await db()
      .from(table)
      .update(values)
      .eq("id", row)
      .select("id");
    return {
      error:
        error || !data?.length
          ? "Not saved. Check your permission, or whether the domain is taken."
          : undefined,
    };
  }
  const revoke = (k: string) =>
    update("api_keys", k, {
      status: "revoked",
      revoked_at: new Date().toISOString(),
    });

  function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get("name")).trim(),
      domain = host(String(f.get("domain")));
    if (!name || !domain.includes("."))
      return setMsg("Enter a name and a domain such as example.com.");
    run(async () =>
      site
        ? update("websites", site.id, { name, domain, status: f.get("status") })
        : createSite(name, domain),
    );
  }

  const shown = sites.filter(
    (s) =>
      `${s.name} ${s.domain}`.toLowerCase().includes(q.toLowerCase()) &&
      (!status || s.status === status),
  );
  return (
    <>
      <Head title="Site manager">
        {isSuper && (
          <button className="primary" onClick={() => open("")}>
            + Add website
          </button>
        )}
      </Head>
      <div className="flex flex-wrap gap-2">
        <input
          className="field w-72"
          aria-label="Search websites"
          placeholder="Search websites"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          className="field"
          aria-label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Paused</option>
        </select>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((s) => (
          <article key={s.id} className="card space-y-4 p-6">
            <div className="flex justify-between gap-2">
              <h2 className="text-xl">{s.name}</h2>
              <State status={s.status} />
            </div>
            <p className="text-mute">{s.domain}</p>
            <div className="flex gap-12">
              <p>
                <b className="block font-serif text-3xl">
                  {
                    all.filter((l) => l.site === s.id && l.date >= since(30))
                      .length
                  }
                </b>
                leads, 30 days
              </p>
              {s.canManage && (
                <p>
                  <b className="block font-serif text-3xl">
                    {
                      keys.filter(
                        (k) => k.website_id === s.id && k.status === "active",
                      ).length
                    }
                  </b>
                  API keys
                </p>
              )}
            </div>
            {s.canManage && (
              <button className="btn" onClick={() => open(s.id)}>
                Manage website
              </button>
            )}
          </article>
        ))}
        {isSuper && (
          <button
            className="card min-h-40 cursor-pointer border-dashed p-6 text-accent"
            onClick={() => open("")}
          >
            <b>+ Add website</b>
            <span className="block text-mute">
              Connect a site and create its API key
            </span>
          </button>
        )}
      </div>
      <dialog
        ref={dialog}
        onClose={() => setSecret("")}
        aria-label="Website"
        className="card m-auto w-full max-w-xl space-y-4 p-6 text-ink backdrop:bg-black/50"
      >
        <div className="flex justify-between">
          <h2 className="text-xl">{site?.name ?? "Add website"}</h2>
          <button className="btn" onClick={() => dialog.current?.close()}>
            Close
          </button>
        </div>
        {secret && (
          <div className="space-y-2 rounded-lg border border-accent p-3">
            <p>Copy this key now. It is shown only once.</p>
            <code className="block break-all">{secret}</code>
            <button
              className="primary"
              onClick={() =>
                navigator.clipboard.writeText(secret).then(
                  () => setMsg("Key copied."),
                  () => setMsg("Copy failed. Select the key and copy it."),
                )
              }
            >
              Copy key
            </button>
          </div>
        )}
        {(site || !secret) && (
          <form key={id} onSubmit={save} className="grid gap-2">
            <label>
              Name
              <input
                name="name"
                required
                maxLength={100}
                defaultValue={site?.name}
                className="field w-full"
              />
            </label>
            <label>
              Domain
              <input
                name="domain"
                required
                readOnly={!!site && !isSuper}
                defaultValue={site?.domain}
                placeholder="example.com"
                className="field w-full"
              />
            </label>
            {site && (
              <label>
                Status
                <select
                  name="status"
                  defaultValue={site.status}
                  className="field w-full"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Paused</option>
                </select>
              </label>
            )}
            <button className="primary" disabled={busy}>
              {site ? "Save website" : "Add website and create key"}
            </button>
          </form>
        )}
        {site && (
          <section className="space-y-2">
            <h3 className="font-semibold">API keys</h3>
            {keys
              .filter((k) => k.website_id === id)
              .map((k) => (
                <div
                  key={k.id}
                  className="flex flex-wrap items-center gap-2 border-t border-line pt-2"
                >
                  <input
                    aria-label="Key name"
                    defaultValue={k.name}
                    disabled={k.status === "revoked"}
                    className="field w-32"
                    onBlur={(e) =>
                      e.target.value.trim() &&
                      e.target.value !== k.name &&
                      run(() =>
                        update("api_keys", k.id, {
                          name: e.target.value.trim(),
                        }),
                      )
                    }
                  />
                  <span className="mr-auto">
                    <code>{k.key_prefix}…</code>
                    <span className="block text-mute">
                      {k.status},{" "}
                      {k.last_used_at
                        ? `used ${k.last_used_at.slice(0, 10)}`
                        : "never used"}
                    </span>
                  </span>
                  {k.status !== "revoked" && (
                    <>
                      <button
                        className="btn"
                        disabled={busy}
                        onClick={() =>
                          run(() =>
                            update("api_keys", k.id, {
                              status:
                                k.status === "active" ? "disabled" : "active",
                            }),
                          )
                        }
                      >
                        {k.status === "active" ? "Disable" : "Enable"}
                      </button>
                      <button
                        className="btn"
                        disabled={busy}
                        onClick={() =>
                          confirm(
                            "Replace this key? The old one stops working now.",
                          ) &&
                          run(async () => {
                            const r = await createKey(id, k.name);
                            if (r.error) return r;
                            return { ...r, ...(await revoke(k.id)) };
                          })
                        }
                      >
                        Regenerate
                      </button>
                      <button
                        className="btn text-red-600"
                        disabled={busy}
                        onClick={() =>
                          confirm("Revoke this key? This cannot be undone.") &&
                          run(() => revoke(k.id))
                        }
                      >
                        Revoke
                      </button>
                    </>
                  )}
                </div>
              ))}
            <button
              className="btn"
              disabled={busy}
              onClick={() => run(() => createKey(id, "New key"))}
            >
              Generate key
            </button>
          </section>
        )}
        <p role="status">{msg}</p>
      </dialog>
    </>
  );
}
