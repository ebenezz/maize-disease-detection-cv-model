"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  clearAuthSession,
  fetchMe,
  fetchModelInfo,
  getStoredToken,
  getStoredUser,
  loginRequest,
  registerRequest,
  saveAuthSession,
  syncOfflineLogs,
  updateProfileRequest,
} from "@/lib/api";
import { UI_STRINGS, type LanguageCode } from "@/lib/i18n";
import { listOfflineLogs, removeOfflineLogs } from "@/lib/offlineQueue";
import type { ModelInfo, User } from "@/lib/types";

interface ToastItem {
  id: number;
  message: string;
  variant: "success" | "error" | "info";
}

interface AppContextValue {
  user: User | null;
  authLoading: boolean;
  lang: LanguageCode;
  setLang: (lang: LanguageCode) => void;
  t: (key: string) => string;
  isOnline: boolean;
  pendingCount: number;
  modelInfo: ModelInfo | null;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  updateProfile: (name: string) => Promise<User>;
  logout: () => void;
  refreshPendingCount: () => Promise<void>;
  syncPending: () => Promise<number>;
  showToast: (message: string, variant?: "success" | "error" | "info") => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const LANG_STORAGE_KEY = "maize_lang_v2";

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [lang, setLangState] = useState<LanguageCode>("en");
  const [isOnline, setIsOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const [modelInfo, setModelInfo] = useState<ModelInfo | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((prev) => !prev);
  }, []);

  const showToast = useCallback((message: string, variant: "success" | "error" | "info" = "info") => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, message, variant }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  const refreshPendingCount = useCallback(async () => {
    try {
      const items = await listOfflineLogs();
      setPendingCount(items.length);
    } catch {
      setPendingCount(0);
    }
  }, []);

  const syncPending = useCallback(async (): Promise<number> => {
    if (!getStoredToken() || !navigator.onLine) return 0;
    const pending = await listOfflineLogs();
    if (!pending.length) return 0;
    const res = await syncOfflineLogs(pending);
    await removeOfflineLogs(pending.map((item) => item.client_id));
    await refreshPendingCount();
    return res.synced_count;
  }, [refreshPendingCount]);

  useEffect(() => {
    const savedLang = localStorage.getItem(LANG_STORAGE_KEY) as LanguageCode | null;
    if (savedLang && (savedLang === "en" || savedLang === "am" || savedLang === "sw")) {
      setLangState(savedLang);
    }
    setIsOnline(navigator.onLine);
    void refreshPendingCount();

    const handleOnline = () => {
      setIsOnline(true);
      void syncPending().catch(() => undefined);
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [refreshPendingCount, syncPending]);

  useEffect(() => {
    let active = true;
    async function hydrateSession() {
      const token = getStoredToken();
      const cachedUser = getStoredUser();
      if (!token) {
        if (active) {
          setUser(null);
          setAuthLoading(false);
        }
        return;
      }

      if (cachedUser && active) {
        setUser(cachedUser);
      }

      try {
        const verified = await fetchMe();
        if (active) {
          saveAuthSession(token, verified);
          setUser(verified);
        }
        const info = await fetchModelInfo().catch(() => null);
        if (active && info) setModelInfo(info);
      } catch {
        // Keep cached user when offline; clear session if token was rejected online
        if (navigator.onLine && active) {
          clearAuthSession();
          setUser(null);
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    }
    void hydrateSession();
    return () => {
      active = false;
    };
  }, []);

  const setLang = useCallback((nextLang: LanguageCode) => {
    setLangState(nextLang);
    localStorage.setItem(LANG_STORAGE_KEY, nextLang);
  }, []);

  const t = useCallback(
    (key: string) => UI_STRINGS[lang][key] ?? UI_STRINGS.en[key] ?? key,
    [lang]
  );

  const login = useCallback(async (email: string, password: string): Promise<User> => {
    const res = await loginRequest(email, password);
    saveAuthSession(res.access_token, res.user);
    setUser(res.user);
    const info = await fetchModelInfo().catch(() => null);
    if (info) setModelInfo(info);
    return res.user;
  }, []);

  const register = useCallback(async (name: string, email: string, password: string): Promise<User> => {
    const res = await registerRequest(name, email, password);
    saveAuthSession(res.access_token, res.user);
    setUser(res.user);
    const info = await fetchModelInfo().catch(() => null);
    if (info) setModelInfo(info);
    return res.user;
  }, []);

  const updateProfile = useCallback(async (name: string): Promise<User> => {
    const res = await updateProfileRequest(name);
    saveAuthSession(res.access_token, res.user);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    clearAuthSession();
    setUser(null);
    setModelInfo(null);
  }, []);

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        lang,
        setLang,
        t,
        isOnline,
        pendingCount,
        modelInfo,
        sidebarOpen,
        setSidebarOpen,
        toggleSidebar,
        login,
        register,
        updateProfile,
        logout,
        refreshPendingCount,
        syncPending,
        showToast,
      }}
    >
      {children}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="print:hidden fixed bottom-20 right-4 z-50 flex max-w-sm flex-col gap-2 sm:bottom-5"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`rounded-xl border px-4 py-2.5 text-sm font-medium shadow-lg backdrop-blur-sm transition ${
                toast.variant === "success"
                  ? "border-forest-600 bg-forest-800 text-white"
                  : toast.variant === "error"
                    ? "border-rose-300 bg-rose-700 text-white"
                    : "border-slate-200 bg-slate-900 text-white"
              }`}
            >
              {toast.message}
            </div>
          ))}
        </div>
      )}
    </AppContext.Provider>
  );
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useAppContext must be used inside AppProvider");
  return ctx;
}
