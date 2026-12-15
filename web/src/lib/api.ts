import type { AdviceEntry, AnalyticsSummary, ModelInfo, PredictionResult, Role, ScanLog, User } from "./types";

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

export async function predictLeafImage(file: Blob, demoOverride?: string): Promise<PredictionResult> {
  const form = new FormData();
  form.append("file", file, "leaf.jpg");
  if (demoOverride && demoOverride !== "auto") {
    form.append("demo_override", demoOverride);
  }
  return apiFetch("/predict", {
    method: "POST",
    body: form,
  });
}

export async function fetchLogs(params?: {
  disease?: string;
  uncertain?: boolean;
  review_status?: string;
  mine?: boolean;
}): Promise<ScanLog[]> {
  const query = new URLSearchParams();
  if (params?.disease && params.disease !== "all") query.set("disease", params.disease);
  if (params?.uncertain !== undefined) query.set("uncertain", String(params.uncertain));
  if (params?.review_status && params.review_status !== "all") query.set("review_status", params.review_status);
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
    action: "verified" | "overridden";
    verified_label?: string;
    review_notes: string;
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
