"use client";

import { useEffect, useState } from "react";
import { Globe, KeyRound, Save, Settings, UserCheck, X } from "lucide-react";
import { useAppContext } from "@/components/AppProvider";
import { CustomSelect } from "@/components/CustomSelect";
import { changePasswordRequest } from "@/lib/api";
import { LANGUAGE_LABELS, type LanguageCode } from "@/lib/i18n";

interface ProfileSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export function ProfileSettingsModal({ open, onClose }: ProfileSettingsModalProps) {
  const { user, lang, setLang, updateProfile, t, showToast } = useAppContext();
  const [activeTab, setActiveTab] = useState<"profile" | "password">("profile");

  const [name, setName] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (open && user) {
      setName(user.name);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setActiveTab("profile");
    }
  }, [open, user]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open || !user) return null;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      showToast("Full name must be at least 2 characters.", "error");
      return;
    }
    setSavingProfile(true);
    try {
      await updateProfile(name);
      showToast("Profile name updated.", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to update profile", "error");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      showToast("Please enter your current password.", "error");
      return;
    }
    if (newPassword.length < 6) {
      showToast("New password must be at least 6 characters.", "error");
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast("New passwords do not match.", "error");
      return;
    }
    setSavingPassword(true);
    try {
      await changePasswordRequest(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      showToast("Password changed successfully.", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to change password", "error");
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-settings-modal-title"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-white/80 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-forest-50/50 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-forest-600 text-white shadow-sm">
              <Settings className="h-5 w-5" />
            </div>
            <div>
              <h2 id="profile-settings-modal-title" className="text-base font-bold text-slate-900">
                {t("profileSettings")}
              </h2>
              <p className="text-xs text-slate-500">
                {user.name} · {user.role.replace("_", " ")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-slate-100 bg-slate-50/60 px-6 py-3">
          <button
            type="button"
            onClick={() => setActiveTab("profile")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
              activeTab === "profile"
                ? "bg-forest-600 text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" />
            {t("accountProfile")}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("password")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
              activeTab === "password"
                ? "bg-forest-600 text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            {t("changePassword")}
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-6">
          {activeTab === "profile" ? (
            <form noValidate onSubmit={handleSaveProfile} className="space-y-4">
              <label className="block text-xs font-semibold text-slate-600">
                Full Name
                <input
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-forest-600 focus:ring-2 focus:ring-forest-500/15"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-600">
                Email Address
                <input
                  type="email"
                  disabled
                  value={user.email}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500"
                />
              </label>

              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                <span className="font-semibold text-slate-600">Assigned Role</span>
                <span className="rounded-full bg-forest-100 px-2.5 py-0.5 font-bold uppercase text-forest-700">
                  {user.role.replace("_", " ")}
                </span>
              </div>

              <div>
                <span className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  <Globe className="h-3.5 w-3.5 text-forest-600" />
                  Language
                </span>
                <CustomSelect
                  ariaLabel="Language selector"
                  value={lang}
                  onChange={(v) => setLang(v as LanguageCode)}
                  options={(Object.keys(LANGUAGE_LABELS) as LanguageCode[]).map((code) => ({
                    value: code,
                    label: LANGUAGE_LABELS[code],
                  }))}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-2 rounded-full bg-forest-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-forest-700 disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingProfile ? "Saving..." : t("saveProfile")}
                </button>
              </div>
            </form>
          ) : (
            <form noValidate onSubmit={handleChangePassword} className="space-y-4">
              <p className="text-xs text-slate-500">
                Use at least 6 characters for your account password.
              </p>

              <label className="block text-xs font-semibold text-slate-600">
                Current Password
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-forest-600 focus:ring-2 focus:ring-forest-500/15"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-600">
                New Password
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-forest-600 focus:ring-2 focus:ring-forest-500/15"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-600">
                Confirm New Password
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-forest-600 focus:ring-2 focus:ring-forest-500/15"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="inline-flex items-center gap-2 rounded-full bg-amber-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-amber-700 disabled:opacity-60"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  {savingPassword ? "Updating..." : t("updatePassword")}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
