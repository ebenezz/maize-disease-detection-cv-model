"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad(monthIndex + 1)}-${pad(day)}`;
}

export function CustomDatePicker({
  value,
  onChange,
  placeholder = "Select date",
  ariaLabel,
  className = "",
}: {
  value: string;
  onChange: (isoDate: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pickerView, setPickerView] = useState<"days" | "months" | "years">("days");
  const [coords, setCoords] = useState<{ top: number; left: number; openUp: boolean }>({
    top: 0,
    left: 0,
    openUp: false,
  });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const parsed = value ? new Date(`${value}T00:00:00`) : new Date();
  const [viewYear, setViewYear] = useState(parsed.getFullYear());
  const [viewMonth, setViewMonth] = useState(parsed.getMonth());
  const [yearWindowStart, setYearWindowStart] = useState(Math.floor(parsed.getFullYear() / 12) * 12);

  useEffect(() => {
    if (value) {
      const d = new Date(`${value}T00:00:00`);
      if (!Number.isNaN(d.getTime())) {
        setViewYear(d.getFullYear());
        setViewMonth(d.getMonth());
        setYearWindowStart(Math.floor(d.getFullYear() / 12) * 12);
      }
    }
  }, [value]);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popoverWidth = 288;
    const popoverHeight = 330;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < popoverHeight && rect.top > popoverHeight;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - popoverWidth - 8));
    const top = openUp ? rect.top - 8 : rect.bottom + 8;
    setCoords({ top, left, openUp });
  }, []);

  useEffect(() => {
    if (!open) {
      setPickerView("days");
      return;
    }
    updatePosition();

    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        popoverRef.current &&
        !popoverRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const handleScrollOrResize = () => updatePosition();

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [open, updatePosition]);

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const prevStep = () => {
    if (pickerView === "years") {
      setYearWindowStart((y) => y - 12);
      return;
    }
    if (pickerView === "months") {
      setViewYear((y) => y - 1);
      return;
    }
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextStep = () => {
    if (pickerView === "years") {
      setYearWindowStart((y) => y + 12);
      return;
    }
    if (pickerView === "months") {
      setViewYear((y) => y + 1);
      return;
    }
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const today = new Date();
  const todayIso = toIsoDate(today.getFullYear(), today.getMonth(), today.getDate());

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-xs transition hover:border-slate-300 focus:border-forest-600 focus:outline-none"
      >
        <span className="flex items-center gap-2 truncate">
          <Calendar className="h-4 w-4 shrink-0 text-forest-600" />
          <span className={value ? "text-slate-900" : "text-slate-400"}>{value || placeholder}</span>
        </span>
        {value && (
          <span
            role="button"
            tabIndex={0}
            aria-label="Clear date"
            onClick={(e) => {
              e.stopPropagation();
              onChange("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.stopPropagation();
                onChange("");
              }
            }}
            className="rounded-md p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-3.5 w-3.5" />
          </span>
        )}
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              width: 288,
              transform: coords.openUp ? "translateY(-100%)" : undefined,
              zIndex: 9999,
            }}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-1 pb-3">
              <button
                type="button"
                onClick={prevStep}
                aria-label="Previous"
                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPickerView((v) => (v === "months" ? "days" : "months"))}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold transition ${
                    pickerView === "months"
                      ? "bg-forest-100 text-forest-700"
                      : "text-slate-900 hover:bg-slate-100"
                  }`}
                >
                  {MONTHS[viewMonth]}
                  <ChevronDown className="h-3 w-3 text-slate-400" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setYearWindowStart(Math.floor(viewYear / 12) * 12);
                    setPickerView((v) => (v === "years" ? "days" : "years"));
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold transition ${
                    pickerView === "years"
                      ? "bg-forest-100 text-forest-700"
                      : "text-slate-900 hover:bg-slate-100"
                  }`}
                >
                  {viewYear}
                  <ChevronDown className="h-3 w-3 text-slate-400" />
                </button>
              </div>

              <button
                type="button"
                onClick={nextStep}
                aria-label="Next"
                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {pickerView === "months" && (
              <div className="grid grid-cols-3 gap-2 py-1">
                {SHORT_MONTHS.map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      setViewMonth(idx);
                      setPickerView("days");
                    }}
                    className={`rounded-xl py-2.5 text-xs font-semibold transition ${
                      idx === viewMonth
                        ? "bg-forest-600 text-white shadow-xs"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {pickerView === "years" && (
              <div className="grid grid-cols-3 gap-2 py-1">
                {Array.from({ length: 12 }).map((_, idx) => {
                  const yr = yearWindowStart + idx;
                  return (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => {
                        setViewYear(yr);
                        setPickerView("days");
                      }}
                      className={`rounded-xl py-2.5 text-xs font-semibold transition ${
                        yr === viewYear
                          ? "bg-forest-600 text-white shadow-xs"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {yr}
                    </button>
                  );
                })}
              </div>
            )}

            {pickerView === "days" && (
              <>
                <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-slate-400">
                  {DAYS.map((d) => (
                    <div key={d} className="py-1">
                      {d}
                    </div>
                  ))}
                </div>

                <div className="mt-1 grid grid-cols-7 gap-1 text-center text-xs">
                  {Array.from({ length: firstDayOfMonth }).map((_, idx) => (
                    <div key={`empty-${idx}`} />
                  ))}
                  {Array.from({ length: daysInMonth }).map((_, idx) => {
                    const day = idx + 1;
                    const iso = toIsoDate(viewYear, viewMonth, day);
                    const isSelected = value === iso;
                    const isToday = iso === todayIso;
                    return (
                      <button
                        key={iso}
                        type="button"
                        onClick={() => {
                          onChange(iso);
                          setOpen(false);
                        }}
                        className={`rounded-lg py-1.5 font-semibold transition ${
                          isSelected
                            ? "bg-forest-600 text-white shadow-xs"
                            : isToday
                              ? "bg-forest-100 text-forest-700"
                              : "text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  onChange(todayIso);
                  setPickerView("days");
                  setOpen(false);
                }}
                className="font-semibold text-forest-700 hover:underline"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
                className="font-semibold text-slate-500 hover:text-slate-800"
              >
                Clear
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
