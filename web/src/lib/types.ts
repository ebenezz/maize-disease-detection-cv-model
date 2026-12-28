export type Role = "farmer" | "agronomist" | "super_admin";

export type Severity = "none" | "low" | "moderate" | "high";

export type ReviewStatus =
  | "auto_accepted"
  | "pending_review"
  | "verified"
  | "overridden"
  | "retake_requested";

export type ReviewUrgency = "monitor" | "action_needed" | "urgent";

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  is_active?: boolean;
  created_at: string;
}

export interface AdviceEntry {
  disease_key?: string;
  display_name: string;
  severity: Severity;
  summary: string;
  symptoms: string[];
  treatment: string[];
  updated_at?: string;
}

export interface PredictionResult {
  label: string;
  confidence: number;
  confidence_pct: number;
  is_uncertain: boolean;
  is_valid_leaf?: boolean;
  rejection_reason?: string | null;
  probabilities: Record<string, number>;
  model_mode: string;
  advice: AdviceEntry | null;
}

export interface ScanLog {
  id: number;
  user_id: number | null;
  farmer_name: string;
  disease: string;
  confidence: number;
  confidence_pct: number;
  is_uncertain: boolean;
  lat: number;
  lng: number;
  plot_name?: string;
  notes: string;
  image_data_url: string | null;
  review_status: ReviewStatus;
  verified_label: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_notes: string;
  review_urgency?: ReviewUrgency;
  client_id: string | null;
  timestamp: string;
}

export interface AnalyticsSummary {
  total_scans: number;
  healthy_count: number;
  diseased_count: number;
  uncertain_count: number;
  pending_review_count: number;
  verified_count?: number;
  overridden_count?: number;
  ai_agreement_pct?: number;
  misclassifications?: Array<{ predicted: string; actual: string; count: number }>;
  most_common_disease: string | null;
  by_disease: Record<string, number>;
  by_review_status?: Record<string, number>;
  by_day?: Array<{ date: string; total: number; diseased: number }>;
  outbreak_alerts?: Array<{ disease: string; count: number; percentage: number }>;
}

export interface AuditLog {
  id: number;
  actor_id: number | null;
  actor_name: string;
  action: string;
  target: string;
  details: string;
  timestamp: string;
}

export interface NotificationItem {
  id: number;
  user_id: number;
  title: string;
  message: string;
  link: string;
  is_read: boolean;
  created_at: string;
}

export interface SupportMessage {
  id: number;
  user_id: number | null;
  user_name: string;
  kind: "issue" | "feedback";
  subject: string;
  message: string;
  created_at: string;
}

export interface ModelInfo {
  model_name: string;
  version: string;
  model_mode: string;
  tflite_exists: boolean;
  confusion_matrix_exists: boolean;
  confidence_threshold: number;
  classes: string[];
}

export interface OfflinePendingLog {
  client_id: string;
  disease: string;
  confidence: number;
  is_uncertain: boolean;
  lat: number;
  lng: number;
  plot_name?: string;
  notes: string;
  image_data_url: string | null;
  timestamp: string;
}
