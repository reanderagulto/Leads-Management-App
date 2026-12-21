"use client";
import { useState } from "react";
import { db } from "@/lib/data";

export default function Reset() {
  const [error, setError] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { error } = await db().auth.updateUser({
      password: String(new FormData(e.currentTarget).get("password")),
    });
    if (error) setError(error.message);
    else location.assign("/");
  }
  return (
    <form onSubmit={submit} className="mx-auto mt-24 max-w-sm space-y-4 p-6">
      <h1 className="text-2xl font-semibold">Choose a new password</h1>
      <label className="block space-y-1">
        <span>New password (8 characters or more)</span>
        <input
          name="password"
          type="password"
          minLength={8}
          autoComplete="new-password"
          required
          className="field w-full"
        />
      </label>
      <p role="alert">{error}</p>
      <button className="btn">Save password</button>
    </form>
  );
}
