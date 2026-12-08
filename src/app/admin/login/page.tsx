"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LockKeyhole } from "lucide-react";

export default function AdminLoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: form.get("username"),
          password: form.get("password"),
        }),
      });
      if (!response.ok) {
        setError((await response.json()).error || "Access denied.");
        return;
      }
      window.dispatchEvent(new Event("hos:login"));
      const params = new URLSearchParams(window.location.search);
      const event = params.get("event") || "";
      const rollCall =
        "/roll-call" + (/^[a-f0-9]{24}$/.test(event) ? "?event=" + event : "");
      router.replace(
        params.get("returnTo") === "roll-call" ? rollCall : "/admin",
      );
      router.refresh();
    } catch {
      setError("Could not reach the sign-in service. Try again.");
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="grid min-h-screen place-items-center p-5">
      <form onSubmit={submit} className="glass-panel w-full max-w-sm p-7">
        <LockKeyhole className="mb-5 text-hos-red" />
        <p className="eyeline">HOS leadership</p>
        <h1 className="mt-2 text-4xl">Officer sign in</h1>
        <label className="mt-7 block">
          Username or email
          <input
            name="username"
            required
            autoComplete="username"
            className="mt-2 w-full border border-white/15 bg-black/30 p-2"
          />
        </label>
        <label className="mt-4 block">
          Password
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
            className="mt-2 w-full border border-white/15 bg-black/30 p-2"
          />
        </label>
        {error && (
          <p role="alert" className="mt-3 text-red-300">
            {error}
          </p>
        )}
        <button disabled={pending} className="gold-button mt-6">
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </section>
  );
}
