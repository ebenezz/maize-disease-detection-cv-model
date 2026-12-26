"use client";

import { useRef } from "react";

export function CustomSlider({
  value,
  min = 30,
  max = 95,
  step = 1,
  onChange,
  ariaLabel,
}: {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (next: number) => void;
  ariaLabel?: string;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));

  const updateFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const raw = min + ratio * (max - min);
    const snapped = Math.round(raw / step) * step;
    onChange(Math.max(min, Math.min(max, snapped)));
  };

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (e.buttons === 1) updateFromClientX(e.clientX);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowUp") {
          e.preventDefault();
          onChange(Math.min(max, value + step));
        } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
          e.preventDefault();
          onChange(Math.max(min, value - step));
        }
      }}
      className="relative flex h-7 flex-1 cursor-pointer select-none items-center focus:outline-none"
    >
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200/90">
        <div className="h-full rounded-full bg-forest-600 transition-all" style={{ width: `${pct}%` }} />
      </div>
      <div
        className="absolute h-5 w-5 -translate-x-1/2 rounded-full border-2 border-white bg-forest-700 shadow-md transition-transform hover:scale-110"
        style={{ left: `${pct}%` }}
      />
    </div>
  );
}
