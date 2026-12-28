"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertCircle,
  BarChart3,
  Bell,
  BookOpen,
  ChevronUp,
  ClipboardList,
  Globe,
  History,
  Leaf,
  LogOut,
  MapPin,
  Menu,
  MessageSquarePlus,
  PanelLeftClose,
  PanelLeftOpen,
  PlusCircle,
  RefreshCw,
  Settings,
  Stethoscope,
  Users,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import {
  fetchLogs,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  submitSupportMessage,
} from "@/lib/api";
import { LANGUAGE_LABELS, type LanguageCode } from "@/lib/i18n";
import { useTranslatedMap } from "@/lib/useTranslate";
import type { NotificationItem, Role, ScanLog } from "@/lib/types";
import { useAppContext } from "./AppProvider";
import { ConfirmDialog } from "./ConfirmDialog";
import { CustomSelect } from "./CustomSelect";
import { ProfileSettingsModal } from "./ProfileSettingsModal";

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
  const {
    user,
    lang,
    setLang,
    t,
    isOnline,
    pendingCount,
    modelInfo,
    sidebarOpen,
    toggleSidebar,
    logout,
    syncPending,
    showToast,
  } = useAppContext();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [recentHistory, setRecentHistory] = useState<ScanLog[]>([]);
  const [supportModal, setSupportModal] = useState<"issue" | "feedback" | null>(null);
  const [supportSubject, setSupportSubject] = useState("");
  const [supportMessage, setSupportMessage] = useState("");
  const [sendingSupport, setSendingSupport] = useState(false);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const trNotif = useTranslatedMap(
    notifications.flatMap((n) => [n.title, n.message]),
    lang
  );

  const loadSidebarData = useCallback(async () => {
    if (!user || !navigator.onLine) return;
    try {
      const [notifs, recent] = await Promise.all([
        fetchNotifications().catch(() => []),
        fetchLogs({ mine: true }).catch(() => []),
      ]);
      setNotifications(notifs);
      setRecentHistory(recent.slice(0, 6));
    } catch {
      // Transient offline state
    }
  }, [user]);

  useEffect(() => {
    void loadSidebarData();
  }, [loadSidebarData, pathname]);

  const handleLogout = () => {
    setUserMenuOpen(false);
    setConfirmLogoutOpen(true);
  };

  const confirmLogout = () => {
    setConfirmLogoutOpen(false);
    logout();
    router.push("/login");
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleNotificationClick = async (item: NotificationItem) => {
    if (!item.is_read) {
      await markNotificationRead(item.id).catch(() => undefined);
      setNotifications((prev) => prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n)));
    }
    setNotifOpen(false);
    if (item.link) router.push(item.link);
  };

  const handleMarkAllRead = async () => {
    await markAllNotificationsRead().catch(() => undefined);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  const handleSubmitSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportModal) return;
    if (supportSubject.trim().length < 2) {
      showToast("Please enter a subject (at least 2 characters).", "error");
      return;
    }
    if (supportMessage.trim().length < 3) {
      showToast("Please enter a message (at least 3 characters).", "error");
      return;
    }
    setSendingSupport(true);
    try {
      await submitSupportMessage({
        kind: supportModal,
        subject: supportSubject,
        message: supportMessage,
      });
      showToast(
        supportModal === "issue" ? "Issue reported. Thank you!" : "Feedback sent. Thank you!",
        "success"
      );
      setSupportModal(null);
      setSupportSubject("");
      setSupportMessage("");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to send message", "error");
    } finally {
      setSendingSupport(false);
    }
  };

  const allNavGroups: NavGroup[] = [
    {
      title: t("navGroupFarmer"),
      roles: ["farmer"],
      items: [
        { href: "/farmer", label: t("navNew"), icon: PlusCircle },
        { href: "/farmer/guide", label: t("navGuide"), icon: BookOpen },
        { href: "/farmer/map", label: t("navAnalyticalMap"), icon: MapPin },
      ],
    },
    {
      title: t("navGroupAgronomist"),
      roles: ["agronomist"],
      items: [
        { href: "/agronomist", label: t("navReviewQueue"), icon: Stethoscope },
        { href: "/agronomist/map", label: t("navRegionalMap"), icon: MapPin },
      ],
    },
    {
      title: t("navGroupAdmin"),
      roles: ["super_admin"],
      items: [
        { href: "/admin", label: t("navAdminOverview"), icon: BarChart3 },
        { href: "/admin/logs", label: t("navAdminLogs"), icon: MapPin },
        { href: "/admin/users", label: t("navAdminUsers"), icon: Users },
        { href: "/admin/advice", label: t("navAdminAdvice"), icon: BookOpen },
        { href: "/admin/support", label: t("navAdminSupport"), icon: MessageSquarePlus },
        { href: "/admin/audit", label: t("navAdminAudit"), icon: ClipboardList },
      ],
    },
  ];

  const navGroups = allNavGroups.filter((group) => user && group.roles.includes(user.role));

  const isAdminRail = user?.role === "super_admin";

  const sidebarContent = isAdminRail ? (
    <div className="flex h-full flex-col items-center justify-between bg-forest-900 py-5 text-white">
      {/* Top Brand Icon */}
      <Link
        href="/admin"
        title="Maize Leaf Doctor Admin"
        className="flex h-11 w-11 items-center justify-center rounded-2xl bg-forest-600/30 text-forest-500 ring-1 ring-forest-500/40"
      >
        <Leaf className="h-6 w-6" />
      </Link>

      {/* Center Icon Navigation */}
      <nav className="flex flex-1 flex-col items-center justify-center gap-3">
        {navGroups
          .flatMap((g) => g.items)
          .map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                aria-label={item.label}
                onClick={() => setMobileOpen(false)}
                className={`flex h-11 w-11 items-center justify-center rounded-2xl transition ${
                  active
                    ? "bg-white/15 text-white shadow-sm ring-1 ring-white/20"
                    : "text-slate-400 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="h-5 w-5" />
              </Link>
            );
          })}
      </nav>

      {/* Bottom Settings, Sign Out & Avatar */}
      {user && (
        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => setProfileModalOpen(true)}
            title={t("profileSettings")}
            aria-label={t("profileSettings")}
            className={`flex h-10 w-10 items-center justify-center rounded-xl transition ${
              profileModalOpen
                ? "bg-white/15 text-white"
                : "text-slate-400 hover:bg-white/10 hover:text-white"
            }`}
          >
            <Settings className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={handleLogout}
            title={t("signOut")}
            aria-label={t("signOut")}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 transition hover:bg-rose-500/20 hover:text-rose-300"
          >
            <LogOut className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setProfileModalOpen(true)}
            title={`${user.name} (${user.role.replace("_", " ")})`}
            aria-label={t("profileSettings")}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-forest-600 text-xs font-bold uppercase text-white ring-2 ring-white/20 transition hover:ring-white/40"
          >
            {user.name.slice(0, 2)}
          </button>
        </div>
      )}
    </div>
  ) : (
    <div className="flex h-full flex-col bg-forest-900 text-white">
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
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleSidebar}
            className="hidden rounded-lg p-1.5 text-white/75 hover:bg-white/10 hover:text-white md:inline-flex"
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1 text-white/70 hover:bg-white/10 md:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Navigation + History Section */}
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

        {/* History Section (Farmer-only recent scans) */}
        {user?.role === "farmer" && (
          <div>
            <div className="flex items-center justify-between px-3 pb-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-forest-100/60">
                {t("navHistory")}
              </span>
              <Link
                href="/farmer/history"
                onClick={() => setMobileOpen(false)}
                className="text-[11px] font-semibold text-forest-100 hover:text-white"
              >
                {t("viewAll")}
              </Link>
            </div>
            <div className="space-y-1">
              {recentHistory.length === 0 ? (
                <Link
                  href="/farmer/history"
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium transition ${
                    pathname === "/farmer/history"
                      ? "bg-white text-forest-800"
                      : "text-forest-100/70 hover:bg-white/10"
                  }`}
                >
                  <History className="h-3.5 w-3.5" />
                  {t("noScansYet")}
                </Link>
              ) : (
                recentHistory.map((scan) => (
                  <Link
                    key={scan.id}
                    href={`/farmer/history?scan=${scan.id}`}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-xs text-forest-50/90 transition hover:bg-white/10 hover:text-white"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium">
                        {scan.plot_name ? `${scan.plot_name} · ` : ""}
                        {scan.verified_label ?? scan.disease}
                      </div>
                      <div className="truncate text-[10px] text-forest-100/60">
                        #{scan.id} · {new Date(scan.timestamp).toLocaleDateString()}
                      </div>
                    </div>
                    <span className="shrink-0 text-[10px] font-semibold text-forest-100/80">
                      {scan.confidence_pct}%
                    </span>
                  </Link>
                ))
              )}
            </div>
          </div>
        )}
      </nav>

      {/* Bottom User Menu Trigger + Popover */}
      {user && (
        <div className="relative border-t border-white/10 p-3">
          {userMenuOpen && (
            <div className="absolute bottom-20 left-3 right-3 z-40 overflow-hidden rounded-2xl border border-slate-200 bg-white py-1.5 text-slate-800 shadow-xl">
              {user.role !== "super_admin" && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      setSupportModal("issue");
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <AlertCircle className="h-4 w-4 text-rose-600" />
                    {t("reportIssues")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      setSupportModal("feedback");
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <MessageSquarePlus className="h-4 w-4 text-amber-600" />
                    {t("feedback")}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen(false);
                  setMobileOpen(false);
                  setProfileModalOpen(true);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Settings className="h-4 w-4 text-forest-600" />
                {t("profileSettings")}
              </button>
              <div className="my-1 border-t border-slate-100" />
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50"
              >
                <LogOut className="h-4 w-4" />
                {t("signOut")}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setUserMenuOpen((prev) => !prev)}
            className="flex w-full items-center justify-between gap-2 rounded-xl bg-white/10 p-2.5 text-left transition hover:bg-white/15"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-forest-600 text-xs font-bold uppercase text-white">
                {user.name.slice(0, 2)}
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-bold text-white">{user.name}</div>
                <div className="truncate text-[10px] uppercase text-forest-100/75">
                  {user.role.replace("_", " ")}
                </div>
              </div>
            </div>
            <ChevronUp className={`h-4 w-4 text-forest-100/80 transition ${userMenuOpen ? "rotate-180" : ""}`} />
          </button>
        </div>
      )}
    </div>
  );

  const pageTitle =
    pathname === "/farmer/history"
      ? t("navHistory")
      : navGroups.flatMap((g) => g.items).find((item) => item.href === pathname)?.label ?? t("appTitle");

  return (
    <>
      {/* Desktop Fixed Sidebar (slim w-20 rail for Super Admin, w-64 for Farmer/Agronomist) */}
      {sidebarOpen && (
        <aside
          className={`print:hidden hidden md:fixed md:inset-y-0 md:left-0 md:z-30 md:block ${
            isAdminRail ? "md:w-20" : "md:w-64"
          }`}
        >
          {sidebarContent}
        </aside>
      )}

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="print:hidden fixed inset-0 z-50 flex md:hidden">
          <div className={`${isAdminRail ? "w-20" : "w-64"} shadow-2xl`}>{sidebarContent}</div>
          <div className="flex-1 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Top Bar (Frosted Glass, Full Width) */}
      <header
        className={`print:hidden sticky top-0 z-20 border-b border-slate-200/60 bg-white/75 backdrop-blur-xl transition-all ${
          sidebarOpen ? (isAdminRail ? "md:pl-20" : "md:pl-64") : "md:pl-0"
        }`}
      >
        <div className="flex w-full items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== "undefined" && window.innerWidth < 768) {
                  setMobileOpen((prev) => !prev);
                } else {
                  toggleSidebar();
                }
              }}
              className={`rounded-xl border border-slate-200/80 bg-white p-1.5 text-slate-700 shadow-xs hover:bg-slate-50 ${
                sidebarOpen ? "md:hidden" : "inline-flex"
              }`}
              aria-label="Open sidebar"
              title="Open sidebar"
            >
              {sidebarOpen ? <Menu className="h-5 w-5" /> : <PanelLeftOpen className="h-5 w-5" />}
            </button>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900">{pageTitle}</h1>
              <p className="hidden text-xs text-slate-500 sm:block">
                {user ? `${t("hello")}, ${user.name.split(" ")[0]} · ${t("appSubtitle")}` : t("appSubtitle")}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`hidden sm:inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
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
                className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-700"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {pendingCount}
              </button>
            )}

            <CustomSelect
              ariaLabel="Language"
              compact
              value={lang}
              onChange={(val) => setLang(val as LanguageCode)}
              leadingIcon={<Globe className="h-3.5 w-3.5 text-slate-500" />}
              options={(Object.keys(LANGUAGE_LABELS) as LanguageCode[]).map((code) => ({
                value: code,
                label: LANGUAGE_LABELS[code],
              }))}
            />

            {/* Top-Right Bell Icon */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Notifications"
                className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-600 px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="fixed inset-x-3 top-16 z-40 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-80">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
                    <span className="text-xs font-bold text-slate-900">{t("notifications")}</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleMarkAllRead()}
                        className="text-[11px] font-semibold text-forest-700 hover:underline"
                      >
                        {t("markAllRead")}
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="px-4 py-6 text-center text-xs text-slate-500">
                        {t("noNotifications")}
                      </p>
                    ) : (
                      notifications.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => void handleNotificationClick(item)}
                          className={`block w-full px-4 py-2.5 text-left transition hover:bg-slate-50 ${
                            item.is_read ? "bg-white" : "bg-forest-50/70"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900">
                              {trNotif(item.title)}
                            </span>
                            {!item.is_read && <span className="h-2 w-2 rounded-full bg-amber-600" />}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-600">{trNotif(item.message)}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Floating Pill Dock (role-scoped) */}
      {user && (
        <nav
          aria-label="Mobile quick navigation"
          className="print:hidden fixed bottom-3 left-3 right-3 z-30 flex rounded-2xl border border-white/80 bg-white/90 p-1 shadow-lg shadow-forest-800/10 backdrop-blur-xl md:hidden"
        >
          {(user.role === "farmer"
            ? [
                { href: "/farmer", label: t("navNew"), icon: PlusCircle },
                { href: "/farmer/guide", label: t("navGuide"), icon: BookOpen },
                { href: "/farmer/map", label: t("navAnalyticalMap"), icon: MapPin },
                { href: "/farmer/history", label: t("navHistory"), icon: History },
              ]
            : user.role === "agronomist"
              ? [
                  { href: "/agronomist", label: t("navReviewQueue"), icon: Stethoscope },
                  { href: "/agronomist/map", label: t("navRegionalMap"), icon: MapPin },
                  { href: "#settings", label: t("profileSettings"), icon: Settings, isSettings: true },
                ]
              : [
                  { href: "/admin", label: t("navAdminOverview"), icon: BarChart3 },
                  { href: "/admin/logs", label: t("navAdminLogs"), icon: MapPin },
                  { href: "/admin/users", label: t("navAdminUsers"), icon: Users },
                  { href: "/admin/audit", label: t("navAdminAudit"), icon: ClipboardList },
                ]
          ).map((item) => {
            const Icon = item.icon;
            if ("isSettings" in item && item.isSettings) {
              return (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => setProfileModalOpen(true)}
                  className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold ${
                    profileModalOpen ? "text-forest-700" : "text-slate-500"
                  }`}
                >
                  <Icon className={`h-5 w-5 ${profileModalOpen ? "text-forest-600" : "text-slate-400"}`} />
                  {item.label}
                </button>
              );
            }
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold ${
                  active ? "text-forest-700" : "text-slate-500"
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? "text-forest-600" : "text-slate-400"}`} />
                {item.label}
              </Link>
            );
          })}
        </nav>
      )}

      {/* Report Issue / Feedback Modal */}
      {supportModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          onClick={() => setSupportModal(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-bold text-slate-900">
              {supportModal === "issue" ? "Report an Issue" : "Share Feedback"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {supportModal === "issue"
                ? "Let the admin team know about a bug, camera problem, or incorrect scan."
                : "Tell us how we can improve Maize Leaf Doctor for your farm."}
            </p>
            <form noValidate onSubmit={handleSubmitSupport} className="mt-4 space-y-3">
              <input
                type="text"
                placeholder="Subject"
                value={supportSubject}
                onChange={(e) => setSupportSubject(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-forest-600"
              />
              <textarea
                rows={4}
                placeholder="Write your details..."
                value={supportMessage}
                onChange={(e) => setSupportMessage(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-forest-600"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSupportModal(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sendingSupport}
                  className="rounded-xl bg-forest-600 px-4 py-2 text-xs font-semibold text-white hover:bg-forest-700 disabled:opacity-50"
                >
                  {sendingSupport ? "Sending..." : "Submit"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmLogoutOpen}
        title="Sign Out?"
        message="Are you sure you want to sign out of your account?"
        confirmLabel="Sign Out"
        danger
        onCancel={() => setConfirmLogoutOpen(false)}
        onConfirm={confirmLogout}
      />

      <ProfileSettingsModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
      />
    </>
  );
}
