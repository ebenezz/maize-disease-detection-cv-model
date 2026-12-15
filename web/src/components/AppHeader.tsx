"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Globe, Leaf, LogOut, RefreshCw, ShieldCheck, Stethoscope, Wifi, WifiOff } from "lucide-react";
import { LANGUAGE_LABELS, type LanguageCode } from "@/lib/i18n";
import { useAppContext } from "./AppProvider";

export function AppHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, lang, setLang, t, isOnline, pendingCount, modelInfo, logout, syncPending } = useAppContext();

  const handleLogout = () => {
    logout();
    router.push("/login");
  };

  const navItems = [
    { href: "/farmer", label: t("navFarmer"), icon: Leaf, roles: ["farmer", "agronomist", "super_admin"] },
    { href: "/agronomist", label: t("navAgronomist"), icon: Stethoscope, roles: ["agronomist", "super_admin"] },
    { href: "/admin", label: t("navAdmin"), icon: ShieldCheck, roles: ["super_admin"] },
  ].filter((item) => user && item.roles.includes(user.role));

  return (
    <header className="bg-forest-700 text-white shadow-sm">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div>
          <div className="flex items-center gap-2">
            <Leaf className="h-5 w-5 text-emerald-300" />
            <h1 className="text-lg font-bold tracking-tight">{t("appTitle")}</h1>
            {modelInfo && (
              <span className="rounded-full border border-white/30 bg-white/15 px-2.5 py-0.5 text-xs font-medium">
                {modelInfo.model_mode === "tflite" ? "TFLite Live" : "Demo Fallback"}
              </span>
            )}
          </div>
          <p className="text-xs text-emerald-100/90">{t("appSubtitle")}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
              isOnline ? "bg-emerald-900/60 text-emerald-100" : "bg-amber-600 text-white"
            }`}
          >
            {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {isOnline ? t("online") : t("offline")}
          </span>

          {pendingCount > 0 && (
            <button
              type="button"
              onClick={() => void syncPending()}
              className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-600"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {pendingCount} {t("pendingSync")} · {t("syncNow")}
            </button>
          )}

          <label className="inline-flex items-center gap-1 rounded-lg border border-white/25 bg-white/10 px-2 py-1 text-xs">
            <Globe className="h-3.5 w-3.5" />
            <select
              aria-label="Language"
              value={lang}
              onChange={(e) => setLang(e.target.value as LanguageCode)}
              className="bg-transparent text-xs text-white outline-none"
            >
              {(Object.keys(LANGUAGE_LABELS) as LanguageCode[]).map((code) => (
                <option key={code} value={code} className="text-slate-900">
                  {LANGUAGE_LABELS[code]}
                </option>
              ))}
            </select>
          </label>

          {user && (
            <div className="flex items-center gap-2 pl-1">
              <span className="hidden rounded-md bg-white/10 px-2 py-1 text-xs sm:inline">
                {user.name} <strong className="uppercase text-emerald-200">({user.role.replace("_", " ")})</strong>
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1 rounded-lg border border-white/30 px-2.5 py-1 text-xs font-medium hover:bg-white/10"
              >
                <LogOut className="h-3.5 w-3.5" />
                {t("signOut")}
              </button>
            </div>
          )}
        </div>
      </div>

      {navItems.length > 0 && (
        <nav className="border-t border-white/15 bg-forest-600/40">
          <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 py-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    active ? "bg-white text-forest-700 shadow-sm" : "text-emerald-50 hover:bg-white/10"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}
