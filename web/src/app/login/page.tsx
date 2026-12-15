"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Leaf, Lock, Mail, UserPlus } from "lucide-react";
import { useAppContext } from "@/components/AppProvider";
import type { Role } from "@/lib/types";

const DEMO_ACCOUNTS: Array<{ label: string; email: string; password: string; role: Role }> = [
  { label: "Farmer", email: "farmer@maize.local", password: "farmer123", role: "farmer" },
  { label: "Agronomist", email: "agronomist@maize.local", password: "agro123", role: "agronomist" },
  { label: "Super Admin", email: "admin@maize.local", password: "admin123", role: "super_admin" },
];

export default function LoginPage() {
  const router = useRouter();
  const { login, register } = useAppContext();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("farmer@maize.local");
  const [password, setPassword] = useState("farmer123");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const redirectByRole = (role: Role) => {
    if (role === "super_admin") router.push("/admin");
    else if (role === "agronomist") router.push("/agronomist");
    else router.push("/farmer");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const authed =
        mode === "login"
          ? await login(email, password)
          : await register(name, email, password);
      redirectByRole(authed.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickDemo = async (account: (typeof DEMO_ACCOUNTS)[number]) => {
    setError(null);
    setSubmitting(true);
    try {
      const authed = await login(account.email, account.password);
      redirectByRole(authed.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo login failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-forest-50 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2 text-forest-700">
          <Leaf className="h-6 w-6 text-forest-600" />
          <h1 className="text-xl font-bold">Maize Leaf Doctor</h1>
        </div>
        <p className="mt-1 text-sm text-slate-600">
          Sign in with your Farmer, Agronomist, or Super Admin account.
        </p>

        <div className="mt-4 flex rounded-lg border border-slate-200 bg-slate-50 p-1 text-sm font-medium">
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`flex-1 rounded-md py-1.5 ${
              mode === "login" ? "bg-white text-forest-700 shadow-sm" : "text-slate-600"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode("register")}
            className={`flex-1 rounded-md py-1.5 ${
              mode === "register" ? "bg-white text-forest-700 shadow-sm" : "text-slate-600"
            }`}
          >
            Register Farmer
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          {mode === "register" && (
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Full Name</span>
              <div className="mt-1 flex items-center rounded-lg border border-slate-300 px-3">
                <UserPlus className="h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Abebe Bikila"
                  className="w-full px-2 py-2 text-sm outline-none"
                />
              </div>
            </label>
          )}

          <label className="block text-sm">
            <span className="font-medium text-slate-700">Email</span>
            <div className="mt-1 flex items-center rounded-lg border border-slate-300 px-3">
              <Mail className="h-4 w-4 text-slate-400" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-2 py-2 text-sm outline-none"
              />
            </div>
          </label>

          <label className="block text-sm">
            <span className="font-medium text-slate-700">Password</span>
            <div className="mt-1 flex items-center rounded-lg border border-slate-300 px-3">
              <Lock className="h-4 w-4 text-slate-400" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-2 py-2 text-sm outline-none"
              />
            </div>
          </label>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-forest-600 py-2.5 text-sm font-semibold text-white hover:bg-forest-700 disabled:opacity-60"
          >
            {submitting ? "Signing in..." : mode === "login" ? "Sign In" : "Create Farmer Account"}
          </button>
        </form>

        <div className="mt-6 border-t border-slate-200 pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Quick Demo Role Login
          </p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.role}
                type="button"
                disabled={submitting}
                onClick={() => void handleQuickDemo(acc)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-semibold text-slate-700 hover:border-forest-600 hover:bg-forest-100"
              >
                {acc.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
