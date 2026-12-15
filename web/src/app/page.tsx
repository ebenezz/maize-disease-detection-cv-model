"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAppContext } from "@/components/AppProvider";

export default function HomePage() {
  const router = useRouter();
  const { user, authLoading } = useAppContext();

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (user.role === "super_admin") router.replace("/admin");
    else if (user.role === "agronomist") router.replace("/agronomist");
    else router.replace("/farmer");
  }, [user, authLoading, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-forest-50 text-sm text-slate-600">
      Redirecting to your dashboard...
    </div>
  );
}
