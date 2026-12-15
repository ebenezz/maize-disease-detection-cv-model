"use client";

import dynamic from "next/dynamic";
import type { ScanLog } from "@/lib/types";

const DynamicMap = dynamic(
  () => import("./FieldMapClient").then((mod) => mod.FieldMapClient),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-72 w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-500">
        Loading field map...
      </div>
    ),
  }
);

export function FieldMap({ logs }: { logs: ScanLog[] }) {
  return <DynamicMap logs={logs} />;
}
