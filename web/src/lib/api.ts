import type {
  AdviceEntry,
  AnalyticsSummary,
  AuditLog,
  ModelInfo,
  NotificationItem,
  PredictionResult,
  Role,
  ScanLog,
  SupportMessage,
  User,
} from "./types";

export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "/api";

const TOKEN_STORAGE_KEY = "maize_auth_token_v2";
const USER_STORAGE_KEY = "maize_auth_user_v2";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function getStoredUser(): User | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export function saveAuthSession(token: string, user: User): void {
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
}

export function clearAuthSession(): void {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(USER_STORAGE_KEY);
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (!(init.body instanceof FormData) && !headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const payload = (await res.json()) as { detail?: string };
      if (payload.detail) message = payload.detail;
    } catch {
      // Ignore non-JSON error bodies
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export async function loginRequest(email: string, password: string): Promise<{ access_token: string; user: User }> {
  return apiFetch("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function registerRequest(
  name: string,
  email: string,
  password: string
): Promise<{ access_token: string; user: User }> {
  return apiFetch("/auth/register", {
    method: "POST",
    body: JSON.stringify({ name, email, password }),
  });
}

export async function fetchMe(): Promise<User> {
  return apiFetch("/auth/me");
}

export async function updateProfileRequest(name: string): Promise<{ access_token: string; user: User }> {
  return apiFetch("/auth/profile", {
    method: "PATCH",
    body: JSON.stringify({ name }),
  });
}

export async function changePasswordRequest(
  current_password: string,
  new_password: string
): Promise<{ status: string }> {
  return apiFetch("/auth/change-password", {
    method: "POST",
    body: JSON.stringify({ current_password, new_password }),
  });
}

export async function forgotPasswordRequest(
  email: string
): Promise<{ message: string; demo_reset_code: string | null }> {
  return apiFetch("/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function resetPasswordRequest(
  email: string,
  reset_code: string,
  new_password: string
): Promise<{ status: string }> {
  return apiFetch("/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ email, reset_code, new_password }),
  });
}

async function resizeImageForPrediction(file: Blob, maxDim = 640): Promise<Blob> {
  if (typeof document === "undefined" || file.size < 350_000) {
    return file;
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image decode failed"));
      el.src = url;
    });
    const longest = Math.max(img.naturalWidth || 1, img.naturalHeight || 1);
    const scale = Math.min(1, maxDim / longest);
    const width = Math.max(1, Math.round((img.naturalWidth || maxDim) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || maxDim) * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, width, height);
    const resized = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.88)
    );
    return resized ?? file;
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function predictLeafImage(file: Blob, demoOverride?: string): Promise<PredictionResult> {
  const payloadBlob = await resizeImageForPrediction(file);
  const form = new FormData();
  form.append("file", payloadBlob, "leaf.jpg");
  if (demoOverride && demoOverride !== "auto") {
    form.append("demo_override", demoOverride);
  }
  return apiFetch("/predict", {
    method: "POST",
    body: form,
  });
}

export async function predictLeafImageGuest(file: Blob, demoOverride?: string): Promise<PredictionResult> {
  const payloadBlob = await resizeImageForPrediction(file);
  const form = new FormData();
  form.append("file", payloadBlob, "leaf.jpg");
  if (demoOverride && demoOverride !== "auto") {
    form.append("demo_override", demoOverride);
  }
  return apiFetch("/predict/guest", {
    method: "POST",
    body: form,
  });
}

export async function fetchLogs(params?: {
  disease?: string;
  uncertain?: boolean;
  review_status?: string;
  plot_name?: string;
  search?: string;
  start_date?: string;
  end_date?: string;
  mine?: boolean;
}): Promise<ScanLog[]> {
  const query = new URLSearchParams();
  if (params?.disease && params.disease !== "all") query.set("disease", params.disease);
  if (params?.uncertain !== undefined) query.set("uncertain", String(params.uncertain));
  if (params?.review_status && params.review_status !== "all") query.set("review_status", params.review_status);
  if (params?.plot_name && params.plot_name !== "all") query.set("plot_name", params.plot_name);
  if (params?.search?.trim()) query.set("search", params.search.trim());
  if (params?.start_date) query.set("start_date", params.start_date);
  if (params?.end_date) query.set("end_date", params.end_date);
  if (params?.mine) query.set("mine", "true");
  const qs = query.toString();
  return apiFetch(`/logs${qs ? `?${qs}` : ""}`);
}

export async function createScanLog(payload: {
  disease: string;
  confidence: number;
  is_uncertain: boolean;
  lat: number;
  lng: number;
  plot_name?: string;
  notes?: string;
  image_data_url?: string | null;
  client_id?: string;
  timestamp?: string;
}): Promise<ScanLog> {
  return apiFetch("/logs", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function syncOfflineLogs(
  items: Array<{
    disease: string;
    confidence: number;
    is_uncertain: boolean;
    lat: number;
    lng: number;
    plot_name?: string;
    notes: string;
    image_data_url: string | null;
    client_id: string;
    timestamp: string;
  }>
): Promise<{ synced_count: number; items: ScanLog[] }> {
  return apiFetch("/logs/sync", {
    method: "POST",
    body: JSON.stringify({ items }),
  });
}

export async function deleteScanLog(logId: number): Promise<void> {
  await apiFetch(`/logs/${logId}`, { method: "DELETE" });
}

export async function clearAllLogs(): Promise<void> {
  await apiFetch("/logs", { method: "DELETE" });
}

export async function downloadExportFile(format: "csv" | "json", disease?: string): Promise<void> {
  const token = getStoredToken();
  const query = new URLSearchParams({ format });
  if (disease && disease !== "all") query.set("disease", disease);

  const res = await fetch(`${API_BASE}/logs/export?${query.toString()}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!res.ok) {
    throw new Error(`Export failed (${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = format === "csv" ? "maize_field_logs.csv" : "maize_field_logs.json";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export async function fetchReviewQueue(statusFilter: string): Promise<ScanLog[]> {
  return apiFetch(`/review-queue?status=${encodeURIComponent(statusFilter)}`);
}

export async function submitReviewAction(
  logId: number,
  payload: {
    action: "verified" | "overridden" | "retake_requested";
    verified_label?: string;
    review_notes: string;
    review_urgency?: "monitor" | "action_needed" | "urgent";
  }
): Promise<ScanLog> {
  return apiFetch(`/review-queue/${logId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function fetchAdviceMap(): Promise<Record<string, AdviceEntry>> {
  return apiFetch("/advice");
}

export async function updateAdviceEntry(
  diseaseKey: string,
  payload: {
    display_name: string;
    severity: string;
    summary: string;
    symptoms: string[];
    treatment: string[];
  }
): Promise<AdviceEntry> {
  return apiFetch(`/advice/${encodeURIComponent(diseaseKey)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function fetchAnalytics(): Promise<AnalyticsSummary> {
  return apiFetch("/analytics");
}

export async function fetchModelInfo(): Promise<ModelInfo> {
  return apiFetch("/model-info");
}

export async function fetchUsers(): Promise<User[]> {
  return apiFetch("/admin/users");
}

export async function createAdminUser(payload: {
  name: string;
  email: string;
  password: string;
  role: Role;
}): Promise<User> {
  return apiFetch("/admin/users", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateAdminUser(
  userId: number,
  payload: { role?: Role; is_active?: boolean }
): Promise<User> {
  return apiFetch(`/admin/users/${userId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteAdminUser(userId: number): Promise<void> {
  await apiFetch(`/admin/users/${userId}`, { method: "DELETE" });
}

export async function adminResetUserPassword(userId: number, new_password: string): Promise<void> {
  await apiFetch(`/admin/users/${userId}/reset-password`, {
    method: "POST",
    body: JSON.stringify({ new_password }),
  });
}

export async function fetchAuditLogs(params?: { action?: string; search?: string }): Promise<AuditLog[]> {
  const query = new URLSearchParams();
  if (params?.action && params.action !== "all") query.set("action", params.action);
  if (params?.search?.trim()) query.set("search", params.search.trim());
  const qs = query.toString();
  return apiFetch(`/admin/audit${qs ? `?${qs}` : ""}`);
}

export async function updateModelSettings(confidence_threshold: number): Promise<ModelInfo> {
  return apiFetch("/admin/model-settings", {
    method: "PUT",
    body: JSON.stringify({ confidence_threshold }),
  });
}

export async function downloadRetrainingZip(): Promise<void> {
  const token = getStoredToken();
  const res = await fetch(`${API_BASE}/admin/retraining-export`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!res.ok) {
    throw new Error(`Retraining export failed (${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "maize_verified_dataset.zip";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export async function fetchNotifications(): Promise<NotificationItem[]> {
  return apiFetch("/notifications");
}

export async function markNotificationRead(id: number): Promise<void> {
  await apiFetch(`/notifications/${id}/read`, { method: "POST" });
}

export async function markAllNotificationsRead(): Promise<void> {
  await apiFetch("/notifications/read-all", { method: "POST" });
}

export async function submitSupportMessage(payload: {
  kind: "issue" | "feedback";
  subject: string;
  message: string;
}): Promise<void> {
  await apiFetch("/support", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchAdminSupport(): Promise<SupportMessage[]> {
  return apiFetch("/admin/support");
}

export async function sendFieldAdvisory(title: string, message: string): Promise<{ sent_count: number }> {
  return apiFetch("/agronomist/advisory", {
    method: "POST",
    body: JSON.stringify({ title, message }),
  });
}

export async function fetchConfusionMatrixBlobUrl(): Promise<string | null> {
  const token = getStoredToken();
  const res = await fetch(`${API_BASE}/model-info/confusion-matrix`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!res.ok) return null;
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

const CLIENT_TR_CACHE_KEY = "maize_tr_cache_v1";
const memoryTrCache = new Map<string, string>();
let trCacheHydrated = false;

function hydrateTrCache() {
  if (trCacheHydrated || typeof window === "undefined") return;
  trCacheHydrated = true;
  try {
    const raw = localStorage.getItem(CLIENT_TR_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, string>;
    Object.entries(parsed).forEach(([k, v]) => memoryTrCache.set(k, v));
  } catch {
    // Ignore corrupt localStorage cache
  }
}

function persistTrCache() {
  if (typeof window === "undefined") return;
  try {
    const entries = Array.from(memoryTrCache.entries()).slice(-500);
    localStorage.setItem(CLIENT_TR_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCachedTranslation(text: string, targetLang: string): string | null {
  hydrateTrCache();
  return memoryTrCache.get(`${targetLang}:${text.trim()}`) ?? null;
}

export async function translateTexts(
  texts: string[],
  targetLang: "en" | "am" | "om"
): Promise<Record<string, string>> {
  hydrateTrCache();
  const unique = Array.from(new Set(texts.map((t) => t.trim()).filter(Boolean)));
  const result: Record<string, string> = {};
  if (!unique.length) return result;

  const missing: string[] = [];
  for (const item of unique) {
    if (targetLang === "en") {
      result[item] = item;
      continue;
    }
    const cached = memoryTrCache.get(`${targetLang}:${item}`);
    if (cached) {
      result[item] = cached;
    } else {
      missing.push(item);
    }
  }

  if (!missing.length || (typeof navigator !== "undefined" && !navigator.onLine)) {
    return result;
  }

  for (let i = 0; i < missing.length; i += 40) {
    const batch = missing.slice(i, i + 40);
    try {
      const res = await apiFetch<{ translations: Record<string, string> }>("/translate", {
        method: "POST",
        body: JSON.stringify({ texts: batch, target_lang: targetLang }),
      });
      for (const [src, dst] of Object.entries(res.translations ?? {})) {
        if (dst) {
          memoryTrCache.set(`${targetLang}:${src}`, dst);
          result[src] = dst;
        }
      }
    } catch {
      for (const src of batch) result[src] = src;
    }
  }
  persistTrCache();
  return result;
}
