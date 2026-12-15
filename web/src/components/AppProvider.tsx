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
} from "@/lib/api";
import { UI_STRINGS, type LanguageCode } from "@/lib/i18n";
import { listOfflineLogs, removeOfflineLogs } from "@/lib/offlineQueue";
import type { ModelInfo, User } from "@/lib/types";

interface AppContextValue {
  user: User | null;
  authLoading: boolean;
  lang: LanguageCode;
  setLang: (lang: LanguageCode) => void;
  t: (key: string) => string;
  isOnline: boolean;
  pendingCount: number;
  modelInfo: ModelInfo | null;
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  logout: () => void;
  refreshPendingCount: () => Promise<void>;
  syncPending: () => Promise<number>;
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
        login,
        register,
        logout,
        refreshPendingCount,
        syncPending,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useAppContext must be used inside AppProvider");
  return ctx;
}
