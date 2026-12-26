"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Leaf,
  Loader2,
  Lock,
  Mail,
  UserPlus,
} from "lucide-react";
import { useAppContext } from "@/components/AppProvider";
import { CustomSelect } from "@/components/CustomSelect";
import { forgotPasswordRequest, resetPasswordRequest } from "@/lib/api";
import { LANGUAGE_LABELS, type LanguageCode } from "@/lib/i18n";
import type { Role } from "@/lib/types";

const DEMO_ACCOUNTS: Array<{ label: string; email: string; password: string; role: Role }> = [
  { label: "Farmer", email: "farmer@maize.local", password: "farmer123", role: "farmer" },
  { label: "Agronomist", email: "agronomist@maize.local", password: "agro123", role: "agronomist" },
  { label: "Super Admin", email: "admin@maize.local", password: "admin123", role: "super_admin" },
];

export default function LoginPage() {
  const router = useRouter();
  const { login, register, lang, setLang, t, showToast } = useAppContext();
  const [mode, setMode] = useState<"login" | "register" | "forgot">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("farmer@maize.local");
  const [password, setPassword] = useState("farmer123");
  const [showPassword, setShowPassword] = useState(false);
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [demoCodeHint, setDemoCodeHint] = useState<string | null>(null);
  const [resetStage, setResetStage] = useState<"request" | "confirm">("request");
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
    if (!email.trim() || !email.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (mode === "register" && name.trim().length < 2) {
      setError("Full name must be at least 2 characters.");
      return;
    }
    if (mode !== "forgot" && password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (mode === "forgot" && resetStage === "confirm") {
      if (!resetCode.trim()) {
        setError("Please enter the 6-digit reset code.");
        return;
      }
      if (newPassword.length < 6) {
        setError("New password must be at least 6 characters.");
        return;
      }
    }
    setSubmitting(true);
    try {
      if (mode === "forgot") {
        if (resetStage === "request") {
          const res = await forgotPasswordRequest(email);
          setDemoCodeHint(res.demo_reset_code);
          if (res.demo_reset_code) setResetCode(res.demo_reset_code);
          setResetStage("confirm");
          showToast(res.message, "info");
        } else {
          await resetPasswordRequest(email, resetCode, newPassword);
          showToast("Password reset! You can now sign in.", "success");
          setPassword(newPassword);
          setMode("login");
          setResetStage("request");
          setDemoCodeHint(null);
        }
        return;
      }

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
    <div className="flex min-h-screen flex-col items-center justify-center bg-forest-50 px-4 py-10 sm:px-6">
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 shadow-lg shadow-forest-800/5 sm:p-10">
        {/* Brand Header + Language Switcher */}
        <div className="mb-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-forest-700 text-white shadow-sm">
              <Leaf className="h-6 w-6" />
            </div>
            <div>
              <div className="text-lg font-bold tracking-tight text-slate-900">{t("appTitle")}</div>
              <div className="text-xs text-slate-500">{t("appSubtitle")}</div>
            </div>
          </div>
          <CustomSelect
            ariaLabel="Language"
            compact
            value={lang}
            onChange={(val) => setLang(val as LanguageCode)}
            leadingIcon={<Globe className="h-3.5 w-3.5 text-slate-500" />}
            className="w-36 shrink-0"
            options={(Object.keys(LANGUAGE_LABELS) as LanguageCode[]).map((code) => ({
              value: code,
              label: LANGUAGE_LABELS[code],
            }))}
          />
        </div>

        <div className="border-t border-slate-100 pt-6">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              {mode === "login"
                ? t("welcomeBack")
                : mode === "register"
                  ? t("createAccount")
                  : t("resetPassword")}
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              {mode === "login"
                ? "Sign in with your Farmer, Agronomist, or Super Admin credentials."
                : mode === "register"
                  ? "Register to scan maize leaves, track plots, and receive expert replies."
                  : "Enter your account email to generate a 6-digit password reset code."}
            </p>
          </div>

          {mode === "forgot" && (
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setResetStage("request");
                setError(null);
              }}
              className="mt-4 inline-flex items-center text-xs font-semibold text-forest-700 hover:underline"
            >
              ← Back to Sign In
            </button>
          )}

          <form noValidate onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === "register" && (
              <label className="block text-xs font-semibold text-slate-700">
                Full Name
                <div className="mt-1.5 flex items-center rounded-xl border border-slate-300 bg-white px-3 focus-within:border-forest-600 focus-within:ring-2 focus-within:ring-forest-100">
                  <UserPlus className="h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Abebe Bikila"
                    className="w-full px-2.5 py-2.5 text-sm font-normal text-slate-900 outline-none"
                  />
                </div>
              </label>
            )}

            <label className="block text-xs font-semibold text-slate-700">
              Email Address
              <div className="mt-1.5 flex items-center rounded-xl border border-slate-300 bg-white px-3 focus-within:border-forest-600 focus-within:ring-2 focus-within:ring-forest-100">
                <Mail className="h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-2.5 py-2.5 text-sm font-normal text-slate-900 outline-none"
                />
              </div>
            </label>

            {mode !== "forgot" && (
              <div className="block text-xs font-semibold text-slate-700">
                <div className="flex items-center justify-between">
                  <span>Password</span>
                  {mode === "login" && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode("forgot");
                        setResetStage("request");
                        setError(null);
                      }}
                      className="text-xs font-semibold text-forest-700 hover:underline"
                    >
                      {t("forgotPassword")}
                    </button>
                  )}
                </div>
                <div className="mt-1.5 flex items-center rounded-xl border border-slate-300 bg-white px-3 focus-within:border-forest-600 focus-within:ring-2 focus-within:ring-forest-100">
                  <Lock className="h-4 w-4 text-slate-400" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-2.5 py-3 text-sm font-normal text-slate-900 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === "forgot" && resetStage === "confirm" && (
              <>
                {demoCodeHint && (
                  <div className="rounded-xl border border-forest-100 bg-forest-50 px-3 py-2 text-xs text-forest-800">
                    Demo Reset Code: <strong className="font-mono text-sm">{demoCodeHint}</strong>
                  </div>
                )}
                <label className="block text-xs font-semibold text-slate-700">
                  6-Digit Reset Code
                  <div className="mt-1.5 flex items-center rounded-xl border border-slate-300 bg-white px-3 focus-within:border-forest-600 focus-within:ring-2 focus-within:ring-forest-100">
                    <KeyRound className="h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      placeholder="123456"
                      className="w-full px-2.5 py-2.5 text-sm font-normal text-slate-900 outline-none"
                    />
                  </div>
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  New Password
                  <div className="mt-1.5 flex items-center rounded-xl border border-slate-300 bg-white px-3 focus-within:border-forest-600 focus-within:ring-2 focus-within:ring-forest-100">
                    <Lock className="h-4 w-4 text-slate-400" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full px-2.5 py-2.5 text-sm font-normal text-slate-900 outline-none"
                    />
                  </div>
                </label>
              </>
            )}

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-forest-600 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-forest-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting
                ? "Please wait..."
                : mode === "login"
                  ? t("signIn")
                  : mode === "register"
                    ? t("createAccount")
                    : resetStage === "request"
                      ? "Send Reset Code"
                      : t("resetPassword")}
            </button>
          </form>

          {mode !== "forgot" && (
            <p className="mt-4 text-center text-xs text-slate-600">
              {mode === "login" ? "Don't have an account? " : "Already have an account? "}
              <button
                type="button"
                onClick={() => {
                  setMode(mode === "login" ? "register" : "login");
                  setError(null);
                }}
                className="font-semibold text-forest-700 hover:underline"
              >
                {mode === "login" ? t("register") : t("signIn")}
              </button>
            </p>
          )}

          <div className="mt-6 border-t border-slate-200 pt-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Quick Demo Access
            </p>
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.role}
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleQuickDemo(acc)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-semibold text-slate-700 transition hover:border-forest-600 hover:bg-forest-50 hover:text-forest-700 disabled:opacity-50"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
