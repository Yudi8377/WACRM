"use client";
import { useState, type FormEvent } from "react";

export default function AdminLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/admin-session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
      const data = await response.json();
      if (!response.ok || !data.ok) { setError(data.error || "Gagal masuk."); return; }
      setPassword(""); window.location.assign("/");
    } catch { setError("Layanan masuk tidak dapat dihubungi."); } finally { setBusy(false); }
  }
  return <main className="min-h-screen bg-slate-950 flex items-center justify-center p-6 text-white">
    <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-6 space-y-4">
      <h1 className="text-xl font-bold">Masuk Publisher HQ</h1>
      <p className="text-sm text-slate-300">Gunakan akun WACRM yang telah diizinkan sebagai admin Publisher.</p>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <label className="block text-sm">Email<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded bg-slate-800 p-2" /></label>
      <label className="block text-sm">Kata sandi<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded bg-slate-800 p-2" /></label>
      <button disabled={busy} className="w-full rounded bg-emerald-600 p-2 font-bold disabled:opacity-50">{busy ? "Memeriksa..." : "Masuk"}</button>
    </form>
  </main>;
}
