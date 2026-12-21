"use client";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { db } from "@/lib/data";

export default function Login() {
  const [forgot, setForgot] = useState(false);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ error: false, text: "" });

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email"));
    setBusy(true);
    setMsg({ error: false, text: "" });
    const { error } = forgot
      ? await db().auth.resetPasswordForEmail(email, {
          redirectTo: `${location.origin}/reset`,
        })
      : await db().auth.signInWithPassword({
          email,
          password: String(form.get("password")),
        });
    if (!error && !forgot) return location.assign("/");
    setBusy(false);
    setMsg(
      error
        ? { error: true, text: error.message }
        : {
            error: false,
            text: "If that account exists, a reset link is on its way.",
          },
    );
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* many websites, one inbox */}
      <aside className="hidden flex-col justify-between bg-[#102f36] p-12 text-white lg:flex">
        <p className="text-base font-semibold">Leaddesk</p>
        <svg
          viewBox="0 0 400 200"
          className="w-full max-w-md"
          aria-hidden="true"
          fill="none"
          strokeWidth="3"
        >
          {["#3fc1ad", "#7aa2f0", "#e0a64a", "#d77cae"].map((c, i) => (
            <g key={c} stroke={c}>
              <circle cx="12" cy={25 + i * 50} r="6" />
              <path
                d={`M18 ${25 + i * 50}C180 ${25 + i * 50} 180 100 340 100`}
              />
            </g>
          ))}
          <rect x="340" y="76" width="48" height="48" rx="8" stroke="#fff" />
        </svg>
        <p className="max-w-sm text-3xl font-medium leading-tight">
          Every website’s inquiries in one inbox.
        </p>
      </aside>
      <main className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm space-y-4">
          <p className="font-semibold text-accent lg:hidden">Leaddesk</p>
          <h1 className="text-2xl font-semibold">
            {forgot ? "Reset your password" : "Sign in"}
          </h1>
          <label className="block space-y-1">
            <span>Email</span>
            <input
              name="email"
              type="email"
              autoComplete="email"
              required
              className="field h-11 w-full"
            />
          </label>
          {!forgot && (
            <div className="space-y-1">
              <label htmlFor="pw">Password</label>
              <div className="flex gap-2">
                <input
                  id="pw"
                  name="password"
                  type={show ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  className="field h-11 min-w-0 flex-1"
                />
                <button
                  type="button"
                  className="btn h-11"
                  aria-label={show ? "Hide password" : "Show password"}
                  onClick={() => setShow(!show)}
                >
                  {show ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          )}
          <p
            role="alert"
            className={
              msg.error ? "text-red-600 dark:text-red-400" : "text-mute"
            }
          >
            {msg.text}
          </p>
          <button
            disabled={busy}
            className="h-11 w-full cursor-pointer rounded-md bg-accent font-medium text-on disabled:opacity-60"
          >
            {busy ? "Please wait…" : forgot ? "Send reset link" : "Sign in"}
          </button>
          <button
            type="button"
            className="cursor-pointer text-accent underline"
            onClick={() => {
              setForgot(!forgot);
              setMsg({ error: false, text: "" });
            }}
          >
            {forgot ? "Back to sign in" : "Forgot password?"}
          </button>
        </form>
      </main>
    </div>
  );
}
