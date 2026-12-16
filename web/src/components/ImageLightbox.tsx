"use client";

import { X } from "lucide-react";

export function ImageLightbox({
  src,
  caption,
  onClose,
}: {
  src: string | null;
  caption?: string;
  onClose: () => void;
}) {
  if (!src) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] max-w-2xl overflow-hidden rounded-2xl bg-white p-3 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close image preview"
          className="absolute right-3 top-3 rounded-full bg-slate-900/75 p-1.5 text-white hover:bg-slate-900"
        >
          <X className="h-4 w-4" />
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={caption || "Maize leaf preview"} className="max-h-[78vh] w-auto rounded-xl object-contain" />
        {caption && <p className="mt-2 text-center text-xs font-medium text-slate-600">{caption}</p>}
      </div>
    </div>
  );
}
