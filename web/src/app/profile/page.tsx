"use client";

import { useEffect, useState } from "react";
import { KeyRound, Save, UserCheck } from "lucide-react";
import { useAppContext } from "@/components/AppProvider";
import { RoleGuard } from "@/components/RoleGuard";
import { changePasswordRequest } from "@/lib/api";

export default function ProfilePage() {
  const { user, updateProfile, t, showToast } = useAppContext();
  const [name, setName] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (user) setName(user.name);
  }, [user]);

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
    <RoleGuard allowedRoles={["farmer", "agronomist", "super_admin"]}>
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Profile Details */}
        <section className="glass-card rounded-3xl p-6">
          <div className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-forest-600" />
            <h2 className="text-base font-bold text-slate-900">{t("accountProfile")}</h2>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Update your display name shown on field scans and reviews.
          </p>

          <form noValidate onSubmit={handleSaveProfile} className="mt-4 space-y-4">
            <label className="block text-xs font-semibold text-slate-600">
              Full Name
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-forest-600"
              />
            </label>

            <label className="block text-xs font-semibold text-slate-600">
              Email Address
              <input
                type="email"
                disabled
                value={user?.email ?? ""}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
              />
            </label>

            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              <span className="font-semibold text-slate-600">Assigned Role</span>
              <span className="rounded-full bg-forest-100 px-2.5 py-0.5 font-bold uppercase text-forest-700">
                {user?.role.replace("_", " ")}
              </span>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 rounded-xl bg-forest-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-forest-700 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {savingProfile ? "Saving..." : t("saveProfile")}
            </button>
          </form>
        </section>

        {/* Change Password */}
        <section className="glass-card rounded-3xl p-6">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-forest-600" />
            <h2 className="text-base font-bold text-slate-900">{t("changePassword")}</h2>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Use at least 6 characters for your account password.
          </p>

          <form noValidate onSubmit={handleChangePassword} className="mt-4 space-y-4">
            <label className="block text-xs font-semibold text-slate-600">
              Current Password
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-forest-600"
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
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-forest-600"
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
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-forest-600"
              />
            </label>

            <button
              type="submit"
              disabled={savingPassword}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
            >
              <KeyRound className="h-4 w-4" />
              {savingPassword ? "Updating..." : t("updatePassword")}
            </button>
          </form>
        </section>
      </div>
    </RoleGuard>
  );
}
