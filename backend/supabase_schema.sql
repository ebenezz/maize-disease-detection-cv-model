-- Supabase Postgres Schema for Maize Leaf Doctor
-- Also auto-applied on startup by backend/db.py when DATABASE_URL is set.

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('farmer', 'agronomist', 'super_admin')),
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS scan_logs (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    farmer_name TEXT NOT NULL,
    disease TEXT NOT NULL,
    confidence DOUBLE PRECISION NOT NULL,
    is_uncertain INTEGER NOT NULL DEFAULT 0,
    lat DOUBLE PRECISION NOT NULL,
    lng DOUBLE PRECISION NOT NULL,
    plot_name TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    image_data_url TEXT,
    review_status TEXT NOT NULL DEFAULT 'auto_accepted'
        CHECK (review_status IN ('auto_accepted', 'pending_review', 'verified', 'overridden', 'retake_requested')),
    verified_label TEXT,
    reviewed_by TEXT,
    reviewed_at TEXT,
    review_notes TEXT NOT NULL DEFAULT '',
    review_urgency TEXT NOT NULL DEFAULT 'monitor',
    client_id TEXT UNIQUE,
    timestamp TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS treatment_advice (
    disease_key TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    severity TEXT NOT NULL,
    summary TEXT NOT NULL,
    symptoms_json TEXT NOT NULL,
    treatment_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS password_resets (
    id SERIAL PRIMARY KEY,
    email TEXT NOT NULL,
    reset_code TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id SERIAL PRIMARY KEY,
    actor_id INTEGER,
    actor_name TEXT NOT NULL,
    action TEXT NOT NULL,
    target TEXT NOT NULL DEFAULT '',
    details TEXT NOT NULL DEFAULT '',
    timestamp TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    link TEXT NOT NULL DEFAULT '',
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS support_messages (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    user_name TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('issue', 'feedback')),
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_scan_logs_disease ON scan_logs(disease);
CREATE INDEX IF NOT EXISTS idx_scan_logs_review ON scan_logs(review_status);
CREATE INDEX IF NOT EXISTS idx_scan_logs_user ON scan_logs(user_id);
