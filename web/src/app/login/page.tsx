"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Globe, Leaf, Loader2 } from "lucide-react";
import { useAppContext } from "@/components/AppProvider";
import { CustomSelect } from "@/components/CustomSelect";
import { forgotPasswordRequest, resetPasswordRequest } from "@/lib/api";
import { LANGUAGE_LABELS, type LanguageCode } from "@/lib/i18n";
import type { Role } from "@/lib/types";

const DEMO_ACCOUNTS: Array<{ label: string; email: string; password: string; role: Role }> = [
  { label: "Farmer", email: "farmer@maize.local", password: "farmer123", role: "farmer" },
  { label: "Agronomist", email: "agronomist@maize.local", password: "agro123", role: "agronomist" },
  { label: "Super Admin", email: "admin@maize.local", password: "admin123", role: "super_admin" },
];

/**
 * Full-card unified paper-cutout + layered botanical artwork for Desktop.
 * The left side is seamless white paper curving organically over deep-green leaves,
 * with a sweeping white cutout pocket in the bottom-right corner.
 */
function fernLeafletPath(
  x: number,
  y: number,
  angleDeg: number,
  len: number,
  topCurve: number,
  bottomCurve: number,
  midFactor = 0.5
): string {
  const rad = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(rad) * len;
  const dy = Math.sin(rad) * len;
  const q1x = (x + dx * midFactor).toFixed(2);
  const q1y = (y + dy * midFactor - topCurve).toFixed(2);
  const ex = (x + dx).toFixed(2);
  const ey = (y + dy).toFixed(2);
  const q2x = (x + dx * 0.45).toFixed(2);
  const q2y = (y + dy * 0.45 + bottomCurve).toFixed(2);
  return `M${x},${y} Q${q1x},${q1y} ${ex},${ey} Q${q2x},${q2y} ${x},${y} Z`;
}

function DesktopCutoutBackground() {
  const upperFernLeft = [
    { x: 1030, y: 185, a: -48, l: 70 },
    { x: 1065, y: 158, a: -44, l: 78 },
    { x: 1102, y: 132, a: -40, l: 82 },
    { x: 1140, y: 108, a: -36, l: 78 },
    { x: 1178, y: 86, a: -32, l: 70 },
    { x: 1216, y: 66, a: -28, l: 60 },
    { x: 1254, y: 48, a: -24, l: 48 },
  ];
  const upperFernRight = [
    { x: 1045, y: 195, a: 28, l: 74 },
    { x: 1082, y: 168, a: 24, l: 82 },
    { x: 1120, y: 142, a: 20, l: 84 },
    { x: 1158, y: 118, a: 16, l: 78 },
    { x: 1196, y: 96, a: 12, l: 68 },
    { x: 1234, y: 76, a: 8, l: 56 },
  ];
  const mainFernPairs = [
    { x: 890, y: 455, l: 86, a1: -58, a2: 18 },
    { x: 932, y: 438, l: 98, a1: -54, a2: 16 },
    { x: 976, y: 422, l: 104, a1: -50, a2: 14 },
    { x: 1020, y: 406, l: 102, a1: -46, a2: 12 },
    { x: 1064, y: 392, l: 96, a1: -42, a2: 10 },
    { x: 1108, y: 380, l: 86, a1: -38, a2: 8 },
    { x: 1150, y: 368, l: 74, a1: -34, a2: 6 },
    { x: 1192, y: 358, l: 60, a1: -30, a2: 4 },
    { x: 1230, y: 348, l: 46, a1: -26, a2: 2 },
  ];
  const bottomPeekFern = [
    { x: 705, y: 742, l: 46, a1: -70, a2: 8 },
    { x: 728, y: 715, l: 54, a1: -65, a2: 6 },
    { x: 752, y: 688, l: 56, a1: -60, a2: 4 },
    { x: 775, y: 662, l: 52, a1: -55, a2: 2 },
    { x: 798, y: 636, l: 44, a1: -50, a2: 0 },
    { x: 818, y: 612, l: 34, a1: -45, a2: -2 },
    { x: 836, y: 592, l: 24, a1: -40, a2: -4 },
  ];

  return (
    <svg
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none fixed inset-0 hidden h-full w-full select-none md:block"
      aria-hidden="true"
    >
      <defs>
        <filter id="paper-shadow-1" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="12" dy="7" stdDeviation="14" floodColor="#07100a" floodOpacity="0.46" />
        </filter>
        <filter id="paper-shadow-2" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="9" dy="5" stdDeviation="10" floodColor="#07100a" floodOpacity="0.34" />
        </filter>
        <filter id="foliage-shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="-5" dy="8" stdDeviation="10" floodColor="#040b06" floodOpacity="0.6" />
        </filter>
        <linearGradient id="leaf-deep" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#263f2e" />
          <stop offset="100%" stopColor="#132118" />
        </linearGradient>
        <linearGradient id="leaf-mid" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#35543e" />
          <stop offset="100%" stopColor="#1b2f22" />
        </linearGradient>
        <linearGradient id="leaf-light" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#44684f" />
          <stop offset="100%" stopColor="#243d2c" />
        </linearGradient>
      </defs>

      {/* Deepest forest recess */}
      <rect width="1440" height="900" fill="#132017" />

      {/* Back layer: broad tropical leaves filling the right pocket */}
      <g filter="url(#foliage-shadow)">
        <path
          d="M960,-50 C1100,-40 1250,30 1400,140 C1330,220 1210,265 1070,245 C970,230 920,140 960,-50 Z"
          fill="url(#leaf-deep)"
        />
        <path
          d="M1480,-20 C1355,20 1245,110 1165,240 C1270,275 1380,270 1480,220 Z"
          fill="url(#leaf-mid)"
        />
        <path
          d="M800,250 C940,175 1130,165 1330,225 C1230,335 1065,390 880,370 C815,360 785,310 800,250 Z"
          fill="url(#leaf-deep)"
        />
        <path
          d="M1490,220 C1330,225 1185,295 1080,425 C1215,460 1365,450 1490,390 Z"
          fill="url(#leaf-mid)"
        />
        <path
          d="M710,500 C880,400 1110,380 1380,445 C1240,565 1020,625 760,595 Z"
          fill="url(#leaf-deep)"
        />
      </g>

      {/* Mid layer: crisp delicate fern fronds */}
      <g filter="url(#foliage-shadow)">
        <path d="M995,210 C1100,135 1205,70 1315,15" stroke="#2c4734" strokeWidth="4" fill="none" strokeLinecap="round" />
        {upperFernLeft.map((p, i) => (
          <path
            key={`ufl-${i}`}
            d={fernLeafletPath(p.x, p.y, p.a, p.l, 6, 7)}
            fill="url(#leaf-mid)"
          />
        ))}
        {upperFernRight.map((p, i) => (
          <path
            key={`ufr-${i}`}
            d={fernLeafletPath(p.x, p.y, p.a, p.l, 6, 7)}
            fill="url(#leaf-light)"
          />
        ))}

        <path d="M845,475 C990,410 1135,365 1300,332" stroke="#31503b" strokeWidth="5" fill="none" strokeLinecap="round" />
        {mainFernPairs.map((p, i) => (
          <g key={`mfp-${i}`}>
            <path
              d={fernLeafletPath(p.x, p.y, p.a1, p.l, 7, 8, 0.55)}
              fill="url(#leaf-light)"
            />
            <path
              d={fernLeafletPath(p.x, p.y, p.a2, p.l, 6, 7, 0.55)}
              fill="url(#leaf-mid)"
            />
          </g>
        ))}
      </g>

      {/* Stacked white paper layers: ~25% top opening (x≈1060..1115) curving down full height, with bottom-right white edge rising ~45% (y≈465..520) */}
      <path
        d="M0,0 L1115,0 C1085,78 1095,155 1015,215 C935,275 860,322 895,392 C928,458 820,515 775,585 C735,648 665,698 605,726 C725,735 865,672 985,555 C1105,438 1235,415 1445,455 L1445,900 L0,900 Z"
        fill="#d7ddd9"
        filter="url(#paper-shadow-2)"
      />
      <path
        d="M0,0 L1096,0 C1070,82 1076,162 996,222 C916,282 838,328 874,398 C908,464 802,520 756,590 C716,652 648,702 588,728 C712,742 854,686 978,572 C1102,458 1235,438 1445,478 L1445,900 L0,900 Z"
        fill="#ebeeec"
        filter="url(#paper-shadow-2)"
      />
      <path
        d="M0,0 L1078,0 C1050,84 1058,166 978,228 C898,288 818,334 854,406 C888,472 784,526 738,596 C698,658 632,706 572,732 C700,750 844,700 972,590 C1100,480 1238,462 1445,500 L1445,900 L0,900 Z"
        fill="#f7f8f7"
        filter="url(#paper-shadow-1)"
      />
      <path
        d="M0,0 L1060,0 C1032,88 1038,172 958,234 C878,294 798,342 835,414 C868,480 766,534 722,604 C684,664 616,712 556,736 C688,758 836,716 968,610 C1100,504 1242,488 1445,522 L1445,900 L0,900 Z"
        fill="#ffffff"
        filter="url(#paper-shadow-1)"
      />

      {/* Signature foreground fern leaf peeking out over the bottom-left cutout tip */}
      <g filter="url(#foliage-shadow)">
        <path d="M685,755 C732,692 788,630 844,570" stroke="#243c2c" strokeWidth="4" fill="none" strokeLinecap="round" />
        {bottomPeekFern.map((p, i) => (
          <g key={`bpf-${i}`}>
            <path
              d={fernLeafletPath(p.x, p.y, p.a1, p.l, 4, 5)}
              fill="url(#leaf-mid)"
            />
            <path
              d={fernLeafletPath(p.x, p.y, p.a2, p.l, 4, 5)}
              fill="url(#leaf-light)"
            />
          </g>
        ))}
      </g>
    </svg>
  );
}

/**
 * Full-screen botanical cutout artwork for Mobile view behind the frosted glass card.
 */
function MobileCutoutBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 select-none overflow-hidden bg-[#1a2c20] md:hidden">
      <svg
        viewBox="0 0 500 800"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <filter id="mob-cut-1" x="-20%" y="-10%" width="140%" height="120%">
            <feDropShadow dx="8" dy="4" stdDeviation="10" floodColor="#09120c" floodOpacity="0.45" />
          </filter>
          <filter id="mob-cut-2" x="-20%" y="-10%" width="140%" height="120%">
            <feDropShadow dx="6" dy="3" stdDeviation="8" floodColor="#09120c" floodOpacity="0.32" />
          </filter>
          <filter id="mob-leaf-shadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="-4" dy="6" stdDeviation="8" floodColor="#07100a" floodOpacity="0.5" />
          </filter>
        </defs>

        <rect width="500" height="800" fill="#17271c" />

        <g filter="url(#mob-leaf-shadow)">
          <path d="M270,-30 C390,20 470,140 520,260 C430,240 330,190 250,115 Z" fill="#233a2b" />
          <path d="M520,160 C400,180 300,260 240,370 C340,380 440,345 530,280 Z" fill="#2f4d39" />
          <path d="M170,510 C260,420 390,385 530,430 C460,520 330,565 190,555 Z" fill="#233a2b" />
          <path d="M140,420 C235,360 350,320 490,295 C375,355 255,395 155,445 Z" fill="#3a5d45" />
        </g>

        {/* Bottom-right white cutout island */}
        <path
          d="M240,800 C275,700 325,580 415,535 C455,515 485,515 505,520 L505,800 Z"
          fill="#dce2dd"
          filter="url(#mob-cut-2)"
        />
        <path
          d="M275,800 C308,715 355,605 438,562 C468,546 492,546 505,550 L505,800 Z"
          fill="#ffffff"
          filter="url(#mob-cut-1)"
        />

        {/* Left vertical layered waves */}
        <path
          d="M0,0 L175,0 C145,65 130,120 165,185 C200,250 115,305 100,375 C85,445 175,480 150,550 C128,610 70,645 85,720 C95,765 75,785 50,800 L0,800 Z"
          fill="#b8c3bb"
          filter="url(#mob-cut-2)"
        />
        <path
          d="M0,0 L148,0 C118,68 104,125 138,192 C172,258 90,312 74,382 C58,452 148,488 124,558 C104,618 46,652 60,725 C70,768 50,788 26,800 L0,800 Z"
          fill="#dfe5e0"
          filter="url(#mob-cut-2)"
        />
        <path
          d="M0,0 L122,0 C92,70 78,130 112,198 C146,265 66,318 50,388 C34,458 124,495 100,565 C80,624 24,658 38,730 C46,770 28,790 10,800 L0,800 Z"
          fill="#ffffff"
          filter="url(#mob-cut-1)"
        />
      </svg>
    </div>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const { login, register, lang, setLang, t, showToast } = useAppContext();
  const [mode, setMode] = useState<"login" | "register" | "forgot">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("farmer@maize.local");
  const [password, setPassword] = useState("farmer123");
  const [showPassword, setShowPassword] = useState(false);
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [demoCodeHint, setDemoCodeHint] = useState<string | null>(null);
  const [resetStage, setResetStage] = useState<"request" | "confirm">("request");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const redirectByRole = (role: Role) => {
    if (role === "super_admin") router.push("/admin");
    else if (role === "agronomist") router.push("/agronomist");
    else router.push("/farmer");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !email.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (mode === "register" && name.trim().length < 2) {
      setError("Full name must be at least 2 characters.");
      return;
    }
    if (mode !== "forgot" && password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (mode === "forgot" && resetStage === "confirm") {
      if (!resetCode.trim()) {
        setError("Please enter the 6-digit reset code.");
        return;
      }
      if (newPassword.length < 6) {
        setError("New password must be at least 6 characters.");
        return;
      }
    }
    setSubmitting(true);
    try {
      if (mode === "forgot") {
        if (resetStage === "request") {
          const res = await forgotPasswordRequest(email);
          setDemoCodeHint(res.demo_reset_code);
          if (res.demo_reset_code) setResetCode(res.demo_reset_code);
          setResetStage("confirm");
          showToast(res.message, "info");
        } else {
          await resetPasswordRequest(email, resetCode, newPassword);
          showToast("Password reset! You can now sign in.", "success");
          setPassword(newPassword);
          setMode("login");
          setResetStage("request");
          setDemoCodeHint(null);
        }
        return;
      }

      const authed =
        mode === "login"
          ? await login(email, password)
          : await register(name, email, password);
      redirectByRole(authed.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickDemo = async (account: (typeof DEMO_ACCOUNTS)[number]) => {
    setError(null);
    setSubmitting(true);
    try {
      const authed = await login(account.email, account.password);
      redirectByRole(authed.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo login failed");
    } finally {
      setSubmitting(false);
    }
  };

  const headingText =
    mode === "login"
      ? t("signIn")
      : mode === "register"
        ? t("createAccount")
        : t("resetPassword");

  return (
    <div className="relative flex min-h-screen w-full items-center overflow-hidden bg-white px-4 py-8 sm:px-6 md:px-14">
      {/* Desktop full-screen paper-cutout + botanical artwork (no card) */}
      <DesktopCutoutBackground />

      {/* Mobile full-screen botanical cutout behind frosted glass card */}
      <MobileCutoutBackground />

      {/* Form Column (Positioned directly on the white cutout canvas on desktop, frosted card on mobile) */}
      <div className="relative z-10 mx-auto w-full max-w-md md:mx-0 md:ml-8 md:w-[40%] md:max-w-[420px]">
        <div className="rounded-[28px] border border-white/75 bg-white/80 p-6 shadow-2xl backdrop-blur-xl md:rounded-none md:border-0 md:bg-transparent md:p-0 md:shadow-none md:backdrop-blur-none">
            {/* Top Utility Row: Brand + Language */}
            <div className="mb-10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#34493b] text-white shadow-sm">
                  <Leaf className="h-4.5 w-4.5" />
                </div>
                <span className="text-sm font-bold tracking-tight text-slate-800">
                  {t("appTitle")}
                </span>
              </div>
              <CustomSelect
                ariaLabel="Language"
                compact
                value={lang}
                onChange={(val) => setLang(val as LanguageCode)}
                leadingIcon={<Globe className="h-3.5 w-3.5 text-slate-500" />}
                className="w-36 shrink-0"
                options={(Object.keys(LANGUAGE_LABELS) as LanguageCode[]).map((code) => ({
                  value: code,
                  label: LANGUAGE_LABELS[code],
                }))}
              />
            </div>

            {/* Centered Form Body */}
            <div className="mx-auto w-full max-w-[360px]">
              <h1 className="text-center text-3xl font-bold tracking-tight text-slate-900 md:text-4xl">
                {headingText}
              </h1>

              {mode === "forgot" && (
                <div className="mt-3 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setMode("login");
                      setResetStage("request");
                      setError(null);
                    }}
                    className="text-xs font-semibold text-[#34493b] hover:underline"
                  >
                    ← Back to {t("signIn")}
                  </button>
                </div>
              )}

              <form noValidate onSubmit={handleSubmit} className="mt-7 space-y-4">
                {mode === "register" && (
                  <div>
                    <label className="mb-1.5 block pl-2 text-xs font-medium text-slate-600">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Abebe Bikila"
                      className="w-full rounded-full border border-slate-300/90 bg-white/95 px-5 py-3 text-sm text-slate-900 outline-none transition focus:border-[#34493b] focus:ring-2 focus:ring-[#34493b]/15"
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block pl-2 text-xs font-medium text-slate-600">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full rounded-full border border-slate-300/90 bg-white/95 px-5 py-3 text-sm text-slate-900 outline-none transition focus:border-[#34493b] focus:ring-2 focus:ring-[#34493b]/15"
                  />
                </div>

                {mode !== "forgot" && (
                  <div>
                    <label className="mb-1.5 block pl-2 text-xs font-medium text-slate-600">
                      Password
                    </label>
                    <div className="relative flex items-center">
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full rounded-full border border-slate-300/90 bg-white/95 py-3 pl-5 pr-11 text-sm text-slate-900 outline-none transition focus:border-[#34493b] focus:ring-2 focus:ring-[#34493b]/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-4 text-slate-400 transition hover:text-slate-700"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {mode === "forgot" && resetStage === "confirm" && (
                  <>
                    {demoCodeHint && (
                      <div className="rounded-2xl border border-forest-200 bg-forest-50 px-4 py-2 text-xs text-forest-800">
                        Demo Reset Code: <strong className="font-mono text-sm">{demoCodeHint}</strong>
                      </div>
                    )}
                    <div>
                      <label className="mb-1.5 block pl-2 text-xs font-medium text-slate-600">
                        6-Digit Reset Code
                      </label>
                      <input
                        type="text"
                        required
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value)}
                        placeholder="123456"
                        className="w-full rounded-full border border-slate-300/90 bg-white/95 px-5 py-3 text-sm text-slate-900 outline-none transition focus:border-[#34493b] focus:ring-2 focus:ring-[#34493b]/15"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block pl-2 text-xs font-medium text-slate-600">
                        New Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full rounded-full border border-slate-300/90 bg-white/95 px-5 py-3 text-sm text-slate-900 outline-none transition focus:border-[#34493b] focus:ring-2 focus:ring-[#34493b]/15"
                      />
                    </div>
                  </>
                )}

                {error && (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-700">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-[#34493b] py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#26372c] disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {submitting
                    ? "Please wait..."
                    : mode === "login"
                      ? t("signIn")
                      : mode === "register"
                        ? t("createAccount")
                        : resetStage === "request"
                          ? "Send Reset Code"
                          : t("resetPassword")}
                </button>
              </form>

              {/* Quick Demo Divider + Pills */}
              <div className="my-5 flex items-center gap-3 text-[11px] font-medium text-slate-400">
                <span className="h-px flex-1 bg-slate-200" />
                <span>or quick demo</span>
                <span className="h-px flex-1 bg-slate-200" />
              </div>

              <div className="grid grid-cols-3 gap-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.role}
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleQuickDemo(acc)}
                    className="rounded-full border border-slate-200 bg-white/90 px-2 py-2 text-xs font-semibold text-slate-700 transition hover:border-[#34493b] hover:bg-forest-50 hover:text-[#34493b] disabled:opacity-50"
                  >
                    {acc.label}
                  </button>
                ))}
              </div>

              <Link
                href="/guest"
                className="mt-3 flex w-full items-center justify-center rounded-full border border-forest-600/30 bg-forest-50/70 py-2.5 text-xs font-semibold text-[#34493b] transition hover:bg-forest-100"
              >
                {t("tryAsGuest")}
              </Link>

              {/* Footer Links */}
              <div className="mt-6 flex flex-col items-center gap-2 text-xs">
                {mode === "login" && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode("forgot");
                      setResetStage("request");
                      setError(null);
                    }}
                    className="font-medium text-sky-700 hover:underline"
                  >
                    {t("forgotPassword")}
                  </button>
                )}
                {mode !== "forgot" && (
                  <p className="text-slate-500">
                    {mode === "login" ? "New here? " : "Already have an account? "}
                    <button
                      type="button"
                      onClick={() => {
                        setMode(mode === "login" ? "register" : "login");
                        setError(null);
                      }}
                      className="font-semibold text-[#34493b] hover:underline"
                    >
                      {mode === "login" ? t("createAccount") : t("signIn")}
                    </button>
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
  );
}
