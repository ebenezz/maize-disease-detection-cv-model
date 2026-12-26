"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import type { Role } from "@/lib/types";
import { useAppContext } from "./AppProvider";
import { AppHeader } from "./AppHeader";

export function RoleGuard({
  allowedRoles,
  children,
}: {
  allowedRoles: Role[];
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { user, authLoading, sidebarOpen } = useAppContext();

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login");
    }
  }, [authLoading, user, router]);

  if (authLoading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-600">
        Loading workspace...
      </div>
    );
  }

  if (!allowedRoles.includes(user.role)) {
    return (
      <div className="min-h-screen">
        <AppHeader />
        <main className="mx-auto max-w-xl px-4 py-10 md:pl-72">
          <div className="glass-card rounded-3xl border border-rose-200 p-6 text-center">
            <h2 className="text-lg font-bold text-rose-700">Access Restricted</h2>
            <p className="mt-2 text-sm text-slate-600">
              Your account role (<strong>{user.role.replace("_", " ")}</strong>) does not have permission to open this screen.
            </p>
          </div>
        </main>
      </div>
    );
  }

  const isAdminRail = user.role === "super_admin";

  return (
    <div className="min-h-screen">
      <AppHeader />
      <div className={`transition-all ${sidebarOpen ? (isAdminRail ? "md:pl-20" : "md:pl-64") : "md:pl-0"}`}>
        <main className="w-full px-5 pb-28 pt-7 sm:px-8 lg:px-10 md:pb-10">{children}</main>
      </div>
    </div>
  );
}
