"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  Camera,
  ClipboardList,
  Globe,
  History,
  Leaf,
  LogOut,
  MapPin,
  Menu,
  RefreshCw,
  Stethoscope,
  UserCog,
  Users,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { LANGUAGE_LABELS, type LanguageCode } from "@/lib/i18n";
import type { Role } from "@/lib/types";
import { useAppContext } from "./AppProvider";

interface NavGroup {
  title: string;
  roles: Role[];
  items: Array<{
    href: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

export function AppHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, lang, setLang, t, isOnline, pendingCount, modelInfo, logout, syncPending } = useAppContext();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    router.push("/login");
  };

  const allNavGroups: NavGroup[] = [
    {
      title: "Farmer Workspace",
      roles: ["farmer", "agronomist", "super_admin"],
      items: [
        { href: "/farmer", label: "Scan & Diagnose", icon: Camera },
        { href: "/farmer/history", label: "Scan History & Map", icon: History },
        { href: "/farmer/guide", label: "Disease Guide", icon: BookOpen },
      ],
    },
    {
      title: "Agronomist",
      roles: ["agronomist", "super_admin"],
      items: [
        { href: "/agronomist", label: "Review Queue", icon: Stethoscope },
        { href: "/agronomist/map", label: "Regional Map & Insights", icon: MapPin },
      ],
    },
    {
      title: "Super Admin",
      roles: ["super_admin"],
      items: [
        { href: "/admin", label: "Overview & Analytics", icon: BarChart3 },
        { href: "/admin/logs", label: "Field Logs & Map", icon: MapPin },
        { href: "/admin/users", label: "User Management", icon: Users },
        { href: "/admin/advice", label: "Treatment Advice", icon: BookOpen },
        { href: "/admin/audit", label: "Audit Log", icon: ClipboardList },
      ],
    },
    {
      title: "Account",
      roles: ["farmer", "agronomist", "super_admin"],
      items: [{ href: "/profile", label: "Profile & Security", icon: UserCog }],
    },
  ];

  const navGroups = allNavGroups.filter((group) => user && group.roles.includes(user.role));

  const sidebarContent = (
    <div className="flex h-full flex-col bg-forest-800 text-white">
      {/* Brand */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-forest-600 text-forest-100">
            <Leaf className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight">{t("appTitle")}</div>
            {modelInfo && (
              <span className="inline-block rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold text-forest-100">
                {modelInfo.model_mode === "tflite" ? "TFLite Live" : "Demo Fallback"}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1 text-white/70 hover:bg-white/10 md:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {navGroups.map((group) => (
          <div key={group.title}>
            <div className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-forest-100/60">
              {group.title}
            </div>
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
                      active
                        ? "bg-white text-forest-800 shadow-sm"
                        : "text-forest-50/90 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? "text-forest-700" : "text-forest-100/80"}`} />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* User Footer */}
      {user && (
        <div className="border-t border-white/10 p-3">
          <Link
            href="/profile"
            onClick={() => setMobileOpen(false)}
            className="mb-2 block rounded-xl bg-white/10 p-2.5 transition hover:bg-white/15"
          >
            <div className="truncate text-xs font-bold text-white">{user.name}</div>
            <div className="truncate text-[11px] text-forest-100/75">{user.email}</div>
            <span className="mt-1 inline-block rounded bg-forest-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
              {user.role.replace("_", " ")}
            </span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/20 py-2 text-xs font-semibold text-white/90 hover:bg-white/10"
          >
            <LogOut className="h-3.5 w-3.5" />
            {t("signOut")}
          </button>
        </div>
      )}
    </div>
  );

  const pageTitle =
    navGroups.flatMap((g) => g.items).find((item) => item.href === pathname)?.label ?? t("appTitle");

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="print:hidden hidden md:fixed md:inset-y-0 md:left-0 md:z-30 md:block md:w-64">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="print:hidden fixed inset-0 z-50 flex md:hidden">
          <div className="w-64 shadow-2xl">{sidebarContent}</div>
          <div className="flex-1 bg-slate-950/60 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Top Bar */}
      <header className="print:hidden sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur-md md:pl-64">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100 md:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-base font-bold text-slate-900">{pageTitle}</h1>
              <p className="hidden text-xs text-slate-500 sm:block">{t("appSubtitle")}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                isOnline ? "bg-forest-100 text-forest-700" : "bg-amber-100 text-amber-800"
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
                {pendingCount} {t("pendingSync")}
              </button>
            )}

            <label className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-700">
              <Globe className="h-3.5 w-3.5 text-slate-500" />
              <select
                aria-label="Language"
                value={lang}
                onChange={(e) => setLang(e.target.value as LanguageCode)}
                className="bg-transparent text-xs font-medium text-slate-800 outline-none"
              >
                {(Object.keys(LANGUAGE_LABELS) as LanguageCode[]).map((code) => (
                  <option key={code} value={code}>
                    {LANGUAGE_LABELS[code]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </header>
    </>
  );
}
